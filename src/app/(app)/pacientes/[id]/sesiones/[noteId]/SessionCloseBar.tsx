'use client';

import { useState } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck2,
  Check,
  CheckCheck,
  DollarSign,
  Loader2,
  NotebookPen,
  PencilLine,
} from 'lucide-react';
import { completeNoteBookingAction, startGuidedNoteAction, toggleBookingPaymentAction } from '../actions';
import type { NextSessionToday } from './nextSessionToday';

/** Cita de la agenda ligada a la nota (lo justo para cerrar la sesión). */
export interface NoteBooking {
  bookingId: string;
  startAt: string;
  /** agendada | confirmada | completada | cancelada | inasistencia */
  status: string;
  paid: boolean;
  /** El profesional puede registrar cobros (no en modo sin pagos). */
  canCharge: boolean;
}

const OPEN_STATUSES = new Set(['agendada', 'confirmada']);

/**
 * Cierre de la sesión, pegado al pie de la nota: marcar la cita como realizada,
 * registrar el pago y terminar la nota sin salir a la agenda ni a Pagos.
 */
export function SessionCloseBar({
  noteId,
  patientId,
  booking,
  nextToday = null,
  draft,
  finishing,
  backHref,
  onFinish,
  onReopen,
}: {
  noteId: string;
  patientId: string;
  booking: NoteBooking | null;
  /** Sesión de hoy que toca después: se ofrece al terminar la nota. */
  nextToday?: NextSessionToday | null;
  draft: boolean;
  finishing: boolean;
  backHref: string;
  onFinish: () => void;
  onReopen: () => void;
}) {
  const [status, setStatus] = useState(booking?.status ?? '');
  const [paid, setPaid] = useState(booking?.paid ?? false);
  const [busy, setBusy] = useState<'completar' | 'pago' | null>(null);
  const [error, setError] = useState('');

  async function complete() {
    setBusy('completar');
    setError('');
    const result = await completeNoteBookingAction(noteId, patientId);
    setBusy(null);
    if (result.ok) setStatus('completada');
    else setError(result.error ?? 'No se pudo marcar la sesión.');
  }

  async function togglePayment() {
    if (!booking) return;
    setBusy('pago');
    setError('');
    const result = await toggleBookingPaymentAction(booking.bookingId, patientId, !paid);
    setBusy(null);
    if (result.ok) setPaid(!paid);
    else setError(result.error ?? 'No se pudo cambiar el estado de pago.');
  }

  return (
    // pr-16: deja libre la esquina del botón flotante del asistente.
    <div className="sticky bottom-3 z-10 rounded-card border border-line bg-surface p-3 pr-16 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline dark:text-accent-2"
          >
            <ArrowLeft size={15} /> Expediente
          </Link>
          {booking ? (
            <>
              <span className="hidden items-center gap-1 text-xs text-ink-soft sm:inline-flex">
                <CalendarCheck2 size={13} />
                Cita {format(new Date(booking.startAt), 'EEE d MMM · HH:mm', { locale: es })}
              </span>
              {OPEN_STATUSES.has(status) ? (
                <button
                  type="button"
                  onClick={() => void complete()}
                  disabled={busy !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-success hover:text-success disabled:opacity-50"
                >
                  {busy === 'completar' ? <Loader2 size={13} className="animate-spin" /> : <CheckCheck size={13} />}
                  Marcar sesión realizada
                </button>
              ) : status === 'completada' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-1 text-xs font-semibold text-success">
                  <CheckCheck size={13} /> Sesión realizada
                </span>
              ) : (
                <span className="rounded-full border border-line bg-bg px-2.5 py-1 text-xs font-medium capitalize text-ink-soft">
                  Cita {status}
                </span>
              )}
              {booking.canCharge ? (
                <button
                  type="button"
                  onClick={() => void togglePayment()}
                  disabled={busy !== null}
                  aria-pressed={paid}
                  title={paid ? 'Pagada — pulsa para dejarla pendiente' : 'Registra el pago en efectivo de esta sesión'}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                    paid
                      ? 'border-success bg-success-soft text-success'
                      : 'border-line bg-surface text-ink hover:border-warning hover:text-warning'
                  }`}
                >
                  {busy === 'pago' ? <Loader2 size={13} className="animate-spin" /> : <DollarSign size={13} />}
                  {paid ? 'Pagada' : 'Registrar pago'}
                </button>
              ) : null}
            </>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {draft ? (
            <button
              type="button"
              onClick={onFinish}
              disabled={finishing}
              title="Terminar la nota (Ctrl + Intro)"
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:opacity-60"
            >
              {finishing ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              Terminar nota
            </button>
          ) : (
            <>
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-success">
                <Check size={15} /> Nota terminada
              </span>
              <button
                type="button"
                onClick={onReopen}
                disabled={finishing}
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-soft transition hover:border-primary hover:text-ink disabled:opacity-50"
              >
                <PencilLine size={13} /> Volver a borrador
              </button>
            </>
          )}
        </div>
      </div>
      {!draft && nextToday ? (
        <div
          className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2"
          data-next-session
        >
          <p className="text-xs text-ink-soft">
            Siguiente de hoy:{' '}
            <strong className="font-semibold text-ink">
              {format(new Date(nextToday.startAt), 'HH:mm')} · {nextToday.patientName}
            </strong>
          </p>
          {nextToday.noteId ? (
            <Link
              href={`/pacientes/${nextToday.patientId}/sesiones/${nextToday.noteId}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary-light px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary hover:text-white"
            >
              <NotebookPen size={13} /> Continuar su nota <ArrowRight size={13} />
            </Link>
          ) : (
            <form action={startGuidedNoteAction.bind(null, nextToday.patientId, nextToday.bookingId)}>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary-light px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary hover:text-white"
              >
                <NotebookPen size={13} /> Tomar notas <ArrowRight size={13} />
              </button>
            </form>
          )}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
