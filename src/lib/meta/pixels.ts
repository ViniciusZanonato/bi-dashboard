import {
  cleanMetaAccessToken,
  createMetaRateLimitCollector,
  fetchAllMetaPages,
  normalizeAccountId,
  resolveMetaAdAccounts,
  type MetaAdAccount,
  type MetaRateLimitCollector,
  type MetaRateLimitSnapshot,
  withAccessToken,
} from './client';

export interface MetaPixel {
  id: string;
  name: string;
  accountId: string;
  accountName: string;
  accountStatus?: number;
  code?: string;
  lastFiredTime?: string;
  creationTime?: string;
}

export interface MetaPixelEventRow {
  pixelId: string;
  pixelName: string;
  accountId: string;
  accountName: string;
  eventName: string;
  count: number;
  dateStart: string;
  dateEnd: string;
  lastFiredTime?: string;
  source: 'meta_pixel';
}

export interface FetchMetaPixelsOptions {
  accountHints?: string;
  fromDate?: string;
  toDate?: string;
  allDates?: boolean;
}

export interface FetchMetaPixelsResult {
  accounts: MetaAdAccount[];
  pixels: MetaPixel[];
  events: MetaPixelEventRow[];
  dateStart: string;
  dateEnd: string;
  rateLimit?: MetaRateLimitSnapshot;
}

interface RawPixelStatsItem {
  event?: unknown;
  event_name?: unknown;
  action_type?: unknown;
  name?: unknown;
  count?: unknown;
  value?: unknown;
  total?: unknown;
  data?: unknown;
  values?: unknown;
  results?: unknown;
}

function safeIsoDate(value?: string) {
  const text = String(value || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function currentSemesterStartDate(): string {
  const date = new Date();
  date.setMonth(date.getMonth() < 6 ? 0 : 6, 1);
  date.setHours(0, 0, 0, 0);
  return date.toISOString().slice(0, 10);
}

function resolvePixelDateRange(options: FetchMetaPixelsOptions) {
  return {
    dateStart: safeIsoDate(options.fromDate) || currentSemesterStartDate(),
    dateEnd: safeIsoDate(options.toDate) || todayIsoDate(),
  };
}

function toNumber(value: unknown): number {
  const parsed = Number(String(value ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

function text(value: unknown) {
  return String(value ?? '').trim();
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

function extractEventName(item: RawPixelStatsItem): string {
  return text(item.event || item.event_name || item.action_type || item.name);
}

function extractEventCount(item: RawPixelStatsItem): number {
  return Math.max(toNumber(item.count), toNumber(item.value), toNumber(item.total));
}

export function extractPixelEventCounts(payload: unknown): { eventName: string; count: number }[] {
  const found = new Map<string, number>();

  const visit = (value: unknown) => {
    if (!value) return;
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (typeof value !== 'object') return;

    const item = value as RawPixelStatsItem & Record<string, unknown>;
    const eventName = extractEventName(item);
    const count = extractEventCount(item);
    if (eventName && count > 0) {
      found.set(eventName, (found.get(eventName) ?? 0) + count);
    }

    if (item.data && !Array.isArray(item.data) && typeof item.data === 'object') {
      Object.entries(item.data as Record<string, unknown>).forEach(([key, rawCount]) => {
        const numeric = toNumber(rawCount);
        if (key && numeric > 0) found.set(key, (found.get(key) ?? 0) + numeric);
      });
    }

    visit(item.data);
    visit(item.values);
    visit(item.results);
  };

  visit(payload);
  return Array.from(found.entries()).map(([eventName, count]) => ({ eventName, count }));
}

async function mapWithConcurrency<T, R>(
  values: T[],
  concurrency: number,
  mapper: (value: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  let index = 0;

  async function worker() {
    while (index < values.length) {
      const current = values[index++];
      results.push(await mapper(current));
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, values.length) }, worker));
  return results;
}

async function fetchAccountPixels(token: string, account: MetaAdAccount, collector?: MetaRateLimitCollector) {
  const accountId = normalizeAccountId(account.id);
  const url = withAccessToken(new URL(`https://graph.facebook.com/v25.0/${accountId}/adspixels`), token);
  url.searchParams.set('fields', 'id,name,code,last_fired_time,creation_time');
  url.searchParams.set('limit', '200');

  const rows = await fetchAllMetaPages<{
    id?: string;
    name?: string;
    code?: string;
    last_fired_time?: string;
    creation_time?: string;
  }>(url, 10, collector);

  return rows
    .map((row) => ({
      id: text(row.id),
      name: text(row.name || row.id || 'Pixel sem nome'),
      accountId,
      accountName: account.name,
      accountStatus: account.accountStatus,
      code: text(row.code),
      lastFiredTime: text(row.last_fired_time),
      creationTime: text(row.creation_time),
    }))
    .filter((row) => row.id);
}

async function fetchPixelStats(
  token: string,
  pixel: MetaPixel,
  dateStart: string,
  dateEnd: string,
  collector?: MetaRateLimitCollector
) {
  const url = withAccessToken(new URL(`https://graph.facebook.com/v25.0/${pixel.id}/stats`), token);
  url.searchParams.set('aggregation', 'event_total_counts');
  url.searchParams.set('start_time', dateStart);
  url.searchParams.set('end_time', dateEnd);

  const response = await fetch(url.toString(), { method: 'GET', cache: 'no-store' });
  collectRateLimitHeaders(response, collector);
  if (!response.ok) return [];
  const payload = await response.json().catch(() => ({}));

  return extractPixelEventCounts(payload).map((event) => ({
    pixelId: pixel.id,
    pixelName: pixel.name,
    accountId: pixel.accountId,
    accountName: pixel.accountName,
    eventName: event.eventName,
    count: event.count,
    dateStart,
    dateEnd,
    lastFiredTime: pixel.lastFiredTime,
    source: 'meta_pixel' as const,
  }));
}

export async function fetchMetaPixelsFromAllAccounts(
  token: string,
  options: FetchMetaPixelsOptions = {}
): Promise<FetchMetaPixelsResult> {
  const safeToken = cleanMetaAccessToken(token);
  const { dateStart, dateEnd } = resolvePixelDateRange(options);
  if (!safeToken) return { accounts: [], pixels: [], events: [], dateStart, dateEnd };

  const collector = createMetaRateLimitCollector();
  const accounts = await resolveMetaAdAccounts(safeToken, options.accountHints, {
    includeInactive: true,
    collector,
  });

  const pixelsByAccount = await Promise.all(
    accounts.map((account) => fetchAccountPixels(safeToken, account, collector).catch(() => []))
  );
  const pixels = pixelsByAccount.flat();
  const eventGroups = await mapWithConcurrency(pixels, 4, (pixel) =>
    fetchPixelStats(safeToken, pixel, dateStart, dateEnd, collector).catch(() => [])
  );

  return {
    accounts,
    pixels,
    events: eventGroups.flat(),
    dateStart,
    dateEnd,
    rateLimit: collector.snapshot,
  };
}
