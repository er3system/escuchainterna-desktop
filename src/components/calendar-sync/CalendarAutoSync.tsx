'use client';

import { useEffect } from 'react';
import { useToast } from '@/components/Toast';
import {
  CALENDAR_SYNC_REQUEST_EVENT,
  CALENDAR_SYNC_UPDATED_EVENT,
  type CalendarSyncView,
} from './calendarSyncView';

const PERIODIC_MS = 10 * 60_000;
const DEBOUNCE_MS = 1500;
const SEEN_KEY = 'ei-calendar-sync-seen';

/** Solo se avisa cuando aparece algo nuevo; nunca por estar sin internet. */
function announcement(view: CalendarSyncView): { signature: string; text: string | null } {
  if (view.attention === 'reauthorize') {
    return {
      signature: 'reauthorize',
      text: 'Google Calendar necesita que vuelvas a autorizar tu cuenta. Puedes hacerlo desde la Agenda.',
    };
  }
  if (view.conflicts.length === 0) return { signature: '', text: null };
  const count = view.conflicts.length;
  return {
    signature: view.conflicts.map((conflict) => `${conflict.bookingId}@${conflict.start}`).join(','),
    text: `${count === 1 ? 'Una sesión coincide' : `${count} sesiones coinciden`} con tu calendario personal. Revísalo en la Agenda.`,
  };
}

/**
 * Montado en el layout: mantiene al día Google Calendar mientras el programa
 * está abierto (al abrir, cada 10 minutos, al volver a la ventana y cuando la
 * Agenda avisa de un cambio). No pinta nada; difunde el resultado por evento.
 */
export function CalendarAutoSync() {
  const toast = useToast();
  useEffect(() => {
    let stopped = false;
    let running = false;
    let queued: boolean | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const controller = new AbortController();

    const run = async (force: boolean): Promise<void> => {
      if (stopped) return;
      if (running) {
        queued = queued === true || force;
        return;
      }
      running = true;
      let view: CalendarSyncView | null = null;
      try {
        const response = await fetch(`/api/calendario/sincronizar${force ? '?forzar=1' : ''}`, {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'x-escucha-calendar-sync': '1' },
          signal: controller.signal,
        });
        if (response.ok) view = (await response.json()) as CalendarSyncView;
      } catch {
        /* Sin red, reinicio o cierre de sesión: se reintenta en la siguiente pasada. */
      } finally {
        running = false;
      }
      if (stopped) return;
      window.dispatchEvent(new CustomEvent(CALENDAR_SYNC_UPDATED_EVENT, { detail: view }));
      if (view) {
        const { signature, text } = announcement(view);
        try {
          if (signature !== (window.sessionStorage.getItem(SEEN_KEY) ?? '')) {
            window.sessionStorage.setItem(SEEN_KEY, signature);
            if (text) toast.info(text);
          }
        } catch {
          /* sessionStorage no disponible: mejor no avisar que avisar en bucle. */
        }
      }
      if (queued !== null) {
        const next = queued;
        queued = null;
        void run(next);
      }
    };

    const onRequest = (event: Event): void => {
      const force = (event as CustomEvent<{ force?: boolean }>).detail?.force === true;
      if (!force) {
        void run(false);
        return;
      }
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void run(true), DEBOUNCE_MS);
    };
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') void run(false);
    };

    void run(false);
    const interval = setInterval(() => void run(false), PERIODIC_MS);
    window.addEventListener(CALENDAR_SYNC_REQUEST_EVENT, onRequest);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      controller.abort();
      clearInterval(interval);
      if (timer) clearTimeout(timer);
      window.removeEventListener(CALENDAR_SYNC_REQUEST_EVENT, onRequest);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [toast]);
  return null;
}
