import { NextRequest, NextResponse } from 'next/server';
import { resolveProfileAccess } from '@/lib/access-control';
import { writeAuditLog } from '@/lib/audit';
import { getAppSession } from '@/lib/auth/session';
import { reconcileGoToData } from '@/lib/goto/reconcile';
import { getSupabaseServiceClient } from '@/lib/supabase/server';
import { broadcastDashboardChange } from '@/lib/realtime/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 300;

async function requireManager(request: NextRequest) {
  const session = getAppSession(request);
  if (!session) return { response: NextResponse.json({ ok: false, error: 'Nao autorizado' }, { status: 401 }) };

  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('id,email,name,function_key,function_name,dashboard_permissions,can_manage_users,active,role')
    .eq('id', session.id)
    .maybeSingle();

  if (error) throw error;
  if (!data || data.active === false) {
    return { response: NextResponse.json({ ok: false, error: 'Nao autorizado' }, { status: 401 }) };
  }

  const access = resolveProfileAccess(data as Record<string, unknown>);
  if (!access.canManageUsers) {
    return { response: NextResponse.json({ ok: false, error: 'Sem permissao para sincronizar GoTo.' }, { status: 403 }) };
  }

  return { session };
}

export async function GET(request: NextRequest) {
  try {
    const manager = await requireManager(request);
    if ('response' in manager) return manager.response;

    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from('goto_sync_runs')
      .select('id,mode,status,started_at,finished_at,window_start,window_end,account_key,pages_fetched,calls_fetched,calls_upserted,users_upserted,lines_upserted,phone_numbers_upserted,error_message')
      .order('started_at', { ascending: false })
      .limit(5);

    if (error) throw error;
    return NextResponse.json({ ok: true, runs: data || [] }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    return NextResponse.json({ ok: false, error: message }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}

export async function POST(request: NextRequest) {
  try {
    const manager = await requireManager(request);
    if ('response' in manager) return manager.response;

    const body = await request.json().catch(() => ({}));
    const dryRun = body.dryRun === true;
    const mode = body.mode === 'backfill' ? 'backfill' : 'incremental';
    const startTime = typeof body.startTime === 'string' ? body.startTime : undefined;
    const endTime = typeof body.endTime === 'string' ? body.endTime : undefined;
    const rawLimitPages = Number(body.limitPages || 0);
    const limitPages = Number.isFinite(rawLimitPages) && rawLimitPages > 0 ? rawLimitPages : undefined;

    const result = await reconcileGoToData({ dryRun, mode, startTime, endTime, limitPages });

    await writeAuditLog({
      request,
      actor: manager.session,
      eventType: 'sync',
      eventArea: 'goto',
      eventAction: dryRun ? 'admin_reconcile_dry_run' : 'admin_reconcile',
      status: 'success',
      targetType: 'goto_reconcile',
      targetLabel: result.accountKey,
      metadata: { dryRun, mode, startTime: startTime || null, endTime: endTime || null, limitPages: limitPages || null, result },
    });
    if (!dryRun) {
      await broadcastDashboardChange('goto_change', {
        area: 'goto',
        targetId: result.accountKey,
        action: 'reconcile',
        metadata: { mode },
      });
    }

    return NextResponse.json({ ok: true, ...result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    await writeAuditLog({
      request,
      eventType: 'sync',
      eventArea: 'goto',
      eventAction: 'admin_reconcile',
      status: 'failure',
      errorMessage: message,
    });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
