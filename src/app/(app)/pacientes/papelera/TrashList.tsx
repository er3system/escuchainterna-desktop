'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { RotateCcw, Trash2 } from 'lucide-react';
import { BTN_DANGER, BTN_OUTLINE, INPUT_CLASS, Modal } from '@/app/(app)/agenda/Modal';
import { Card } from '@/components/ui';
import { useToast } from '@/components/Toast';
import type { DeletedPatientListItem } from '@/contexts/patients/application/list-deleted-patients/ListDeletedPatients';
import type { PatientRecoveryOutcome } from '@/contexts/patients/domain/repositories/PatientTrash';
import { describePatientRecordContents } from '@/contexts/patients/domain/value-objects/patientRecordContents';
import { purgeDeletedPatientAction, recoverDeletedPatientAction } from './actions';

function sameName(typed: string, fullName: string): boolean {
  const tidy = (value: string) => value.trim().replace(/\s+/g, ' ');
  return tidy(typed) !== '' && tidy(typed).localeCompare(tidy(fullName), 'es', { sensitivity: 'base' }) === 0;
}

function timeLeft(days: number): string {
  if (days <= 0) return 'se borra hoy';
  return days === 1 ? 'se borra mañana' : `se borra en ${days} días`;
}

/** Lo que no volvió exactamente igual, dicho en claro (vacío si todo volvió tal cual). */
function recoveryNotes(outcome: PatientRecoveryOutcome | undefined): string {
  if (!outcome) return '';
  const notes: string[] = [];
  if (outcome.appointmentsCancelled > 0) {
    notes.push(
      outcome.appointmentsCancelled === 1
        ? '1 cita vuelve cancelada porque su horario ya está ocupado'
        : `${outcome.appointmentsCancelled} citas vuelven canceladas porque su horario ya está ocupado`,
    );
  }
  if (outcome.receiptsRenumbered > 0) {
    notes.push(
      outcome.receiptsRenumbered === 1 ? '1 recibo cambió de folio' : `${outcome.receiptsRenumbered} recibos cambiaron de folio`,
    );
  }
  if (outcome.relationalCasesGone > 0) {
    notes.push(
      outcome.relationalCasesGone === 1
        ? 'un caso de pareja o familia ya no existía'
        : `${outcome.relationalCasesGone} casos de pareja o familia ya no existían`,
    );
  }
  return notes.length > 0 ? ` Ojo: ${notes.join('; ')}.` : '';
}

export function TrashList({ items }: { items: DeletedPatientListItem[] }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [purging, setPurging] = useState<DeletedPatientListItem | null>(null);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);

  function recover(item: DeletedPatientListItem) {
    startTransition(async () => {
      const result = await recoverDeletedPatientAction(item.patientId);
      if (result.ok) {
        toast.success(`${item.fullName} vuelve a tu consulta, con todo su expediente.${recoveryNotes(result.outcome)}`);
      } else {
        toast.error(result.error ?? 'No se pudo recuperar al paciente.');
      }
      router.refresh();
    });
  }

  function closePurge() {
    setPurging(null);
    setTyped('');
    setError(null);
  }

  function purge() {
    if (!purging || !sameName(typed, purging.fullName)) return;
    const item = purging;
    startTransition(async () => {
      const result = await purgeDeletedPatientAction(item.patientId, typed);
      if (!result.ok) {
        setError(result.error ?? 'No se pudo eliminar definitivamente.');
        return;
      }
      closePurge();
      if ((result.filesLeft ?? 0) > 0) {
        toast.error(
          `Se borró el expediente de ${item.fullName}, pero algún archivo adjunto no se pudo quitar del disco. Revisa la carpeta de archivos de la consulta.`,
        );
      } else {
        toast.success(`Se eliminó definitivamente a ${item.fullName}. No queda nada suyo en la consulta.`);
      }
      router.refresh();
    });
  }

  return (
    <>
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.patientId}>
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold text-ink">{item.fullName}</h2>
                  <p className="text-sm text-ink-soft">
                    En la papelera desde el {format(new Date(item.deletedAt), "d 'de' MMMM 'de' yyyy", { locale: es })} ·{' '}
                    <span className={item.daysLeft <= 7 ? 'font-semibold text-danger' : ''}>{timeLeft(item.daysLeft)}</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => recover(item)}
                    aria-label={`Recuperar a ${item.fullName}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:opacity-60"
                  >
                    <RotateCcw size={15} aria-hidden="true" />
                    Recuperar
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => setPurging(item)}
                    aria-label={`Eliminar definitivamente a ${item.fullName}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm font-medium text-ink-soft transition hover:bg-danger-soft hover:text-danger disabled:opacity-60"
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    Eliminar definitivamente
                  </button>
                </div>
              </div>
              <details className="mt-3 text-sm text-ink-soft">
                <summary className="cursor-pointer select-none font-medium text-ink">Qué se guardó</summary>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                  {describePatientRecordContents(item.contents).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </details>
            </Card>
          </li>
        ))}
      </ul>

      {purging ? (
        <Modal title={`Eliminar definitivamente a ${purging.fullName}`} onClose={closePurge}>
          <div className="space-y-4 text-sm text-ink">
            <p>
              Esto borra <strong>para siempre</strong> la ficha de {purging.fullName}, su expediente y sus archivos
              adjuntos. <strong className="text-danger">No se puede deshacer</strong>: después de esto no hay
              papelera ni forma de recuperarlo desde el programa.
            </p>
            <label className="block">
              <span className="mb-1 block font-semibold">
                Para confirmar, escribe su nombre: <span className="font-normal">{purging.fullName}</span>
              </span>
              <input
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') purge();
                }}
                autoComplete="off"
                spellCheck={false}
                aria-label="Nombre del paciente que vas a eliminar definitivamente"
                className={INPUT_CLASS}
              />
            </label>
            {error ? (
              <p role="alert" className="font-medium text-danger">
                {error}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={closePurge} disabled={pending} className={BTN_OUTLINE}>
                Cancelar
              </button>
              <button
                type="button"
                onClick={purge}
                disabled={!sameName(typed, purging.fullName) || pending}
                className={`${BTN_DANGER} inline-flex items-center gap-1.5 disabled:opacity-40`}
              >
                <Trash2 size={15} aria-hidden="true" />
                {pending ? 'Eliminando…' : 'Eliminar definitivamente'}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
