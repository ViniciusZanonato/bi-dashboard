const META_API_VERSION = 'v25.0';

const META_INSIGHTS_FIELDS = [
  'date_start',
  'date_stop',
  'account_id',
  'account_name',
  'campaign_id',
  'campaign_name',
  'adset_id',
  'adset_name',
  'ad_id',
  'ad_name',
  'objective',
  'impressions',
  'reach',
  'clicks',
  'inline_link_clicks',
  'spend',
  'cpc',
  'cpm',
  'ctr',
  'frequency',
  'actions',
  'cost_per_action_type',
  'action_values',
  'purchase_roas',
].join(',');

export interface MetaAdAccount {
  id: string;
  name: string;
  accountStatus?: number;
  currency?: string;
  timezoneName?: string;
}

export interface MetaRateLimitSnapshot {
  appUsage?: unknown;
  businessUseCaseUsage?: unknown;
  adAccountUsage?: unknown;
  retryAfterSeconds?: number;
}

export interface MetaRateLimitCollector {
  snapshot: MetaRateLimitSnapshot;
}

interface MetaGraphListResponse<T> {
  data?: T[];
  paging?: { next?: string };
  error?: { message?: string; code?: number; error_subcode?: number };
}

export interface FetchMetaInsightsResult {
  accounts: MetaAdAccount[];
  rows: Record<string, unknown>[];
  rateLimit?: MetaRateLimitSnapshot;
}

export interface FetchMetaInsightsOptions {
  accountHints?: string;
  fromDate?: string;
  toDate?: string;
  allDates?: boolean;
}

const TRANSIENT_HTTP = new Set([500, 502, 503, 504]);
const TRANSIENT_META_CODES = new Set([1, 2, 4, 17, 32, 613]);
const RATE_LIMIT_HTTP = new Set([429]);

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toError(value: unknown) {
  const raw = value as { error?: { message?: string } };
  return String(raw?.error?.message || '').trim();
}

function parseHeaderJson(value: string | null): unknown {
  if (!value) return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function collectRateLimitHeaders(response: Response, collector?: MetaRateLimitCollector) {
  if (!collector) return;
  const retryAfter = Number(response.headers.get('retry-after') || 0);
  collector.snapshot = {
    ...collector.snapshot,
    appUsage: parseHeaderJson(response.headers.get('x-app-usage')) ?? collector.snapshot.appUsage,
    businessUseCaseUsage: parseHeaderJson(response.headers.get('x-business-use-case-usage')) ?? collector.snapshot.businessUseCaseUsage,
    adAccountUsage: parseHeaderJson(response.headers.get('x-ad-account-usage')) ?? collector.snapshot.adAccountUsage,
    retryAfterSeconds: retryAfter > 0 ? retryAfter : collector.snapshot.retryAfterSeconds,
  };
}

function sanitizeMetaText(value: unknown): string {
  return String(value || '')
    .replace(/access_token=[^&\s]+/gi, 'access_token=[redacted]')
    .replace(/EAA[A-Za-z0-9_-]+/g, '[redacted]');
}

export function createMetaRateLimitCollector(): MetaRateLimitCollector {
  return { snapshot: {} };
}

async function fetchJson<T>(url: string, attempt = 0, collector?: MetaRateLimitCollector): Promise<T> {
  const maxAttempts = 3;
  const response = await fetch(url, { method: 'GET', cache: 'no-store' });
  collectRateLimitHeaders(response, collector);
  const payload = (await response.json().catch(() => ({}))) as T;
  const rawError = (payload as { error?: { code?: number } })?.error;
  const isRetriable =
    RATE_LIMIT_HTTP.has(response.status) ||
    TRANSIENT_HTTP.has(response.status) ||
    (rawError && typeof rawError.code === 'number' && TRANSIENT_META_CODES.has(rawError.code));

  if (isRetriable && attempt < maxAttempts - 1) {
    const retryAfterMs = Number(response.headers.get('retry-after') || 0) * 1000;
    await sleep(Math.max(retryAfterMs, 300 * Math.pow(2, attempt)));
    return fetchJson<T>(url, attempt + 1, collector);
  }

  if (!response.ok) {
    throw new Error(`Meta API HTTP ${response.status}`);
  }

  const maybeError = toError(payload);
  if (maybeError) throw new Error(sanitizeMetaText(maybeError));

  return payload;
}

export function cleanMetaAccessToken(token: string) {
  return String(token || '').replace(/\\r|\\n|\r|\n/g, '').trim();
}

export function withAccessToken(url: URL, token: string) {
  url.searchParams.set('access_token', cleanMetaAccessToken(token));
  return url;
}

export function normalizeAccountId(value: string) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  return trimmed.startsWith('act_') ? trimmed : `act_${trimmed}`;
}

export function parseAccountHints(raw: string) {
  return String(raw || '')
    .split(/[,\n;|]/g)
    .map((value) => normalizeAccountId(value))
    .filter(Boolean);
}

export async function fetchAllMetaPages<T>(
  firstUrl: URL,
  maxPages = 20,
  collector?: MetaRateLimitCollector
): Promise<T[]> {
  const rows: T[] = [];
  let nextUrl: string | undefined = firstUrl.toString();
  let pageCount = 0;

  while (nextUrl && pageCount < maxPages) {
    const currentUrl = nextUrl;
    const page: MetaGraphListResponse<T> = await fetchJson<MetaGraphListResponse<T>>(currentUrl, 0, collector);
    rows.push(...(page.data || []));
    nextUrl = page.paging?.next;
    pageCount++;
  }

  return rows;
}

async function fetchAccountsFromMe(token: string, collector?: MetaRateLimitCollector) {
  const firstUrl = withAccessToken(
    new URL(`https://graph.facebook.com/${META_API_VERSION}/me/adaccounts`),
    token
  );
  firstUrl.searchParams.set('fields', 'id,name,account_status,currency,timezone_name');
  firstUrl.searchParams.set('limit', '200');

  const accounts = await fetchAllMetaPages<{
    id?: string;
    name?: string;
    account_status?: number;
    currency?: string;
    timezone_name?: string;
  }>(firstUrl, 20, collector);

  return accounts
    .map((row) => ({
      id: normalizeAccountId(String(row.id || '')),
      name: String(row.name || row.id || 'Conta sem nome'),
      accountStatus: row.account_status,
      currency: row.currency,
      timezoneName: row.timezone_name,
    }))
    .filter((row) => row.id);
}

export async function fetchMetaAccountDetails(
  token: string,
  accountId: string,
  collector?: MetaRateLimitCollector
): Promise<MetaAdAccount> {
  const normalized = normalizeAccountId(accountId);
  const url = withAccessToken(new URL(`https://graph.facebook.com/${META_API_VERSION}/${normalized}`), token);
  url.searchParams.set('fields', 'id,name,account_status,currency,timezone_name');

  const payload = await fetchJson<{
    id?: string;
    name?: string;
    account_status?: number;
    currency?: string;
    timezone_name?: string;
  }>(url.toString(), 0, collector);

  return {
    id: normalizeAccountId(String(payload.id || normalized)),
    name: String(payload.name || payload.id || normalized),
    accountStatus: payload.account_status,
    currency: payload.currency,
    timezoneName: payload.timezone_name,
  };
}

export async function resolveMetaAdAccounts(
  token: string,
  accountHints?: string,
  options: { includeInactive?: boolean; collector?: MetaRateLimitCollector } = {}
): Promise<MetaAdAccount[]> {
  const safeToken = cleanMetaAccessToken(token);
  if (!safeToken) return [];

  const hintedIds = parseAccountHints(String(accountHints || ''));
  let discovered: (MetaAdAccount | null)[] = hintedIds.length > 0
    ? await Promise.all(
        hintedIds.map((accountId) =>
          fetchMetaAccountDetails(safeToken, accountId, options.collector).catch(() => null)
        )
      )
    : [];

  const hasActiveHint = discovered.some((account) => account && account.accountStatus === 1);
  if (discovered.length === 0 || (!options.includeInactive && !hasActiveHint)) {
    discovered = await fetchAccountsFromMe(safeToken, options.collector);
  }

  const accounts = (discovered.filter(Boolean) as MetaAdAccount[]);
  return options.includeInactive
    ? accounts
    : accounts.filter((account) => account.accountStatus === undefined || account.accountStatus === 1);
}

function safeIsoDate(value?: string) {
  const text = String(value || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function applyDateParams(url: URL, options: FetchMetaInsightsOptions = {}) {
  const fromDate = safeIsoDate(options.fromDate);
  const toDate = safeIsoDate(options.toDate);

  if (fromDate || toDate) {
    const since = fromDate || toDate;
    const until = toDate || todayIsoDate();
    url.searchParams.set('time_range', JSON.stringify({ since, until }));
    return;
  }

  url.searchParams.set('date_preset', options.allDates ? 'maximum' : 'last_30d');
}

function textFromRow(row: Record<string, unknown>, key: string) {
  const value = row[key];
  return value === undefined || value === null ? '' : String(value).trim();
}

function normalizeMetaInsightRow(
  row: Record<string, unknown>,
  account: MetaAdAccount
): Record<string, unknown> {
  const accountId = normalizeAccountId(
    textFromRow(row, 'account_id') || textFromRow(row, 'ad_account_id') || account.id
  );
  const accountName = textFromRow(row, 'account_name') || account.name;
  const campaignId = textFromRow(row, 'campaign_id');
  const campaignName = textFromRow(row, 'campaign_name');
  const adsetId = textFromRow(row, 'adset_id');
  const adsetName = textFromRow(row, 'adset_name');
  const adId = textFromRow(row, 'ad_id');
  const adName = textFromRow(row, 'ad_name');
  const dateStart = textFromRow(row, 'date_start');
  const dateStop = textFromRow(row, 'date_stop') || dateStart;

  return {
    ...row,
    account_id: accountId,
    account_name: accountName,
    ad_account_id: accountId,
    ad_account_name: accountName,
    conta_id: accountId,
    conta_nome: accountName,
    campaign_id: campaignId,
    campaign_name: campaignName,
    campanha_id: campaignId,
    campanha_nome: campaignName,
    adset_id: adsetId,
    adset_name: adsetName,
    conjunto_id: adsetId,
    conjunto_nome: adsetName,
    anuncio_id: adId,
    anuncio_nome: adName,
    data_inicio: dateStart,
    data_fim: dateStop,
  };
}

async function fetchAccountInsights(
  token: string,
  account: MetaAdAccount,
  options: FetchMetaInsightsOptions = {},
  collector?: MetaRateLimitCollector
) {
  const normalized = normalizeAccountId(account.id);
  const firstUrl = withAccessToken(
    new URL(`https://graph.facebook.com/${META_API_VERSION}/${normalized}/insights`),
    token
  );
  firstUrl.searchParams.set('level', 'ad');
  firstUrl.searchParams.set('fields', META_INSIGHTS_FIELDS);
  firstUrl.searchParams.set('breakdowns', 'publisher_platform');
  applyDateParams(firstUrl, options);
  firstUrl.searchParams.set('time_increment', '1');
  firstUrl.searchParams.set('limit', '500');

  const rows = await fetchAllMetaPages<Record<string, unknown>>(firstUrl, 20, collector);
  return rows.map((row) => normalizeMetaInsightRow(row, { ...account, id: normalized }));
}

export async function fetchMetaInsightsFromAllAccounts(
  token: string,
  options: FetchMetaInsightsOptions = {}
): Promise<FetchMetaInsightsResult> {
  const safeToken = cleanMetaAccessToken(token);
  if (!safeToken) return { accounts: [], rows: [] };

  const collector = createMetaRateLimitCollector();
  const accounts = await resolveMetaAdAccounts(safeToken, options.accountHints, { collector });

  const perAccountRows = await Promise.all(
    accounts.map(async (account) => {
      try {
        return await fetchAccountInsights(safeToken, account, options, collector);
      } catch {
        return [];
      }
    })
  );

  return {
    accounts,
    rows: perAccountRows.flat(),
    rateLimit: collector.snapshot,
  };
}
