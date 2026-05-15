import 'server-only';

import { NextRequest } from 'next/server';
import { getAppSession } from '@/lib/auth/session';
import { getSupabaseServiceClient } from '@/lib/supabase/server';
import { resolveProfileAccess, type DashboardKey } from '@/lib/access-control';
import type { TvSettingsScope } from '@/lib/tv-settings';

export interface TvAdminActor {
  id: string;
  email: string;
  name: string;
  dashboards: DashboardKey[];
  canManageUsers: boolean;
}

const TV_SCOPE_PERMISSION: Record<TvSettingsScope, DashboardKey> = {
  marketing: 'tv-marketing',
  vestibular: 'tv-vestibular',
  extensao: 'tv-extensao',
};

export function canManageTvScope(actor: Pick<TvAdminActor, 'dashboards' | 'canManageUsers'>, scope: TvSettingsScope): boolean {
  return actor.canManageUsers || actor.dashboards.includes('config') || actor.dashboards.includes(TV_SCOPE_PERMISSION[scope]);
}

export async function getTvAdminActor(request: NextRequest, scope?: TvSettingsScope): Promise<TvAdminActor | null> {
  const session = getAppSession(request);
  if (!session) return null;

  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('id,email,name,function_key,function_name,dashboard_permissions,can_manage_users,role,active')
    .eq('id', session.id)
    .maybeSingle();

  if (error || !data || data.active === false) return null;
  const access = resolveProfileAccess(data as Record<string, unknown>);
  const actor = {
    id: String(data.id),
    email: String(data.email || session.email),
    name: String(data.name || data.email || session.email),
    dashboards: access.dashboards,
    canManageUsers: access.canManageUsers,
  };
  if (scope && !canManageTvScope(actor, scope)) return null;
  if (!scope && !access.canManageUsers && !access.dashboards.includes('config') && !access.dashboards.some((dashboard) => dashboard.startsWith('tv-'))) return null;

  return actor;
}
