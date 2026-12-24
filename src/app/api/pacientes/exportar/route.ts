import { ExportPatientsCsv } from '@/contexts/patients/application/export-patients-csv/ExportPatientsCsv';
import { SqlitePatientRepository } from '@/contexts/patients/infrastructure/persistence/SqlitePatientRepository';
import { getActiveAppSessionContext } from '@/shared/infrastructure/auth/dataOwner';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Descarga la cartera del dueño en CSV; se genera al pedirla, no al abrir la lista. */
export async function GET(): Promise<Response> {
  const context = await getActiveAppSessionContext();
  if (!context) return new Response('No autorizado', { status: 401 });
  // Igual que la lista: el profesor supervisa y no tiene cartera propia.
  if (context.role === 'professor') return new Response('No autorizado', { status: 403 });
  const csv = await new ExportPatientsCsv(new SqlitePatientRepository(context.dataOwnerUserId)).exportAll();
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="pacientes.csv"',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
