'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { CalendarCheck, CalendarPlus, ExternalLink, RefreshCw, TriangleAlert } from 'lucide-react';
import { googleCalendarAction } from '@/app/(app)/configuracion/google-calendar/actions';
import { requestCalendarSync, type CalendarSyncView } from './calendarSyncView';
import { useCalendarSyncView } from './useCalendarSyncView';

const SETTINGS_HREF = '/configuracion/google-calendar';

function dayHref(iso: string): string {
  return `/agenda?vista=dia&fecha=${format(parseISO(iso), 'yyyy-MM-dd')}`;
}

function StatusLine({ view }: { view: CalendarSyncView | null }) {
  if (!view) return <p className="mt-1 text-xs text-ink-soft">Revisando tu calendario…</p>;
  const time = format(parseISO(view.syncedAt), 'HH:mm');
  if (view.attention === 'unreachable') {
    return (
      <p className="mt-1 text-xs text-ink-soft">
        Sin conexión con Google a las {time}. Tu agenda sigue funcionando; se reintenta sola.
      </p>
    );
  }
  const mode = view.autoPublish
    ? 'Tus cambios se publican solos.'
    : view.googleConnected
      ? 'Publicas tus horarios a mano.'
      : 'Solo se leen tus horarios ocupados.';
  return (
    <p className="mt-1 text-xs text-ink-soft">
      Al día · revisado a las {time}. {mode}
    </p>
  );
}

/**
 * Estado de Google Calendar en la columna de la Agenda: conexión, última
 * revisión, cruces con el calendario personal y reconexión en un paso.
 */
export function CalendarSyncCard({
  initial,
  connected,
  busyVersion,
  periodKey,
  scheduleVersion,
}: {
  /** Último informe que conocía el servidor al pintar la Agenda. */
  initial: CalendarSyncView | null;
  /** Hay una cuenta de Google autorizada o una dirección iCal guardada. */
  connected: boolean;
  /** Versión de las ocupaciones con que se pintó la rejilla ('' = ninguna). */
  busyVersion: string;
  /** Periodo visible (vista + fecha): un cambio de periodo no es un cambio de agenda. */
  periodKey: string;
  /** Huella de las sesiones visibles: si cambia dentro del mismo periodo, se sincroniza. */
  scheduleVersion: string;
}) {
  const router = useRouter();
  const { view, syncing, syncNow } = useCalendarSyncView(initial);
  const [reauthorizeUrl, setReauthorizeUrl] = useState('');
  const [reauthorizeError, setReauthorizeError] = useState('');
  const [asking, setAsking] = useState(false);
  const active = view ? view.googleConnected || view.feedConnected : connected;

  // Al entrar en la Agenda: una pasada suave (respeta el intervalo mínimo).
  useEffect(() => {
    requestCalendarSync(false);
  }, []);

  // La agenda cambió (crear, mover, cancelar) sin cambiar de periodo: sincronizar ya.
  const seen = useRef({ periodKey, scheduleVersion });
  useEffect(() => {
    const previous = seen.current;
    seen.current = { periodKey, scheduleVersion };
    if (previous.periodKey === periodKey && previous.scheduleVersion !== scheduleVersion) requestCalendarSync(true);
  }, [periodKey, scheduleVersion]);

  // Las ocupaciones personales cambiaron respecto a lo pintado: repintar la rejilla.
  const liveBusyVersion = view && view.busyPeriods > 0 ? view.busyVersion : '';
  useEffect(() => {
    if (liveBusyVersion !== busyVersion) router.refresh();
  }, [liveBusyVersion, busyVersion, router]);

  // Tras pedir la reautorización, comprobar cada pocos segundos si ya se completó.
  const needsReauthorization = view?.attention === 'reauthorize';
  useEffect(() => {
    if (!reauthorizeUrl) return;
    if (!needsReauthorization) {
      setReauthorizeUrl('');
      return;
    }
    const poll = setInterval(() => requestCalendarSync(true), 6000);
    const stop = setTimeout(() => clearInterval(poll), 300_000);
    return () => {
      clearInterval(poll);
      clearTimeout(stop);
    };
  }, [reauthorizeUrl, needsReauthorization]);

  async function reauthorize(): Promise<void> {
    setAsking(true);
    setReauthorizeError('');
    try {
      const form = new FormData();
      form.set('intent', 'reconnect');
      const result = await googleCalendarAction({}, form);
      if (result.url) {
        setReauthorizeUrl(result.url);
        window.open(result.url, '_blank', 'noopener,noreferrer');
      } else setReauthorizeError(result.error ?? 'No se pudo preparar la autorización.');
    } catch {
      setReauthorizeError('No se pudo preparar la autorización. Inténtalo de nuevo.');
    } finally {
      setAsking(false);
    }
  }

  if (!active) {
    return (
      <div className="rounded-card border border-primary/30 bg-primary-light/30 p-4 dark:border-accent-2/25 dark:bg-primary/15">
        <div className="flex items-center gap-2">
          <CalendarPlus size={17} className="shrink-0 text-primary dark:text-accent-2" />
          <h3 className="text-sm font-bold text-ink">Conecta Google Calendar</h3>
        </div>
        <p className="mt-1 text-xs text-ink-soft">
          Evita cruces con tus compromisos personales y lleva tus sesiones a Google. Hay una forma sencilla, en dos
          pasos.
        </p>
        <Link
          href={SETTINGS_HREF}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-primary-dark"
        >
          <ExternalLink size={13} /> Conectar
        </Link>
      </div>
    );
  }

  const conflicts = view?.conflicts ?? [];
  return (
    <div className="rounded-card border border-line bg-surface p-4 shadow-card" data-calendar-sync-card>
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-soft">
          <CalendarCheck size={14} className="text-primary dark:text-accent-2" /> Google Calendar
        </h3>
        <Link href={SETTINGS_HREF} className="text-xs font-medium text-primary hover:underline dark:text-accent-2">
          Ajustes
        </Link>
      </div>

      {needsReauthorization ? (
        <div className="mt-2 rounded-lg border border-warning/40 bg-warning-soft p-3" role="status">
          <p className="flex items-start gap-1.5 text-xs font-semibold text-warning">
            <TriangleAlert size={14} className="mt-0.5 shrink-0" />
            Google pide que vuelvas a autorizar tu cuenta.
          </p>
          <p className="mt-1 text-xs text-ink-soft">
            Es un solo paso y no hay que importar nada otra vez. Mientras tanto no se publican cambios.
          </p>
          <button
            type="button"
            onClick={() => void reauthorize()}
            disabled={asking}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-primary-dark disabled:opacity-60"
          >
            <ExternalLink size={13} /> {asking ? 'Preparando…' : 'Volver a autorizar'}
          </button>
          {reauthorizeUrl ? (
            <p className="mt-2 text-xs text-ink-soft">
              Se abrió Google en tu navegador.{' '}
              <a
                href={reauthorizeUrl}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-primary underline dark:text-accent-2"
              >
                ¿No se abrió? Ábrelo aquí
              </a>
              . Esta tarjeta se actualiza sola.
            </p>
          ) : null}
          {reauthorizeError ? <p className="mt-2 text-xs text-danger">{reauthorizeError}</p> : null}
        </div>
      ) : (
        <StatusLine view={view} />
      )}

      {conflicts.length > 0 ? (
        <div className="mt-3 rounded-lg border border-warning/40 bg-warning-soft p-3">
          <p className="text-xs font-semibold text-warning">
            {conflicts.length === 1
              ? 'Una sesión coincide con tu calendario personal'
              : `${conflicts.length} sesiones coinciden con tu calendario personal`}
          </p>
          <ul className="mt-1.5 space-y-1">
            {conflicts.slice(0, 4).map((conflict) => (
              <li key={`${conflict.bookingId}-${conflict.start}`}>
                <Link
                  href={dayHref(conflict.start)}
                  className="text-xs font-medium capitalize text-ink underline decoration-warning/60 underline-offset-2 hover:text-primary"
                >
                  {format(parseISO(conflict.start), 'EEE d MMM · HH:mm', { locale: es })}–
                  {format(parseISO(conflict.end), 'HH:mm')}
                </Link>
              </li>
            ))}
          </ul>
          {conflicts.length > 4 ? (
            <p className="mt-1 text-xs text-ink-soft">…y {conflicts.length - 4} más en los próximos 60 días.</p>
          ) : null}
        </div>
      ) : view && !view.attention ? (
        <p className="mt-2 text-xs text-success">Sin cruces con tu calendario personal en los próximos 60 días.</p>
      ) : null}

      <button
        type="button"
        onClick={syncNow}
        disabled={syncing}
        className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-bg disabled:opacity-60"
      >
        <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} /> {syncing ? 'Sincronizando…' : 'Sincronizar ahora'}
      </button>
    </div>
  );
}
