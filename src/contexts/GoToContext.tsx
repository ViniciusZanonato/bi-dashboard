'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

interface GoToStatus {
  connected: boolean;
  accountName: string | null;
  principal: string | null;
  updatedAt: string | null;
  needsReconnect: boolean;
  error: string | null;
}

interface GoToReportsPayload {
  calls?: { items?: any[] };
  userActivity?: { items?: any[] };
  users?: { users?: any[] };
}

interface GoToContextType {
  isAuthenticated: boolean;
  isAuthenticating: boolean;
  status: GoToStatus | null;
  login: () => Promise<void>;
  logout: () => void;
  refreshStatus: () => Promise<void>;
  getCalls: (params: Record<string, string | number>) => Promise<any>;
  getUserActivity: (params?: Record<string, string | number>) => Promise<any>;
  listUsers: (params?: Record<string, string | number>) => Promise<any>;
}

const disconnectedStatus: GoToStatus = {
  connected: false,
  accountName: null,
  principal: null,
  updatedAt: null,
  needsReconnect: false,
  error: null,
};

const GoToContext = createContext<GoToContextType>({
  isAuthenticated: false,
  isAuthenticating: false,
  status: disconnectedStatus,
  login: async () => {},
  logout: () => {},
  refreshStatus: async () => {},
  getCalls: async () => ({ items: [] }),
  getUserActivity: async () => ({ items: [] }),
  listUsers: async () => ({ users: [] }),
});

const daysFromParams = (params?: Record<string, string | number>) => {
  const candidates = [params?.days, params?.rangeDays].map(Number).filter(Number.isFinite);
  if (candidates.some((value) => value === 30)) return 30;
  if (candidates.some((value) => value === 14)) return 14;

  const startRaw = String(params?.startTime || params?.startDateTime || params?.startDate || params?.from || '');
  const endRaw = String(params?.endTime || params?.endDateTime || params?.endDate || params?.to || '');
  const start = startRaw ? new Date(startRaw).getTime() : 0;
  const end = endRaw ? new Date(endRaw).getTime() : Date.now();
  if (Number.isFinite(start) && start > 0 && Number.isFinite(end)) {
    const diffDays = Math.ceil(Math.max(1, end - start) / 86400_000);
    if (diffDays > 14) return 30;
    if (diffDays > 7) return 14;
  }

  return 7;
};

const cacheKeyFromParams = (params?: Record<string, string | number>) => {
  const days = daysFromParams(params);
  const keyParts = new URLSearchParams({ days: String(days) });
  ['startTime', 'endTime', 'startDate', 'endDate', 'startHour', 'endHour', 'sector', 'group', 'direction'].forEach((key) => {
    const value = params?.[key];
    if (value !== undefined && value !== null && String(value).trim()) keyParts.set(key, String(value));
  });
  return keyParts.toString();
};

export const GoToProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<GoToStatus | null>(null);
  const [isStatusLoading, setIsStatusLoading] = useState(true);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const reportsCache = useRef<Map<string, Promise<GoToReportsPayload>>>(new Map());

  const refreshStatus = useCallback(async () => {
    setIsStatusLoading(true);
    try {
      const response = await fetch('/api/goto/status', { cache: 'no-store' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Falha ao consultar status GoTo.');
      setStatus({
        connected: Boolean(payload.connected),
        accountName: payload.accountName || null,
        principal: payload.principal || null,
        updatedAt: payload.updatedAt || null,
        needsReconnect: Boolean(payload.needsReconnect),
        error: payload.error || null,
      });
    } catch (error) {
      setStatus({
        ...disconnectedStatus,
        needsReconnect: true,
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setIsStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const login = useCallback(async () => {
    setIsAuthenticating(true);
    window.location.href = '/api/goto/auth?next=/dashboard/goto';
  }, []);

  const logout = useCallback(() => {
    reportsCache.current.clear();
    void fetch('/api/goto/disconnect', { method: 'POST' })
      .then(() => refreshStatus())
      .catch((error) => {
        setStatus({
          ...disconnectedStatus,
          needsReconnect: true,
          error: error instanceof Error ? error.message : String(error),
        });
      });
  }, [refreshStatus]);

  const loadReports = useCallback(async (params?: Record<string, string | number>) => {
    const cacheKey = cacheKeyFromParams(params);
    const cached = reportsCache.current.get(cacheKey);
    if (cached) return cached;

    const promise = fetch(`/api/goto/calls?${cacheKey}`, { cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || payload.ok === false) throw new Error(payload.error || 'Falha ao carregar relatorios GoTo.');
        return payload as GoToReportsPayload;
      })
      .catch((error) => {
        reportsCache.current.delete(cacheKey);
        throw error;
      });

    reportsCache.current.set(cacheKey, promise);
    return promise;
  }, []);

  const value = useMemo<GoToContextType>(() => ({
    isAuthenticated: Boolean(status?.connected && !status.needsReconnect),
    isAuthenticating: isAuthenticating || isStatusLoading,
    status,
    login,
    logout,
    refreshStatus,
    getCalls: async (params) => {
      const payload = await loadReports(params);
      return payload.calls || { items: [] };
    },
    getUserActivity: async (params) => {
      const payload = await loadReports(params);
      return payload.userActivity || { items: [] };
    },
    listUsers: async (params) => {
      const payload = await loadReports(params);
      return payload.users || { users: [] };
    },
  }), [isAuthenticating, isStatusLoading, loadReports, login, logout, refreshStatus, status]);

  return <GoToContext.Provider value={value}>{children}</GoToContext.Provider>;
};

export const useGoTo = () => useContext(GoToContext);
