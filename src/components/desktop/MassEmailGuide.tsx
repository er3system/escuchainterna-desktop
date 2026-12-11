import Link from 'next/link';
import { Download, HelpCircle, Mail, ShieldCheck, Sparkles } from 'lucide-react';

/** Servicios que envían boletines desde su propia página (no se conectan al programa). */
const OUTSIDE_SERVICES = [
  { name: 'Brevo', url: 'https://www.brevo.com/es/' },
  { name: 'Mailchimp', url: 'https://mailchimp.com/es/' },
  { name: 'MailerLite', url: 'https://www.mailerlite.com/es/' },
];

const WORDS = [
  { term: 'Servicio de envío de correo', meaning: 'Una empresa que entrega muchos correos por ti y te dice cuáles llegaron. Tu correo de siempre no está hecho para eso.' },
  { term: 'Dominio', meaning: 'La dirección de tu página, lo que va después de la @ en un correo profesional (por ejemplo, tuconsulta.com). Se compra por año.' },
  { term: 'Clave (API key)', meaning: 'Una contraseña larga que te da el servicio para que el programa pueda enviar en tu nombre. Se copia y se pega una sola vez.' },
  { term: 'Spam', meaning: 'La carpeta de «correo no deseado». Allí caen los mensajes masivos enviados desde un correo personal.' },
  { term: 'CSV', meaning: 'Un archivo de lista que se abre con Excel. Es el formato en que estos servicios reciben tus contactos.' },
];

/**
 * Notita del programa de PC sobre el correo a varios pacientes (docs/desktop-simple.md):
 * qué es, para qué sirve, qué hace falta y qué servicios lo resuelven, en palabras llanas.
 * Sin correo conectado es toda la pantalla; con correo va plegada encima del redactor.
 */
export function MassEmailGuide({
  connected,
  contactsHref,
  contacts,
}: {
  connected: boolean;
  /** Descarga con SOLO nombre y correo de los pacientes activos. */
  contactsHref: string;
  contacts: number;
}) {
  const body = (
    <div className="space-y-5">
      <p className="text-sm leading-relaxed text-ink">
        Escribes un mensaje <strong>una sola vez</strong> y cada paciente lo recibe en su correo, por separado y con su
        nombre. Nadie ve las direcciones de los demás.
      </p>

      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-line bg-bg p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink"><Sparkles size={15} aria-hidden="true" /> Para qué sirve</p>
          <p className="mt-1.5 text-sm text-ink-soft">Avisar de tus vacaciones, de un cambio de horario o de consultorio, felicitar las fiestas o retomar el contacto con quienes dejaron de venir.</p>
        </div>
        <div className="rounded-xl border border-line bg-bg p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink"><Mail size={15} aria-hidden="true" /> Qué necesitas</p>
          <p className="mt-1.5 text-sm text-ink-soft">Un servicio de envío de correo. Tu correo de siempre (Gmail, Outlook) no sirve para esto: si mandas muchos mensajes iguales, los bloquea o llegan como spam.</p>
        </div>
        <div className="rounded-xl border border-line bg-bg p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink"><ShieldCheck size={15} aria-hidden="true" /> Con cuidado</p>
          <p className="mt-1.5 text-sm text-ink-soft">Escribe solo a quienes aceptaron recibir tus mensajes y nunca pongas datos clínicos en un correo.</p>
        </div>
      </div>

      <div>
        <h3 className="font-display text-base font-bold text-ink">Dos caminos</h3>
        <div className="mt-2 grid gap-3 lg:grid-cols-2">
          <section className="rounded-xl border border-line bg-surface p-4">
            <h4 className="text-sm font-semibold text-ink">1 · Desde este programa, con Resend</h4>
            <p className="mt-1.5 text-sm text-ink-soft">
              Es el servicio con el que se conecta EscuchaInterna. Te pide un <strong>dominio propio</strong> y suele tener
              un plan gratuito para empezar (confirma las condiciones en su página).
            </p>
            <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-ink-soft">
              <li>Crea tu cuenta en <a href="https://resend.com" target="_blank" rel="noreferrer" className="font-medium text-accent-strong underline">resend.com ↗</a>.</li>
              <li>Añade tu dominio y verifícalo: Resend te muestra qué copiar en la página donde lo compraste.</li>
              <li>Crea una clave y pégala en Ajustes › Conexiones › Correo.</li>
            </ol>
            <p className="mt-3 text-sm">
              {connected ? (
                <span className="font-semibold text-success">Tu correo ya está conectado: escribe tu mensaje aquí abajo.</span>
              ) : (
                <Link href="/configuracion/integraciones" className="font-semibold text-accent-strong underline">Conectar mi correo en Conexiones →</Link>
              )}
            </p>
          </section>

          <section className="rounded-xl border border-line bg-surface p-4">
            <h4 className="text-sm font-semibold text-ink">2 · Por fuera, sin dominio propio</h4>
            <p className="mt-1.5 text-sm text-ink-soft">
              Servicios como{' '}
              {OUTSIDE_SERVICES.map((service, index) => (
                <span key={service.name}>
                  {index > 0 ? (index === OUTSIDE_SERVICES.length - 1 ? ' o ' : ', ') : null}
                  <a href={service.url} target="_blank" rel="noreferrer" className="font-medium text-accent-strong underline">{service.name} ↗</a>
                </span>
              ))}{' '}
              envían boletines desde su propia página y te guían paso a paso. Descarga tu lista de contactos y súbela allí.
            </p>
            {contacts > 0 ? (
              <a
                href={contactsHref}
                download="contactos-pacientes.csv"
                className="mt-3 inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-ink transition hover:bg-bg"
              >
                <Download size={15} aria-hidden="true" /> Descargar nombres y correos ({contacts})
              </a>
            ) : (
              <p className="mt-3 text-sm text-ink-soft">Todavía no hay pacientes activos con correo.</p>
            )}
            <p className="mt-3 text-xs leading-relaxed text-ink-soft">
              Ese archivo trae <strong>solo nombre y correo</strong>. No subas a esos servicios la lista completa de Pacientes:
              incluye motivo de consulta y notas.
            </p>
          </section>
        </div>
      </div>

      <details className="rounded-xl border border-line bg-bg p-4">
        <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink"><HelpCircle size={15} aria-hidden="true" /> ¿Qué significan estas palabras?</summary>
        <dl className="mt-3 space-y-2 text-sm">
          {WORDS.map((word) => (
            <div key={word.term}>
              <dt className="font-semibold text-ink">{word.term}</dt>
              <dd className="text-ink-soft">{word.meaning}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );

  if (!connected) {
    return (
      <section aria-labelledby="correo-varios" className="rounded-card border border-line bg-surface p-5 shadow-card">
        <h2 id="correo-varios" className="font-display text-xl font-bold text-ink">Qué es y cómo empezar</h2>
        <p className="mb-4 mt-1 text-sm text-ink-soft">Es opcional. Tu consulta funciona igual sin esto.</p>
        {body}
      </section>
    );
  }
  return (
    <details className="rounded-card border border-line bg-surface p-5 shadow-card">
      <summary className="cursor-pointer text-sm font-semibold text-ink">¿Qué es esto y cómo funciona?</summary>
      <div className="mt-4">{body}</div>
    </details>
  );
}
