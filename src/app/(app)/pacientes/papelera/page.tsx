import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { EmptyState, PageHeader } from '@/components/ui';
import { PATIENT_TRASH_RETENTION_DAYS } from '@/contexts/patients/domain/DeletedPatient';
import { requireClinicalRecordAccessUserId } from '@/shared/infrastructure/auth/dataOwner';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { TrashList } from './TrashList';
import { sweepPatientTrash } from './trash';

export const dynamic = 'force-dynamic';

/** Papelera de pacientes (programa de PC): lo eliminado espera aquí antes de borrarse del todo. */
export default async function PapeleraPacientesPage() {
  // Solo el profesional: un asistente no ve ni recupera expedientes eliminados.
  const ownerUserId = await requireClinicalRecordAccessUserId();
  if (!isDesktopEdition()) notFound();
  const items = await sweepPatientTrash(ownerUserId);

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href="/pacientes"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline dark:text-accent-2"
      >
        <ArrowLeft size={16} />
        Volver a pacientes
      </Link>
      <PageHeader
        title="Papelera"
        subtitle={`Los pacientes eliminados esperan aquí ${PATIENT_TRASH_RETENTION_DAYS} días. Mientras tanto puedes recuperarlos con todo su expediente; después se borran definitivamente.`}
      />
      {items.length === 0 ? (
        <EmptyState title="La papelera está vacía" description="No hay pacientes eliminados pendientes de borrarse." />
      ) : (
        <TrashList items={items} />
      )}
    </div>
  );
}
