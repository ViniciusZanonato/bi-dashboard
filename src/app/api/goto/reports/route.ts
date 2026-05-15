import { NextRequest, NextResponse } from 'next/server';
import { getAppSession } from '@/lib/auth/session';
import {
  fetchGoToReportSummaries,
  getGoToIntegration,
  getGoToSummaryDurationSeconds,
  getValidGoToAccessToken,
} from '@/lib/goto/connect';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const normalize = (value: unknown) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

const toIso = (value: unknown) => {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const getNested = (source: any, paths: string[]) => {
  for (const path of paths) {
    const value = path.split('.').reduce((acc, key) => acc?.[key], source);
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return '';
};

const extractList = (...values: unknown[]) => {
  for (const value of values) {
    if (Array.isArray(value)) return value;
  }
  return [];
};

const participantName = (participant: any) =>
  String(
    participant?.name ||
      participant?.displayName ||
      participant?.user?.name ||
      participant?.email ||
      participant?.number ||
      participant?.phoneNumber ||
      ''
  ).trim();

const summaryParticipants = (summary: any) =>
  extractList(summary.participants, summary.callParticipants, summary.users, summary.parties, summary.legs);

const callName = (summary: any) => {
  const direct = getNested(summary, [
    'user.name',
    'agent.name',
    'owner.name',
    'caller.name',
    'callerName',
    'from.name',
    'fromName',
    'userName',
    'agentName',
    'createdBy.name',
  ]);
  if (direct) return String(direct);

  const participant = summaryParticipants(summary).map(participantName).find(Boolean);
  return participant || 'Sem identificacao';
};

const callUserId = (summary: any) =>
  String(getNested(summary, ['user.id', 'agent.id', 'owner.id', 'caller.id', 'userId', 'agentId', 'createdBy.id']) || '').trim();

const callDirection = (summary: any) => {
  const raw = normalize(summary.direction || summary.callDirection || summary.type || summary.callType || summary.directionType);
  if (raw.includes('inbound') || raw.includes('incoming') || raw.includes('entrada') || raw === 'in') return 'inbound';
  if (raw.includes('outbound') || raw.includes('outgoing') || raw.includes('saida') || raw === 'out') return 'outbound';
  if (raw.includes('internal') || raw.includes('interna')) return 'internal';
  return String(summary.direction || summary.callDirection || summary.type || '');
};

const callResult = (summary: any) =>
  String(summary.disposition || summary.status || summary.result || summary.callResult || summary.outcome || 'Sem status');

const isAnswered = (summary: any) => {
  const result = normalize(callResult(summary));
  return ['answered', 'completed', 'connected', 'success', 'normal', 'atendida'].some((token) => result.includes(token));
};

const normalizeSummary = (summary: any, index: number) => {
  const startedAt = toIso(summary.callCreated || summary.startTime || summary.startedAt || summary.startDateTime || summary.createdAt);
  const endedAt = toIso(summary.callEnded || summary.endTime || summary.endedAt || summary.endDateTime);
  const durationSeconds = getGoToSummaryDurationSeconds(summary);
  const participants = summaryParticipants(summary).map(participantName).filter(Boolean);
  const caller = callName(summary);
  const userId = callUserId(summary);

  return {
    ...summary,
    id: String(summary.conversationSpaceId || summary.id || summary.callId || `goto-${index}`),
    callId: String(summary.conversationSpaceId || summary.id || summary.callId || `goto-${index}`),
    startTime: startedAt,
    endTime: endedAt,
    startedAt,
    endedAt,
    durationSeconds,
    direction: callDirection(summary),
    result: callResult(summary),
    status: callResult(summary),
    userId,
    agentId: userId,
    userName: caller,
    agentName: caller,
    user: { id: userId, name: caller },
    participants: participants.map((name) => ({ name })),
  };
};

const buildUserActivity = (calls: any[]) => {
  const byName = new Map<string, { userId: string; name: string; calls: number; answered: number; totalDuration: number }>();

  for (const call of calls) {
    const name = String(call.userName || 'Sem identificacao');
    const current = byName.get(name) || {
      userId: String(call.userId || ''),
      name,
      calls: 0,
      answered: 0,
      totalDuration: 0,
    };
    current.calls += 1;
    current.answered += isAnswered(call) ? 1 : 0;
    current.totalDuration += Number(call.durationSeconds || 0);
    if (!current.userId && call.userId) current.userId = String(call.userId);
    byName.set(name, current);
  }

  return Array.from(byName.values())
    .sort((a, b) => b.calls - a.calls)
    .map((row, index) => ({
      id: row.userId || `goto-user-${index}`,
      userId: row.userId || `goto-user-${index}`,
      name: row.name,
      userName: row.name,
      totalCalls: row.calls,
      calls: row.calls,
      answeredCalls: row.answered,
      totalDurationSeconds: row.totalDuration,
    }));
};

const parseDays = (value: string | null) => {
  const parsed = Number(value || 7);
  if ([7, 14, 30].includes(parsed)) return parsed;
  return 7;
};

const permissionMessage = 'Conta conectada, mas sem permissao para relatorios GoTo.';

export async function GET(request: NextRequest) {
  const session = getAppSession(request);
  if (!session) return NextResponse.json({ error: 'Nao autorizado' }, { status: 401 });

  try {
    const days = parseDays(request.nextUrl.searchParams.get('days'));
    const integration = await getGoToIntegration(session.id);
    if (!integration?.connected) {
      return NextResponse.json({ connected: false, error: 'GoTo nao conectado.' }, { status: 404 });
    }

    const accountKey = String(integration.config.account_key || '').trim();
    if (!accountKey) {
      return NextResponse.json({ connected: true, needsReconnect: true, error: 'Conta GoTo sem accountKey. Reconecte sua conta.' }, { status: 409 });
    }

    const accessToken = await getValidGoToAccessToken(session.id, integration.config);
    if (!accessToken) {
      return NextResponse.json({ connected: true, needsReconnect: true, error: 'Sessao GoTo expirada. Reconecte sua conta.' }, { status: 401 });
    }

    const now = new Date();
    const start = new Date(now.getTime() - days * 86400_000);
    const summaries = await fetchGoToReportSummaries(accessToken, accountKey, start, now);
    const calls = summaries.map(normalizeSummary);
    const userActivity = buildUserActivity(calls);
    const users = userActivity.map((row) => ({
      id: row.userId,
      userId: row.userId,
      name: row.name,
      displayName: row.name,
    }));

    return NextResponse.json({
      ok: true,
      connected: true,
      accountName: integration.config.account_name || null,
      principal: integration.config.principal || null,
      updatedAt: integration.updatedAt || null,
      range: { days, startTime: start.toISOString(), endTime: now.toISOString() },
      calls: { items: calls },
      userActivity: { items: userActivity },
      users: { users },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const status = Number((error as { status?: number }).status || 500);
    const message = status === 403
      ? permissionMessage
      : status === 401
        ? 'Sessao GoTo expirada. Reconecte sua conta.'
        : error instanceof Error ? error.message : String(error);

    return NextResponse.json({
      ok: false,
      connected: true,
      needsReconnect: status === 401,
      error: message,
    }, { status: status === 403 ? 403 : status === 401 ? 401 : 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
