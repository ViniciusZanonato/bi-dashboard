import type { DashboardKey } from '@/lib/access-control';

export const LEADS_ACCESS_SCOPES = ['extensao', 'vestibular', 'marketing', 'all'] as const;

export type LeadsAccessScope = (typeof LEADS_ACCESS_SCOPES)[number];

export interface ClientDataScopes {
  leads: LeadsAccessScope | null;
  meta: 'marketing' | null;
}

const LEADS_SCOPE_DASHBOARDS: Record<LeadsAccessScope, DashboardKey[]> = {
  extensao: ['extensao', 'consolidado', 'comercial'],
  vestibular: ['vestibular', 'consolidado', 'comercial'],
  marketing: [],
  all: ['consolidado', 'comercial'],
};

export function parseLeadsAccessScope(raw: string | null | undefined): LeadsAccessScope {
  const normalized = String(raw || 'all').trim().toLowerCase();
  if (
    normalized === 'extensao' ||
    normalized === 'vestibular' ||
    normalized === 'marketing' ||
    normalized === 'all'
  ) {
    return normalized;
  }
  return 'all';
}

export function getAllowedDashboardsForLeadsScope(scope: LeadsAccessScope): DashboardKey[] {
  return LEADS_SCOPE_DASHBOARDS[scope];
}

export function inferClientDataScopes(pathname: string, tvScope?: 'marketing'): ClientDataScopes {
  const normalizedPath = pathname.replace(/\/+$/, '') || '/';

  if (tvScope === 'marketing' || normalizedPath === '/marketing') {
    return { leads: 'marketing', meta: 'marketing' };
  }

  if (normalizedPath === '/extensao' || normalizedPath.startsWith('/dashboard/extensao')) {
    return { leads: 'extensao', meta: null };
  }

  if (normalizedPath === '/vestibular' || normalizedPath.startsWith('/dashboard/vestibular')) {
    return { leads: 'vestibular', meta: null };
  }

  if (normalizedPath.startsWith('/dashboard/marketing')) {
    return { leads: null, meta: 'marketing' };
  }

  if (
    normalizedPath.startsWith('/dashboard/comercial') ||
    normalizedPath.startsWith('/dashboard/consolidado') ||
    normalizedPath.startsWith('/dashboard/admin')
  ) {
    return {
      leads: 'all',
      meta: normalizedPath.startsWith('/dashboard/comercial') ? 'marketing' : null,
    };
  }

  return { leads: null, meta: null };
}
