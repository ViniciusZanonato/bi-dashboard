import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/audit';
import { reconcileGoToData } from '@/lib/goto/reconcile';
import { broadcastDashboardChange } from '@/lib/realtime/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 300;

function envValue(...keys: string[]) {
  for (const key of keys) {
    const value = process.env[key]?.trim();
    if (value) return value;
  }
  return '';
}

function isAuthorized(request: NextRequest) {
  const expected = envValue('CRON_SECRET');
  if (!expected) return false;

  const authorization = request.headers.get('authorization') || '';
  const apiKey = request.headers.get('x-api-key') || '';
  return authorization === `Bearer ${expected}` || apiKey === expected;
}

export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Nao autorizado' }, { status: 401 });
  }

  const dryRun = request.nextUrl.searchParams.get('dryRun') === 'true';
  const startTime = request.nextUrl.searchParams.get('startTime') || undefined;
  const endTime = request.nextUrl.searchParams.get('endTime') || undefined;

  try {
    const result = await reconcileGoToData({ dryRun, mode: 'incremental', startTime, endTime });
    await writeAuditLog({
      request,
      eventType: 'sync',
      eventArea: 'goto',
      eventAction: 'reconcile',
      status: 'success',
      targetType: 'goto_reconcile',
      targetLabel: result.accountKey,
      metadata: { dryRun, result },
    });
    if (!dryRun) {
      await broadcastDashboardChange('goto_change', {
        area: 'goto',
        targetId: result.accountKey,
        action: 'cron_reconcile',
      });
    }
    return NextResponse.json({ ok: true, ...result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    console.error('[goto-reconcile] Falha:', message);
    await writeAuditLog({
      request,
      eventType: 'sync',
      eventArea: 'goto',
      eventAction: 'reconcile',
      status: 'failure',
      targetType: 'goto_reconcile',
      errorMessage: message,
    });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  return GET(request);
}
