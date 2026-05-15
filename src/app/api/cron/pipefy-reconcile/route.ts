import { NextRequest, NextResponse } from 'next/server';
import { reconcilePipefyLeads } from '@/lib/pipefy/reconcile';
import { writeAuditLog } from '@/lib/audit';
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

async function handle(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const rawTarget = searchParams.get('target') || 'all';
  const target = ['all', 'extensao', 'vestibular'].includes(rawTarget)
    ? (rawTarget as 'all' | 'extensao' | 'vestibular')
    : 'all';
  const dryRun = searchParams.get('dryRun') === 'true';
  const pruneMissing = searchParams.get('pruneMissing') === 'true';
  const rawLimit = Number(searchParams.get('limitPerPipe') || '0');
  const limitPerPipe = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : undefined;

  try {
    const result = await reconcilePipefyLeads({ dryRun, target, limitPerPipe, pruneMissing });
    await writeAuditLog({
      request,
      eventType: 'sync',
      eventArea: 'pipefy',
      eventAction: pruneMissing ? 'reconcile_prune' : 'reconcile',
      status: 'success',
      targetType: 'pipefy_reconcile',
      targetId: target,
      targetLabel: target,
      metadata: { dryRun, target, pruneMissing, limitPerPipe: limitPerPipe || null, result },
    });
    if (!dryRun) {
      await broadcastDashboardChange('lead_change', {
        area: 'pipefy',
        scope: target,
        action: pruneMissing ? 'cron_reconcile_prune' : 'cron_reconcile',
        metadata: { target, pruneMissing },
      });
    }
    return NextResponse.json({ ok: true, ...result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    console.error('[pipefy-reconcile] Falha:', message);
    await writeAuditLog({
      request,
      eventType: 'sync',
      eventArea: 'pipefy',
      eventAction: 'reconcile',
      status: 'failure',
      targetType: 'pipefy_reconcile',
      targetId: target,
      targetLabel: target,
      metadata: { dryRun, target, pruneMissing, limitPerPipe: limitPerPipe || null },
      errorMessage: message,
    });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
