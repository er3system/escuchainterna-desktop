/**
 * Registro de lo que la pantalla abierta aún no ha guardado. Módulo puro del navegador.
 *
 * El programa de PC lo consulta antes de cerrar la ventana, respaldar, sincronizar o recargar
 * (`desktop/pending-work.cjs`): la ventana nativa no pasa por `beforeunload`, así que sin esto
 * se perdería lo escrito en el último segundo.
 */
export interface PendingWork {
  hasPending(): boolean;
  /** Guarda lo pendiente. `true` solo si no queda nada sin guardar. */
  flush(): Promise<boolean>;
}

const sources = new Set<PendingWork>();

export function hasPendingSaves(): boolean {
  return [...sources].some((source) => source.hasPending());
}

/** Guarda todo lo pendiente de la pantalla; `false` si algo no se pudo guardar. */
export async function flushPendingSaves(): Promise<boolean> {
  const results = await Promise.all([...sources].map((source) => source.flush().catch(() => false)));
  return results.every(Boolean);
}

/** Da de alta un editor y devuelve cómo darlo de baja (cuando ya terminó de guardar). */
export function registerPendingSaves(source: PendingWork): () => void {
  sources.add(source);
  if (typeof window !== 'undefined') {
    Object.assign(window, { escuchaPendingSaves: { has: hasPendingSaves, flush: flushPendingSaves } });
  }
  return () => {
    // Al salir de la pantalla puede quedar un guardado en vuelo: sigue contando hasta que termine.
    if (!source.hasPending()) {
      sources.delete(source);
      return;
    }
    void source
      .flush()
      .catch(() => false)
      .finally(() => sources.delete(source));
  };
}
