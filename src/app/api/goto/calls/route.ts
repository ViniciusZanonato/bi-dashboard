import { NextRequest, NextResponse } from 'next/server';
import { getAppSession } from '@/lib/auth/session';
import { hasDashboardAccess } from '@/lib/auth/dashboard-access';
import { getAppRequestAccess } from '@/lib/auth/request-access';
import { getSupabaseServiceClient } from '@/lib/supabase/server';
import { filterCallsByDailyTimeWindow } from '@/lib/goto/analytics';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const allowedSectors = new Set(['all', 'extensao', 'vestibular']);
const scopedSectors = new Set(['extensao', 'vestibular']);
const PAGE_SIZE = 1000;
const MAX_CALLS_PER_REQUEST = 50000;

const parseDate = (value: string | null, fallback: Date) => {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date;
};

const parseDays = (value: string | null) => {
  const days = Number(value || 7);
  return Number.isFinite(days) && days > 0 && days <= 366 ? Math.floor(days) : 7;
};

const isAnswered = (call: any) => Boolean(call.call_answered) && String(call.caller_outcome || '').toUpperCase() !== 'MISSED';

const callName = (call: any, mappings: Map<string, any>) => {
  const keys = [
    call.primary_user_key ? `user:${call.primary_user_key}` : '',
    call.caller_user_key ? `user:${call.caller_user_key}` : '',
    call.primary_line_id ? `line:${call.primary_line_id}` : '',
    call.caller_line_id ? `line:${call.caller_line_id}` : '',
  ].filter(Boolean);
  for (const key of keys) {
    const mapping = mappings.get(key);
    if (mapping?.display_name) return String(mapping.display_name);
  }
  return String(call.primary_operator_name || call.caller_name || 'Sem identificacao');
};

const callSectors = (call: any, mappings: Map<string, any>) => {
  const keys = [
    call.primary_user_key ? `user:${call.primary_user_key}` : '',
    call.caller_user_key ? `user:${call.caller_user_key}` : '',
    call.primary_line_id ? `line:${call.primary_line_id}` : '',
    call.caller_line_id ? `line:${call.caller_line_id}` : '',
  ].filter(Boolean);
  const sectors = new Set<string>();
  keys.forEach((key) => {
    const sector = String(mappings.get(key)?.sector || '').trim();
    if (scopedSectors.has(sector)) sectors.add(sector);
  });
  return Array.from(sectors);
};

const toActivityPayload = (calls: any[], mappings: Map<string, any>) => {
  const byName = new Map<string, { userId: string; name: string; calls: number; answered: number; totalDuration: number; sectors: Set<string> }>();
  calls.forEach((call) => {
    const name = callName(call, mappings);
    const current = byName.get(name) || {
      userId: String(call.primary_user_id || call.caller_user_id || name),
      name,
      calls: 0,
      answered: 0,
      totalDuration: 0,
      sectors: new Set<string>(),
    };
    current.calls += 1;
    current.answered += isAnswered(call) ? 1 : 0;
    current.totalDuration += Number(call.duration_seconds || 0);
    callSectors(call, mappings).forEach((sector) => current.sectors.add(sector));
    byName.set(name, current);
  });

  return Array.from(byName.values())
    .sort((a, b) => b.calls - a.calls)
    .map((row) => ({
      id: row.userId,
      userId: row.userId,
      name: row.name,
      userName: row.name,
      totalCalls: row.calls,
      calls: row.calls,
      answeredCalls: row.answered,
      totalDurationSeconds: row.totalDuration,
      sectors: Array.from(row.sectors),
      sector: row.sectors.size === 1 ? Array.from(row.sectors)[0] : row.sectors.size > 1 ? 'mixed' : 'all',
    }));
};

const toCallPayload = (call: any, index: number, mappings: Map<string, any>) => {
  const sectors = callSectors(call, mappings);
  const sector = sectors.length === 1 ? sectors[0] : sectors.length > 1 ? 'mixed' : 'all';
  return {
    id: String(call.conversation_space_id || `goto-${index}`),
    callId: String(call.conversation_space_id || `goto-${index}`),
    conversationSpaceId: String(call.conversation_space_id || ''),
    startTime: call.call_created,
    endTime: call.call_ended,
    startedAt: call.call_created,
    endedAt: call.call_ended,
    durationSeconds: Number(call.duration_seconds || 0),
    direction: call.direction,
    result: call.caller_outcome || 'Sem status',
    status: call.caller_outcome || 'Sem status',
    userId: call.primary_user_id || call.caller_user_id || '',
    agentId: call.primary_user_id || call.caller_user_id || '',
    userName: callName(call, mappings),
    agentName: callName(call, mappings),
    sector,
    sectors,
    sectorLabel: sector === 'extensao' ? 'Extensao' : sector === 'vestibular' ? 'Vestibular' : sector === 'mixed' ? 'Extensao + Vestibular' : 'Sem setor',
    caller: {
      name: call.caller_name,
      number: call.caller_number,
      type: {
        value: call.caller_type,
        lineId: call.caller_line_id,
        userId: call.caller_user_id,
        userKey: call.caller_user_key,
        extensionNumber: call.caller_extension_number,
      },
    },
    participants: Array.isArray(call.participants_json) ? call.participants_json : [],
    raw: call.raw_summary_json,
  };
};

const buildCallsQuery = (
  supabase: any,
  start: Date,
  end: Date,
  direction: string | null,
  sector: string,
  sectorUserKeys: Set<string>,
  sectorLineIds: Set<string>
) => {
  let query = supabase
    .from('goto_calls')
    .select('*')
    .gte('call_created', start.toISOString())
    .lte('call_created', end.toISOString())
    .order('call_created', { ascending: false });

  if (direction) query = query.eq('direction', direction.toUpperCase());
  if (sector !== 'all' && allowedSectors.has(sector)) {
    const userFilter = [...sectorUserKeys].map((value) => `primary_user_key.eq.${value},caller_user_key.eq.${value}`);
    const lineFilter = [...sectorLineIds].map((value) => `primary_line_id.eq.${value},caller_line_id.eq.${value}`);
    query = query.or([...userFilter, ...lineFilter].join(','));
  }

  return query;
};

const fetchCallsInPages = async (
  supabase: any,
  start: Date,
  end: Date,
  direction: string | null,
  sector: string,
  sectorUserKeys: Set<string>,
  sectorLineIds: Set<string>
) => {
  const calls: any[] = [];
  for (let offset = 0; offset < MAX_CALLS_PER_REQUEST; offset += PAGE_SIZE) {
    const { data, error } = await buildCallsQuery(supabase, start, end, direction, sector, sectorUserKeys, sectorLineIds)
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    const page = data || [];
    calls.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return calls;
};

export async function GET(request: NextRequest) {
  const session = getAppSession(request);
  if (!session) return NextResponse.json({ error: 'Nao autorizado' }, { status: 401 });

  try {
    const supabase = getSupabaseServiceClient();
    const days = parseDays(request.nextUrl.searchParams.get('days'));
    const end = parseDate(request.nextUrl.searchParams.get('endTime') || request.nextUrl.searchParams.get('endDate'), new Date());
    const start = parseDate(
      request.nextUrl.searchParams.get('startTime') || request.nextUrl.searchParams.get('startDate'),
      new Date(end.getTime() - days * 86400_000)
    );
    const sector = request.nextUrl.searchParams.get('sector') || request.nextUrl.searchParams.get('group') || 'all';
    const direction = request.nextUrl.searchParams.get('direction');
    const startHour = request.nextUrl.searchParams.get('startHour');
    const endHour = request.nextUrl.searchParams.get('endHour');
    const current = await getAppRequestAccess(request);
    if (!current) return NextResponse.json({ error: 'Nao autorizado' }, { status: 401 });
    const requiredDashboard = sector === 'extensao' ? 'goto-extensao' : sector === 'vestibular' ? 'goto-vestibular' : 'goto-geral';
    if (!hasDashboardAccess(current.access, requiredDashboard)) {
      return NextResponse.json({ ok: false, error: 'Sem permissão para este recorte GoTo.' }, { status: 403 });
    }

    const { data: mappingsData, error: mappingsError } = await supabase
      .from('goto_operator_mappings')
      .select('profile_id,account_key,goto_user_key,goto_user_id,line_id,extension_number,display_name,sector,active')
      .eq('active', true);
    if (mappingsError) throw mappingsError;

    const mappings = new Map<string, any>();
    const sectorUserKeys = new Set<string>();
    const sectorLineIds = new Set<string>();
    (mappingsData || []).forEach((mapping: any) => {
      if (mapping.goto_user_key) mappings.set(`user:${mapping.goto_user_key}`, mapping);
      if (mapping.line_id) mappings.set(`line:${mapping.line_id}`, mapping);
      if (sector !== 'all' && allowedSectors.has(sector) && mapping.sector === sector) {
        if (mapping.goto_user_key) sectorUserKeys.add(String(mapping.goto_user_key));
        if (mapping.line_id) sectorLineIds.add(String(mapping.line_id));
      }
    });

    if (sector !== 'all' && allowedSectors.has(sector)) {
      if (sectorUserKeys.size === 0 && sectorLineIds.size === 0) {
        return NextResponse.json({ ok: true, calls: { items: [] }, userActivity: { items: [] }, users: { users: [] }, range: { startTime: start.toISOString(), endTime: end.toISOString(), days } });
      }
    }

    const fetchedCalls = await fetchCallsInPages(supabase, start, end, direction, sector, sectorUserKeys, sectorLineIds);
    const calls = filterCallsByDailyTimeWindow(
      fetchedCalls,
      (call) => {
        const date = new Date(call.call_created);
        return Number.isNaN(date.getTime()) ? null : date;
      },
      startHour,
      endHour
    );
    const activity = toActivityPayload(calls, mappings);
    const users = activity.map((row) => ({ id: row.userId, userId: row.userId, name: row.name, displayName: row.name }));

    return NextResponse.json({
      ok: true,
      connected: true,
      range: { startTime: start.toISOString(), endTime: end.toISOString(), days, returned: calls.length, pageSize: PAGE_SIZE },
      calls: { items: calls.map((call, index) => toCallPayload(call, index, mappings)) },
      userActivity: { items: activity },
      users: { users },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
