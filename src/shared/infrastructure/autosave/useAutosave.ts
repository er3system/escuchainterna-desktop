'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AutosaveQueue, type AutosaveResult, type AutosaveStatus } from './AutosaveQueue';
import { registerPendingSaves } from './pendingSaves';

/**
 * Autoguardado de un editor. Guarda al dejar de escribir, al ocultar la ventana y al salir de
 * la pantalla; si se intenta recargar con algo sin guardar, el navegador avisa.
 */
export function useAutosave(save: (keys: ReadonlySet<string>) => Promise<AutosaveResult>) {
  const [status, setStatus] = useState<AutosaveStatus>('idle');
  const [error, setError] = useState('');
  const latestSave = useRef(save);
  latestSave.current = save;
  const queue = useRef<AutosaveQueue | null>(null);
  queue.current ??= new AutosaveQueue(
    (keys) => latestSave.current(keys),
    (next, message) => {
      setStatus(next);
      setError(message);
    },
  );

  useEffect(() => {
    const current = queue.current!;
    const unregister = registerPendingSaves(current);
    const onHide = () => {
      if (document.visibilityState === 'hidden') void current.flush();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!current.hasPending()) return;
      void current.flush();
      event.preventDefault();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
      unregister();
    };
  }, []);

  const mark = useCallback((key: string) => queue.current!.mark(key), []);
  const flush = useCallback(() => queue.current!.flush(), []);
  return { status, error, mark, flush };
}
