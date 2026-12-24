import Link from 'next/link';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { endOfDay, format, parseISO, startOfDay, subDays } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  ArrowRight,
  CalendarCheck2,
  Coins,
  CreditCard,
  Gift,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { CalendarBookings } from '@/contexts/scheduling/application/calendar-bookings/CalendarBookings';
import { CalendarBookingsQuery } from '@/contexts/scheduling/application/calendar-bookings/CalendarBookingsQuery';
import { SqliteBookingCalendarReadModel } from '@/contexts/scheduling/infrastructure/persistence/SqliteBookingCalendarReadModel';
import { SqlitePlatformSettingsRepository } from '@/contexts/identity/infrastructure/persistence/SqlitePlatformSettingsRepository';
import {
  parseReferralProgramConfig,
  REFERRAL_PROGRAM_SETTINGS_KEY,
} from '@/contexts/identity/domain/value-objects/referralProgram';
import { GetDashboardMetrics } from '@/contexts/billing/application/get-dashboard-metrics/GetDashboardMetrics';
import { PaymentMethod } from '@/contexts/billing/domain/value-objects/PaymentMethod';
import {
  currencyLinesOrZero,
  type CurrencyAmount,
} from '@/contexts/billing/domain/value-objects/currencyTotals';
import { SqliteBillingProfileRepository } from '@/contexts/billing/infrastructure/persistence/SqliteBillingProfileRepository';
import { SqliteDashboardMetricsReader } from '@/contexts/billing/infrastructure/persistence/SqliteDashboardMetricsReader';
import { formatMoney } from '@/shared/domain/currencies';
import {
  forbidAssistantRole,
  forbidProfessorRole,
  ownerCanActuallyCharge,
} from '@/shared/infrastructure/auth/dataOwner';
import { Card, EmptyState } from '@/components/ui';
import { SqliteDraftSessionNotesReader } from '@/contexts/clinical-records/infrastructure/persistence/SqliteDraftSessionNotesReader';
import { daySentence, upcomingBooking } from './dayAgenda';
import { isPaymentDue, NextPatient, PendingList, TodayAgenda, type TodayBookingItem } from './TodayAgenda';
import { greetingName } from './greetingName';
import { HistoryChart } from './HistoryChart';
import { OnboardingChecklist } from './OnboardingChecklist';
import { getOnboardingState, isOnboardingDismissed } from './onboarding';

const MX_PERCENT = new Intl.NumberFormat('es-MX', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function money(amount: number, currency: string): string {
  return `${formatMoney(amount, currency)} ${currency}`;
}

/** Renglones de montos: uno por moneda cuando hay ingresos en varias. */
function MoneyLines({ totals, fallbackCurrency }: { totals: CurrencyAmount[]; fallbackCurrency: string }) {
  const lines = currencyLinesOrZero(totals, fallbackCurrency);
  return (
    <>
      {lines.map((line) => (
        <p
          key={line.currency}
          className={lines.length > 1 ? 'text-xl font-bold text-ink' : 'text-2xl font-bold text-ink'}
        >
          {formatMoney(line.amount, line.currency)}{' '}
          <span className="text-sm font-semibold text-ink-soft">{line.currency}</span>
        </p>
      ))}
    </>
  );
}

/** Total por moneda en una sola línea («$ 1,500.00 MXN + $ 200.000 COP»). */
function moneyLabel(totals: CurrencyAmount[], fallbackCurrency: string): string {
  return currencyLinesOrZero(totals, fallbackCurrency)
    .map((line) => money(line.amount, line.currency))
    .join(' + ');
}

function genderLabel(gender: string): string {
  const normalized = gender.trim().toLocaleLowerCase('es-MX');
  if (!normalized || normalized === 'sin especificar') return 'Sin especificar';
  return normalized.charAt(0).toLocaleUpperCase('es-MX') + normalized.slice(1);
}

function Delta({ current, previous }: { current: number; previous: number }) {
  if (previous === 0) {
    return <p className="mt-1 text-xs text-ink-soft">Sin datos del mes anterior</p>;
  }
  const change = ((current - previous) / previous) * 100;
  const up = change >= 0;
  return (
    <p className={`mt-1 flex items-center gap-1 text-xs font-medium ${up ? 'text-success' : 'text-danger'}`}>
      {up ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
      {up ? '+' : ''}
      {MX_PERCENT.format(change)} % vs mes anterior
    </p>
  );
}

/**
 * Comparación mensual de montos: solo tiene sentido cuando ambos meses están
 * en UNA misma moneda; si hay mezcla, comparar sumas sería engañoso.
 */
function MoneyDelta({ current, previous }: { current: CurrencyAmount[]; previous: CurrencyAmount[] }) {
  if (previous.length === 0) {
    return <p className="mt-1 text-xs text-ink-soft">Sin datos del mes anterior</p>;
  }
  if (current.length > 1 || previous.length > 1 || current[0]?.currency !== previous[0]?.currency) {
    return <p className="mt-1 text-xs text-ink-soft">Comparación no disponible (varias monedas)</p>;
  }
  return <Delta current={current[0]?.amount ?? 0} previous={previous[0].amount} />;
}

export default async function InicioPage() {
  // El profesor (supervisa, no atiende) no tiene un tablero de consulta: su inicio es /supervision.
  await forbidProfessorRole();
  // El asistente no ve las métricas de ingresos del titular: su inicio es /agenda.
  const ownerUserId = await forbidAssistantRole();
  const desktopEdition = isDesktopEdition();

  // Checklist de primeros pasos: visible hasta que se completa o se oculta.
  const onboarding = await getOnboardingState(ownerUserId);
  const showOnboarding = !onboarding.allDone && !(await isOnboardingDismissed(ownerUserId));

  const profile = await new SqliteBillingProfileRepository(ownerUserId).findCurrent();
  const currency = profile?.currency ?? 'MXN';
  const metrics = await new GetDashboardMetrics(new SqliteDashboardMetricsReader(ownerUserId)).get();

  const now = new Date();
  const firstName = greetingName(profile?.fullName ?? '');
  const todayLabel = format(now, "EEEE d 'de' MMMM", { locale: es });
  const monthLabel = format(now, 'LLLL yyyy', { locale: es });

  // Banner del programa de referidos (v3 §11).
  const referralProgram = parseReferralProgramConfig(
    await new SqlitePlatformSettingsRepository().get(REFERRAL_PROGRAM_SETTINGS_KEY),
  );

  // «Tu agenda de hoy»: reservas del profesional para el día en curso, por hora.
  const calendar = new CalendarBookings(new SqliteBookingCalendarReadModel(ownerUserId));
  const todayCalendar = await calendar.list(
    new CalendarBookingsQuery({
      fromIso: startOfDay(now).toISOString(),
      toIso: endOfDay(now).toISOString(),
    }),
  );
  // Notas guiadas: la de cada cita de hoy y los borradores pendientes (sin contenido clínico).
  const noteReader = new SqliteDraftSessionNotesReader(ownerUserId);
  const noteByBooking = new Map(
    (await noteReader.notesForBookings(todayCalendar.map((booking) => booking.id))).map((state) => [
      state.bookingId,
      { noteId: state.noteId, draft: state.draft },
    ]),
  );
  const draftNotes = await noteReader.listDrafts(5);
  const canCharge = todayCalendar.length > 0 && (await ownerCanActuallyCharge(ownerUserId));
  const todayBookings: TodayBookingItem[] = todayCalendar
    .map((booking) => ({
      id: booking.id,
      startAt: booking.startAt,
      endAt: booking.endAt,
      status: booking.status,
      patientId: booking.patientId,
      patientName: booking.patientName,
      note: noteByBooking.get(booking.id) ?? null,
      modality: booking.modality,
      consultorioName: booking.consultorioName,
      agendaColor: booking.agendaColor,
      agendaName: booking.agendaName,
      payment: canCharge ? { paid: booking.paymentStatus === 'pagada', price: booking.price, currency: booking.currency } : null,
    }))
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
  const todayIso = format(now, 'yyyy-MM-dd');
  const next = upcomingBooking(todayBookings, now.getTime());
  // Última sesión hecha con quien sigue, en los últimos seis meses.
  const lastVisitIso = next
    ? ((await calendar.list(new CalendarBookingsQuery({ fromIso: subDays(startOfDay(now), 180).toISOString(), toIso: now.toISOString() })))
        .filter((booking) => booking.patientId === next.patientId && booking.id !== next.id && booking.status === 'completada')
        .map((booking) => booking.startAt)
        .sort()
        .at(-1) ?? null)
    : null;
  const due = todayBookings.filter(isPaymentDue);
  const hasAside = next !== null || draftNotes.length > 0 || due.length > 0;

  return (
    <div>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className="font-display text-4xl leading-tight text-ink">
            {todayLabel.charAt(0).toLocaleUpperCase('es') + todayLabel.slice(1)}
          </h1>
          <p className="mt-1 text-[1.0625rem] text-ink-soft">
            {firstName ? `Hola, ${firstName}. ` : ''}{daySentence(todayBookings, now.getTime(), (iso) => format(parseISO(iso), 'H:mm'))}
          </p>
        </div>
        {desktopEdition ? (
          <nav aria-label="Acciones de tu consulta" className="flex flex-wrap items-center gap-3">
            <Link href="/biblioteca" className="inline-flex min-h-11 items-center px-2 font-semibold text-primary underline underline-offset-4 hover:no-underline">Biblioteca</Link>
            <Link href="/pacientes/nuevo" className="inline-flex min-h-11 items-center rounded-lg border border-ink-soft/50 bg-surface px-4 font-semibold text-primary transition hover:border-primary hover:bg-primary-light">Nuevo paciente</Link>
            <Link href={`/agenda?vista=dia&fecha=${todayIso}`} className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 font-semibold text-white transition hover:bg-primary-dark">Agendar sesión</Link>
          </nav>
        ) : null}
      </header>

      {showOnboarding && !desktopEdition ? <OnboardingChecklist state={onboarding} /> : null}

      {!isDesktopEdition() ? <Link
        href="/configuracion/suscripcion"
        className="mb-6 flex items-center gap-3 rounded-card border border-line bg-primary-light/60 dark:bg-primary/20 p-4 transition hover:border-primary"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-white">
          <Gift size={16} />
        </span>
        <p className="min-w-0 flex-1 text-sm text-ink">
          <strong>Programa de referidos:</strong> gana 1 mes de descuento del{' '}
          {referralProgram.descuentoPorcentaje}% por cada colega que se suscriba.
        </p>
        <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary dark:text-accent-2">
          Ver mi enlace <ArrowRight size={14} />
        </span>
      </Link> : null}

      <div className={`mb-10 grid items-start gap-8 ${hasAside ? 'xl:grid-cols-[minmax(0,1fr)_19rem]' : ''}`}>
        <TodayAgenda bookings={todayBookings} todayIso={todayIso} nextId={next?.id ?? null} now={now.getTime()} />
        {hasAside ? (
          <div className="grid gap-8 md:grid-cols-2 xl:grid-cols-1">
            {next ? <NextPatient booking={next} lastVisitIso={lastVisitIso} now={now.getTime()} /> : null}
            <PendingList drafts={draftNotes} due={due} />
          </div>
        ) : null}
      </div>

      {showOnboarding && desktopEdition ? <OnboardingChecklist state={onboarding} compact /> : null}

      {!metrics.hasAnyBookings ? (
        desktopEdition ? <p className="text-sm text-ink-soft">Cuando registres sesiones, aquí aparecerá tu resumen mensual de actividad y pagos.</p> : <EmptyState
          title="Sin datos"
          description="Parece que todavía no hay actividad. Cuando registres sesiones en la agenda, aquí verás tus ingresos, sesiones y pacientes del mes."
          action={
            <Link
              href="/agenda"
              className="inline-flex items-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark"
            >
              Ir a la agenda <ArrowRight size={15} />
            </Link>
          }
        />
      ) : (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <div className="mb-2 flex items-center gap-2 text-sm text-ink-soft">
                <Coins size={16} /> Ingresos del mes
              </div>
              <MoneyLines totals={metrics.collectedThisMonth} fallbackCurrency={currency} />
              <MoneyDelta current={metrics.collectedThisMonth} previous={metrics.collectedPreviousMonth} />
            </Card>
            <Card>
              <div className="mb-2 flex items-center gap-2 text-sm text-ink-soft">
                <Wallet size={16} /> Por cobrar del mes
              </div>
              <MoneyLines totals={metrics.pendingThisMonth} fallbackCurrency={currency} />
              <p className="mt-1 text-xs text-ink-soft">
                Acumulado total: {moneyLabel(metrics.pendingTotal, currency)}
              </p>
            </Card>
            <Card>
              <div className="flex items-center gap-2 text-sm text-ink-soft">
                <CalendarCheck2 size={16} /> Sesiones del mes
              </div>
              <p className="mt-2 text-2xl font-bold text-ink">{metrics.sessions.total}</p>
              <Delta current={metrics.sessions.total} previous={metrics.sessionsPreviousMonthTotal} />
            </Card>
            <Card>
              <div className="flex items-center gap-2 text-sm text-ink-soft">
                <UserPlus size={16} /> Pacientes nuevos
              </div>
              <p className="mt-2 text-2xl font-bold text-ink">{metrics.newPatientsThisMonth}</p>
              <Delta
                current={metrics.newPatientsThisMonth}
                previous={metrics.newPatientsPreviousMonth}
              />
            </Card>
          </div>

          <Card className="mb-6">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-ink">Sesiones de {monthLabel}</h2>
            </div>
            <div className="flex flex-wrap gap-2 text-sm font-medium">
              <span className="rounded-md bg-success-soft px-3 py-1 text-success">
                Completadas: {metrics.sessions.completed}
              </span>
              <span className="rounded-md bg-primary-light px-3 py-1 text-primary">
                Confirmadas: {metrics.sessions.confirmed}
              </span>
              <span className="rounded-md border border-line bg-bg px-3 py-1 text-ink-soft">
                Agendadas: {metrics.sessions.scheduled}
              </span>
              <span className="rounded-md bg-danger-soft px-3 py-1 text-danger">
                Canceladas: {metrics.sessions.cancelled}
              </span>
              <span className="rounded-md bg-warning-soft px-3 py-1 text-warning">
                Inasistencias: {metrics.sessions.noShow}
              </span>
              <span className="rounded-md border border-line bg-bg px-3 py-1 text-ink-soft">
                Reprogramadas: {metrics.sessions.rescheduled}
              </span>
            </div>
          </Card>

          <Card className="mb-6">
            <h2 className="mb-4 text-lg font-bold text-ink">Histórico de los últimos 12 meses</h2>
            <HistoryChart history={metrics.history} defaultCurrency={currency} />
          </Card>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card>
              <div className="mb-3 flex items-center gap-2">
                <Wallet size={17} className="text-warning" />
                <h2 className="text-base font-bold text-ink">Por cobrar</h2>
              </div>
              <dl className="space-y-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-ink-soft">Del mes en curso</dt>
                  <dd className="text-right font-semibold text-ink">
                    {currencyLinesOrZero(metrics.pendingThisMonth, currency).map((line) => (
                      <p key={line.currency}>{money(line.amount, line.currency)}</p>
                    ))}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-ink-soft">Total acumulado</dt>
                  <dd className="text-right font-semibold text-ink">
                    {currencyLinesOrZero(metrics.pendingTotal, currency).map((line) => (
                      <p key={line.currency}>{money(line.amount, line.currency)}</p>
                    ))}
                  </dd>
                </div>
              </dl>
              <Link
                href="/pagos?estado=pendiente"
                className="mt-4 inline-flex items-center gap-1 rounded-lg bg-primary-light px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary hover:text-white"
              >
                Ver pagos pendientes <ArrowRight size={14} />
              </Link>
            </Card>

            <Card>
              <div className="mb-3 flex items-center gap-2">
                <CreditCard size={17} className="text-primary dark:text-accent-2" />
                <h2 className="text-base font-bold text-ink">Métodos de pago del mes</h2>
              </div>
              {metrics.incomeByMethod.length === 0 ? (
                <p className="text-sm text-ink-soft">Aún no hay pagos registrados este mes.</p>
              ) : (
                <ul className="space-y-3">
                  {metrics.incomeByMethod.map((item) => (
                    <li key={`${item.method}-${item.currency}`}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-semibold uppercase tracking-wide text-ink-soft">
                          {PaymentMethod.labelFor(item.method) === '—'
                            ? item.method.toUpperCase()
                            : PaymentMethod.labelFor(item.method)}
                        </span>
                        <span className="text-ink">
                          {money(item.amount, item.currency)} ·{' '}
                          <span className="font-medium text-primary dark:text-accent-2">
                            {MX_PERCENT.format(item.percentage)} %
                          </span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${Math.max(2, item.percentage)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <div className="mb-3 flex items-center gap-2">
                <Users size={17} className="text-success" />
                <h2 className="text-base font-bold text-ink">Pacientes del mes por género</h2>
              </div>
              {metrics.genderDistribution.length === 0 ? (
                <p className="text-sm text-ink-soft">Sin pacientes atendidos este mes.</p>
              ) : (
                <ul className="space-y-3">
                  {metrics.genderDistribution.map((item) => (
                    <li key={item.gender}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-semibold text-ink-soft">{genderLabel(item.gender)}</span>
                        <span className="text-ink">
                          {item.count} ·{' '}
                          <span className="font-medium text-success">
                            {MX_PERCENT.format(item.percentage)} %
                          </span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg">
                        <div
                          className="h-full rounded-full bg-success"
                          style={{ width: `${Math.max(2, item.percentage)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
