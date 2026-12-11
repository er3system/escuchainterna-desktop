import { CheckCircle2 } from 'lucide-react';

/** Marca de paso del asistente: número mientras falta, visto cuando está hecho. */
export function StepMark({ done, number }: { done: boolean; number: number }) {
  return done ? (
    <CheckCircle2 size={24} className="mt-0.5 shrink-0 text-success" aria-label="Paso completado" />
  ) : (
    <span
      aria-label="Paso pendiente"
      className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line bg-bg text-xs font-bold text-ink-soft"
    >
      {number}
    </span>
  );
}
