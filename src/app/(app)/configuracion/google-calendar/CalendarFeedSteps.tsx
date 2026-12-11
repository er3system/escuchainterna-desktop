'use client';

import { useActionState, useEffect } from 'react';
import { Download } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import { requestCalendarSync } from '@/components/calendar-sync/calendarSyncView';
import { googleCalendarAction, type GoogleCalendarActionState } from './actions';
import { StepMark } from './StepMark';

const LINK = 'font-medium text-accent-strong underline';

function AddressForm({
  action,
  pending,
  label,
}: {
  action: (form: FormData) => void;
  pending: boolean;
  label: string;
}) {
  return (
    <form action={action} className="mt-3 space-y-2">
      <input type="hidden" name="intent" value="feed-connect" />
      <label htmlFor="calendar-feed-address" className="block text-sm font-semibold text-ink">
        Dirección secreta en formato iCal
      </label>
      <Input
        id="calendar-feed-address"
        name="feed_address"
        type="text"
        inputMode="url"
        required
        maxLength={700}
        autoComplete="off"
        spellCheck={false}
        placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
      />
      <Button disabled={pending}>{pending ? 'Comprobando…' : label}</Button>
    </form>
  );
}

/**
 * Forma sencilla, sin cuentas de desarrollador: (1) leer los horarios ocupados
 * del calendario personal con su dirección iCal y (2) descargar la agenda como
 * archivo para importarla en Google.
 */
export function CalendarFeedSteps({ feed }: { feed: { connected: boolean; secret: boolean } }) {
  const [state, action, pending] = useActionState(googleCalendarAction, {} as GoogleCalendarActionState);

  // Tras conectar o desconectar, que la Agenda y el estado se pongan al día.
  useEffect(() => {
    if (state.ok) requestCalendarSync(true);
  }, [state]);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-card border border-line bg-surface p-5 shadow-card">
        <div className="flex items-start gap-3">
          <StepMark done={feed.connected} number={1} />
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-lg font-bold text-ink">Ver tus compromisos personales en la Agenda</h3>
            <p className="mt-1 text-sm text-ink-soft">
              EscuchaInterna lee <strong>solo los horarios ocupados</strong> de tu Google Calendar y te avisa si una
              sesión se cruza con ellos. No lee los títulos ni los guarda.
            </p>

            {feed.connected ? (
              <>
                <p className="mt-3 rounded-lg border border-success/30 bg-success-soft px-3 py-2 text-sm text-success">
                  Leyendo tu calendario. Se revisa al abrir el programa, cada 10 minutos y cuando cambias tu agenda.
                </p>
                {feed.secret ? null : (
                  <p className="mt-2 text-xs text-warning">
                    Guardaste la dirección pública: solo funciona mientras ese calendario sea público. La secreta es
                    más segura.
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <form action={action}>
                    <Button name="intent" value="feed-disconnect" variant="outline" size="sm" disabled={pending}>
                      Dejar de leer mi calendario
                    </Button>
                  </form>
                </div>
                <details className="mt-3 rounded-lg border border-line bg-bg/40 px-3 py-2">
                  <summary className="cursor-pointer text-xs font-medium text-ink-soft">
                    Cambiar la dirección (si la restableciste en Google)
                  </summary>
                  <AddressForm action={action} pending={pending} label="Comprobar y guardar la nueva" />
                </details>
              </>
            ) : (
              <>
                <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-ink-soft">
                  <li>
                    Abre{' '}
                    <a
                      href="https://calendar.google.com/calendar/u/0/r/settings"
                      target="_blank"
                      rel="noreferrer"
                      className={LINK}
                    >
                      la configuración de Google Calendar ↗
                    </a>{' '}
                    en tu navegador.
                  </li>
                  <li>
                    En la columna izquierda, bajo «Configuración de mis calendarios», pulsa el calendario que lleva tu
                    nombre.
                  </li>
                  <li>
                    Baja hasta «Integrar el calendario» y copia la <strong>«Dirección secreta en formato iCal»</strong>.
                  </li>
                  <li>Pégala aquí. El programa la prueba antes de guardarla.</li>
                </ol>
                <AddressForm action={action} pending={pending} label="Comprobar y guardar" />
                <p className="mt-2 text-xs text-ink-soft">
                  Esa dirección es como una llave de solo lectura: no la compartas. Aquí se guarda cifrada y puedes
                  restablecerla en Google cuando quieras.
                </p>
              </>
            )}
            {state.error || state.ok ? (
              <p role="status" className={`mt-3 text-sm ${state.error ? 'text-danger' : 'text-success'}`}>
                {state.error ?? state.ok}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <section className="rounded-card border border-line bg-surface p-5 shadow-card">
        <div className="flex items-start gap-3">
          <StepMark done={false} number={2} />
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-lg font-bold text-ink">Llevar tus sesiones a Google Calendar</h3>
            <p className="mt-1 text-sm text-ink-soft">
              Descarga tu agenda y súbela a Google. Cada sesión aparece como «Sesión de consulta», sin nombres ni datos
              de pacientes.
            </p>
            <a
              href="/api/calendario/exportar"
              download="escuchainterna-agenda.ics"
              className="ei-button mt-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dark"
            >
              <Download size={15} /> Descargar mi agenda (.ics)
            </a>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-ink-soft">
              <li>
                Abre{' '}
                <a
                  href="https://calendar.google.com/calendar/u/0/r/settings/export"
                  target="_blank"
                  rel="noreferrer"
                  className={LINK}
                >
                  «Importar y exportar» en Google Calendar ↗
                </a>
                .
              </li>
              <li>Elige el archivo «escuchainterna-agenda.ics» que acabas de descargar.</li>
              <li>Selecciona en qué calendario verlo y pulsa «Importar».</li>
            </ol>
            <p className="mt-2 text-xs text-ink-soft">
              Es una copia de este momento (la última semana y los próximos 110 días). Cuando cambie tu agenda,
              descárgala e impórtala otra vez: Google suele reconocer las sesiones que ya tenía y no duplicarlas. Las
              que canceles aquí hay que borrarlas en Google a mano; si prefieres que todo se actualice solo, usa la
              sincronización automática de abajo.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
