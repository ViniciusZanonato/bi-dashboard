import { NextRequest, NextResponse } from 'next/server';
import { hasInternalKey, hasTvSession } from '@/lib/auth/session';
import { META_API_ALLOWED_DASHBOARDS, hasAnyDashboardAccess } from '@/lib/auth/dashboard-access';
import { forbiddenJson, getAppRequestAccess, unauthorizedJson } from '@/lib/auth/request-access';
import { writeAuditLog } from '@/lib/audit';
import { createMetaCacheKey, getMetaCache, setMetaCache } from '@/lib/meta/cache';
import { getResolvedMetaApiSettings } from '@/lib/meta/settings';
import { fetchMetaPixelsFromAllAccounts, type FetchMetaPixelsResult } from '@/lib/meta/pixels';
import { getTvScopeFromSearchParams, isTvRequest } from '@/lib/tv-settings';

const PIXEL_CACHE_TTL_MS = 15 * 60 * 1000;

interface MetaPixelApiPayload extends FetchMetaPixelsResult {
  ok: true;
  source: 'meta_api';
  metaApiEnabled: true;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const tvRequest = isTvRequest(searchParams);

  if (!hasInternalKey(request) && !(tvRequest && hasTvSession(request))) {
    const current = await getAppRequestAccess(request);
    if (!current) return unauthorizedJson();
    if (!hasAnyDashboardAccess(current.access, META_API_ALLOWED_DASHBOARDS)) {
      return forbiddenJson('Sem permissao para acessar dados de pixels Meta.');
    }
  }

  const tvScope = tvRequest ? getTvScopeFromSearchParams(searchParams, 'marketing') : undefined;
  const metaApiEnv = await getResolvedMetaApiSettings();
  if (!metaApiEnv.enabled || !metaApiEnv.token) {
    return NextResponse.json({
      ok: false,
      reason: 'meta_api_not_configured',
      source: 'meta_api',
      metaApiEnabled: metaApiEnv.enabled,
      hasToken: metaApiEnv.hasToken,
      hasAccountHints: metaApiEnv.hasAccountHints,
    }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const fromDate = searchParams.get('fromDate') || undefined;
  const toDate = searchParams.get('toDate') || undefined;
  const allDates = searchParams.get('allDates') === '1';
  const cacheKey = createMetaCacheKey({
    endpoint: 'meta_pixels',
    accountHints: metaApiEnv.accountHints,
    tvScope: tvScope || '',
    fromDate: fromDate || '',
    toDate: toDate || '',
    allDates: allDates ? '1' : '0',
  });
  const cached = getMetaCache<MetaPixelApiPayload>(cacheKey);
  if (cached) {
    return NextResponse.json(
      { ...cached, cache: 'hit' },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const payload = await fetchMetaPixelsFromAllAccounts(metaApiEnv.token, {
      accountHints: metaApiEnv.accountHints,
      fromDate,
      toDate,
      allDates,
    });
    const responsePayload: MetaPixelApiPayload = {
      ok: true,
      source: 'meta_api',
      metaApiEnabled: true,
      ...payload,
    };
    setMetaCache(cacheKey, responsePayload, PIXEL_CACHE_TTL_MS);

    return NextResponse.json(
      { ...responsePayload, cache: 'miss' },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await writeAuditLog({
      request,
      eventType: 'data',
      eventArea: 'meta',
      eventAction: tvScope ? 'load_tv_meta_pixels' : 'load_meta_pixels',
      status: 'failure',
      metadata: { tvScope: tvScope || null },
      errorMessage: message,
    });

    return NextResponse.json({
      ok: false,
      reason: 'meta_pixels_failed',
      source: 'meta_api',
      metaApiEnabled: true,
      error: message,
    }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
