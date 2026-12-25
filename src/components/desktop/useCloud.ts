'use client';

import { useCallback, useEffect, useState } from 'react';
import type { CloudStatus, CloudSummary } from './desktopBridge';

/** Estado de la nube según el programa. `null` fuera de él o en versiones que no la tienen. */
export function useCloud(): { cloud: CloudStatus | null; refresh: () => Promise<void> } {
  const [cloud, setCloud] = useState<CloudStatus | null>(null);
  const refresh = useCallback(async () => {
    try { setCloud((await window.escuchaDesktop?.cloudStatus?.()) ?? null); } catch { /* Se conserva lo último que se supo. */ }
  }, []);
  useEffect(() => {
    void refresh();
    // La copia avanza sola en el programa; preguntarle no sale a internet.
    const timer = setInterval(() => void refresh(), 3000);
    return () => clearInterval(timer);
  }, [refresh]);
  return { cloud, refresh };
}

/** Dónde está la última copia, para la barra de cualquier pantalla. */
export function useCloudSummary(): CloudSummary | null {
  const [summary, setSummary] = useState<CloudSummary | null>(null);
  useEffect(() => {
    const ask = window.escuchaDesktop?.cloudSummary;
    if (!ask) return;
    let current = true;
    const refresh = () => ask().then(value => { if (current) setSummary(value); }, () => { if (current) setSummary(null); });
    void refresh();
    const timer = setInterval(() => void refresh(), 5000);
    return () => { current = false; clearInterval(timer); };
  }, []);
  return summary;
}

/** Sin nubes registradas en este instalador ni una conexión previa no hay nada que ofrecer. */
export function offersCloud(cloud: CloudStatus | null): boolean {
  return Boolean(cloud && (cloud.connected || cloud.available.length));
}
