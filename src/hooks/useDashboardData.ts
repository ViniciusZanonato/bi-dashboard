'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { DashboardData } from '@/types/dashboard';
import { getSupabaseClient } from '@/lib/supabase/client';
import { DASHBOARD_REALTIME_CHANNEL, DASHBOARD_REALTIME_EVENTS } from '@/lib/realtime/dashboard-events';

const REFRESH_INTERVAL_MS = 5 * 60 * 1000; // fallback
const REALTIME_DEBOUNCE_MS = 750;

interface UseDashboardDataOptions {
  scope?: 'tv';
  initialSetor?: 'extensao' | 'vestibular' | 'all';
}

export function useDashboardData(options: UseDashboardDataOptions = {}) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefetching, setIsRefetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [setor, setSetor] = useState<'extensao' | 'vestibular' | 'all'>(options.initialSetor ?? 'extensao');
  const setorRef = useRef(setor);
  const isFetchingRef = useRef(false);
  const pendingFetchRef = useRef(false);
  const realtimeDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setorRef.current = setor;
  }, [setor]);

  const fetchData = useCallback(async (isManual = false) => {
    if (isFetchingRef.current) {
      pendingFetchRef.current = true;
      return;
    }

    isFetchingRef.current = true;
    let forceNextFetch = isManual;

    try {
      do {
        pendingFetchRef.current = false;

        try {
          if (forceNextFetch) setIsRefetching(true);
          setError(null);

          const scopeParam = options.scope === 'tv' ? '&scope=tv' : '';
          const currentSetor = setorRef.current;
          const response = await fetch(`/api/dashboard?setor=${currentSetor}${scopeParam}${forceNextFetch ? '&force=true' : ''}`, {
            cache: 'no-store',
          });
          if (!response.ok) {
            throw new Error(`Erro na API: ${response.statusText}`);
          }
          const dashboard = await response.json();
          setData(dashboard);
          setLastUpdated(new Date());
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Erro desconhecido';
          setError(msg);
          console.error('[useDashboardData] Erro:', msg);
          pendingFetchRef.current = false;
        } finally {
          forceNextFetch = false;
        }
      } while (pendingFetchRef.current);
    } finally {
      setIsLoading(false);
      setIsRefetching(false);
      isFetchingRef.current = false;
    }
  }, [options.scope]);

  useEffect(() => {
    void fetchData();
    const interval = setInterval(() => void fetchData(), REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [fetchData, setor]);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) return;

    const scheduleRealtimeRefresh = () => {
      if (realtimeDebounceRef.current) clearTimeout(realtimeDebounceRef.current);
      realtimeDebounceRef.current = setTimeout(() => {
        realtimeDebounceRef.current = null;
        void fetchData(true);
      }, REALTIME_DEBOUNCE_MS);
    };

    const channel = client.channel(DASHBOARD_REALTIME_CHANNEL);
    DASHBOARD_REALTIME_EVENTS.forEach((event) => {
      channel.on('broadcast', { event }, scheduleRealtimeRefresh);
    });

    channel.subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn(`[Realtime] Canal ${DASHBOARD_REALTIME_CHANNEL}: ${status}`);
        }
      });

    return () => {
      if (realtimeDebounceRef.current) clearTimeout(realtimeDebounceRef.current);
      void client.removeChannel(channel);
    };
  }, [fetchData]);

  return {
    data,
    isLoading,
    isRefetching,
    error,
    lastUpdated,
    setor,
    setSetor,
    refetch: () => fetchData(true),
  };
}
