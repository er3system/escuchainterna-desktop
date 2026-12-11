'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Archive, ArchiveRestore, CalendarPlus, FolderOpen, Pencil, Trash2 } from 'lucide-react';
import { MoreMenu, type MoreMenuItem } from '@/components/MoreMenu';
import { useToast } from '@/components/Toast';
import { archivePatientFromMenuAction, reactivatePatientFromMenuAction } from './actions';
import { DeletePatientDialog } from './DeletePatientDialog';
import { recoverDeletedPatientAction } from './papelera/actions';
import { patientRowActions, type PatientRowActionKey, type PatientRowViewer } from './patientRowActions';

const ICONS: Record<PatientRowActionKey, MoreMenuItem['icon']> = {
  abrir: <FolderOpen />,
  editar: <Pencil />,
  agendar: <CalendarPlus />,
  archivar: <Archive />,
  reactivar: <ArchiveRestore />,
  eliminar: <Trash2 />,
};

/**
 * Menú «⋯» de un paciente en la lista (también con clic derecho sobre su fila). Reúne lo
 * que ya se podía hacer desde la ficha —abrir, editar, agendar, archivar o reactivar— y
 * eliminar, que siempre pasa por su diálogo de confirmación.
 */
export function PatientRowMenu({
  patientId,
  fullName,
  archived,
  viewer,
}: {
  patientId: string;
  fullName: string;
  archived: boolean;
  viewer: PatientRowViewer;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);

  /** Lo que se puede deshacer se deshace desde el propio aviso, sin buscar al paciente. */
  async function undo(work: () => Promise<{ ok: boolean; error?: string }>, done: string) {
    const result = await work();
    if (result.ok) toast.success(done);
    else toast.error(result.error ?? 'No se pudo deshacer.');
    router.refresh();
  }

  async function archive() {
    setBusy(true);
    const result = await archivePatientFromMenuAction(patientId);
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error ?? 'No se pudo archivar al paciente.');
      return;
    }
    toast.success(`Se archivó a ${fullName}. Sigue en «Archivados», con todo su expediente.`, {
      label: 'Deshacer',
      onSelect: () => void undo(() => reactivatePatientFromMenuAction(patientId), `${fullName} vuelve a tu lista de pacientes.`),
    });
    router.refresh();
  }

  async function reactivate() {
    setBusy(true);
    const result = await reactivatePatientFromMenuAction(patientId);
    setBusy(false);
    if (result.ok) toast.success(`${fullName} vuelve a tu lista de pacientes.`);
    else toast.error(result.error ?? 'No se pudo reactivar al paciente.');
    router.refresh();
  }

  function deleted(retentionDays: number) {
    setDeleting(false);
    toast.info(`${fullName} está en la papelera. Se borrará definitivamente en ${retentionDays} días.`, {
      label: 'Deshacer',
      onSelect: () => void undo(() => recoverDeletedPatientAction(patientId), `${fullName} vuelve a tu consulta, con todo su expediente.`),
    });
    router.refresh();
  }

  const run: Partial<Record<PatientRowActionKey, () => void>> = {
    archivar: () => void archive(),
    reactivar: () => void reactivate(),
    eliminar: () => setDeleting(true),
  };

  const items: MoreMenuItem[] = patientRowActions({ id: patientId, archived }, viewer).map((action) => ({
    label: action.label,
    icon: ICONS[action.key],
    href: action.href,
    onSelect: run[action.key],
    disabled: busy,
    tone: action.destructive ? 'danger' : undefined,
    separated: action.destructive,
  }));

  return (
    <>
      <MoreMenu label={`Acciones de ${fullName}`} items={items} contextMenuWithin="tr" />
      {deleting ? (
        <DeletePatientDialog
          patientId={patientId}
          fullName={fullName}
          archived={archived}
          onClose={() => setDeleting(false)}
          onDeleted={deleted}
          onArchiveInstead={() => {
            setDeleting(false);
            void archive();
          }}
        />
      ) : null}
    </>
  );
}
