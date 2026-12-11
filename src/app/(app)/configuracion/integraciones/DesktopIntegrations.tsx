import Link from 'next/link';
import { Badge, PageHeader } from '@/components/ui';
import { SqlitePersonalProviderRepository } from '@/contexts/practitioner/infrastructure/persistence/SqlitePersonalProviderRepository';
import { PersonalProviderForm } from './PersonalProviderForm';
import { CalendarOwnerMessage } from '@/contexts/practitioner/application/google-calendar/GoogleCalendarMessages';
import { createGoogleCalendarConsultation } from '@/contexts/practitioner/infrastructure/google-calendar/createGoogleCalendarConsultation';
import { createConnectCalendarFeed } from '@/contexts/practitioner/infrastructure/calendar-feed/createCalendarSync';

const AI_SERVICES = [
  { provider: 'openai' as const, title: 'Chat · OpenAI', description: 'Activa respuestas generadas por IA en el chat de tu consulta, con el acceso limitado a tus pacientes.', url: 'https://platform.openai.com/api-keys', guide: 'https://developers.openai.com/api/docs/models', steps: 'Activa la facturación de la API, crea una clave e introduce un ID de modelo compatible con Responses. Una suscripción de ChatGPT no sustituye el saldo de API.' },
  { provider: 'anthropic' as const, title: 'Chat y herramientas clínicas · Anthropic', description: 'Activa Claude en el chat, preguntas sobre notas y generación de informes.', url: 'https://console.anthropic.com/settings/keys', guide: 'https://docs.anthropic.com/en/docs/about-claude/models/overview', steps: 'Crea una clave de API, habilita saldo e introduce el ID de un modelo de Claude compatible con Messages.' },
];
const EMAIL_SERVICE = { provider: 'resend' as const, title: 'Correo · Resend', description: 'Envía recordatorios, recibos y correos a tus pacientes desde tu propio remitente.', url: 'https://resend.com/api-keys', guide: 'https://resend.com/docs/dashboard/domains/introduction', steps: 'Crea una cuenta, verifica tu dominio y genera una clave con permiso de envío. Sin clave, el programa no envía correos.' };
type Service = typeof AI_SERVICES[number] | typeof EMAIL_SERVICE;

/**
 * «Conexiones» del programa de PC (docs/desktop-simple.md): el único lugar donde se activa
 * algo que necesita internet. Todo viene apagado y cada servicio usa la clave de la persona.
 */
export async function DesktopIntegrations({ ownerUserId }: { ownerUserId: string }) {
  const repository = new SqlitePersonalProviderRepository();
  const calendarOwner = new CalendarOwnerMessage(ownerUserId);
  const [openai, anthropic, email, calendar, calendarFeed] = await Promise.all([
    repository.find(ownerUserId, 'openai'),
    repository.find(ownerUserId, 'anthropic'),
    repository.find(ownerUserId, 'resend'),
    createGoogleCalendarConsultation().summary(calendarOwner),
    createConnectCalendarFeed().status(calendarOwner.owner),
  ]);
  const aiConfigs = [openai, anthropic];
  const calendarConnected = calendar.connected || calendarFeed.connected;
  const card = (service: Service, config: typeof openai) => <section key={service.provider} className="rounded-card border border-line bg-surface p-5 shadow-card">
    <Badge tone={config ? 'success' : 'neutral'}>{config ? 'Configurada · sin verificar' : 'Introduce tu propia clave'}</Badge>
    <h3 className="mt-3 font-display text-xl font-bold">{service.title}</h3><p className="mt-2 text-sm text-ink-soft">{service.description}</p><p className="mt-3 text-xs leading-relaxed text-ink-soft">{service.steps}</p>
    <div className="mt-3 flex gap-4 text-xs font-medium text-accent-strong"><a href={service.url} target="_blank" rel="noreferrer">Obtener clave ↗</a><a href={service.guide} target="_blank" rel="noreferrer">Guía del proveedor ↗</a></div>
    <PersonalProviderForm provider={service.provider} configured={Boolean(config)} model={config?.model ?? ''} sender={config?.sender ?? ''} />
  </section>;

  return <div><PageHeader title="Conexiones" subtitle="Tu consulta funciona sin internet. Aquí activas, solo si quieres, lo que necesita conexión." />
    <div className="mb-8 rounded-card border border-line bg-primary-light p-5 text-sm">Agenda, pacientes, expedientes, archivos y cobros funcionan sin claves. Cada conexión es opcional, usa tu propia cuenta y se paga directamente a su proveedor.</div>

    <h2 className="font-display text-lg font-bold">Inteligencia artificial</h2>
    <p className="mb-3 mt-1 text-sm text-ink-soft">Con tu propia clave aparece «Asistente» en el menú. Sin clave, nada de tu consulta sale de esta PC.{openai || anthropic ? <> <Link href="/asistente" className="font-semibold text-accent-strong underline">Abrir el asistente →</Link></> : null}</p>
    <div className="mb-8 grid gap-5 xl:grid-cols-2">{AI_SERVICES.map((service, index) => card(service, aiConfigs[index]))}</div>

    <h2 className="font-display text-lg font-bold">Correo</h2>
    <p className="mb-3 mt-1 text-sm text-ink-soft">Para que los recordatorios y recibos lleguen de verdad al correo de tus pacientes. El programa los envía mientras está abierto.{email ? null : <> ¿Quieres escribirles a varios a la vez? <Link href="/marketing" className="font-semibold text-accent-strong underline">Mira qué es y qué servicios sirven →</Link></>}</p>
    <div className="mb-8 grid gap-5 xl:grid-cols-2">{card(EMAIL_SERVICE, email)}
      {email ? <section className="rounded-card border border-line bg-surface p-5 shadow-card"><h3 className="font-display text-xl font-bold">Con el correo conectado</h3><ul className="mt-3 space-y-2 text-sm">
        <li><Link href="/configuracion/recordatorios" className="font-semibold text-accent-strong underline">Recordatorios</Link> <span className="text-ink-soft">· cuándo se avisa de una sesión o de un pago.</span></li>
        <li><Link href="/marketing" className="font-semibold text-accent-strong underline">Correo a varios pacientes</Link> <span className="text-ink-soft">· un mismo aviso para quienes elijas, y felicitaciones de cumpleaños.</span></li>
        <li><Link href="/mensajes" className="font-semibold text-accent-strong underline">Mensajes enviados</Link> <span className="text-ink-soft">· el registro de lo que salió y lo que falló.</span></li>      </ul></section> : null}
    </div>

    <h2 className="font-display text-lg font-bold">Calendario</h2>
    <section className="mb-8 mt-3 rounded-card border border-line bg-surface p-5 shadow-card"><Badge tone={calendarConnected ? 'success' : 'neutral'}>{calendar.connected ? 'Cuenta autorizada' : calendarConnected ? 'Conectado' : 'Sin conectar'}</Badge><h3 className="mt-3 font-display text-xl font-bold">Agenda · Google Calendar</h3><p className="mt-2 text-sm text-ink-soft">Mira tus compromisos personales junto a tus sesiones y publica tus horarios sin datos de pacientes.</p><Link href="/configuracion/google-calendar" className="mt-4 inline-block font-semibold text-accent-strong underline">{calendar.connected ? 'Abrir sincronización de Calendar' : 'Conectar Google Calendar'} →</Link></section>

    <section className="rounded-card border border-line bg-surface p-5 text-sm text-ink-soft"><h2 className="font-semibold text-ink">Lo que el programa de PC no hace</h2>
      <p className="mt-3">No hay reservas por internet, enlaces para que el paciente gestione su cita, videollamadas, WhatsApp ni cobros en línea: necesitan una página pública que una PC no puede ofrecer. Agenda las citas tú y registra los pagos en Cobros.</p>
      <p className="mt-3">La copia de tu consulta en Drive está en <Link href="/configuracion/sincronizacion" className="text-accent-strong underline">Respaldo y sincronización</Link>; no necesita clave.</p>
    </section>
  </div>;
}
