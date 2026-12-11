'use client';

import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { Archive, FileDown, Scale, Trash2 } from 'lucide-react';
import { BTN_DANGER, BTN_OUTLINE, INPUT_CLASS, Modal } from '@/app/(app)/agenda/Modal';
import type { PatientDeletionSummary } from '@/contexts/patients/application/get-patient-deletion-summary/GetPatientDeletionSummary';
import { describePatientRecordContents } from '@/contexts/patients/domain/value-objects/patientRecordContents';
import { getPatientDeletionSummaryAction, movePatientToTrashAction } from './actions';

/** Misma comparación que hace el servidor: sin mayúsculas, acentos ni espacios de más. */
function sameName(typed: string, fullName: string): boolean {
  const tidy = (value: string) => value.trim().replace(/\s+/g, ' ');
  return tidy(typed) !== '' && tidy(typed).localeCompare(tidy(fullName), 'es', { sensitivity: 'base' }) === 0;
}

/**
 * Confirmación de «Eliminar paciente». Dice exactamente qué se borra (con cantidades),
 * ofrece las salidas menos drásticas —archivar, exportar antes— y solo habilita el botón
 * cuando la persona escribe el nombre del paciente. El servidor lo vuelve a comprobar.
 */
export function DeletePatientDialog({
  patientId,
  fullName,
  archived,
  onClose,
  onDeleted,
  onArchiveInstead,
}: {
  patientId: string;
  fullName: string;
  archived: boolean;
  onClose: () => void;
  /** El paciente ya está en la papelera. */
  onDeleted: (retentionDays: number) => void;
  /** «Archivar en su lugar»: la salida recomendada; quien abre el diálogo sabe archivar. */
  onArchiveInstead: () => void;
}) {
  const [summary, setSummary] = useState<PatientDeletionSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let alive = true;
    getPatientDeletionSummaryAction(patientId)
      .then((result) => {
        if (!alive) return;
        if (result.ok) setSummary(result.summary);
        else setError(result.error);
      })
      .catch(() => {
        if (alive) setError('No se pudo preparar la eliminación.');
      });
    return () => {
      alive = false;
    };
  }, [patientId]);

  const confirmed = sameName(typed, fullName);
  const retentionDays = summary?.retentionDays ?? 30;

  function confirmDelete() {
    if (!confirmed || !summary) return;
    setError(null);
    startTransition(async () => {
      const result = await movePatientToTrashAction(patientId, typed);
      if (result.ok) onDeleted(retentionDays);
      else setError(result.error ?? 'No se pudo eliminar al paciente. No se borró nada.');
    });
  }

  return (
    <Modal title={`Eliminar a ${fullName}`} onClose={onClose}>
      <div className="space-y-4 text-sm text-ink">
        <p>
          Vas a sacar de tu consulta a <strong>{fullName}</strong> con todo su expediente. Pasará a la{' '}
          <strong>papelera</strong>, de donde podrás recuperarlo durante {retentionDays} días; después se borra
          definitivamente y no hay forma de traerlo de vuelta.
        </p>

        <section aria-label="Qué se elimina" className="rounded-lg border border-danger/40 bg-danger-soft p-3">
          <h3 className="mb-1.5 font-semibold text-danger">Esto es lo que se elimina</h3>
          {summary ? (
            <ul className="list-disc space-y-0.5 pl-5">
              {describePatientRecordContents(summary.contents).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : error ? null : (
            <p className="text-ink-soft">Contando lo que tiene este paciente…</p>
          )}
        </section>

        <p className="flex items-start gap-2 text-ink-soft">
          <Scale size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            Antes de seguir: puede que tengas la obligación legal de conservar la historia clínica durante un
            tiempo después de terminar la atención. Si tienes dudas, archiva en lugar de eliminar.
          </span>
        </p>

        <div className="flex flex-wrap gap-2">
          {archived ? null : (
            <button type="button" onClick={onArchiveInstead} disabled={pending} className={`${BTN_OUTLINE} inline-flex items-center gap-1.5`}>
              <Archive size={15} aria-hidden="true" />
              Archivar en su lugar
            </button>
          )}
          <Link href={`/pacientes/${patientId}/exportar`} className={`${BTN_OUTLINE} inline-flex items-center gap-1.5`}>
            <FileDown size={15} aria-hidden="true" />
            Exportar el expediente antes
          </Link>
        </div>
        <p className="text-xs text-ink-soft">
          Archivar lo quita de tu lista sin borrar nada. Para guardar una copia de toda la consulta, usa «Crear
          respaldo cifrado…» en el menú del programa.
        </p>

        <label className="block">
          <span className="mb-1 block font-semibold">
            Para confirmar, escribe el nombre del paciente: <span className="font-normal">{fullName}</span>
          </span>
          <input
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') confirmDelete();
            }}
            autoComplete="off"
            spellCheck={false}
            aria-label="Nombre del paciente que vas a eliminar"
            className={INPUT_CLASS}
          />
        </label>

        {error ? (
          <p role="alert" className="font-medium text-danger">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={pending} className={BTN_OUTLINE}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={confirmDelete}
            disabled={!confirmed || !summary || pending}
            className={`${BTN_DANGER} inline-flex items-center gap-1.5 disabled:opacity-40`}
          >
            <Trash2 size={15} aria-hidden="true" />
            {pending ? 'Eliminando…' : 'Mover a la papelera'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
