'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { getSupabaseClient } from '@/lib/supabase/client';
import { inferClientDataScopes } from '@/lib/auth/dashboard-data-scope';
import type { MarketingProject } from '@/lib/marketing/projects';
import { DASHBOARD_REALTIME_CHANNEL, DASHBOARD_REALTIME_EVENTS } from '@/lib/realtime/dashboard-events';

interface DataRefreshOptions {
  fromDate?: string;
  toDate?: string;
  allDates?: boolean;
}

interface DataContextType {
  leads: any[];
  leadsVestibular: any[];
  metaAds: any[];
  metaCampaigns: any[];
  metaAccounts: any[];
  metaPixels: any[];
  metaPixelEvents: any[];
  metaSource: string;
  metaSyncError: string | null;
  metaPixelSyncError: string | null;
  config: Record<string, string>;
  tvSettings: TvRuntimeSettings | null;
  isLoading: boolean;
  lastUpdated: Date | null;
  refreshData: (options?: DataRefreshOptions) => Promise<void>;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

interface TvRuntimeSettings {
  scope: 'marketing' | 'vestibular' | 'extensao';
  dateStart: string;
  dateEnd: string;
  excludedKeys: string[];
  rankingExcludedKeys?: string[];
  activeCampaignKeys?: string[];
  vestibularGoalTotal?: number;
  vestibularFrontGoals?: Record<string, number>;
  marketingProjects?: MarketingProject[];
  updatedAt: string;
  updatedBy: string | null;
}

interface DataProviderProps {
  children: React.ReactNode;
  tvScope?: 'marketing';
}

const getCacheKey = (tvScope?: string) => `amf:data-cache:v4:${tvScope || 'default'}`;
const REFRESH_INTERVAL_MS = 5 * 60 * 1000; // fallback
const REALTIME_DEBOUNCE_MS = 750;

type CachedData = {
  ts: number;
  leads: any[];
  leadsVestibular: any[];
  metaAds: any[];
  metaCampaigns: any[];
  metaPixels: any[];
  metaPixelEvents: any[];
  metaSource: string;
  config: Record<string, string>;
};

function extractConfig(payload: any): Record<string, string> {
  const configFromRecord = payload?.config;
  if (configFromRecord && typeof configFromRecord === 'object' && !Array.isArray(configFromRecord)) {
    const entries = Object.entries(configFromRecord)
      .filter(([key]) => key)
      .map(([key, value]) => [String(key), String(value ?? '')] as const);
    if (entries.length > 0) return Object.fromEntries(entries);
  }

  const configFromRows: Record<string, string> = {};
  for (const row of payload?.configRows ?? []) {
    if (!row?.param) continue;
    configFromRows[String(row.param)] = String(row.value ?? '');
  }
  return configFromRows;
}

const readCache = (cacheKey: string): CachedData | null => {
  try {
    localStorage.removeItem(cacheKey);
  } catch {
    // private mode
  }
  return null;
};

const writeCache = (cacheKey: string, data: Omit<CachedData, 'ts'>) => {
  void data;
  try {
    localStorage.removeItem(cacheKey);
  } catch {
    // private mode
  }
};

export const DataProvider: React.FC<DataProviderProps> = ({ children, tvScope }) => {
  const cacheKey = getCacheKey(tvScope);
  const pathname = usePathname();
  const currentPathname = pathname ?? '';
  const dataScopes = useMemo(() => inferClientDataScopes(currentPathname, tvScope), [currentPathname, tvScope]);
  const cached = typeof window !== 'undefined' ? readCache(cacheKey) : null;
  const [leads, setLeads] = useState<any[]>(cached?.leads ?? []);
  const [leadsVestibular, setLeadsVestibular] = useState<any[]>(cached?.leadsVestibular ?? []);
  const [metaAds, setMetaAds] = useState<any[]>(cached?.metaAds ?? []);
  const [metaCampaigns, setMetaCampaigns] = useState<any[]>(cached?.metaCampaigns ?? []);
  const [metaAccounts, setMetaAccounts] = useState<any[]>([]);
  const [metaPixels, setMetaPixels] = useState<any[]>(cached?.metaPixels ?? []);
  const [metaPixelEvents, setMetaPixelEvents] = useState<any[]>(cached?.metaPixelEvents ?? []);
  const [metaSource, setMetaSource] = useState<string>(cached?.metaSource ?? 'empty');
  const [metaSyncError, setMetaSyncError] = useState<string | null>(null);
  const [metaPixelSyncError, setMetaPixelSyncError] = useState<string | null>(null);
  const [config, setConfig] = useState<Record<string, string>>(cached?.config ?? {});
  const [tvSettings, setTvSettings] = useState<TvRuntimeSettings | null>(null);
  const [isLoading, setIsLoading] = useState(!cached);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const isFetchingRef = useRef(false);
  const pendingRefreshRef = useRef(false);
  const pendingRefreshOptionsRef = useRef<DataRefreshOptions | undefined>(undefined);
  const realtimeDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshData = useCallback(async (options: DataRefreshOptions = {}) => {
    if (isFetchingRef.current) {
      pendingRefreshRef.current = true;
      pendingRefreshOptionsRef.current = options;
      return;
    }

    isFetchingRef.current = true;
    let activeOptions = options;

    try {
      do {
        pendingRefreshRef.current = false;
        pendingRefreshOptionsRef.current = undefined;

        try {
          const leadsParams = new URLSearchParams();
          const metaParams = new URLSearchParams();
          const pixelParams = new URLSearchParams();

          if (tvScope) {
            leadsParams.set('scope', 'tv');
            leadsParams.set('tvScope', tvScope);
            metaParams.set('scope', 'tv');
            metaParams.set('tvScope', tvScope);
            pixelParams.set('scope', 'tv');
            pixelParams.set('tvScope', tvScope);
          }

          if (dataScopes.leads) {
            leadsParams.set('accessScope', dataScopes.leads);
          }

          if (activeOptions.allDates) {
            metaParams.set('allDates', '1');
            pixelParams.set('allDates', '1');
          } else {
            if (activeOptions.fromDate) metaParams.set('fromDate', activeOptions.fromDate);
            if (activeOptions.toDate) metaParams.set('toDate', activeOptions.toDate);
            if (activeOptions.fromDate) pixelParams.set('fromDate', activeOptions.fromDate);
            if (activeOptions.toDate) pixelParams.set('toDate', activeOptions.toDate);
          }

          const [leadsResult, metaResult, pixelResult] = await Promise.allSettled([
            dataScopes.leads
              ? fetch(`/api/leads?${leadsParams.toString()}`, { cache: 'no-store' })
              : Promise.resolve(null),
            dataScopes.meta
              ? fetch(`/api/meta?${metaParams.toString()}`, { cache: 'no-store' })
              : Promise.resolve(null),
            dataScopes.meta
              ? fetch(`/api/meta/pixels?${pixelParams.toString()}`, { cache: 'no-store' })
              : Promise.resolve(null),
          ]);

          let newLeads: any[] = [];
          let newVest: any[] = [];
          let legacyMetaRows: any[] = [];
          let newMetaCampaigns: any[] = [];
          let newConfig: Record<string, string> = {};
          let newTvSettings: TvRuntimeSettings | null = null;

          if (leadsResult.status === 'fulfilled' && leadsResult.value?.ok) {
            const json = await leadsResult.value.json();
            newLeads = json.sdrRows ?? [];
            newVest = json.vestRows ?? [];
            legacyMetaRows = json.metaRows ?? [];
            newMetaCampaigns = json.metaCampaignRows ?? [];
            newConfig = extractConfig(json);
            newTvSettings = json.tvSettings ?? null;
          }

          let newMetaAds = legacyMetaRows;
          let newMetaSource = legacyMetaRows.length > 0 ? 'legacy' : 'empty';
          let newMetaAccounts: any[] = [];
          let newMetaSyncError: string | null = null;
          let newMetaPixels: any[] = [];
          let newMetaPixelEvents: any[] = [];
          let newMetaPixelSyncError: string | null = null;

          if (metaResult.status === 'fulfilled' && metaResult.value?.ok) {
            try {
              const metaJson = await metaResult.value.json();
              if (metaJson.ok && (metaJson.source === 'supabase' || metaJson.source === 'meta_api')) {
                newMetaAds = Array.isArray(metaJson.rows) ? metaJson.rows : [];
                newMetaSource = metaJson.source;
                newMetaCampaigns = Array.isArray(metaJson.campaigns) ? metaJson.campaigns : newMetaCampaigns;
                newMetaAccounts = metaJson.accounts ?? [];
              }
              if (!metaJson.ok || (metaJson.source !== 'supabase' && metaJson.source !== 'meta_api')) {
                newMetaAccounts = metaJson.accounts ?? [];
              }

              if (metaJson.metaApiError) {
                newMetaSyncError = `Meta API: ${metaJson.metaApiError}`;
              } else if (metaJson.reason && metaJson.reason !== 'no_token') {
                newMetaSyncError = `Meta: ${metaJson.reason}`;
              }
            } catch {
              // meta json parse error: keep legacy rows
            }
          }

          if (pixelResult.status === 'fulfilled' && pixelResult.value) {
            try {
              const pixelJson = await pixelResult.value.json();
              if (pixelJson.ok) {
                newMetaPixels = Array.isArray(pixelJson.pixels) ? pixelJson.pixels : [];
                newMetaPixelEvents = Array.isArray(pixelJson.events) ? pixelJson.events : [];
              } else if (pixelJson.reason) {
                newMetaPixelSyncError = `Meta Pixel: ${pixelJson.reason}`;
              } else if (pixelJson.error) {
                newMetaPixelSyncError = `Meta Pixel: ${pixelJson.error}`;
              }
            } catch {
              // pixel json parse error: keep empty pixel rows
            }
          }

          setLeads(newLeads);
          setLeadsVestibular(newVest);
          setMetaAds(newMetaAds);
          setMetaCampaigns(newMetaCampaigns);
          setMetaPixels(newMetaPixels);
          setMetaPixelEvents(newMetaPixelEvents);
          setMetaSource(newMetaSource);
          setMetaAccounts(newMetaAccounts);
          setMetaSyncError(newMetaSyncError);
          setMetaPixelSyncError(newMetaPixelSyncError);
          setConfig(newConfig);
          setTvSettings(newTvSettings);
          setLastUpdated(new Date());
          writeCache(cacheKey, {
            leads: newLeads,
            leadsVestibular: newVest,
            metaAds: newMetaAds,
            metaCampaigns: newMetaCampaigns,
            metaPixels: newMetaPixels,
            metaPixelEvents: newMetaPixelEvents,
            metaSource: newMetaSource,
            config: newConfig,
          });
        } catch (err) {
          console.error('[DataContext] Falha ao sincronizar:', err instanceof Error ? err.message : String(err));
          pendingRefreshRef.current = false;
        }

        activeOptions = pendingRefreshOptionsRef.current ?? activeOptions;
      } while (pendingRefreshRef.current);
    } finally {
      setIsLoading(false);
      isFetchingRef.current = false;
    }
  }, [cacheKey, dataScopes.leads, dataScopes.meta, tvScope]);

  useEffect(() => {
    void refreshData();
    const interval = setInterval(refreshData, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [refreshData]);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) return;

    const scheduleRealtimeRefresh = () => {
      if (realtimeDebounceRef.current) clearTimeout(realtimeDebounceRef.current);
      realtimeDebounceRef.current = setTimeout(() => {
        realtimeDebounceRef.current = null;
        void refreshData();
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
  }, [refreshData]);

  return (
    <DataContext.Provider value={{
      leads, leadsVestibular, metaAds, metaCampaigns, metaAccounts, metaPixels, metaPixelEvents,
      metaSource, metaSyncError, metaPixelSyncError, config, tvSettings, isLoading, lastUpdated, refreshData,
    }}>
      {children}
    </DataContext.Provider>
  );
};

export const useData = () => {
  const context = useContext(DataContext);
  if (context === undefined) throw new Error('useData must be used within a DataProvider');
  return context;
};
