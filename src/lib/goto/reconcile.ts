import { getSupabaseServiceClient } from '@/lib/supabase/server';
import {
  fetchGoToPhoneNumbersPage,
  fetchGoToReportSummariesPage,
  fetchGoToUsersLinesPage,
  getGoToSummaryDurationSeconds,
  getGoToSyncIntegration,
  getValidGoToAccessToken,
} from '@/lib/goto/connect';

export interface GoToReconcileOptions {
  dryRun?: boolean;
  mode?: 'incremental' | 'backfill';
  startTime?: string;
  endTime?: string;
  limitPages?: number;
}

export interface GoToReconcileResult {
  dryRun: boolean;
  mode: 'dry_run' | 'incremental' | 'backfill';
  startedAt: string;
  finishedAt: string;
  accountKey: string;
  windowStart: string;
  windowEnd: string;
  pagesFetched: number;
  callsFetched: number;
  callsUpserted: number;
  usersUpserted: number;
  linesUpserted: number;
  phoneNumbersUpserted: number;
}

const PAGE_SIZE = 100;
const WINDOW_DAYS = 7;

const toIso = (value: unknown) => {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const toDateKey = (value: string) => value.slice(0, 10);

const first = <T>(values: T[]) => values.find((value) => value !== undefined && value !== null && String(value).trim() !== '');

const partiesOf = (summary: any) => [
  summary.caller,
  ...(Array.isArray(summary.participants) ? summary.participants : []),
].filter(Boolean);

const partyType = (party: any) => party?.type || {};

const partyName = (party: any) =>
  String(first([
    party?.name,
    party?.displayName,
    partyType(party).name,
    partyType(party).callee?.name,
    party?.number,
    partyType(party).extensionNumber,
    partyType(party).callee?.number,
  ]) || '').trim();

const partyNumber = (party: any) =>
  String(first([
    party?.number,
    partyType(party).extensionNumber,
    partyType(party).callee?.number,
    partyType(party).number,
  ]) || '').trim();

const lineParty = (summary: any) =>
  partiesOf(summary).find((party) => String(partyType(party).value || '').toUpperCase() === 'LINE');

const externalNumber = (summary: any) => {
  const direction = String(summary.direction || '').toUpperCase();
  if (direction === 'INBOUND' && summary.caller?.number) return String(summary.caller.number);
  const phoneParty = partiesOf(summary).find((party) => String(partyType(party).value || '').toUpperCase() === 'PHONE_NUMBER');
  return partyNumber(phoneParty);
};

const normalizeCall = (summary: any) => {
  const callCreated = toIso(summary.callCreated || summary.startTime || summary.startedAt);
  if (!callCreated) return null;

  const line = lineParty(summary);
  const lineType = partyType(line);
  const callerType = partyType(summary.caller);
  const participants = Array.isArray(summary.participants) ? summary.participants : [];
  const primaryName = partyName(line) || partyName(summary.caller);

  return {
    conversation_space_id: String(summary.conversationSpaceId || summary.id || '').trim(),
    account_key: String(summary.accountKey || '').trim(),
    call_created: callCreated,
    call_answered: toIso(summary.callAnswered || summary.answeredAt),
    call_ended: toIso(summary.callEnded || summary.endTime || summary.endedAt),
    call_date: toDateKey(callCreated),
    duration_seconds: getGoToSummaryDurationSeconds(summary),
    direction: String(summary.direction || '').trim() || null,
    call_initiator: String(summary.callInitiator || '').trim() || null,
    caller_outcome: String(summary.callerOutcome || summary.outcome || '').trim() || null,
    caller_name: partyName(summary.caller) || null,
    caller_number: partyNumber(summary.caller) || null,
    caller_type: String(callerType.value || '').trim() || null,
    caller_line_id: String(callerType.lineId || '').trim() || null,
    caller_user_id: String(callerType.userId || '').trim() || null,
    caller_user_key: String(callerType.userKey || '').trim() || null,
    caller_extension_number: String(callerType.extensionNumber || '').trim() || null,
    primary_operator_name: primaryName || null,
    primary_line_id: String(lineType.lineId || callerType.lineId || '').trim() || null,
    primary_user_id: String(lineType.userId || callerType.userId || '').trim() || null,
    primary_user_key: String(lineType.userKey || callerType.userKey || '').trim() || null,
    primary_extension_number: String(lineType.extensionNumber || callerType.extensionNumber || '').trim() || null,
    primary_external_number: externalNumber(summary) || null,
    participant_count: participants.length,
    participants_json: participants,
    ai_sentiment: String(summary.aiAnalysis?.sentiment || '').trim() || null,
    ai_summary: String(summary.aiAnalysis?.summary || '').trim() || null,
    ai_topics_json: Array.isArray(summary.aiAnalysis?.topics) ? summary.aiAnalysis.topics : [],
    ai_flags_json: Array.isArray(summary.aiAnalysis?.flags) ? summary.aiAnalysis.flags : [],
    raw_summary_json: summary,
    synced_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
};

const normalizeUser = (accountKey: string, user: any) => {
  const lines = Array.isArray(user.lines) ? user.lines : [];
  const primaryLine = lines.find((line: any) => line.primary) || lines[0] || {};
  return {
    account_key: accountKey,
    user_key: String(user.userKey || '').trim(),
    user_id: String(user.userId || '').trim() || null,
    display_name: String(primaryLine.name || user.name || user.displayName || '').trim() || null,
    primary_line_id: String(primaryLine.id || '').trim() || null,
    primary_extension_number: String(primaryLine.number || '').trim() || null,
    raw_json: user,
    synced_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
};

const normalizeLine = (accountKey: string, user: any, line: any) => ({
  line_id: String(line.id || '').trim(),
  account_key: String(line.accountKey || accountKey),
  user_key: String(user.userKey || '').trim() || null,
  user_id: String(user.userId || '').trim() || null,
  display_name: String(line.name || '').trim() || null,
  extension_number: String(line.number || '').trim() || null,
  organization_id: String(line.organization?.id || '').trim() || null,
  organization_name: String(line.organization?.name || '').trim() || null,
  is_primary: Boolean(line.primary),
  region: String(line.region || '').trim() || null,
  raw_json: line,
  synced_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
});

const normalizePhoneNumber = (accountKey: string, item: any) => ({
  phone_number_id: String(item.id || '').trim(),
  account_key: String(item.accountKey || accountKey),
  organization_id: String(item.organizationId || '').trim() || null,
  phone_number: String(item.number || '').trim() || null,
  name: String(item.name || '').trim() || null,
  route_to_id: String(item.routeTo?.id || '').trim() || null,
  route_to_type: String(item.routeTo?.type || '').trim() || null,
  status: String(item.status || '').trim() || null,
  raw_json: item,
  synced_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
});

async function upsertBatches(supabase: any, table: string, records: Array<Record<string, unknown>>, onConflict: string) {
  const batchSize = 500;
  for (let index = 0; index < records.length; index += batchSize) {
    const batch = records.slice(index, index + batchSize);
    const { error } = await supabase.from(table).upsert(batch, { onConflict });
    if (error) throw new Error(`Supabase ${table} upsert error: ${error.message}`);
  }
}

async function fetchPaged<T>(
  loadPage: (pageMarker?: string) => Promise<{ items?: T[]; nextPageMarker?: string }>,
  limitPages?: number
) {
  const items: T[] = [];
  let pageMarker = '';
  let pagesFetched = 0;
  do {
    const page = await loadPage(pageMarker || undefined);
    pagesFetched += 1;
    items.push(...(Array.isArray(page.items) ? page.items : []));
    pageMarker = String(page.nextPageMarker || '');
  } while (pageMarker && (!limitPages || pagesFetched < limitPages));
  return { items, pagesFetched };
}

function splitWindows(start: Date, end: Date) {
  const windows: Array<{ start: Date; end: Date }> = [];
  let cursor = new Date(start);
  while (cursor < end) {
    const next = new Date(Math.min(end.getTime(), cursor.getTime() + WINDOW_DAYS * 86400_000));
    windows.push({ start: new Date(cursor), end: next });
    cursor = next;
  }
  return windows;
}

export async function reconcileGoToData(options: GoToReconcileOptions = {}): Promise<GoToReconcileResult> {
  const startedAt = new Date().toISOString();
  const now = new Date();
  const mode = options.dryRun ? 'dry_run' : options.mode === 'backfill' ? 'backfill' : 'incremental';
  const windowEnd = options.endTime ? new Date(options.endTime) : now;
  const windowStart = options.startTime
    ? new Date(options.startTime)
    : mode === 'backfill'
      ? new Date('2026-01-01T00:00:00.000Z')
      : new Date(windowEnd.getTime() - 48 * 3600_000);

  if (Number.isNaN(windowStart.getTime()) || Number.isNaN(windowEnd.getTime()) || windowStart >= windowEnd) {
    throw new Error('Janela GoTo invalida.');
  }

  const integration = await getGoToSyncIntegration();
  if (!integration?.connected) throw new Error('Nenhuma integracao GoTo central conectada.');
  const accountKey = String(integration.config.account_key || '').trim();
  if (!accountKey) throw new Error('Integracao GoTo central sem account_key.');
  const accessToken = await getValidGoToAccessToken(integration.userId, integration.config);
  if (!accessToken) throw new Error('Token GoTo central expirado. Reconecte a conta.');

  const supabase = getSupabaseServiceClient();
  const usersPage = await fetchPaged<any>(
    (pageMarker) => fetchGoToUsersLinesPage(accessToken, accountKey, pageMarker, PAGE_SIZE),
    options.limitPages
  );
  const phonePage = await fetchPaged<any>(
    (pageMarker) => fetchGoToPhoneNumbersPage(accessToken, accountKey, pageMarker, PAGE_SIZE),
    options.limitPages
  );

  const users = usersPage.items.map((user) => normalizeUser(accountKey, user)).filter((user) => user.user_key);
  const lines = usersPage.items
    .flatMap((user) => (Array.isArray(user.lines) ? user.lines : []).map((line: any) => normalizeLine(accountKey, user, line)))
    .filter((line) => line.line_id);
  const phoneNumbers = phonePage.items.map((item) => normalizePhoneNumber(accountKey, item)).filter((item) => item.phone_number_id);

  let pagesFetched = usersPage.pagesFetched + phonePage.pagesFetched;
  const callRecords: Array<Record<string, unknown>> = [];
  for (const window of splitWindows(windowStart, windowEnd)) {
    const page = await fetchPaged<any>(
      (pageMarker) => fetchGoToReportSummariesPage(accessToken, accountKey, window.start, window.end, pageMarker, PAGE_SIZE),
      options.limitPages
    );
    pagesFetched += page.pagesFetched;
    callRecords.push(...page.items.map(normalizeCall).filter(Boolean) as Array<Record<string, unknown>>);
  }

  if (!options.dryRun) {
    if (users.length > 0) await upsertBatches(supabase, 'goto_users', users, 'account_key,user_key');
    if (lines.length > 0) await upsertBatches(supabase, 'goto_lines', lines, 'line_id');
    if (phoneNumbers.length > 0) await upsertBatches(supabase, 'goto_phone_numbers', phoneNumbers, 'phone_number_id');
    if (callRecords.length > 0) await upsertBatches(supabase, 'goto_calls', callRecords, 'conversation_space_id');
  }

  const result: GoToReconcileResult = {
    dryRun: Boolean(options.dryRun),
    mode,
    startedAt,
    finishedAt: new Date().toISOString(),
    accountKey,
    windowStart: windowStart.toISOString(),
    windowEnd: windowEnd.toISOString(),
    pagesFetched,
    callsFetched: callRecords.length,
    callsUpserted: options.dryRun ? 0 : callRecords.length,
    usersUpserted: options.dryRun ? 0 : users.length,
    linesUpserted: options.dryRun ? 0 : lines.length,
    phoneNumbersUpserted: options.dryRun ? 0 : phoneNumbers.length,
  };

  if (!options.dryRun) {
    await supabase.from('goto_sync_runs').insert({
      mode,
      status: 'success',
      started_at: result.startedAt,
      finished_at: result.finishedAt,
      window_start: result.windowStart,
      window_end: result.windowEnd,
      account_key: accountKey,
      pages_fetched: result.pagesFetched,
      calls_fetched: result.callsFetched,
      calls_upserted: result.callsUpserted,
      users_upserted: result.usersUpserted,
      lines_upserted: result.linesUpserted,
      phone_numbers_upserted: result.phoneNumbersUpserted,
      metadata: { dryRun: result.dryRun },
    });
  }

  return result;
}
