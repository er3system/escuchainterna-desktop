'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CALENDAR_SYNC_UPDATED_EVENT, requestCalendarSync, type CalendarSyncView } from './calendarSyncView';

/**
 * Última sincronización conocida: la que pintó el servidor o, si es más
 * reciente, la que acaba de difundir `CalendarAutoSync`.
 */
export function useCalendarSyncView(initial: CalendarSyncView | null): {
  view: CalendarSyncView | null;
  syncing: boolean;
  syncNow: () => void;
} {
  const [live, setLive] = useState<CalendarSyncView | null>(null);
  const [syncing, setSyncing] = useState(false);
  const guard = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onUpdated = (event: Event): void => {
      const detail = (event as CustomEvent<CalendarSyncView | null>).detail;
      if (detail) setLive(detail);
      setSyncing(false);
      if (guard.current) clearTimeout(guard.current);
    };
    window.addEventListener(CALENDAR_SYNC_UPDATED_EVENT, onUpdated);
    return () => {
      window.removeEventListener(CALENDAR_SYNC_UPDATED_EVENT, onUpdated);
      if (guard.current) clearTimeout(guard.current);
    };
  }, []);

  const syncNow = useCallback(() => {
    setSyncing(true);
    if (guard.current) clearTimeout(guard.current);
    guard.current = setTimeout(() => setSyncing(false), 45_000);
    requestCalendarSync(true);
  }, []);

  const view = live && (!initial || live.syncedAt >= initial.syncedAt) ? live : initial;
  return { view, syncing, syncNow };
}
