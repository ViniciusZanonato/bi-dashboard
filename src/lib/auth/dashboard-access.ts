import {
  GOTO_DASHBOARD_KEYS,
  TV_CONFIG_DASHBOARD_KEYS,
  type DashboardKey,
  type ResolvedProfileAccess,
} from '@/lib/access-control';

export interface DashboardRouteRequirement {
  kind: 'dashboard' | 'manager' | 'unknown';
  dashboard?: DashboardKey;
}

const DASHBOARD_ROUTE_MAP: Record<string, DashboardKey> = {
  'minhas-informacoes': 'minhas-informacoes',
  comercial: 'comercial',
  consolidado: 'consolidado',
  automacoes: 'automacoes',
  goto: 'goto-geral',
  extensao: 'extensao',
  vestibular: 'vestibular',
  marketing: 'marketing',
  contratos: 'contratos',
  config: 'config',
  filtros: 'config',
};

export const LEADS_API_ALLOWED_DASHBOARDS: DashboardKey[] = [
  'extensao',
  'vestibular',
  'consolidado',
  'comercial',
  'marketing',
];

export const META_API_ALLOWED_DASHBOARDS: DashboardKey[] = [
  'marketing',
  'comercial',
];

const DASHBOARD_API_SCOPE_ACCESS: Record<'extensao' | 'vestibular' | 'all', DashboardKey[]> = {
  extensao: ['extensao', 'consolidado', 'comercial'],
  vestibular: ['vestibular', 'consolidado', 'comercial'],
  all: ['consolidado', 'comercial'],
};

export function getDashboardRouteRequirement(pathname: string): DashboardRouteRequirement | null {
  const normalizedPath = pathname.replace(/\/+$/, '') || '/';
  if (!normalizedPath.startsWith('/dashboard')) return null;
  if (
    normalizedPath === '/dashboard' ||
    normalizedPath === '/dashboard/login' ||
    normalizedPath === '/dashboard/reset-password' ||
    normalizedPath === '/dashboard/403'
  ) {
    return null;
  }

  const [, dashboardRoot, section] = normalizedPath.split('/');
  if (dashboardRoot !== 'dashboard') return null;
  if (section === 'admin') return { kind: 'manager' };

  if (section === 'goto') {
    if (normalizedPath === '/dashboard/goto') return { kind: 'dashboard', dashboard: 'goto-geral' };
    if (normalizedPath.startsWith('/dashboard/goto/extensao')) return { kind: 'dashboard', dashboard: 'goto-extensao' };
    if (normalizedPath.startsWith('/dashboard/goto/vestibular')) return { kind: 'dashboard', dashboard: 'goto-vestibular' };
    return { kind: 'unknown' };
  }

  const dashboard = DASHBOARD_ROUTE_MAP[section || ''];
  if (dashboard) return { kind: 'dashboard', dashboard };

  return { kind: 'unknown' };
}

export function hasDashboardAccess(
  access: Pick<ResolvedProfileAccess, 'dashboards' | 'canManageUsers'>,
  dashboard: DashboardKey,
): boolean {
  if (dashboard === 'goto') return access.canManageUsers || GOTO_DASHBOARD_KEYS.some((key) => access.dashboards.includes(key));
  if (dashboard === 'config') return access.canManageUsers || access.dashboards.includes('config') || TV_CONFIG_DASHBOARD_KEYS.some((key) => access.dashboards.includes(key));
  return access.canManageUsers || access.dashboards.includes(dashboard);
}

export function hasAnyDashboardAccess(
  access: Pick<ResolvedProfileAccess, 'dashboards' | 'canManageUsers'>,
  dashboards: DashboardKey[],
): boolean {
  return access.canManageUsers || dashboards.some((dashboard) => access.dashboards.includes(dashboard));
}

export function getDashboardApiAllowedDashboards(setor: 'extensao' | 'vestibular' | 'all'): DashboardKey[] {
  return DASHBOARD_API_SCOPE_ACCESS[setor];
}
