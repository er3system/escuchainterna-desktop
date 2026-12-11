'use client';

import Link from 'next/link';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { CheckCircle2, Circle, RefreshCw, ShieldCheck } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import type { CalendarSyncView } from '@/components/calendar-sync/calendarSyncView';
import { useCalendarSyncView } from '@/components/calendar-sync/useCalendarSyncView';
import type { CalendarConnectionSummary } from '@/contexts/practitioner/application/google-calendar/GoogleCalendarConsultation';
import { CalendarFeedSteps } from './CalendarFeedSteps';
import { GoogleAccountWizard } from './GoogleAccountWizard';

function Check({ ok }: { ok: boolean }) {
  return ok ? (
    <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-success" aria-label="Sí" />
  ) : (
    <Circle size={18} className="mt-0.5 shrink-0 text-ink-soft/60" aria-label="Todavía no" />
  );
}

/**
 * Pantalla de Google Calendar: estado de un vistazo, la forma sencilla (sin
 * cuentas de desarrollador) y, debajo, la sincronización automática opcional.
 */
export function GoogleCalendarSetup({
  summary,
  feed,
  initialSync,
}: {
  summary: CalendarConnectionSummary;
  feed: { connected: boolean; secret: boolean };
  initialSync: CalendarSyncView | null;
}) {
  const { view, syncing, syncNow } = useCalendarSyncView(initialSync);
  const connected = summary.connected || feed.connected;
  const needsReauthorization = summary.connected && view?.attention === 'reauthorize';
  const conflicts = view?.conflicts.length ?? 0;

  const reads = feed.connected && summary.connected
    ? 'se leen con tu dirección iCal y con tu cuenta de Google.'
    : feed.connected
      ? 'se leen con tu dirección iCal.'
      : summary.connected
        ? 'se leen con tu cuenta de Google.'
        : 'todavía no se leen.';
  const publishes = summary.autoPublish
    ? 'se publican y actualizan solas mientras el programa está abierto.'
    : summary.connected
      ? 'las publicas tú a mano; puedes activar la publicación automática más abajo.'
      : 'llegan solo cuando descargas tu agenda y la importas en Google.';

  return (
    <div className="space-y-6">
      <section className="rounded-card border border-line bg-surface p-5 shadow-card" data-calendar-status>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold text-ink">Cómo está ahora</h2>
            <ul className="mt-3 space-y-2 text-sm text-ink">
              <li className="flex items-start gap-2">
                <Check ok={connected} />
                <span>
                  <strong>Tus compromisos personales</strong> {reads}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Check ok={summary.autoPublish} />
                <span>
                  <strong>Tus sesiones en Google</strong> {publishes}
                </span>
              </li>
            </ul>
          </div>
          {connected ? (
            <Button type="button" variant="outline" size="sm" onClick={syncNow} disabled={syncing}>
              <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
              {syncing ? 'Sincronizando…' : 'Sincronizar ahora'}
            </Button>
          ) : null}
        </div>

        {connected ? (
          <div className="mt-4 border-t border-line pt-3 text-sm text-ink-soft">
            {!view ? (
              <p>Revisando tu calendario…</p>
            ) : (
              <>
                <p>
                  Última revisión: {format(parseISO(view.syncedAt), "d 'de' MMMM 'a las' HH:mm", { locale: es })}.
                  {!view.published
                    ? ''
                    : view.published.changed + view.published.removed === 0
                      ? ' Tus sesiones en Google ya estaban al día.'
                      : ` En Google se actualizaron ${view.published.changed} y se retiraron ${view.published.removed} horarios.`}
                </p>
                {needsReauthorization ? (
                  <p className="mt-2 rounded-lg border border-warning/40 bg-warning-soft px-3 py-2 text-warning">
                    Google pide que vuelvas a autorizar tu cuenta. Usa «Volver a autorizar» en el paso 2 de abajo.
                  </p>
                ) : view.attention === 'unreachable' ? (
                  <p className="mt-2 rounded-lg border border-line bg-bg px-3 py-2">
                    {view.message || 'No se pudo contactar con Google.'} Se reintenta sola.
                  </p>
                ) : conflicts > 0 ? (
                  <p className="mt-2 rounded-lg border border-warning/40 bg-warning-soft px-3 py-2 text-warning">
                    {conflicts === 1
                      ? 'Una sesión coincide con tu calendario personal.'
                      : `${conflicts} sesiones coinciden con tu calendario personal.`}{' '}
                    <Link href="/agenda" className="font-semibold underline">
                      Verlas en la Agenda
                    </Link>
                  </p>
                ) : (
                  <p className="mt-2 text-success">Sin cruces con tu calendario personal en los próximos 60 días.</p>
                )}
              </>
            )}
          </div>
        ) : (
          <p className="mt-4 border-t border-line pt-3 text-sm text-ink-soft">
            Aún no hay nada conectado. Empieza por la forma sencilla: son dos pasos independientes y puedes usar uno
            solo.
          </p>
        )}
      </section>

      <div>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="font-display text-xl font-bold text-ink">Forma sencilla</h2>
          <Badge tone="primary">Recomendada</Badge>
        </div>
        <p className="mb-4 text-sm text-ink-soft">
          Sin cuentas de desarrollador ni permisos especiales. Solo necesitas tu Google Calendar abierto en el
          navegador.
        </p>
        <CalendarFeedSteps feed={feed} />
      </div>

      <GoogleAccountWizard summary={summary} needsReauthorization={needsReauthorization} />

      <section className="rounded-card border border-line bg-surface p-5">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-ink">
          <ShieldCheck size={18} className="text-success" /> Qué se comparte con Google y qué no
        </h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-ink-soft">
          <li>
            A Google solo llegan horarios con el título «Sesión de consulta». Nunca nombres, correos, teléfonos, notas
            ni motivos de consulta.
          </li>
          <li>
            De tu calendario personal solo se lee cuándo hay algo. Los títulos no se leen ni se guardan, y esos
            horarios se olvidan al cerrar el programa.
          </li>
          <li>
            Si ya anotas tus sesiones en Google con su mismo horario exacto, no se cuentan como cruce: solo se avisa
            de lo que no es tu propia agenda.
          </li>
          <li>
            La dirección iCal y los permisos de Google se guardan cifrados en esta consulta. Puedes quitarlos cuando
            quieras.
          </li>
          <li>
            Sin internet todo sigue funcionando: la sincronización se retoma sola al volver la conexión. Nada de Google
            modifica tu agenda.
          </li>
        </ul>
      </section>
    </div>
  );
}
