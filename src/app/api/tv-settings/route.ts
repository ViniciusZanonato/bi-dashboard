import { NextRequest, NextResponse } from 'next/server';
import { isApiRequestAuthenticated } from '@/lib/auth/session';
import {
  getTvSettingsPayload,
  isTvSettingsScope,
  upsertTvDashboardSetting,
} from '@/lib/tv-settings';
import { writeAuditLog } from '@/lib/audit';
import { canManageTvScope, getTvAdminActor } from '@/lib/tv-admin';
import { broadcastDashboardChange } from '@/lib/realtime/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const ROLLING_DAY_OPTIONS = new Set([7, 30, 60, 90, 120]);

export async function GET(request: NextRequest) {
  if (!isApiRequestAuthenticated(request)) {
    return NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 401 });
  }

  try {
    const actor = await getTvAdminActor(request);
    if (!actor) return NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 403 });
    const payload = await getTvSettingsPayload();
    if (actor && !actor.canManageUsers && !actor.dashboards.includes('config')) {
      const scopes = (['marketing', 'vestibular', 'extensao'] as const).filter((scope) => canManageTvScope(actor, scope));
      const filteredSettings = Object.fromEntries(scopes.map((scope) => [scope, payload.settings[scope]]));
      const filteredOptions = Object.fromEntries(scopes.map((scope) => [scope, payload.options[scope]]));
      const filteredRankingOptions = Object.fromEntries(scopes.map((scope) => [scope, payload.rankingOptions[scope]]));
      return NextResponse.json({
        ok: true,
        ...payload,
        settings: filteredSettings,
        options: filteredOptions,
        rankingOptions: filteredRankingOptions,
        marketingProjects: scopes.includes('marketing') ? payload.marketingProjects : [],
      }, { headers: { 'Cache-Control': 'no-store' } });
    }
    return NextResponse.json({ ok: true, ...payload }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao carregar configurações TV.';
    await writeAuditLog({
      request,
      eventType: 'system',
      eventArea: 'tv_settings',
      eventAction: 'read',
      status: 'failure',
      errorMessage: message,
    });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const scope = String(body.scope || '');
  if (!isTvSettingsScope(scope)) {
    return NextResponse.json({ ok: false, error: 'Escopo TV inválido.' }, { status: 400 });
  }

  const actor = await getTvAdminActor(request, scope);
  if (!actor) {
    await writeAuditLog({
      request,
      eventType: 'config',
      eventArea: 'tv_settings',
      eventAction: 'update',
      status: 'failure',
      errorMessage: 'Usuário sem permissão administrativa.',
    });
    return NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 403 });
  }

  const dateStart = String(body.dateStart || '').trim();
  const dateEnd = String(body.dateEnd || '').trim();
  const rawRollingDays = Number(body.rollingDays || 0);
  const rollingDays = Number.isFinite(rawRollingDays) && ROLLING_DAY_OPTIONS.has(rawRollingDays)
    ? rawRollingDays
    : null;
  const excludedKeys = Array.isArray(body.excludedKeys)
    ? body.excludedKeys.map((key: unknown) => String(key).trim()).filter(Boolean)
    : [];
  const rankingExcludedKeys = Array.isArray(body.rankingExcludedKeys)
    ? body.rankingExcludedKeys.map((key: unknown) => String(key).trim()).filter(Boolean)
    : [];
  const activeCampaignKeys = Array.isArray(body.activeCampaignKeys)
    ? body.activeCampaignKeys.map((key: unknown) => String(key).trim()).filter(Boolean)
    : [];
  const vestibularGoalTotal = Math.max(0, Math.trunc(Number(body.vestibularGoalTotal || 0)));
  const vestibularFrontGoals = body.vestibularFrontGoals && typeof body.vestibularFrontGoals === 'object' && !Array.isArray(body.vestibularFrontGoals)
    ? Object.fromEntries(Object.entries(body.vestibularFrontGoals as Record<string, unknown>).map(([key, value]) => [key, Math.max(0, Math.trunc(Number(value || 0)))]))
    : {};

  try {
    const setting = await upsertTvDashboardSetting({ scope, dateStart, dateEnd, rollingDays, excludedKeys, rankingExcludedKeys, activeCampaignKeys, vestibularGoalTotal, vestibularFrontGoals }, actor.id);
    await writeAuditLog({
      request,
      actor,
      eventType: 'config',
      eventArea: 'tv_settings',
      eventAction: 'update',
      status: 'success',
      targetType: 'tv_dashboard_settings',
      targetId: scope,
      targetLabel: scope,
      metadata: { scope, dateStart, dateEnd, rollingDays, excludedKeys, rankingExcludedKeys, activeCampaignKeys, vestibularGoalTotal, vestibularFrontGoals },
    });
    await broadcastDashboardChange('tv_settings_change', {
      area: 'tv_settings',
      scope,
      targetId: scope,
      action: 'update',
    });
    return NextResponse.json({ ok: true, setting }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao salvar configuração TV.';
    await writeAuditLog({
      request,
      actor,
      eventType: 'config',
      eventArea: 'tv_settings',
      eventAction: 'update',
      status: 'failure',
      targetType: 'tv_dashboard_settings',
      targetId: scope,
      targetLabel: scope,
      metadata: { scope, dateStart, dateEnd, rollingDays, excludedKeys, rankingExcludedKeys, activeCampaignKeys, vestibularGoalTotal, vestibularFrontGoals },
      errorMessage: message,
    });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
