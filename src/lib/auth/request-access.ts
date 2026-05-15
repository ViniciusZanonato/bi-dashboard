import 'server-only';

import { NextRequest, NextResponse } from 'next/server';
import { resolveProfileAccess, type ResolvedProfileAccess } from '@/lib/access-control';
import { getAppSession } from '@/lib/auth/session';
import { getSupabaseServiceClient } from '@/lib/supabase/server';

const PROFILE_ACCESS_SELECT = 'id,email,login,name,role,function_key,function_name,dashboard_permissions,can_manage_users,active';

export interface AppRequestAccess {
  session: { id: string; email: string };
  profile: Record<string, unknown>;
  access: ResolvedProfileAccess;
}

export function unauthorizedJson(message = 'Não autorizado') {
  return NextResponse.json({ ok: false, error: message }, { status: 401 });
}

export function forbiddenJson(message = 'Sem permissão para este recurso.') {
  return NextResponse.json({ ok: false, error: message }, { status: 403 });
}

export async function getAppRequestAccess(request: NextRequest): Promise<AppRequestAccess | null> {
  const session = getAppSession(request);
  if (!session) return null;

  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_ACCESS_SELECT)
    .eq('id', session.id)
    .maybeSingle();

  if (error) throw error;
  if (!data || data.active === false) return null;

  return {
    session,
    profile: data as Record<string, unknown>,
    access: resolveProfileAccess(data as Record<string, unknown>),
  };
}
