import Link from 'next/link';
import { Fragment } from 'react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { ArrowRight, Check, CircleAlert, Clock, MapPin, NotebookPen, Video } from 'lucide-react';
import { formatMoney } from '@/shared/domain/currencies';
import type { DraftSessionNote } from '@/contexts/clinical-records/domain/repositories/DraftSessionNotesReader';
import { startGuidedNoteAction } from '../pacientes/[id]/sesiones/actions';
import { freeGaps, isOngoing, type DayBooking } from './dayAgenda';

export interface TodayBookingItem extends DayBooking {
  patientId: string;
  patientName: string;
  /** Nota de la cita, si ya se empezó: para continuarla o verla desde aquí. */
  note: { noteId: string; draft: boolean } | null;
  modality: 'presencial' | 'virtual';
  consultorioName: string | null;
  agendaColor: string;
  agendaName: string;
  /** Cobro de la cita; null si el profesional no registra cobros. */
  payment: { paid: boolean; price: number; currency: string } | null;
}

const hour = (iso: string): string => format(parseISO(iso), 'H:mm');
const chip = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[0.8125rem] font-semibold';
const action = 'inline-flex min-h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition';
const quiet = `${action} border border-ink-soft/50 bg-surface text-primary hover:border-primary hover:bg-primary-light`;

/** La sesión se cobra cuando ya se hizo; antes no falta nada. */
export const isPaymentDue = (booking: TodayBookingItem): boolean =>
  booking.payment !== null && !booking.payment.paid && booking.status === 'completada';

function SessionStatus({ booking, isNext, now }: { booking: TodayBookingItem; isNext: boolean; now: number }) {
  if (isNext) return <span className={`${chip} bg-ink text-surface`}><Clock size={14} aria-hidden="true" /> {isOngoing(booking, now) ? 'En curso' : 'Sigue'}</span>;
  if (booking.status === 'completada') return <span className={`${chip} bg-success-soft text-success`}><Check size={14} aria-hidden="true" /> Completada</span>;
  if (booking.status === 'cancelada') return <span className={`${chip} bg-danger-soft text-ink`}>Cancelada</span>;
  if (booking.status === 'inasistencia') return <span className={`${chip} bg-warning-soft text-warning`}>Inasistencia</span>;
  return <span className="text-sm text-ink-soft">{booking.status === 'confirmada' ? 'Confirmada' : 'Agendada'}</span>;
}

function PaymentStatus({ booking }: { booking: TodayBookingItem }) {
  if (!booking.payment) return null;
  if (booking.payment.paid) return <span className={`${chip} bg-success-soft text-success`}><Check size={14} aria-hidden="true" /> Pagada</span>;
  if (isPaymentDue(booking)) return <span className={`${chip} bg-warning-soft text-warning`}><CircleAlert size={14} aria-hidden="true" /> Falta {formatMoney(booking.payment.price, booking.payment.currency)}</span>;
  if (booking.status === 'cancelada' || booking.status === 'inasistencia') return null;
  return <span className="hidden text-sm text-ink-soft md:inline">Al terminar</span>;
}

/** Del paciente de hoy a su nota en un clic: empezar, continuar o ver. */
function NoteAction({ booking, isNext }: { booking: TodayBookingItem; isNext: boolean }) {
  if (booking.note) {
    return (
      <Link
        href={`/pacientes/${booking.patientId}/sesiones/${booking.note.noteId}`}
        className={booking.note.draft ? `${action} border border-warning/60 bg-warning-soft text-warning hover:border-warning` : quiet}
      >
        {booking.note.draft ? 'Continuar nota' : 'Ver nota'}
      </Link>
    );
  }
  if (booking.status === 'cancelada') return null;
  return (
    <form action={startGuidedNoteAction.bind(null, booking.patientId, booking.id)}>
      <button type="submit" className={isNext ? `${action} bg-primary text-white hover:bg-primary-dark` : quiet}>
        <NotebookPen size={15} aria-hidden="true" /> Tomar notas
      </button>
    </form>
  );
}

/** «Hoy»: la tabla del día. La sesión que sigue va resaltada y los ratos libres se ven. */
export function TodayAgenda({ bookings, todayIso, nextId, now }: { bookings: TodayBookingItem[]; todayIso: string; nextId: string | null; now: number }) {
  const dayLink = `/agenda?vista=dia&fecha=${todayIso}`;
  const gaps = freeGaps(bookings);
  const columns = 'md:grid-cols-[3.75rem_minmax(0,1fr)_7.5rem_9.5rem_9.5rem]';
  return (
    <section aria-labelledby="today-title">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="today-title" className="text-lg font-bold text-ink">Tu agenda de hoy</h2>
        <Link href={dayLink} className="inline-flex items-center gap-1 text-sm font-semibold text-primary underline underline-offset-4 hover:no-underline">
          Ver agenda <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>
      {bookings.length === 0 ? (
        <div className="flex flex-col items-center gap-1 border-y border-line px-6 pt-10 text-center">
          <p className="font-display text-2xl text-ink">No tienes sesiones hoy</p>
          <p className="text-base text-ink-soft">Disfruta tu día o agenda una nueva sesión.</p>
          <div aria-hidden="true" className="ei-franja ei-franja-corta mt-6 w-full max-w-md" />
        </div>
      ) : (
        <>
          <div aria-hidden="true" className={`hidden items-center gap-3 border-b-[1.5px] border-ink px-4 pb-2 text-sm font-semibold text-ink-soft md:grid ${columns}`}>
            <span>Hora</span><span>Paciente</span><span>Sesión</span><span>{bookings.some((booking) => booking.payment) ? 'Pago' : ''}</span><span />
          </div>
          <ul>
            {bookings.map((booking) => {
              const cancelled = booking.status === 'cancelada';
              const isNext = booking.id === nextId;
              const gap = gaps.get(booking.id);
              return (
                <Fragment key={booking.id}>
                  {gap ? (
                    <li className="flex gap-3 border-b border-line bg-bg px-4 py-2.5 text-sm text-ink-soft">
                      <span className="w-[3.75rem] tabular-nums">{hour(gap.fromIso)}</span> Libre hasta las {hour(gap.toIso)}
                    </li>
                  ) : null}
                  <li
                    aria-current={isNext ? 'true' : undefined}
                    className={`grid grid-cols-[3.75rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 border-b border-line px-4 py-4 ${columns} ${isNext ? 'ei-row-next' : ''}`}
                  >
                    <span className={`text-lg font-bold tabular-nums ${cancelled ? 'text-ink-soft line-through' : 'text-ink'}`}>{hour(booking.startAt)}</span>
                    <Link href={`${dayLink}&cita=${booking.id}`} title="Abrir la cita en la agenda" className="group min-w-0">
                      <span className={`block truncate text-[1.0625rem] font-bold group-hover:underline ${cancelled ? 'text-ink-soft line-through' : 'text-ink'}`}>{booking.patientName}</span>
                      <span className="flex min-w-0 items-center gap-1.5 text-sm text-ink-soft">
                        <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: booking.agendaColor }} />
                        {booking.modality === 'virtual' ? 'Virtual' : 'Presencial'}
                        <span className="truncate">· {booking.agendaName}</span>
                      </span>
                    </Link>
                    <span className="col-start-2 flex flex-wrap items-center gap-2 md:contents">
                      <span><SessionStatus booking={booking} isNext={isNext} now={now} /></span>
                      <span><PaymentStatus booking={booking} /></span>
                    </span>
                    <span className="col-start-2 md:col-start-auto"><NoteAction booking={booking} isNext={isNext} /></span>
                  </li>
                </Fragment>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

/** Lo práctico de quien sigue, sin contenido clínico: la pantalla puede estar a la vista de otros. */
export function NextPatient({ booking, lastVisitIso, now }: { booking: TodayBookingItem; lastVisitIso: string | null; now: number }) {
  const minutes = Math.round((Date.parse(booking.endAt) - Date.parse(booking.startAt)) / 60000);
  const Place = booking.modality === 'virtual' ? Video : MapPin;
  const rows: [string, string][] = [
    ['Última vez', lastVisitIso ? format(parseISO(lastVisitIso), "d 'de' MMMM", { locale: es }) : 'Sin sesiones recientes'],
    ['Duración', `${minutes} minutos`],
  ];
  return (
    <section aria-labelledby="next-title" className="rounded-card border-[1.5px] border-ink bg-surface p-5">
      <p className="text-sm text-ink-soft">{isOngoing(booking, now) ? 'En curso desde' : 'A'} las {hour(booking.startAt)}</p>
      <h2 id="next-title" className="mb-3 break-words text-2xl font-bold leading-tight text-ink">{booking.patientName}</h2>
      <dl className="text-[0.9375rem]">
        {rows.map(([term, value]) => (
          <div key={term} className="grid grid-cols-[6.5rem_1fr] gap-3 border-t border-line py-2"><dt className="text-ink-soft">{term}</dt><dd className="font-semibold text-ink">{value}</dd></div>
        ))}
        <div className="grid grid-cols-[6.5rem_1fr] gap-3 border-t border-line py-2">
          <dt className="text-ink-soft">Lugar</dt>
          <dd className="flex items-start gap-1.5 font-semibold text-ink"><Place size={16} aria-hidden="true" className="mt-1 shrink-0 text-ink-soft" />{booking.modality === 'virtual' ? 'Virtual' : (booking.consultorioName ?? 'Presencial')}</dd>
        </div>
      </dl>
      <Link href={`/pacientes/${booking.patientId}`} className={`${quiet} mt-3`}>Abrir su historia</Link>
    </section>
  );
}

/** «Pendientes»: notas en borrador y sesiones de hoy sin cobrar, cada una a un clic. */
export function PendingList({ drafts, due }: { drafts: DraftSessionNote[]; due: TodayBookingItem[] }) {
  if (drafts.length === 0 && due.length === 0) return null;
  const row = 'flex items-center gap-3 border-t border-line py-3';
  const link = 'shrink-0 text-[0.9375rem] font-semibold text-primary underline underline-offset-4 hover:no-underline';
  return (
    <section aria-labelledby="pending-title">
      <h2 id="pending-title" className="mb-2 text-lg font-bold text-ink">Pendientes</h2>
      <ul>
        {drafts.map((draft) => (
          <li key={draft.noteId} className={row}>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-ink">Terminar una nota</span>
              <span className="block text-sm text-ink-soft">{draft.patientName}, {format(parseISO(draft.updatedAt), "d 'de' MMMM", { locale: es })}</span>
            </span>
            <Link href={`/pacientes/${draft.patientId}/sesiones/${draft.noteId}`} aria-label={`Seguir la nota de ${draft.patientName}`} className={link}>Seguir</Link>
          </li>
        ))}
        {due.map((booking) => (
          <li key={booking.id} className={row}>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-ink">Cobrar una sesión</span>
              <span className="block text-sm text-ink-soft">{booking.patientName}, {booking.payment ? formatMoney(booking.payment.price, booking.payment.currency) : ''}</span>
            </span>
            <Link href="/pagos?estado=pendiente" aria-label={`Registrar el pago de ${booking.patientName}`} className={link}>Registrar</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
