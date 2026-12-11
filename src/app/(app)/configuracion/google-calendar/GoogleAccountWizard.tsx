'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { ExternalLink } from 'lucide-react';
import { Badge, Button, Input } from '@/components/ui';
import { requestCalendarSync } from '@/components/calendar-sync/calendarSyncView';
import type { CalendarConnectionSummary } from '@/contexts/practitioner/application/google-calendar/GoogleCalendarConsultation';
import { googleCalendarAction, type GoogleCalendarActionState } from './actions';
import { StepMark } from './StepMark';

const LINK = 'font-medium text-accent-strong underline';

function dateInput(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isoStartOfDay(value: string, plusDays = 0): string {
  if (!value) return '';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  date.setDate(date.getDate() + plusDays);
  return date.toISOString();
}

/**
 * Sincronización automática con la cuenta de Google, en tres pasos con marca
 * de hecho: importar el cliente, autorizar la cuenta y activar la publicación
 * automática. Volver a autorizar es un solo clic (reutiliza el cliente guardado).
 */
export function GoogleAccountWizard({
  summary,
  needsReauthorization,
}: {
  summary: CalendarConnectionSummary;
  needsReauthorization: boolean;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(googleCalendarAction, {} as GoogleCalendarActionState);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [imported, setImported] = useState(false);
  const [importError, setImportError] = useState('');
  const [changeClient, setChangeClient] = useState(false);
  const [pendingUrl, setPendingUrl] = useState('');
  const [dates, setDates] = useState({ from: '', to: '' });
  const form = useRef<HTMLFormElement>(null);
  const opened = useRef('');

  useEffect(() => {
    const today = new Date();
    const end = new Date(today);
    end.setDate(end.getDate() + 30);
    setDates({ from: dateInput(today), to: dateInput(end) });
  }, []);

  // Google devolvió la dirección de autorización: abrirla y esperar el regreso.
  useEffect(() => {
    if (!state.url) return;
    setPendingUrl(state.url);
    setClientId('');
    setClientSecret('');
    setImported(false);
    form.current?.reset();
    if (opened.current !== state.url) {
      opened.current = state.url;
      window.open(state.url, '_blank', 'noopener,noreferrer');
    }
  }, [state.url]);

  // Mientras se espera, la pantalla se refresca sola (la solicitud vence en cinco minutos).
  useEffect(() => {
    if (!pendingUrl) return;
    const timer = setInterval(() => router.refresh(), 5000);
    const stop = setTimeout(() => setPendingUrl(''), 300_000);
    return () => {
      clearInterval(timer);
      clearTimeout(stop);
    };
  }, [pendingUrl, router]);

  // La autorización terminó (cuenta nueva o renovada): dejar de esperar y sincronizar.
  const authorization = `${summary.connected}|${summary.account}|${summary.authorizedAt ?? ''}`;
  const seenAuthorization = useRef(authorization);
  useEffect(() => {
    if (seenAuthorization.current === authorization) return;
    seenAuthorization.current = authorization;
    setPendingUrl('');
    setChangeClient(false);
    requestCalendarSync(true);
  }, [authorization]);

  // Cualquier cambio confirmado se refleja enseguida en la Agenda y en el estado.
  useEffect(() => {
    if (state.ok) requestCalendarSync(true);
  }, [state]);

  async function importClient(file?: File): Promise<void> {
    setImportError('');
    setImported(false);
    if (!file) return;
    try {
      if (file.size > 16_384) throw new Error();
      const json = JSON.parse(await file.text());
      const installed = json?.installed;
      if (
        !installed ||
        typeof installed.client_id !== 'string' ||
        (installed.client_secret !== undefined && typeof installed.client_secret !== 'string')
      ) {
        throw new Error();
      }
      setClientId(installed.client_id);
      setClientSecret(installed.client_secret ?? '');
      setImported(true);
    } catch {
      setImportError(
        'Ese archivo no sirve. Elige el JSON de un cliente OAuth de tipo «Aplicación de escritorio» descargado desde Google Cloud.',
      );
    }
  }

  const waiting = Boolean(pendingUrl);
  const showClientForm = !summary.connected || changeClient;
  const lastPublished = summary.lastPublishedAt
    ? format(parseISO(summary.lastPublishedAt), "d 'de' MMMM 'a las' HH:mm", { locale: es })
    : null;

  return (
    <section className="rounded-card border border-line bg-surface p-5 shadow-card">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-xl font-bold text-ink">Sincronización automática con tu cuenta de Google</h2>
        <Badge tone={summary.autoPublish ? 'success' : 'neutral'}>{summary.autoPublish ? 'Activada' : 'Opcional'}</Badge>
      </div>
      <p className="mt-2 text-sm text-ink-soft">
        Tus sesiones se publican y se actualizan solas mientras el programa está abierto, en un calendario aparte
        llamado «EscuchaInterna». Google exige preparar una vez un «cliente» propio (unos 10 minutos); después no
        vuelves a tocarlo.
      </p>

      <ol className="mt-5 space-y-5">
        {/* Paso 1 */}
        <li className="flex items-start gap-3">
          <StepMark done={summary.connected || waiting} number={1} />
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold text-ink">Importa tu cliente de Google</h3>
            {summary.connected && !changeClient ? (
              <p className="mt-1 text-sm text-ink-soft">
                Cliente guardado cifrado en esta consulta.{' '}
                <button type="button" onClick={() => setChangeClient(true)} className={LINK}>
                  Usar otro cliente
                </button>
              </p>
            ) : null}
            {showClientForm ? (
              <>
                <details className="mt-2 rounded-lg border border-line bg-bg/40 px-3 py-2">
                  <summary className="cursor-pointer text-sm font-medium text-ink">
                    Cómo conseguir el archivo (solo la primera vez)
                  </summary>
                  <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-ink-soft">
                    <li>
                      Abre{' '}
                      <a
                        href="https://console.cloud.google.com/apis/credentials"
                        target="_blank"
                        rel="noreferrer"
                        className={LINK}
                      >
                        Google Cloud ↗
                      </a>{' '}
                      con tu cuenta y crea o elige un proyecto.
                    </li>
                    <li>En «APIs y servicios → Biblioteca» habilita «Google Calendar API».</li>
                    <li>
                      En «Google Auth Platform» escribe un nombre y tu correo de soporte. Si la audiencia queda «en
                      pruebas», añade tu propio correo como usuario de prueba.
                    </li>
                    <li>
                      En «Clientes» crea un cliente OAuth de tipo <strong>Aplicación de escritorio</strong> y descarga su
                      JSON. Un cliente de «aplicación web» no sirve.
                    </li>
                  </ol>
                  <p className="mt-2 text-xs text-ink-soft">
                    Con la audiencia «en pruebas», Google puede pedir renovar el permiso cada siete días: aquí es un
                    solo clic en «Volver a autorizar».{' '}
                    <a
                      href="https://developers.google.com/identity/protocols/oauth2/native-app"
                      target="_blank"
                      rel="noreferrer"
                      className={LINK}
                    >
                      Guía oficial ↗
                    </a>
                  </p>
                </details>
                <form ref={form} action={action} className="mt-3 space-y-3">
                  <input type="hidden" name="intent" value="connect" />
                  <div>
                    <label htmlFor="calendar-json" className="block text-sm font-semibold text-ink">
                      Archivo del cliente (JSON)
                    </label>
                    <input
                      id="calendar-json"
                      type="file"
                      accept=".json,application/json"
                      onChange={(event) => void importClient(event.target.files?.[0])}
                      className="mt-1 block w-full text-sm text-ink-soft file:mr-3 file:rounded-lg file:border-0 file:bg-primary-light file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary"
                    />
                    {imported ? (
                      <p className="mt-1 text-xs text-success">Archivo leído correctamente.</p>
                    ) : null}
                    {importError ? (
                      <p role="alert" className="mt-1 text-sm text-danger">
                        {importError}
                      </p>
                    ) : null}
                  </div>
                  <details className="rounded-lg border border-line bg-bg/40 px-3 py-2">
                    <summary className="cursor-pointer text-xs font-medium text-ink-soft">
                      Escribir los datos a mano
                    </summary>
                    <label htmlFor="calendar-client" className="mt-2 block text-sm font-medium text-ink">
                      ID de cliente OAuth de escritorio
                    </label>
                    <Input
                      id="calendar-client"
                      name="client_id"
                      value={clientId}
                      onChange={(event) => setClientId(event.target.value)}
                      maxLength={280}
                      autoComplete="off"
                      placeholder="…apps.googleusercontent.com"
                    />
                    <label htmlFor="calendar-secret" className="mt-2 block text-sm font-medium text-ink">
                      Secreto del cliente, si figura en el JSON
                    </label>
                    <Input
                      id="calendar-secret"
                      name="client_secret"
                      type="password"
                      value={clientSecret}
                      onChange={(event) => setClientSecret(event.target.value)}
                      maxLength={512}
                      autoComplete="off"
                    />
                  </details>
                  <label className="flex items-start gap-2 text-sm text-ink-soft">
                    <input type="checkbox" name="authorized" required className="mt-1" />
                    <span>
                      Autorizo conectar mi cuenta, crear el calendario «EscuchaInterna» y consultar mis horarios
                      ocupados. Las credenciales se guardan cifradas en esta consulta y en sus respaldos.
                    </span>
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <Button disabled={pending || !clientId.trim()}>
                      {pending ? 'Preparando…' : 'Continuar con Google'}
                    </Button>
                    {changeClient ? (
                      <Button type="button" variant="ghost" onClick={() => setChangeClient(false)}>
                        Cancelar
                      </Button>
                    ) : null}
                    {!clientId.trim() ? (
                      <span className="text-xs text-ink-soft">Elige primero el archivo.</span>
                    ) : null}
                  </div>
                </form>
              </>
            ) : null}
          </div>
        </li>

        {/* Paso 2 */}
        <li className="flex items-start gap-3">
          <StepMark done={summary.connected && !needsReauthorization} number={2} />
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold text-ink">Autoriza tu cuenta</h3>
            {summary.connected ? (
              <p className="mt-1 text-sm text-ink-soft">
                Cuenta autorizada: <strong className="text-ink">{summary.account}</strong>
              </p>
            ) : !waiting ? (
              <p className="mt-1 text-sm text-ink-soft">Se abrirá Google en tu navegador para que elijas tu cuenta.</p>
            ) : null}
            {needsReauthorization && !waiting ? (
              <p className="mt-2 rounded-lg border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-warning">
                Google pide que vuelvas a autorizar tu cuenta. Es un solo paso; no hay que importar nada otra vez.
              </p>
            ) : null}
            {waiting ? (
              <div className="mt-2 rounded-lg border border-primary/30 bg-primary-light p-3">
                <p className="text-sm text-ink">
                  Se abrió Google en tu navegador. Elige tu cuenta, acepta los permisos y vuelve: esta pantalla se
                  actualiza sola.
                </p>
                <a
                  href={pendingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-strong underline"
                >
                  <ExternalLink size={14} /> ¿No se abrió? Abrir Google
                </a>
                <p className="mt-2 text-xs text-ink-soft">
                  La solicitud vence en cinco minutos. Si Google la rechaza, revisa que el cliente sea de tipo
                  «Aplicación de escritorio», que tu correo esté como usuario de prueba y que Calendar API esté
                  habilitada.
                </p>
              </div>
            ) : null}
            {summary.connected ? (
              <form action={action} className="mt-2">
                <Button
                  name="intent"
                  value="reconnect"
                  variant={needsReauthorization ? 'primary' : 'outline'}
                  size="sm"
                  disabled={pending}
                >
                  Volver a autorizar
                </Button>
              </form>
            ) : null}
          </div>
        </li>

        {/* Paso 3 */}
        <li className="flex items-start gap-3">
          <StepMark done={summary.autoPublish} number={3} />
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold text-ink">Activa la publicación automática</h3>
            {!summary.connected ? (
              <p className="mt-1 text-sm text-ink-soft">Disponible cuando autorices tu cuenta.</p>
            ) : summary.autoPublish ? (
              <>
                <p className="mt-1 text-sm text-ink-soft">
                  Activada: al crear, mover o cancelar una sesión, Google se actualiza solo mientras el programa está
                  abierto.
                  {lastPublished ? ` Última publicación: ${lastPublished}.` : ''}
                </p>
                <form action={action} className="mt-2">
                  <Button name="intent" value="auto-off" variant="outline" size="sm" disabled={pending}>
                    Desactivar
                  </Button>
                </form>
              </>
            ) : (
              <form action={action} className="mt-2 space-y-3">
                <label className="flex items-start gap-2 text-sm text-ink-soft">
                  <input type="checkbox" name="authorized" required className="mt-1" />
                  <span>
                    Autorizo que, mientras el programa esté abierto, mis horarios se publiquen y actualicen solos en el
                    calendario «EscuchaInterna» de mi cuenta de Google, siempre como «Sesión de consulta» y sin datos
                    de pacientes.
                  </span>
                </label>
                <Button name="intent" value="auto-on" disabled={pending}>
                  {pending ? 'Activando…' : 'Activar'}
                </Button>
              </form>
            )}
          </div>
        </li>
      </ol>

      {state.error || state.ok ? (
        <p role="status" className={`mt-4 text-sm ${state.error ? 'text-danger' : 'text-success'}`}>
          {state.error ?? state.ok}
        </p>
      ) : null}
      {state.conflicts?.length ? (
        <ul className="mt-2 space-y-1 text-sm text-ink-soft">
          {state.conflicts.map((time, index) => (
            <li key={`${time.start}-${index}`} className="capitalize">
              {format(parseISO(time.start), 'EEE d MMM · HH:mm', { locale: es })}–{format(parseISO(time.end), 'HH:mm')}
            </li>
          ))}
        </ul>
      ) : null}

      {summary.connected ? (
        <details className="mt-5 border-t border-line pt-4">
          <summary className="cursor-pointer text-sm font-medium text-ink">Opciones avanzadas</summary>
          <p className="mt-2 text-sm text-ink-soft">
            Publicar o revisar a mano un intervalo concreto (hasta 120 días). No hace falta si la publicación
            automática está activada.
          </p>
          <form action={action} className="mt-3 space-y-3">
            <div className="flex flex-wrap gap-3">
              <label className="text-sm text-ink">
                Desde
                <Input
                  type="date"
                  value={dates.from}
                  required
                  onChange={(event) => setDates({ ...dates, from: event.target.value })}
                />
              </label>
              <label className="text-sm text-ink">
                Hasta
                <Input
                  type="date"
                  value={dates.to}
                  required
                  onChange={(event) => setDates({ ...dates, to: event.target.value })}
                />
              </label>
            </div>
            <input type="hidden" name="start" value={isoStartOfDay(dates.from)} />
            <input type="hidden" name="end" value={isoStartOfDay(dates.to, 1)} />
            <label className="flex items-start gap-2 text-sm text-ink-soft">
              <input type="checkbox" name="authorized" required className="mt-1" />
              <span>
                Autorizo consultar mis horarios ocupados o publicar estos horarios en Google. Publicar actualiza y
                retira los horarios de la app en este intervalo para reflejar mi agenda actual.
              </span>
            </label>
            <div className="flex flex-wrap gap-3">
              <Button name="intent" value="availability" variant="soft" disabled={pending}>
                Revisar coincidencias
              </Button>
              <Button name="intent" value="publish" variant="outline" disabled={pending}>
                {pending ? 'Procesando…' : 'Publicar horarios'}
              </Button>
            </div>
          </form>
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <form action={action}>
              <Button name="intent" value="disconnect" variant="ghost" disabled={pending}>
                Desconectar de esta consulta
              </Button>
            </form>
            <a href="https://calendar.google.com" target="_blank" rel="noreferrer" className={`text-sm ${LINK}`}>
              Abrir Google Calendar ↗
            </a>
          </div>
          <p className="mt-2 text-xs text-ink-soft">
            Desconectar borra los permisos guardados aquí; el calendario «EscuchaInterna» y sus eventos siguen en
            Google. Para revocar el permiso del lado de Google, revisa{' '}
            <a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer" className={LINK}>
              las conexiones de tu cuenta ↗
            </a>
            .
          </p>
        </details>
      ) : null}
    </section>
  );
}
