import { NextRequest, NextResponse } from 'next/server';
import { resolveProfileAccess } from '@/lib/access-control';
import { getAppSession } from '@/lib/auth/session';
import { getSupabaseServiceClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const getErrorText = (error: unknown) =>
  error instanceof Error ? error.message : typeof error === 'string' ? error : 'Falha ao carregar auditoria.';

async function requireManager(request: NextRequest) {
  const session = getAppSession(request);
  if (!session) return { response: NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 401 }) };

  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('id,email,name,function_key,function_name,dashboard_permissions,can_manage_users,active,role')
    .eq('id', session.id)
    .maybeSingle();

  if (error) throw error;
  if (!data || data.active === false) return { response: NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 401 }) };

  const access = resolveProfileAccess(data as Record<string, unknown>);
  if (!access.canManageUsers) return { response: NextResponse.json({ ok: false, error: 'Sem permissão para ver auditoria.' }, { status: 403 }) };

  return { supabase };
}

export async function GET(request: NextRequest) {
  try {
    const manager = await requireManager(request);
    if ('response' in manager) return manager.response;

    const params = request.nextUrl.searchParams;
    const status = params.get('status') || '';
    const area = params.get('area') || '';
    const action = (params.get('action') || '').slice(0, 80).replace(/[^a-z0-9_.:\- ]/gi, '');
    const from = params.get('from') || '';
    const to = params.get('to') || '';
    const limit = Math.min(Math.max(Number(params.get('limit') || 100), 1), 250);

    let query = manager.supabase
      .from('bi_audit_logs')
      .select('id,created_at,actor_email,actor_name,event_type,event_area,event_action,status,target_type,target_id,target_label,request_path,request_method,metadata,error_message')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (status) query = query.eq('status', status);
    if (area) query = query.eq('event_area', area);
    if (action) query = query.ilike('event_action', `%${action}%`);
    if (from) query = query.gte('created_at', `${from}T00:00:00.000Z`);
    if (to) query = query.lte('created_at', `${to}T23:59:59.999Z`);

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json({ ok: true, logs: data || [] }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ ok: false, error: getErrorText(error) }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
