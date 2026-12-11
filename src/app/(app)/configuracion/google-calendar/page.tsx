import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { toCalendarSyncView } from '@/components/calendar-sync/calendarSyncView';
import { requireClinicalConfigAccess } from '@/shared/infrastructure/auth/dataOwner';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { CalendarOwnerMessage } from '@/contexts/practitioner/application/google-calendar/GoogleCalendarMessages';
import {
  calendarSyncJournal,
  createConnectCalendarFeed,
} from '@/contexts/practitioner/infrastructure/calendar-feed/createCalendarSync';
import { createGoogleCalendarConsultation } from '@/contexts/practitioner/infrastructure/google-calendar/createGoogleCalendarConsultation';
import { GoogleCalendarSetup } from './GoogleCalendarSetup';

export default async function GoogleCalendarPage() {
  const ownerUserId = await requireClinicalConfigAccess();
  if (!isDesktopEdition()) redirect('/configuracion/integraciones');
  const owner = new CalendarOwnerMessage(ownerUserId);
  const summary = await createGoogleCalendarConsultation().summary(owner);
  const feed = await createConnectCalendarFeed().status(owner.owner);
  const report = calendarSyncJournal().last(owner.owner);
  return (
    <div>
      <PageHeader
        title="Google Calendar"
        subtitle="Evita cruces con tus compromisos personales y lleva tus sesiones a Google, sin compartir datos de pacientes."
      />
      <Link href="/agenda" className="mb-5 inline-block text-sm text-accent-strong underline">
        ← Volver a Agenda
      </Link>
      <GoogleCalendarSetup summary={summary} feed={feed} initialSync={report ? toCalendarSyncView(report) : null} />
    </div>
  );
}
