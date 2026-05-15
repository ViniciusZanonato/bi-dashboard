import { NextRequest, NextResponse } from 'next/server';
import { resolveProfileAccess } from '@/lib/access-control';
import { writeAuditLog } from '@/lib/audit';
import { getAppSession } from '@/lib/auth/session';
import { reconcilePipefyLeads } from '@/lib/pipefy/reconcile';
import { getSupabaseServiceClient } from '@/lib/supabase/server';
import { broadcastDashboardChange } from '@/lib/realtime/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 300;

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
  if (!data || data.active === false) {
    return { response: NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 401 }) };
  }

  const access = resolveProfileAccess(data as Record<string, unknown>);
  if (!access.canManageUsers) {
    return { response: NextResponse.json({ ok: false, error: 'Sem permissão para sincronizar Pipefy.' }, { status: 403 }) };
  }

  return { session };
}

export async function POST(request: NextRequest) {
  try {
    const manager = await requireManager(request);
    if ('response' in manager) return manager.response;

    const body = await request.json().catch(() => ({}));
    const rawTarget = String(body.target || 'all');
    const target = ['all', 'extensao', 'vestibular'].includes(rawTarget)
      ? rawTarget as 'all' | 'extensao' | 'vestibular'
      : 'all';
    const dryRun = body.dryRun === true;
    const pruneMissing = body.pruneMissing === true;
    const rawLimit = Number(body.limitPerPipe || 0);
    const limitPerPipe = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : undefined;

    const result = await reconcilePipefyLeads({ target, dryRun, limitPerPipe, pruneMissing });

    await writeAuditLog({
      request,
      actor: manager.session,
      eventType: 'sync',
      eventArea: 'pipefy',
      eventAction: dryRun ? 'admin_reconcile_dry_run' : pruneMissing ? 'admin_reconcile_prune' : 'admin_reconcile',
      status: 'success',
      targetType: 'pipefy_reconcile',
      targetLabel: target,
      metadata: { target, dryRun, pruneMissing, limitPerPipe: limitPerPipe || null, result },
    });
    if (!dryRun) {
      await broadcastDashboardChange('lead_change', {
        area: 'pipefy',
        scope: target,
        action: pruneMissing ? 'reconcile_prune' : 'reconcile',
        metadata: { target, pruneMissing },
      });
    }

    return NextResponse.json({ ok: true, ...result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    await writeAuditLog({
      request,
      eventType: 'sync',
      eventArea: 'pipefy',
      eventAction: 'admin_reconcile',
      status: 'failure',
      errorMessage: message,
    });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
