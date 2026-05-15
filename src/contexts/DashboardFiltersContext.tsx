'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { currentSemesterStart, toIsoDate } from '@/lib/dashboard/filters';

export type DashboardDateMode = 'default' | 'all' | 'semester' | 'last_days' | 'fixed';

export interface DashboardDatePreference {
  mode: DashboardDateMode;
  fromDate: string;
  toDate: string;
  days: number | null;
}

export interface DashboardFilterPreferences {
  date: DashboardDatePreference;
  filters: Record<string, string[]>;
  updatedAt: string;
}

interface DashboardFiltersContextType {
  preferences: DashboardFilterPreferences;
  isReady: boolean;
  activeFilterCount: number;
  setDatePreference: (date: DashboardDatePreference) => void;
  setFilterValues: (key: string, values: Iterable<string>) => void;
  clearFilter: (key: string) => void;
  resetPreferences: () => void;
}

const STORAGE_PREFIX = 'amf:dashboard-filters:v1';

export const defaultDatePreference = (): DashboardDatePreference => ({
  mode: 'default',
  fromDate: '',
  toDate: '',
  days: null,
});

export const defaultDashboardFilterPreferences = (): DashboardFilterPreferences => ({
  date: defaultDatePreference(),
  filters: {},
  updatedAt: '',
});

export function getEffectiveDashboardDateRange(date: DashboardDatePreference): { fromDate: string; toDate: string } | null {
  if (date.mode === 'default') return null;
  if (date.mode === 'all') return { fromDate: '', toDate: '' };
  if (date.mode === 'semester') return { fromDate: toIsoDate(currentSemesterStart()), toDate: '' };
  if (date.mode === 'fixed') return { fromDate: date.fromDate || '', toDate: date.toDate || '' };
  if (date.mode === 'last_days' && date.days && date.days > 0) {
    const end = new Date();
    end.setHours(0, 0, 0, 0);
    const start = new Date(end);
    start.setDate(start.getDate() - date.days + 1);
    return { fromDate: toIsoDate(start), toDate: toIsoDate(end) };
  }
  return null;
}

function normalizeValues(values: Iterable<string>) {
  return Array.from(new Set(Array.from(values).map((value) => String(value || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

function normalizePreferences(value: unknown): DashboardFilterPreferences {
  const fallback = defaultDashboardFilterPreferences();
  if (!value || typeof value !== 'object') return fallback;
  const raw = value as Partial<DashboardFilterPreferences>;
  const rawDate = raw.date || {};
  const mode = ['default', 'all', 'semester', 'last_days', 'fixed'].includes(String((rawDate as any).mode))
    ? (rawDate as DashboardDatePreference).mode
    : 'default';

  const filters = Object.entries(raw.filters || {}).reduce<Record<string, string[]>>((acc, [key, values]) => {
    if (!Array.isArray(values)) return acc;
    const normalized = normalizeValues(values.map(String));
    if (normalized.length > 0) acc[key] = normalized;
    return acc;
  }, {});

  return {
    date: {
      mode,
      fromDate: String((rawDate as any).fromDate || ''),
      toDate: String((rawDate as any).toDate || ''),
      days: Number.isFinite(Number((rawDate as any).days)) && Number((rawDate as any).days) > 0
        ? Math.trunc(Number((rawDate as any).days))
        : null,
    },
    filters,
    updatedAt: String(raw.updatedAt || ''),
  };
}

const DashboardFiltersContext = createContext<DashboardFiltersContextType | undefined>(undefined);

export function DashboardFiltersProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const storageKey = user?.id ? `${STORAGE_PREFIX}:${user.id}` : null;
  const [preferences, setPreferences] = useState<DashboardFilterPreferences>(() => defaultDashboardFilterPreferences());
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    setIsReady(false);
    if (!storageKey) {
      setPreferences(defaultDashboardFilterPreferences());
      setIsReady(true);
      return;
    }

    try {
      const raw = window.localStorage.getItem(storageKey);
      setPreferences(raw ? normalizePreferences(JSON.parse(raw)) : defaultDashboardFilterPreferences());
    } catch {
      setPreferences(defaultDashboardFilterPreferences());
    } finally {
      setIsReady(true);
    }
  }, [storageKey]);

  const persist = useCallback((next: DashboardFilterPreferences) => {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    setPreferences(stamped);
    if (storageKey) window.localStorage.setItem(storageKey, JSON.stringify(stamped));
  }, [storageKey]);

  const setDatePreference = useCallback((date: DashboardDatePreference) => {
    persist({ ...preferences, date });
  }, [persist, preferences]);

  const setFilterValues = useCallback((key: string, values: Iterable<string>) => {
    const normalized = normalizeValues(values);
    const filters = { ...preferences.filters };
    if (normalized.length > 0) filters[key] = normalized;
    else delete filters[key];
    persist({ ...preferences, filters });
  }, [persist, preferences]);

  const clearFilter = useCallback((key: string) => {
    const filters = { ...preferences.filters };
    delete filters[key];
    persist({ ...preferences, filters });
  }, [persist, preferences]);

  const resetPreferences = useCallback(() => {
    const next = defaultDashboardFilterPreferences();
    setPreferences(next);
    if (storageKey) window.localStorage.removeItem(storageKey);
  }, [storageKey]);

  const activeFilterCount = useMemo(() => {
    const dateCount = preferences.date.mode === 'default' ? 0 : 1;
    return dateCount + Object.keys(preferences.filters).length;
  }, [preferences]);

  return (
    <DashboardFiltersContext.Provider value={{ preferences, isReady, activeFilterCount, setDatePreference, setFilterValues, clearFilter, resetPreferences }}>
      {children}
    </DashboardFiltersContext.Provider>
  );
}

export function useDashboardFilterPreferences() {
  const context = useContext(DashboardFiltersContext);
  if (!context) throw new Error('useDashboardFilterPreferences must be used within DashboardFiltersProvider');
  return context;
}
