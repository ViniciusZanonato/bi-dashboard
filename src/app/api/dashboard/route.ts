import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { mapSheetDataToPipefyCards } from '@/lib/sheets/mapper';
import { fetchSheetData } from '@/lib/sheets/client';
import { buildDashboardData } from '@/lib/transforms/index';
import { DashboardData } from '@/types/dashboard';
import { hasInternalKey, hasTvSession } from '@/lib/auth/session';
import { forbiddenJson, getAppRequestAccess, unauthorizedJson } from '@/lib/auth/request-access';
import { getDashboardApiAllowedDashboards, hasAnyDashboardAccess } from '@/lib/auth/dashboard-access';
import {
  DASHBOARD_SETOR_ALL_ERROR,
  ensureSupportedDashboardSetor,
  parseDashboardRequestSetor,
} from '@/lib/dashboard/setor-contract';
import {
  buildTvCourseOptionsFromRows,
  filterLeadRowsForTv,
  filterSellerRowsForTv,
  getTvDashboardSettings,
  isTvRequest,
  type TvSettingsScope,
} from '@/lib/tv-settings';
import { writeAuditLog } from '@/lib/audit';

type DashboardConfigSource = 'google_sheets' | 'missing';
type DashboardApiResponse = DashboardData & {
  configSource: DashboardConfigSource;
  configWarning?: string;
};

// In-memory cache per sector
const cache: Record<string, { data: DashboardApiResponse; timestamp: number }> = {};
const TTL = parseInt(process.env.CACHE_TTL_MS ?? '300000', 10);

function envValue(key: string): string {
  return String(process.env[key] || process.env[`NEXT_PUBLIC_${key}`] || '').trim();
}

function getSupabaseEnv() {
  const url = envValue('SUPABASE_URL');
  const key =
    envValue('SUPABASE_SECRET_KEY') ||
    envValue('SUPABASE_SERVICE_ROLE_KEY') ||
    envValue('SUPABASE_SERVICE_KEY');

  return { url, key };
}

function dateDaysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
}

function applyTvSettingToDashboardConfig(config: Record<string, string>, tvSetting: any, setor: string): Record<string, string> {
  if (setor !== 'vestibular' || !tvSetting) return config;
  const next = { ...config };
  if (tvSetting.vestibularGoalTotal > 0) next.vestibular_total_meta = String(tvSetting.vestibularGoalTotal);
  Object.entries(tvSetting.vestibularFrontGoals || {}).forEach(([key, value]) => {
    next[`meta_segment_${String(key).toLowerCase()}`] = String(value || 0);
  });
  return next;
}

async function fetchDashboardConfig() {
  const configRows = await fetchSheetData('config');
  const config: Record<string, string> = {};

  for (const row of configRows) {
    const param = String(row.param || '').trim();
    if (!param) continue;
    config[param] = String(row.value || '').trim();
  }

  const source: DashboardConfigSource =
    Object.keys(config).length > 0 ? 'google_sheets' : 'missing';

  if (source === 'missing') {
    console.warn('[API Dashboard] Config ausente na origem; usando defaults internos do transform.');
  }

  return { config, source };
}

async function fetchDashboardSourceData(tvScope?: TvSettingsScope) {
  const { url, key } = getSupabaseEnv();
  if (!url || !key) {
    throw new Error('Supabase server envs ausentes para /api/dashboard.');
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const since = dateDaysAgo(30);
  const [extensaoResult, vestibularResult, metaResult, configResult] = await Promise.all([
    supabase
      .from('pipefy_leads_extensao')
      .select('*')
      .order('data_criacao', { ascending: false, nullsFirst: false })
      .limit(10000),
    supabase
      .from('pipefy_leads_vestibular')
      .select('*')
      .order('data_criacao', { ascending: false, nullsFirst: false })
      .limit(10000),
    supabase
      .from('analytics_meta_insights')
      .select('*')
      .gte('data_inicio', since)
      .order('data_inicio', { ascending: false })
      .limit(10000),
    fetchDashboardConfig(),
  ]);

  if (extensaoResult.error) {
    throw new Error(`Supabase extensao error: ${extensaoResult.error.message}`);
  }

  if (vestibularResult.error) {
    throw new Error(`Supabase vestibular error: ${vestibularResult.error.message}`);
  }

  if (metaResult.error) {
    throw new Error(`Supabase meta error: ${metaResult.error.message}`);
  }

  let sdrRows = extensaoResult.data ?? [];
  let vestRows = vestibularResult.data ?? [];
  let tvSetting = null;

  if (tvScope) {
    const settings = await getTvDashboardSettings();
    tvSetting = settings[tvScope];
    if (tvScope === 'extensao') {
      sdrRows = filterLeadRowsForTv(sdrRows, settings.extensao, 'extensao', buildTvCourseOptionsFromRows(sdrRows, 'extensao'));
    }
    if (tvScope === 'vestibular') {
      vestRows = filterLeadRowsForTv(vestRows, settings.vestibular, 'vestibular', buildTvCourseOptionsFromRows(vestRows, 'vestibular'));
    }
  }

  return {
    sdrRows,
    vestRows,
    metaRows: metaResult.data ?? [],
    tvSetting,
    config: configResult.config,
    configSource: configResult.source,
  };
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const tvRequest = isTvRequest(searchParams);
  const requestSetor = parseDashboardRequestSetor(searchParams.get('setor'));
  const allowedDashboards = getDashboardApiAllowedDashboards(requestSetor);

  if (!hasInternalKey(request)) {
    if (!(tvRequest && hasTvSession(request))) {
      const current = await getAppRequestAccess(request);
      if (!current) return unauthorizedJson();
      if (!hasAnyDashboardAccess(current.access, allowedDashboards)) {
        return forbiddenJson('Sem permissão para acessar dados deste dashboard.');
      }
    }
  }

  if (requestSetor === 'all') {
    return NextResponse.json(
      {
        error: DASHBOARD_SETOR_ALL_ERROR,
        code: 'dashboard_setor_all_requires_validated_contract',
      },
      { status: 422 },
    );
  }

  const setor = ensureSupportedDashboardSetor(requestSetor);

  const force = searchParams.get('force') === 'true';
  const tvScope: TvSettingsScope | undefined = isTvRequest(searchParams) && (setor === 'extensao' || setor === 'vestibular')
    ? setor
    : undefined;
  const now = Date.now();
  const cacheKey = `${setor}:${tvScope || 'default'}`;

  // Return cached data if still within TTL window (skipped on manual force refresh)
  if (!force && cache[cacheKey] && now - cache[cacheKey].timestamp < TTL) {
    return NextResponse.json(cache[cacheKey].data, {
      headers: {
        'X-Cache': 'HIT',
        'X-Dashboard-Config-Source': cache[cacheKey].data.configSource,
      },
    });
  }

  try {
    const { sdrRows, vestRows, config, configSource, metaRows, tvSetting } = await fetchDashboardSourceData(tvScope);
    
    let cards;
    if (setor === 'extensao') {
      cards = mapSheetDataToPipefyCards(sdrRows);
    } else if (setor === 'vestibular') {
      cards = mapSheetDataToPipefyCards(vestRows);
    } else {
      cards = [
        ...mapSheetDataToPipefyCards(sdrRows),
        ...mapSheetDataToPipefyCards(vestRows)
      ];
    }

    // Adapt buildDashboardData to handle single list or keep it as is if we can split
    // For now, I'll pass the same list for both sdr and closer to buildDashboardData
    // and let it handle the filtering/mapping.
    // Actually, I should probably update buildDashboardData to be more flexible.
    
    const dashboardConfig = applyTvSettingToDashboardConfig(config, tvSetting, setor);
    const dashboardBase = buildDashboardData(cards, dashboardConfig, metaRows, setor);
    if (tvRequest && tvSetting && (setor === 'extensao' || setor === 'vestibular')) {
      dashboardBase.sellers = filterSellerRowsForTv(dashboardBase.sellers, tvSetting);
    }

    const dashboard: DashboardApiResponse =
      configSource === 'missing'
        ? {
            ...dashboardBase,
            configSource,
            configWarning: 'Config ausente na origem. Dashboard usando defaults internos.',
          }
        : {
            ...dashboardBase,
            configSource,
          };

    cache[cacheKey] = { data: dashboard, timestamp: Date.now() };

    if (force) {
      await writeAuditLog({
        request,
        eventType: 'data',
        eventArea: 'dashboard',
        eventAction: tvScope ? 'manual_refresh_tv' : 'manual_refresh',
        status: 'success',
        targetType: 'dashboard',
        targetId: setor,
        targetLabel: setor,
        metadata: { setor, tvScope: tvScope || null },
      });
    }

    return NextResponse.json(dashboard, {
      headers: {
        'X-Cache': 'MISS',
        'X-Dashboard-Config-Source': configSource,
      },
    });
  } catch (error) {
    console.error('[API Dashboard] Error:', error instanceof Error ? error.message : String(error));
    await writeAuditLog({
      request,
      eventType: 'data',
      eventArea: 'dashboard',
      eventAction: tvScope ? 'load_tv' : 'load',
      status: 'failure',
      targetType: 'dashboard',
      targetId: setor,
      targetLabel: setor,
      metadata: { setor, tvScope: tvScope || null },
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: 'Falha ao carregar dados. Tente novamente.' },
      { status: 500 }
    );
  }
}
