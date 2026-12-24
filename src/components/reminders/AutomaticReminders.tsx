'use client';

import { useEffect } from 'react';
import { useToast } from '@/components/Toast';

const PERIODIC_MS = 10 * 60_000;

/**
 * Montado en el layout del programa de PC: revisa los recordatorios al abrir y cada diez
 * minutos. El servidor decide si hay algo que enviar; con el programa cerrado no sale nada.
 */
export function AutomaticReminders() {
  const toast = useToast();
  useEffect(() => {
    const controller = new AbortController();
    const review = async (): Promise<void> => {
      try {
        const response = await fetch('/api/recordatorios/revision', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'x-escucha-reminders': '1' },
          signal: controller.signal,
        });
        if (!response.ok) return;
        const { sessions, payments } = (await response.json()) as { sessions: number; payments: number };
        const total = sessions + payments;
        if (total > 0 && !controller.signal.aborted) {
          toast.info(
            `${total === 1 ? 'Se preparó 1 recordatorio' : `Se prepararon ${total} recordatorios`} por correo. Puedes ver el envío en Mensajes.`,
          );
        }
      } catch {
        /* Sin red, reinicio o cierre de sesión: se vuelve a revisar en la siguiente pasada. */
      }
    };
    void review();
    const interval = setInterval(() => void review(), PERIODIC_MS);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [toast]);
  return null;
}
