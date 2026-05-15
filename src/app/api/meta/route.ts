import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { hasInternalKey, hasTvSession } from '@/lib/auth/session';
import { META_API_ALLOWED_DASHBOARDS, hasAnyDashboardAccess } from '@/lib/auth/dashboard-access';
import { forbiddenJson, getAppRequestAccess, unauthorizedJson } from '@/lib/auth/request-access';
import { fetchMetaInsightsFromAllAccounts } from '@/lib/meta/client';
import { createMetaCacheKey, getMetaCache, setMetaCache } from '@/lib/meta/cache';
import { envValue } from '@/lib/meta/env';
import { getResolvedMetaApiSettings } from '@/lib/meta/settings';
import {
  filterMetaRowsForTv,
  getTvDashboardSettings,
  getTvScopeFromSearchParams,
  isTvRequest,
  type TvSettingsScope,
} from '@/lib/tv-settings';
import { writeAuditLog } from '@/lib/audit';

interface SupabaseMetaPayload {
  accounts: { id: string; name: string; rows: number }[];
  rows: Record<string, unknown>[];
  campaigns: Record<string, unknown>[];
}

interface MetaDateOptions {
  tvScope?: TvSettingsScope;
  fromDate?: string;
  toDate?: string;
  allDates?: boolean;
}

const META_API_CACHE_TTL_MS = 5 * 60 * 1000;

function getSupabaseEnv() {
  const url = envValue('SUPABASE_URL');
  const key =
    envValue('SUPABASE_SECRET_KEY') ||
    envValue('SUPABASE_SERVICE_ROLE_KEY') ||
    envValue('SUPABASE_SERVICE_KEY');

  return { url, key };
}

function currentSemesterStartDate(): string {
  const date = new Date();
  date.setMonth(date.getMonth() < 6 ? 0 : 6, 1);
  date.setHours(0, 0, 0, 0);
  return date.toISOString().slice(0, 10);
}

function safeIsoDate(value: string | null): string {
  const text = String(value || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

async function fetchMetaCampaignsFromSupabase(): Promise<Record<string, unknown>[]> {
  const { url, key } = getSupabaseEnv();
  if (!url || !key) return [];

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const result = await supabase
    .from('analytics_meta_campaigns')
    .select('*')
    .not('campanha_id', 'is', null)
    .neq('campanha_id', '')
    .neq('chave_campanha', '|')
    .order('updated_at', { ascending: false })
    .limit(10000);

  if (result.error) {
    console.error('[/api/meta] Supabase campaigns error:', result.error.message);
    return [];
  }

  return result.data ?? [];
}

async function fetchMetaFromSupabase(options: MetaDateOptions = {}): Promise<SupabaseMetaPayload | null> {
  const { url, key } = getSupabaseEnv();
  if (!url || !key) return null;

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { tvScope, fromDate, toDate, allDates } = options;
  const tvSetting = tvScope ? (await getTvDashboardSettings())[tvScope] : null;
  const since = allDates ? '' : tvSetting?.dateStart || safeIsoDate(fromDate || null) || currentSemesterStartDate();
  const until = tvSetting?.dateEnd || safeIsoDate(toDate || null);

  let insightsQuery = supabase
    .from('analytics_meta_insights')
    .select('*');

  if (since) {
    insightsQuery = insightsQuery.gte('data_inicio', since);
  }

  if (until) {
    insightsQuery = insightsQuery.lte('data_inicio', until);
  }

  const [insightsResult, campaignsResult] = await Promise.all([
    insightsQuery
      .order('data_inicio', { ascending: false })
      .limit(10000),
    supabase
      .from('analytics_meta_campaigns')
      .select('*')
      .not('campanha_id', 'is', null)
      .neq('campanha_id', '')
      .neq('chave_campanha', '|')
      .order('updated_at', { ascending: false })
      .limit(10000),
  ]);

  if (insightsResult.error) {
    console.error('[/api/meta] Supabase insights error:', insightsResult.error.message);
    return null;
  }

  if (campaignsResult.error) {
    console.error('[/api/meta] Supabase campaigns error:', campaignsResult.error.message);
  }

  let rows = insightsResult.data ?? [];
  const campaigns = campaignsResult.data ?? [];

  if (tvSetting) {
    rows = filterMetaRowsForTv(rows, tvSetting);
  }

  const accountsMap = new Map<string, { id: string; name: string; rows: number }>();

  rows.forEach((row) => {
    const id = String(row.conta_id || '').trim();
    if (!id) return;
    const current = accountsMap.get(id);
    accountsMap.set(id, {
      id,
      name: String(row.conta_nome || current?.name || id),
      rows: (current?.rows ?? 0) + 1,
    });
  });

  return {
    rows,
    campaigns,
    accounts: Array.from(accountsMap.values()).sort((a, b) => b.rows - a.rows),
  };
}

async function applyTvScopeToMetaRows(rows: Record<string, unknown>[], tvScope?: TvSettingsScope) {
  if (!tvScope) return rows;
  const tvSetting = (await getTvDashboardSettings())[tvScope];
  return tvSetting ? filterMetaRowsForTv(rows, tvSetting) : rows;
}

function buildMetaApiAccountSummary(
  accounts: { id: string; name: string }[],
  rows: Record<string, unknown>[]
) {
  const rowsByAccount = new Map<string, number>();

  rows.forEach((row) => {
    const id = String(row.conta_id || row.account_id || row.ad_account_id || '').trim();
    if (!id) return;
    rowsByAccount.set(id, (rowsByAccount.get(id) ?? 0) + 1);
  });

  const accountMap = new Map<string, { id: string; name: string; rows: number }>();
  accounts.forEach((account) => {
    accountMap.set(account.id, {
      id: account.id,
      name: account.name,
      rows: rowsByAccount.get(account.id) ?? 0,
    });
  });

  rowsByAccount.forEach((count, id) => {
    if (accountMap.has(id)) return;
    accountMap.set(id, { id, name: id, rows: count });
  });

  return Array.from(accountMap.values()).sort((a, b) => b.rows - a.rows);
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const tvRequest = isTvRequest(searchParams);
  if (!hasInternalKey(request) && !(tvRequest && hasTvSession(request))) {
    const current = await getAppRequestAccess(request);
    if (!current) return unauthorizedJson();
    if (!hasAnyDashboardAccess(current.access, META_API_ALLOWED_DASHBOARDS)) {
      return forbiddenJson('Sem permissão para acessar dados de marketing.');
    }
  }
  const tvScope = isTvRequest(searchParams)
    ? getTvScopeFromSearchParams(searchParams, 'marketing')
    : undefined;
  const dateOptions: MetaDateOptions = {
    tvScope,
    fromDate: searchParams.get('fromDate') || undefined,
    toDate: searchParams.get('toDate') || undefined,
    allDates: searchParams.get('allDates') === '1',
  };
  const metaApiEnv = await getResolvedMetaApiSettings();
  let metaApiError: string | null = null;

  if (metaApiEnv.enabled && metaApiEnv.token) {
    const cacheKey = createMetaCacheKey({
      endpoint: 'meta_insights',
      accountHints: metaApiEnv.accountHints,
      tvScope: tvScope || '',
      fromDate: dateOptions.fromDate || '',
      toDate: dateOptions.toDate || '',
      allDates: dateOptions.allDates ? '1' : '0',
    });
    const cached = getMetaCache<Record<string, unknown>>(cacheKey);
    if (cached) {
      return NextResponse.json(
        { ...cached, cache: 'hit' },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    try {
      const [metaPayload, campaignRows] = await Promise.all([
        fetchMetaInsightsFromAllAccounts(metaApiEnv.token, {
          accountHints: metaApiEnv.accountHints,
          fromDate: dateOptions.fromDate,
          toDate: dateOptions.toDate,
          allDates: dateOptions.allDates,
        }),
        fetchMetaCampaignsFromSupabase(),
      ]);
      const rows = await applyTvScopeToMetaRows(metaPayload.rows, tvScope);
      const responsePayload = {
        ok: true,
        source: 'meta_api',
        rows,
        campaigns: campaignRows,
        accounts: buildMetaApiAccountSummary(metaPayload.accounts, rows),
        metaApiEnabled: true,
        rateLimit: metaPayload.rateLimit,
      };
      setMetaCache(cacheKey, responsePayload, META_API_CACHE_TTL_MS);

      return NextResponse.json(
        { ...responsePayload, cache: 'miss' },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    } catch (error) {
      metaApiError = error instanceof Error ? error.message : String(error);
      await writeAuditLog({
        request,
        eventType: 'data',
        eventArea: 'meta',
        eventAction: tvScope ? 'load_tv_meta_api' : 'load_meta_api',
        status: 'failure',
        metadata: { tvScope: tvScope || null },
        errorMessage: metaApiError,
      });
    }
  }

  try {
    const supabasePayload = await fetchMetaFromSupabase(dateOptions);
    if (supabasePayload && (supabasePayload.rows.length > 0 || supabasePayload.campaigns.length > 0)) {
      return NextResponse.json(
        {
          ok: true,
          source: 'supabase',
          rows: supabasePayload.rows,
          campaigns: supabasePayload.campaigns,
          accounts: supabasePayload.accounts,
          metaApiEnabled: metaApiEnv.enabled,
          metaApiError,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }
  } catch (error) {
    await writeAuditLog({
      request,
      eventType: 'data',
      eventArea: 'meta',
      eventAction: tvScope ? 'load_tv' : 'load',
      status: 'failure',
      metadata: { tvScope: tvScope || null },
      errorMessage: error instanceof Error ? error.message : String(error),
    });
  }

  return NextResponse.json({
    ok: false,
    reason: metaApiError ? 'meta_api_failed_no_supabase_data' : 'no_supabase_data',
    metaApiEnabled: metaApiEnv.enabled,
    metaApiError,
    hasAccountHints: metaApiEnv.hasAccountHints,
    hasToken: metaApiEnv.hasToken,
    source: 'supabase',
  });
}
