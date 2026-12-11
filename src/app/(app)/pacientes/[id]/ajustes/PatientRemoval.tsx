'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Archive, ArchiveRestore, Trash2 } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { archivePatientFromMenuAction, reactivatePatientFromMenuAction } from '../../actions';
import { DeletePatientDialog } from '../../DeletePatientDialog';
import { recoverDeletedPatientAction } from '../../papelera/actions';

/** Archiva desde la ficha: nada se borra y el mismo aviso permite deshacerlo. */
export function ArchivePatient({ patientId, fullName }: { patientId: string; fullName: string }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  async function undo() {
    const result = await reactivatePatientFromMenuAction(patientId);
    if (result.ok) toast.success(`${fullName} vuelve a tu lista de pacientes.`);
    else toast.error(result.error ?? 'No se pudo deshacer.');
    router.refresh();
  }

  function archive() {
    startTransition(async () => {
      const result = await archivePatientFromMenuAction(patientId);
      if (!result.ok) {
        toast.error(result.error ?? 'No se pudo archivar al paciente.');
        return;
      }
      toast.success(`Se archivó a ${fullName}. Sigue en «Archivados», con todo su expediente.`, {
        label: 'Deshacer',
        onSelect: () => void undo(),
      });
      router.push('/pacientes');
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      disabled={pending}
      onClick={archive}
      className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink transition hover:bg-bg disabled:opacity-60"
    >
      <Archive size={16} aria-hidden="true" />
      {pending ? 'Archivando…' : 'Archivar paciente'}
    </button>
  );
}

/** Devuelve a la lista de activos a un paciente archivado. */
export function ReactivatePatient({ patientId }: { patientId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  function reactivate() {
    startTransition(async () => {
      const result = await reactivatePatientFromMenuAction(patientId);
      if (result.ok) toast.success('El paciente vuelve a tu lista de activos.');
      else toast.error(result.error ?? 'No se pudo reactivar al paciente.');
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      disabled={pending}
      onClick={reactivate}
      className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink transition hover:bg-bg disabled:opacity-60"
    >
      <ArchiveRestore size={16} aria-hidden="true" />
      {pending ? 'Reactivando…' : 'Reactivar paciente'}
    </button>
  );
}

/** «Eliminar paciente» desde su ficha: el mismo diálogo de confirmación que en la lista. */
export function TrashPatient({
  patientId,
  fullName,
  archived,
}: {
  patientId: string;
  fullName: string;
  archived: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);

  async function undo() {
    const result = await recoverDeletedPatientAction(patientId);
    if (result.ok) toast.success(`${fullName} vuelve a tu consulta, con todo su expediente.`);
    else toast.error(result.error ?? 'No se pudo deshacer.');
    router.refresh();
  }

  async function archiveInstead() {
    setOpen(false);
    const result = await archivePatientFromMenuAction(patientId);
    if (result.ok) {
      toast.success(`Se archivó a ${fullName}. Sigue en «Archivados», con todo su expediente.`);
      router.push('/pacientes');
    } else {
      toast.error(result.error ?? 'No se pudo archivar al paciente.');
    }
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-lg border border-danger/40 px-4 py-2 text-sm font-semibold text-danger transition-colors hover:bg-danger/10"
      >
        <Trash2 size={16} aria-hidden="true" />
        Eliminar paciente…
      </button>
      {open ? (
        <DeletePatientDialog
          patientId={patientId}
          fullName={fullName}
          archived={archived}
          onClose={() => setOpen(false)}
          onArchiveInstead={() => void archiveInstead()}
          onDeleted={(retentionDays) => {
            setOpen(false);
            toast.info(`${fullName} está en la papelera. Se borrará definitivamente en ${retentionDays} días.`, {
              label: 'Deshacer',
              onSelect: () => void undo(),
            });
            router.push('/pacientes');
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
