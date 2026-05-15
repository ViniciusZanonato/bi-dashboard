'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { DashboardKey, resolveProfileAccess } from '@/lib/access-control';
import { loginWithEdgeFunction } from '@/lib/auth/login';
import { getSupabaseClient } from '@/lib/supabase/client';
import { DASHBOARD_REALTIME_CHANNEL } from '@/lib/realtime/dashboard-events';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  roleKey: string;
  functionLabel: string;
  dashboards: DashboardKey[];
  canManageUsers: boolean;
}

interface AuthContextType {
  user: UserProfile | null;
  isLoading: boolean;
  login: (identifier: string, pin: string) => Promise<boolean>;
  logout: () => void;
}

const SESSION_KEY = 'amf:session:v1';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const persistStoredSession = (profile: UserProfile) => {
  localStorage.setItem(SESSION_KEY, JSON.stringify({
    id: profile.id,
    email: profile.email,
    name: profile.name,
  }));
};

const clearStoredSession = () => {
  localStorage.removeItem(SESSION_KEY);
  Object.keys(localStorage)
    .filter((key) => key.startsWith('amf:data-cache:'))
    .forEach((key) => localStorage.removeItem(key));
};

const fetchStoredSessionProfile = async (): Promise<UserProfile | null> => {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;

  let parsed: Pick<UserProfile, 'id' | 'email' | 'name'>;
  try {
    parsed = JSON.parse(raw) as Pick<UserProfile, 'id' | 'email' | 'name'>;
  } catch {
    clearStoredSession();
    return null;
  }
  if (!parsed?.id || !parsed?.email) {
    clearStoredSession();
    return null;
  }

  const response = await fetch('/api/auth/session', { cache: 'no-store' });
  const data = await response.json();
  if (!response.ok || data?.ok !== true) {
    clearStoredSession();
    return null;
  }

  const profile = data?.profile as UserProfile | undefined;
  if (!profile?.id || !profile?.email) {
    clearStoredSession();
    return null;
  }

  persistStoredSession(profile);
  return profile;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const restoreSession = async () => {
      try {
        const profile = await fetchStoredSessionProfile();
        if (!cancelled) {
          setUser(profile);
        }
      } catch {
        clearStoredSession();
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void restoreSession();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    const client = getSupabaseClient();
    if (!client) return;

    const refreshCurrentUser = async (message: unknown) => {
      const eventMessage = message && typeof message === 'object'
        ? message as { payload?: unknown }
        : {};
      const payload = eventMessage.payload && typeof eventMessage.payload === 'object'
        ? eventMessage.payload as { targetId?: unknown }
        : {};
      const targetId = String(payload.targetId || '');
      if (targetId && targetId !== user.id && targetId !== user.email) return;

      try {
        const profile = await fetchStoredSessionProfile();
        setUser(profile);
      } catch {
        clearStoredSession();
        setUser(null);
      }
    };

    const channel = client
      .channel(DASHBOARD_REALTIME_CHANNEL)
      .on('broadcast', { event: 'profile_change' }, (message) => void refreshCurrentUser(message))
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn(`[Realtime] Canal ${DASHBOARD_REALTIME_CHANNEL}: ${status}`);
        }
      });

    return () => {
      void client.removeChannel(channel);
    };
  }, [user?.email, user?.id]);

  const login = async (identifier: string, pin: string): Promise<boolean> => {
    try {
      const raw = identifier.trim();
      const typedPin = pin;
      if (!raw || typedPin.length === 0) return false;

      const profileRow = await loginWithEdgeFunction(raw, typedPin);
      if (!profileRow) return false;

      const access = resolveProfileAccess(profileRow);
      const profile: UserProfile = {
        id: String(profileRow.id),
        email: String(profileRow.email || profileRow.login || raw),
        name: String(profileRow.name || profileRow.login || 'Usuário'),
        roleKey: access.functionKey,
        functionLabel: access.functionLabel,
        dashboards: access.dashboards,
        canManageUsers: access.canManageUsers,
      };

      setUser(profile);
      persistStoredSession(profile);

      return true;
    } catch (err) {
      throw err instanceof Error ? err : new Error('Falha ao autenticar.');
    }
  };

  const logout = () => {
    setUser(null);
    clearStoredSession();
    void fetch('/api/auth/logout', { method: 'POST' });
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
