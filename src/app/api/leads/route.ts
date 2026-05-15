import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { hasInternalKey, hasTvSession } from '@/lib/auth/session';
import { hasAnyDashboardAccess } from '@/lib/auth/dashboard-access';
import { getAllowedDashboardsForLeadsScope, parseLeadsAccessScope, type LeadsAccessScope } from '@/lib/auth/dashboard-data-scope';
import { forbiddenJson, getAppRequestAccess, unauthorizedJson } from '@/lib/auth/request-access';
import { fetchSheetData } from '@/lib/sheets/client';
import {
  buildTvCourseOptionsFromRows,
  filterLeadRowsForTv,
  getTvDashboardSettings,
  getTvScopeFromSearchParams,
  isTvRequest,
  type TvSettingsScope,
} from '@/lib/tv-settings';
import { getTvMarketingProjects } from '@/lib/tv-marketing-projects';
import { writeAuditLog } from '@/lib/audit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type DashboardConfigRow = {
  param: string;
  value: string;
  descricao?: string;
  ultima_atualizacao?: string;
};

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

async function fetchDashboardConfigRows(): Promise<DashboardConfigRow[]> {
  const rows = await fetchSheetData('config');
  return rows
    .map((row) => ({
      param: String(row.param || '').trim(),
      value: String(row.value || '').trim(),
      descricao: row.descricao ? String(row.descricao).trim() : undefined,
      ultima_atualizacao: row.ultima_atualizacao ? String(row.ultima_atualizacao).trim() : undefined,
    }))
    .filter((row) => row.param);
}

async function fetchPipefyLeadsFromSupabase(tvScope: TvSettingsScope | undefined, accessScope: LeadsAccessScope) {
  const { url, key } = getSupabaseEnv();
  if (!url || !key) {
    throw new Error('Supabase server envs ausentes para /api/leads.');
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const [extensaoResult, vestibularResult, configRows] = await Promise.all([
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
    fetchDashboardConfigRows(),
  ]);

  if (extensaoResult.error) {
    throw new Error(`Supabase extensao error: ${extensaoResult.error.message}`);
  }

  if (vestibularResult.error) {
    throw new Error(`Supabase vestibular error: ${vestibularResult.error.message}`);
  }

  let sdrRows = extensaoResult.data ?? [];
  let vestRows = vestibularResult.data ?? [];
  let tvSettings = null;
  const config = Object.fromEntries(configRows.map((row) => [row.param, row.value]));
  const settings = await getTvDashboardSettings();

  if (tvScope) {
    tvSettings = settings[tvScope] as any;
    if (tvScope === 'marketing') {
      tvSettings = { ...settings.marketing, marketingProjects: await getTvMarketingProjects() };
      sdrRows = filterLeadRowsForTv(sdrRows, settings.marketing, 'marketing');
      vestRows = filterLeadRowsForTv(vestRows, settings.marketing, 'marketing');
    } else if (tvScope === 'extensao') {
      sdrRows = filterLeadRowsForTv(sdrRows, settings.extensao, 'extensao', buildTvCourseOptionsFromRows(sdrRows, 'extensao'));
    } else {
      vestRows = filterLeadRowsForTv(vestRows, settings.vestibular, 'vestibular', buildTvCourseOptionsFromRows(vestRows, 'vestibular'));
    }
  } else if (accessScope === 'extensao') {
    tvSettings = settings.extensao as any;
  } else if (accessScope === 'vestibular') {
    tvSettings = settings.vestibular as any;
  } else if (accessScope === 'all') {
    tvSettings = settings.marketing as any;
  }

  if (accessScope === 'extensao') {
    vestRows = [];
  } else if (accessScope === 'vestibular') {
    sdrRows = [];
  }

  return {
    sdrRows,
    vestRows,
    config,
    configRows,
    tvSettings,
  };
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const tvRequest = isTvRequest(searchParams);
  const accessScope = parseLeadsAccessScope(searchParams.get('accessScope'));
  if (!hasInternalKey(request) && !(tvRequest && hasTvSession(request))) {
    const current = await getAppRequestAccess(request);
    if (!current) return unauthorizedJson();
    if (!hasAnyDashboardAccess(current.access, getAllowedDashboardsForLeadsScope(accessScope))) {
      return forbiddenJson('Sem permissão para acessar leads deste dashboard.');
    }
  }
  const tvScope = isTvRequest(searchParams)
    ? getTvScopeFromSearchParams(searchParams, 'marketing')
    : undefined;

  try {
    const { sdrRows, vestRows, config, configRows, tvSettings } = await fetchPipefyLeadsFromSupabase(tvScope, accessScope);
    return NextResponse.json(
      {
        ok: true,
        source: 'supabase',
        sdrRows,
        vestRows,
        metaRows: [],
        metaCampaignRows: [],
        config,
        configRows,
        tvSettings,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[/api/leads] Error:', err instanceof Error ? err.message : String(err));
    await writeAuditLog({
      request,
      eventType: 'data',
      eventArea: 'leads',
      eventAction: tvScope ? 'load_tv' : 'load',
      status: 'failure',
      metadata: { tvScope: tvScope || null },
      errorMessage: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ error: 'Failed to fetch leads data' }, { status: 500 });
  }
}
