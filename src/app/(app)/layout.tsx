import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AssistantLauncher } from '@/components/AssistantLauncher';
import { EmailVerificationBanner } from '@/components/EmailVerificationBanner';
import { ImpersonationBanner } from '@/components/ImpersonationBanner';
import { Sidebar } from '@/components/Sidebar';
import { ToastProvider } from '@/components/Toast';
import { createIdentityUseCases } from '@/contexts/identity/infrastructure/createIdentityUseCases';
import { createNotificationUseCases } from '@/contexts/notifications/infrastructure/createNotificationUseCases';
import { getSessionUserId } from '@/shared/infrastructure/auth/session';
import { getDatabaseAdapter } from '@/shared/infrastructure/persistence/SqliteAdapter';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { DesktopStatusBanner } from '@/components/DesktopStatusBanner';
import { WorkspaceTransition } from '@/components/appearance/WorkspaceTransition';
import { ConsentInboxAutoReceiver } from '@/components/consent-reception/ConsentInboxAutoReceiver';
import { AutomaticReminders } from '@/components/reminders/AutomaticReminders';
import { CalendarAutoSync } from '@/components/calendar-sync/CalendarAutoSync';
import { SqlitePersonalProviderRepository } from '@/contexts/practitioner/infrastructure/persistence/SqlitePersonalProviderRepository';
import { aiCloudEnabled } from '@/shared/infrastructure/ai-billing/aiCloudGate';
import { navigationTexts } from '@/components/navigationTexts';
import { requestLanguage } from '@/shared/infrastructure/i18n/requestLanguage';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const desktopEdition = isDesktopEdition();
  const userId = await getSessionUserId();
  if (!userId) redirect('/login');

  const context = await createIdentityUseCases().getSessionContext.get(userId);
  if (!context || context.status === 'suspendido') redirect('/login');

  // Gate del trial: vencido y sin suscripción activa → paywall.
  if (!desktopEdition && context.subscription?.expired) redirect('/suscripcion');

  const trialDaysLeft =
    !desktopEdition && context.subscription && context.subscription.status === 'trial'
      ? context.subscription.daysLeftInTrial
      : null;

  // Campana (v3 §12): contador inicial; el feed se carga al abrirla.
  const unreadCount = await createNotificationUseCases().countUnread.count(userId);
  // Programa de PC: la campana solo ocupa sitio cuando hay algo sin leer.
  const unreadNotifications = desktopEdition && unreadCount === 0 ? null : unreadCount;
  // Programa de PC: el asistente aparece en el menú cuando hay una clave personal de IA
  // (misma condición con la que createAssistantEngine decide usarla).
  const aiConnected = desktopEdition && !context.isAssistant && context.role !== 'professor' && (await aiCloudEnabled())
    ? (await new SqlitePersonalProviderRepository().activeAi(userId)) !== null
    : false;

  // Verificación de correo (doble opt-in, NO bloqueante): si la cuenta aún no
  // confirma su correo se muestra un banner. Consulta ligera directa (no es clínico).
  const verifiedRow = (await getDatabaseAdapter().queryRow(
    'SELECT email_verified_at FROM users WHERE id = ?',
    [userId],
  )) as { email_verified_at: string | null } | null;
  const emailUnverified = !!verifiedRow && verifiedRow.email_verified_at === null;

  // El proveedor global resuelve la iluminación. Se conserva este prop de
  // compatibilidad para los layouts que comparten el Sidebar.
  const dark = (await cookies()).get('ei-theme')?.value === 'dark';

  const language = await requestLanguage();

  return (
    <div id="app-shell">
    <a href="#workspace-content" className="ei-skip-link">{navigationTexts[language].skipToContent}</a>
    <ToastProvider>
    <div className="min-h-screen bg-bg">
      <Sidebar
        role={context.isReception ? 'reception' : context.role}
        paymentsDisabled={context.permissions.paymentsDisabled || !context.permissions.canCharge}
        isSupervisor={context.isSupervisor}
        organization={
          context.organization
            ? {
                id: context.organization.id,
                name: context.organization.name,
                hasLogo: Boolean(context.organization.logoPath),
              }
            : null
        }
        trialDaysLeft={trialDaysLeft}
        unreadNotifications={unreadNotifications}
        initialDark={dark}
        desktopEdition={desktopEdition}
        aiConnected={aiConnected}
      />
      <main id="workspace-content" tabIndex={-1} className="ei-workspace min-h-screen px-4 pb-6 pt-[4.5rem] md:ml-60 md:px-8 md:pt-6">
        <ImpersonationBanner />
        {desktopEdition && !context.isAssistant && context.role !== 'professor' ? <ConsentInboxAutoReceiver /> : null}
        {/* Google Calendar: se mantiene al día sola mientras el programa está abierto. */}
        {desktopEdition && !context.isAssistant && context.role !== 'professor' ? <CalendarAutoSync /> : null}
        {desktopEdition && !context.isAssistant && context.role !== 'professor' ? <AutomaticReminders /> : null}
        {desktopEdition ? <DesktopStatusBanner homeHref={context.isReception ? '/recepcion' : context.isAssistant ? '/agenda' : context.role === 'professor' ? '/supervision' : '/inicio'} /> : emailUnverified ? <EmailVerificationBanner /> : null}
        <WorkspaceTransition language={language}>{children}</WorkspaceTransition>
      </main>
      {/* El Asistente IA queda fuera del alcance del rol asistente (v3 §4) y del
          profesor (supervisa, no atiende; pisa este layout en biblioteca y
          configuración — sin este gate veía el botón flotante del asistente). */}
      {desktopEdition || context.isAssistant || context.role === 'professor' ? null : <AssistantLauncher />}
    </div>
    </ToastProvider>
    </div>
  );
}
