'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useGoTo } from '@/contexts/GoToContext';
import { useAuth } from '@/contexts/AuthContext';
import {
  buildGoToCallRanking,
  filterCallsByDailyTimeWindow,
  GoToRankedCaller,
} from '@/lib/goto/analytics';

export type GoToGroupKey = 'all' | 'extensao' | 'vestibular';
type ScopedGroup = Exclude<GoToGroupKey, 'all'>;
type DirectionKey = 'inbound' | 'outbound' | 'internal';

type ActivityRow = { name: string; calls: number; answered: number; totalDuration: number; raw: any };
type DirectionStats = Record<DirectionKey, number>;
type Rosters = Record<ScopedGroup, string[]>;
type TrendPoint = { label: string; calls: number; duration: number; avgDuration: number };
type SectorStats = {
  group: GoToGroupKey;
  label: string;
  calls: number;
  answered: number;
  totalDuration: number;
  avgDuration: number;
  attendanceRate: number;
  operators: number;
  directionCounts: DirectionStats;
};
type RecentCallRow = {
  id: string;
  when: Date | null;
  duration: number;
  directionLabel: string;
  caller: string;
  participants: string;
  result: string;
};
type GoToSyncRun = {
  id: string;
  mode: string;
  status: string;
  started_at: string;
  finished_at: string | null;
  window_start: string | null;
  window_end: string | null;
  calls_fetched: number;
  calls_upserted: number;
  users_upserted: number;
  lines_upserted: number;
  phone_numbers_upserted: number;
  error_message: string | null;
};

type UserDirectory = {
  userMap: Record<string, string>;
  groupsByUserId: Map<string, Set<ScopedGroup>>;
  groupsByName: Map<string, Set<ScopedGroup>>;
};

export interface GoToSummary {
  callsToday: number;
  callsWeek: number;
  answeredCalls: number;
  avgDuration: number;
  attendanceRate: number;
  ranking: GoToRankedCaller[];
  totalDuration: number;
  directionCounts: DirectionStats;
  selectedGroup: GoToGroupKey;
  selectedGroupLabel: string;
  sectorStats: SectorStats[];
}

interface GoToActivityProps {
  sectorLabel?: string;
  allowedGroups?: GoToGroupKey[];
  defaultGroup?: GoToGroupKey;
  hideGroupFilter?: boolean;
  dateStart?: string;
  dateEnd?: string;
  startHour?: string;
  endHour?: string;
  requiresConnection?: boolean;
  onSummary?: (summary: GoToSummary | null) => void;
}

const GROUP_LABELS: Record<GoToGroupKey, string> = {
  all: 'Extensão + Vestibular',
  extensao: 'Extensão',
  vestibular: 'Vestibular',
};

const extractList = (payload: any): any[] => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.results)) return payload.results;
  if (Array.isArray(payload?.users)) return payload.users;
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
};

const toNumber = (value: unknown) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
};

const normalize = (value: unknown) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

const pickNumber = (row: any, keys: string[]) => {
  for (const key of keys) {
    if (row?.[key] !== undefined && row?.[key] !== null && row?.[key] !== '') {
      return toNumber(row[key]);
    }
  }
  return 0;
};

const collectNumericEntries = (value: unknown, depth = 0, path = '', target: Array<{ key: string; value: number }> = []) => {
  if (!value || depth > 4) return target;
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectNumericEntries(item, depth + 1, `${path}[${index}]`, target));
    return target;
  }
  if (typeof value !== 'object') {
    const numeric = toNumber(value);
    if (numeric > 0 && path) target.push({ key: normalize(path), value: numeric });
    return target;
  }
  const record = value as Record<string, unknown>;
  Object.entries(record).forEach(([key, entry]) => {
    const nextPath = path ? `${path}.${key}` : key;
    if (entry !== null && entry !== undefined && typeof entry !== 'object') {
      const numeric = toNumber(entry);
      if (numeric > 0) target.push({ key: normalize(nextPath), value: numeric });
      return;
    }
    collectNumericEntries(entry, depth + 1, nextPath, target);
  });
  return target;
};

const pickNumberSmart = (row: any, keys: string[]) => {
  const direct = pickNumber(row, keys);
  if (direct > 0) return direct;
  const hints = keys.map((key) => normalize(key)).filter(Boolean);
  if (hints.length === 0) return 0;
  const numericEntries = collectNumericEntries(row);
  for (const entry of numericEntries) {
    if (hints.some((hint) => entry.key.includes(hint))) return entry.value;
  }
  return 0;
};

const parseCallDate = (call: any): Date | null => {
  const raw =
    call.startTime || call.startedAt || call.startDateTime || call.startDate || call.start ||
    call.callStartTime || call.callStart || call.timeStamp || call.createdAt || call.time ||
    call.timestamp || call.callTimestamp || call.eventTime || call.endTime || call.answeredAt;
  if (!raw) return null;
  if (typeof raw === 'number') {
    const ms = raw > 10_000_000_000 ? raw : raw * 1000;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
};

const parseCallDuration = (call: any): number => {
  const secondsValue = call.durationSeconds ?? call.durationInSeconds ?? call.totalDurationSeconds ?? call.talkTimeSeconds ?? call.talkDurationSeconds ?? call.connectedDurationSeconds;
  const secondsNum = Number(secondsValue);
  if (Number.isFinite(secondsNum) && secondsNum > 0) return secondsNum;
  const millisValue = call.durationMs ?? call.durationMillis ?? call.durationMilliseconds ?? call.talkTimeMs ?? call.talkTimeMillis ?? call.totalDurationMs ?? call.totalDurationMillis;
  const millisNum = Number(millisValue);
  if (Number.isFinite(millisNum) && millisNum > 0) return Math.floor(millisNum / 1000);
  const raw = call.duration ?? call.talkTime ?? call.totalDuration ?? call.talkDuration ?? call.billableDuration ?? call.connectedDuration ?? call.totalTalkTime;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return 0;
  if (num > 604800) return Math.floor(num / 1000);
  if (num >= 1000 && num % 1000 === 0) return Math.floor(num / 1000);
  if (num > 7200 && num < 604800) return Math.floor(num / 1000);
  return num;
};

const isAnsweredCall = (call: any) => {
  const disposition = normalize(call.disposition || call.status || call.result || call.callResult || call.state || call.callState || call.outcome);
  return ['answered', 'completed', 'connected', 'success', 'normal'].some((token) => disposition.includes(token));
};

const extractCallerName = (call: any) =>
  String(call.user?.name || call.agent?.name || call.owner?.name || call.caller?.name || call.from?.name || call.fromName || call.userName || call.participants?.[0]?.name || 'Sem identificação');

const extractCallerId = (call: any) =>
  String(call.user?.id || call.agent?.id || call.owner?.id || call.caller?.id || call.from?.id || call.userId || call.agentId || '').trim();

const extractDirection = (call: any): DirectionKey | null => {
  const raw = normalize(call.direction || call.callDirection || call.type || call.callType || call.directionType);
  if (!raw) return null;
  if (raw.includes('inbound') || raw.includes('incoming') || raw.includes('entrada') || raw === 'in') return 'inbound';
  if (raw.includes('outbound') || raw.includes('outgoing') || raw.includes('saida') || raw === 'out') return 'outbound';
  if (raw.includes('internal') || raw.includes('interna')) return 'internal';
  return null;
};

const directionLabel = (direction: DirectionKey | null) => {
  if (direction === 'inbound') return 'Entrada';
  if (direction === 'outbound') return 'Saída';
  if (direction === 'internal') return 'Internas';
  return '—';
};

const extractCallResult = (call: any) =>
  String(call.disposition || call.status || call.result || call.callResult || 'Sem status');

const extractParticipants = (call: any) => {
  const names = extractList(call.participants)
    .map((p) => String(p?.name || p?.displayName || p?.number || p?.phone || '').trim())
    .filter(Boolean);
  if (names.length > 0) return names.join(', ');
  return String(call.to?.name || call.to?.number || call.toNumber || call.destination || '—');
};

const parseRoster = (raw: string) => raw.split(/[,\n;|]+/).map((item) => item.trim()).filter(Boolean);

const addScopedGroupsFromText = (value: unknown, target: Set<ScopedGroup>) => {
  const text = normalize(value);
  if (!text) return;
  if (text.includes('extens')) target.add('extensao');
  if (text.includes('vestib')) target.add('vestibular');
};

const collectScopedGroups = (value: unknown, target: Set<ScopedGroup>, depth = 0) => {
  if (!value || depth > 3) return;
  if (Array.isArray(value)) { value.forEach((item) => collectScopedGroups(item, target, depth + 1)); return; }
  if (typeof value === 'object') {
    const entry = value as Record<string, unknown>;
    ['name', 'displayName', 'group', 'groupName', 'sector', 'sectorLabel', 'sectors', 'label', 'title', 'type', 'id', 'groups', 'userGroups', 'groupMemberships', 'memberships', 'tags', 'teams'].forEach((key) => {
      if (key in entry) collectScopedGroups(entry[key], target, depth + 1);
    });
    return;
  }
  addScopedGroupsFromText(value, target);
};

const matchesRoster = (name: string, roster: string[]) => {
  const normalizedName = normalize(name);
  if (!normalizedName || normalizedName.length < 3) return false;
  return roster.some((candidate) => {
    const nc = normalize(candidate);
    if (!nc || nc.length < 3) return false;
    return normalizedName.includes(nc) || nc.includes(normalizedName);
  });
};

const applyRosterFallback = (groups: Set<ScopedGroup>, name: string, rosters: Rosters) => {
  if (matchesRoster(name, rosters.extensao)) groups.add('extensao');
  if (matchesRoster(name, rosters.vestibular)) groups.add('vestibular');
};

const mergeGroupSet = (map: Map<string, Set<ScopedGroup>>, key: string, source: Set<ScopedGroup>) => {
  if (!key || source.size === 0) return;
  const existing = map.get(key) || new Set<ScopedGroup>();
  source.forEach((group) => existing.add(group));
  map.set(key, existing);
};

const buildUserDirectory = (usersPayload: any, rosters: Rosters): UserDirectory => {
  const users = extractList(usersPayload);
  const userMap: Record<string, string> = {};
  const groupsByUserId = new Map<string, Set<ScopedGroup>>();
  const groupsByName = new Map<string, Set<ScopedGroup>>();
  users.forEach((user) => {
    const fullName = String(user.name || user.displayName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'Sem identificação').trim();
    const groups = new Set<ScopedGroup>();
    collectScopedGroups({ group: user.group, groupName: user.groupName, userGroup: user.userGroup, userGroups: user.userGroups, groups: user.groups, groupMemberships: user.groupMemberships, memberships: user.memberships, tags: user.tags, teams: user.teams }, groups);
    applyRosterFallback(groups, fullName, rosters);
    const ids = [user.id, user.userId, user.key, user.userKey, user.uuid].filter(Boolean).map((id) => String(id).trim()).filter(Boolean);
    ids.forEach((id) => { userMap[id] = fullName; mergeGroupSet(groupsByUserId, normalize(id), groups); });
    mergeGroupSet(groupsByName, normalize(fullName), groups);
  });
  return { userMap, groupsByUserId, groupsByName };
};

const resolveNameGroups = (name: string, directory: UserDirectory, rosters: Rosters) => {
  const groups = new Set<ScopedGroup>();
  const byName = directory.groupsByName.get(normalize(name));
  if (byName) byName.forEach((group) => groups.add(group));
  applyRosterFallback(groups, name, rosters);
  return groups;
};

const resolveCallGroups = (call: any, directory: UserDirectory, rosters: Rosters) => {
  const groups = new Set<ScopedGroup>();
  collectScopedGroups({
    group: call.group,
    groupName: call.groupName,
    sector: call.sector,
    sectorLabel: call.sectorLabel,
    sectors: call.sectors,
    userGroup: call.userGroup,
    userGroups: call.userGroups,
    teams: call.teams,
  }, groups);
  const callerId = extractCallerId(call);
  if (callerId) { const byId = directory.groupsByUserId.get(normalize(callerId)); if (byId) byId.forEach((group) => groups.add(group)); }
  const callerName = extractCallerName(call);
  const byName = directory.groupsByName.get(normalize(callerName));
  if (byName) byName.forEach((group) => groups.add(group));
  applyRosterFallback(groups, callerName, rosters);
  return groups;
};

const matchesGroup = (groups: Set<ScopedGroup>, selected: GoToGroupKey) => {
  if (selected === 'all') return true;
  return groups.has(selected);
};

const buildDirectionStats = (): DirectionStats => ({ inbound: 0, outbound: 0, internal: 0 });

const cloneDirectionStats = (source: DirectionStats): DirectionStats => ({
  inbound: source.inbound,
  outbound: source.outbound,
  internal: source.internal,
});

const normalizeUserActivityRows = (activityPayload: any, userMap: Record<string, string>): ActivityRow[] => {
  const rows = extractList(activityPayload);
  return rows.map((row) => {
    const userId = String(row.userId || row.user?.id || row.id || row.key || '');
    const name = String(row.userName || row.name || row.user?.name || userMap[userId] || 'Sem identificação');
    const inbound = pickNumberSmart(row, ['inboundCalls', 'inbound', 'incomingCalls', 'inboundCallCount', 'inboundAnsweredCalls', 'inboundCompletedCalls', 'totalInboundCalls']);
    const outbound = pickNumberSmart(row, ['outboundCalls', 'outbound', 'outgoingCalls', 'outboundCallCount', 'outboundCompletedCalls', 'totalOutboundCalls']);
    const directCalls = pickNumberSmart(row, ['totalCalls', 'calls', 'callCount', 'completedCalls', 'count', 'totalCallCount', 'handledCalls', 'connectedCalls', 'successfulCalls']);
    const calls = directCalls > 0 ? directCalls : inbound + outbound;
    const answered = pickNumberSmart(row, ['answeredCalls', 'connectedCalls', 'successfulCalls', 'answered', 'totalAnsweredCalls', 'completedCalls', 'handledCalls']);
    let totalDuration = pickNumberSmart(row, ['totalDurationSeconds', 'durationSeconds', 'talkTimeSeconds', 'connectedDurationSeconds', 'billableDurationSeconds']);
    const totalDurationMillis = pickNumberSmart(row, ['totalDurationMillis', 'durationMillis', 'durationMs', 'talkTimeMillis', 'talkTimeMs']);
    if (totalDuration <= 0 && totalDurationMillis > 0) totalDuration = Math.floor(totalDurationMillis / 1000);
    if (totalDuration <= 0) {
      totalDuration = pickNumberSmart(row, ['totalDuration', 'durationTotal', 'talkTimeTotal', 'totalTalkTime', 'duration']);
      if (totalDuration > 604800) totalDuration = Math.floor(totalDuration / 1000);
    }
    if (totalDuration > 0 && calls > 0) {
      let avgDuration = totalDuration / calls;
      let guard = 0;
      while (avgDuration > 7200 && totalDuration > 1000 && guard < 2) {
        totalDuration = Math.floor(totalDuration / 1000);
        avgDuration = totalDuration / calls;
        guard += 1;
      }
    }
    return { name, calls, answered, totalDuration, raw: row };
  });
};

const formatDuration = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

const formatDateTime = (date: Date | null) => (date ? date.toLocaleString('pt-BR') : 'Sem data');

const resolveDefaultGroupFromSector = (sectorLabel?: string): GoToGroupKey => {
  const text = normalize(sectorLabel);
  if (text.includes('extens')) return 'extensao';
  if (text.includes('vestib')) return 'vestibular';
  return 'all';
};

const resolveAllowedGroupsFromSector = (sectorLabel?: string): GoToGroupKey[] => {
  const inferred = resolveDefaultGroupFromSector(sectorLabel);
  if (inferred === 'all') return ['all', 'extensao', 'vestibular'];
  return [inferred];
};

const formatPeriodEndDate = (value?: string) => {
  if (!value) return 'Período selecionado';
  const [year, month, day] = value.split('-');
  if (!year || !month || !day) return 'Período selecionado';
  return `${day}/${month}/${year}`;
};

const formatPeriodLabel = (start?: string, end?: string) => {
  const format = (value?: string) => {
    if (!value) return '';
    const [year, month, day] = value.split('-');
    if (!year || !month || !day) return '';
    return `${day}/${month}/${year}`;
  };
  const startLabel = format(start);
  const endLabel = format(end) || 'hoje';
  if (!startLabel) return `Últimos 7 dias até ${endLabel}`;
  return `${startLabel} até ${endLabel}`;
};

const TrendBars: React.FC<{
  title: string;
  highlight: string;
  points: { label: string; value: number }[];
  barColor: string;
}> = ({ title, highlight, points, barColor }) => {
  const max = Math.max(...points.map((point) => point.value), 1);
  return (
    <section style={{ borderRadius: 12, padding: 16, border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
      <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink-0)' }}>{title}</p>
      <p style={{ fontSize: 28, fontWeight: 900, marginTop: 4, color: 'var(--ink-0)' }}>{highlight}</p>
      <div style={{ marginTop: 16, height: 128, display: 'flex', alignItems: 'flex-end', gap: 8 }}>
        {points.map((point) => {
          const pct = point.value > 0 ? Math.max(8, Math.round((point.value / max) * 100)) : 0;
          return (
            <div key={point.label} style={{ flex: 1, minWidth: 36, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
              <div style={{ width: '100%', height: 88, display: 'flex', alignItems: 'flex-end' }}>
                <div style={{ width: '100%', height: `${pct}%`, borderRadius: '4px 4px 0 0', background: barColor }} />
              </div>
              <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-3)' }}>{point.label}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export const GoToActivity: React.FC<GoToActivityProps> = ({
  sectorLabel,
  allowedGroups,
  defaultGroup,
  hideGroupFilter = false,
  dateStart,
  dateEnd,
  startHour,
  endHour,
  requiresConnection = true,
  onSummary,
}) => {
  const { isAuthenticated, isAuthenticating, login, logout, getCalls, getUserActivity, listUsers } = useGoTo();
  const { user } = useAuth();
  const [data, setData] = useState<{ calls: any; userActivity: any; users: any } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [syncRuns, setSyncRuns] = useState<GoToSyncRun[]>([]);
  const [isSyncStatusLoading, setIsSyncStatusLoading] = useState(false);
  const [syncStatusError, setSyncStatusError] = useState<string | null>(null);
  const [isReconciling, setIsReconciling] = useState(false);
  const [reconcileMessage, setReconcileMessage] = useState<string | null>(null);
  const [reconcileError, setReconcileError] = useState<string | null>(null);
  const canSyncGoTo = Boolean(user?.canManageUsers);

  const allowedGroupOptions = useMemo<GoToGroupKey[]>(() => {
    const source = allowedGroups && allowedGroups.length > 0 ? allowedGroups : resolveAllowedGroupsFromSector(sectorLabel);
    const unique = Array.from(new Set(source));
    return unique.filter((group): group is GoToGroupKey => ['all', 'extensao', 'vestibular'].includes(group));
  }, [allowedGroups, sectorLabel]);

  const initialGroup = useMemo<GoToGroupKey>(() => {
    const preferred = defaultGroup || resolveDefaultGroupFromSector(sectorLabel);
    if (allowedGroupOptions.includes(preferred)) return preferred;
    return allowedGroupOptions[0] || 'all';
  }, [allowedGroupOptions, defaultGroup, sectorLabel]);

  const [selectedGroup, setSelectedGroup] = useState<GoToGroupKey>(initialGroup);
  const latestSync = syncRuns[0] || null;

  const loadSyncStatus = useCallback(async () => {
    if (!canSyncGoTo) return;
    setIsSyncStatusLoading(true);
    setSyncStatusError(null);
    try {
      const response = await fetch('/api/config/goto-reconcile', { cache: 'no-store' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.ok === false) throw new Error(payload.error || 'Falha ao consultar sincronização GoTo.');
      setSyncRuns(Array.isArray(payload.runs) ? payload.runs : []);
    } catch (error) {
      setSyncStatusError(error instanceof Error ? error.message : String(error));
      setSyncRuns([]);
    } finally {
      setIsSyncStatusLoading(false);
    }
  }, [canSyncGoTo]);

  useEffect(() => {
    if (!allowedGroupOptions.includes(selectedGroup)) setSelectedGroup(initialGroup);
  }, [allowedGroupOptions, initialGroup, selectedGroup]);

  useEffect(() => {
    if (canSyncGoTo) void loadSyncStatus();
  }, [canSyncGoTo, loadSyncStatus]);

  const canLoadReports = requiresConnection ? isAuthenticated : true;

  useEffect(() => {
    if (canLoadReports) void loadData();
    else onSummary?.(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canLoadReports, dateStart, dateEnd, startHour, endHour]);

  const isSessionExpiredError = (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error || '');
    return message.toLowerCase().includes('sessao goto expirada') || message.toLowerCase().includes('sessão goto expirada');
  };

  const loadData = async () => {
    try {
      setIsLoading(true);
      setWarning(null);
      const now = dateEnd ? new Date(`${dateEnd}T23:59:59`) : new Date();
      const startWeek = dateStart ? new Date(`${dateStart}T00:00:00`) : new Date(now);
      if (!dateStart) {
        startWeek.setHours(0, 0, 0, 0);
        startWeek.setDate(startWeek.getDate() - 6);
      }
      const dateRange: Record<string, string | number> = {
        startTime: startWeek.toISOString(),
        endTime: now.toISOString(),
        startDate: startWeek.toISOString().slice(0, 10),
        endDate: now.toISOString().slice(0, 10),
      };
      if (startHour) dateRange.startHour = startHour;
      if (endHour) dateRange.endHour = endHour;

      let callsData: any = null;
      let activityData: any = null;
      let usersData: any = null;
      let callsError: unknown = null;
      let activityError: unknown = null;
      let usersError: unknown = null;

      try {
        callsData = await getCalls(dateRange);
      } catch (error) { callsError = error; if (isSessionExpiredError(error)) throw error; }

      try { activityData = await getUserActivity(dateRange); } catch (error) { activityError = error; if (isSessionExpiredError(error)) throw error; }
      try { usersData = await listUsers(dateRange); } catch (error) { usersError = error; if (isSessionExpiredError(error)) throw error; }

      if (!callsData && !activityData && !usersData) {
        const allErrors = [callsError, activityError, usersError].map((err) => (err instanceof Error ? err.message : String(err || ''))).filter(Boolean);
        const hasAuthIssue = allErrors.some((msg) => msg.toUpperCase().includes('401') || msg.toUpperCase().includes('AUTHN_'));
        setWarning(hasAuthIssue ? 'Não foi possível ler o histórico GoTo do Supabase para esta sessão.' : 'Sem dados GoTo disponíveis para este período/escopo.');
        setData({ calls: { items: [] }, userActivity: { items: [] }, users: { users: [] } });
        return;
      }

      if (!callsData || !activityData || !usersData) setWarning('Parte dos dados do GoTo não foi retornada. Exibindo somente os dados disponíveis.');
      setData({ calls: callsData || { items: [] }, userActivity: activityData || { items: [] }, users: usersData || { users: [] } });
    } catch (error) {
      if (!isSessionExpiredError(error)) console.error('Error loading GoTo data:', error);
      setWarning(error instanceof Error ? error.message : 'Falha ao carregar dados do GoTo.');
      setData({ calls: { items: [] }, userActivity: { items: [] }, users: { users: [] } });
    } finally {
      setIsLoading(false);
    }
  };

  const handleReconcile = async () => {
    if (!canSyncGoTo || isReconciling) return;
    setIsReconciling(true);
    setReconcileMessage(null);
    setReconcileError(null);
    try {
      const response = await fetch('/api/config/goto-reconcile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'incremental' }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.ok === false) throw new Error(payload.error || 'Falha ao sincronizar GoTo.');
      setReconcileMessage(`${Number(payload.callsUpserted || 0).toLocaleString('pt-BR')} chamada(s) atualizada(s).`);
      await loadData();
      await loadSyncStatus();
    } catch (error) {
      setReconcileError(error instanceof Error ? error.message : String(error));
    } finally {
      setIsReconciling(false);
    }
  };

  const analytics = useMemo(() => {
    const callItems = extractList(data?.calls);
    const now = dateEnd ? new Date(`${dateEnd}T23:59:59`) : new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startWeek = dateStart ? new Date(`${dateStart}T00:00:00`) : new Date(startToday);
    if (!dateStart) startWeek.setDate(startWeek.getDate() - 6);

    // On web, no roster config available
    const rosters: Rosters = { extensao: parseRoster(''), vestibular: parseRoster('') };
    const userDirectory = buildUserDirectory(data?.users, rosters);

    const dateScopedCalls = callItems.filter((call: any) => {
      const when = parseCallDate(call);
      return when ? when >= startWeek && when <= now : false;
    });
    const weekCalls = filterCallsByDailyTimeWindow(dateScopedCalls, parseCallDate, startHour, endHour);

    const callGroupsCache = new Map<any, Set<ScopedGroup>>();
    const groupsOfCall = (call: any) => {
      const cached = callGroupsCache.get(call);
      if (cached) return cached;
      const groups = resolveCallGroups(call, userDirectory, rosters);
      callGroupsCache.set(call, groups);
      return groups;
    };

    const scopedWeekCalls = selectedGroup === 'all'
      ? weekCalls
      : weekCalls.filter((call: any) => matchesGroup(groupsOfCall(call), selectedGroup));

    const scopedTodayCalls = scopedWeekCalls.filter((call: any) => {
      const when = parseCallDate(call);
      return when ? when >= startToday && when <= now : false;
    });

    const directionCounts = buildDirectionStats();
    const directionDurations = buildDirectionStats();
    scopedWeekCalls.forEach((call: any) => {
      const direction = extractDirection(call);
      if (!direction) return;
      directionCounts[direction] += 1;
      directionDurations[direction] += parseCallDuration(call);
    });

    const callsDurationTotal = scopedWeekCalls.reduce((acc: number, call: any) => acc + parseCallDuration(call), 0);
    const callsAvgDuration = scopedWeekCalls.length > 0 ? Math.floor(callsDurationTotal / scopedWeekCalls.length) : 0;
    const callsAnswered = scopedWeekCalls.filter(isAnsweredCall).length;

    const rankingFromCalls = buildGoToCallRanking(scopedWeekCalls, {
      getName: extractCallerName,
      getDuration: parseCallDuration,
      getAnswered: isAnsweredCall,
      getDirection: extractDirection,
    });

    const activityRows = normalizeUserActivityRows(data?.userActivity, userDirectory.userMap);
    const scopedActivityRows = selectedGroup === 'all'
      ? activityRows
      : activityRows.filter((row) => matchesGroup(resolveNameGroups(row.name, userDirectory, rosters), selectedGroup) || matchesGroup(resolveCallGroups(row.raw, userDirectory, rosters), selectedGroup));
    const rowsForMetrics = scopedActivityRows.filter((row) => row.calls > 0 || row.answered > 0 || row.totalDuration > 0);

    const callsWeek = scopedWeekCalls.length;
    const avgDuration = callsAvgDuration;
    const answeredBase = callsAnswered;
    const totalDuration = callsDurationTotal;
    const attendanceRateRaw = callsWeek > 0 && answeredBase > 0 ? Math.round((answeredBase / callsWeek) * 100) : 0;
    const attendanceRate = Math.max(0, Math.min(100, attendanceRateRaw));
    const ranking = rankingFromCalls;
    const callsToday = scopedTodayCalls.length;

    const trendDays = Math.max(1, Math.min(31, Math.floor((now.getTime() - startWeek.getTime()) / 86400_000) + 1));
    const trendStart = new Date(now);
    trendStart.setHours(0, 0, 0, 0);
    trendStart.setDate(trendStart.getDate() - trendDays + 1);

    const dayTemplate: TrendPoint[] = Array.from({ length: trendDays }, (_, offset) => {
      const date = new Date(trendStart);
      date.setDate(trendStart.getDate() + offset);
      return { label: date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), calls: 0, duration: 0, avgDuration: 0 };
    });

    scopedWeekCalls.forEach((call: any) => {
      const when = parseCallDate(call);
      if (!when) return;
      const diff = Math.floor((when.getTime() - trendStart.getTime()) / (24 * 60 * 60 * 1000));
      if (diff < 0 || diff >= dayTemplate.length) return;
      dayTemplate[diff].calls += 1;
      dayTemplate[diff].duration += parseCallDuration(call);
    });
    dayTemplate.forEach((point) => { point.avgDuration = point.calls > 0 ? Math.floor(point.duration / point.calls) : 0; });

    const recentCalls: RecentCallRow[] = [...scopedWeekCalls]
      .map((call: any, idx: number) => {
        const when = parseCallDate(call);
        const direction = extractDirection(call);
        return { id: String(call.id || call.callId || `${extractCallerName(call)}-${idx}`), when, duration: parseCallDuration(call), directionLabel: directionLabel(direction), caller: extractCallerName(call), participants: extractParticipants(call), result: extractCallResult(call) };
      })
      .sort((a, b) => (b.when?.getTime() || 0) - (a.when?.getTime() || 0))
      .slice(0, 20);

    const summarizeGroup = (group: GoToGroupKey): SectorStats => {
      const groupCalls = group === 'all' ? weekCalls : weekCalls.filter((call: any) => matchesGroup(groupsOfCall(call), group));
      const groupDirectionCounts = buildDirectionStats();
      groupCalls.forEach((call: any) => {
        const direction = extractDirection(call);
        if (direction) groupDirectionCounts[direction] += 1;
      });
      const groupDuration = groupCalls.reduce((acc: number, call: any) => acc + parseCallDuration(call), 0);
      const groupAnswered = groupCalls.filter(isAnsweredCall).length;
      const operators = new Set(groupCalls.map((call: any) => normalize(extractCallerName(call))).filter(Boolean)).size;
      return {
        group,
        label: GROUP_LABELS[group],
        calls: groupCalls.length,
        answered: groupAnswered,
        totalDuration: groupDuration,
        avgDuration: groupCalls.length > 0 ? Math.floor(groupDuration / groupCalls.length) : 0,
        attendanceRate: groupCalls.length > 0 ? Math.round((groupAnswered / groupCalls.length) * 100) : 0,
        operators,
        directionCounts: cloneDirectionStats(groupDirectionCounts),
      };
    };

    const sectorStats = (['all', 'extensao', 'vestibular'] as GoToGroupKey[]).map(summarizeGroup);
    const summary: GoToSummary = { callsToday, callsWeek, answeredCalls: answeredBase, avgDuration, attendanceRate, ranking, totalDuration, directionCounts, selectedGroup, selectedGroupLabel: GROUP_LABELS[selectedGroup], sectorStats };
    return { summary, directionDurations, trend: dayTemplate, recentCalls, hasActivityRows: rowsForMetrics.length > 0 };
  }, [data, selectedGroup, dateStart, dateEnd, startHour, endHour]);

  useEffect(() => { onSummary?.(analytics.summary); }, [analytics.summary, onSummary]);

  const topCaller = analytics.summary.ranking[0];
  const avgCallsPerAgent = analytics.summary.ranking.length > 0 ? Math.round(analytics.summary.callsWeek / analytics.summary.ranking.length) : 0;
  const showGroupFilter = !hideGroupFilter && allowedGroupOptions.length > 1;
  const directionAvg = (direction: DirectionKey) => {
    const calls = analytics.summary.directionCounts[direction];
    if (calls <= 0) return '0:00';
    return formatDuration(Math.floor(analytics.directionDurations[direction] / calls));
  };
  const periodLabel = formatPeriodLabel(dateStart, dateEnd);

  if (!canLoadReports) {
    return (
      <div style={{ borderRadius: 16, padding: 32, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', gap: 20, background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
        <div style={{ width: 56, height: 56, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--brand-soft)', border: '1px solid var(--brand-line)' }}>
          <svg style={{ width: 28, height: 28, color: 'var(--brand)' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z" />
          </svg>
        </div>
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 4, color: 'var(--ink-0)' }}>GoTo Connect</h2>
          <p style={{ fontSize: 12, lineHeight: 1.6, color: 'var(--ink-3)' }}>
            Conecte sua conta para sincronizar as métricas de chamadas{sectorLabel ? ` de ${sectorLabel}` : ''}.
          </p>
        </div>
        <button
          onClick={() => void login()}
          disabled={isAuthenticating}
          className="btn"
          style={{
            alignSelf: 'center',
            minWidth: 180,
            width: 'auto',
            height: 38,
            padding: '0 18px',
            fontSize: 12,
            fontWeight: 800,
            background: 'var(--brand)',
            color: 'var(--brand-ink)',
            border: '1px solid var(--brand)',
          }}
        >
          {isAuthenticating ? 'Abrindo login...' : 'Conectar GoTo'}
        </button>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, borderRadius: 16, padding: 16, position: 'relative', overflow: 'hidden', background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
      <div style={{ position: 'absolute', top: 0, right: 0, width: 128, height: 128, borderRadius: '50%', filter: 'blur(48px)', marginRight: -64, marginTop: -64, background: 'var(--brand-soft)', pointerEvents: 'none' }} />

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 18, position: 'relative', zIndex: 1 }}>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--ink-0)', flexWrap: 'wrap' }}>
          <div style={{ width: 32, height: 32, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--brand-soft)', border: '1px solid var(--brand-line)' }}>
            <svg style={{ width: 16, height: 16, color: 'var(--pos)' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z" />
            </svg>
          </div>
          Atividade GoTo · {analytics.summary.selectedGroupLabel}
          </h2>
          <p style={{ marginTop: 6, fontSize: 11, color: 'var(--ink-3)' }}>Período aplicado: {periodLabel}</p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {showGroupFilter && (
            <select
              value={selectedGroup}
              onChange={(e) => setSelectedGroup(e.target.value as GoToGroupKey)}
              style={{ borderRadius: 12, fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', padding: '8px 12px', outline: 'none', cursor: 'pointer', background: 'var(--bg-3)', border: '1px solid var(--line)', color: 'var(--ink-1)' }}
            >
              {allowedGroupOptions.map((group) => <option key={group} value={group}>{GROUP_LABELS[group]}</option>)}
            </select>
          )}
          {requiresConnection && (
            <button onClick={logout} style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', fontWeight: 700, color: 'var(--ink-3)', background: 'none', border: 'none', cursor: 'pointer' }}>
              Desconectar
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, position: 'relative', zIndex: 1, minWidth: 0 }}>
          {[1, 2, 3].map((i) => (
            <div key={i} style={{ height: 56, borderRadius: 12, background: 'var(--bg-3)', border: '1px solid var(--line)' }} />
          ))}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, position: 'relative', zIndex: 1, minWidth: 0 }}>
          {warning && (
            <div style={{ borderRadius: 12, padding: '8px 12px', border: '1px solid var(--warn)', background: 'oklch(0.78 0.13 75 / 0.08)' }}>
              <p style={{ fontSize: 11, color: 'var(--warn)' }}>{warning}</p>
            </div>
          )}
          {analytics.summary.callsWeek === 0 && analytics.hasActivityRows && (
            <div style={{ borderRadius: 12, padding: '8px 12px', border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
              <p style={{ fontSize: 11, color: 'var(--ink-3)' }}>Existem agregados de atividade retornados pelo GoTo, mas as métricas abaixo usam somente chamadas com data dentro do período filtrado.</p>
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: 12 }}>
            {[
              { title: `Volume de chamadas: ${analytics.summary.callsWeek}`, items: [{ label: 'Entrada', value: String(analytics.summary.directionCounts.inbound) }, { label: 'Saída', value: String(analytics.summary.directionCounts.outbound) }, { label: 'Internas', value: String(analytics.summary.directionCounts.internal) }] },
              { title: `Duração total: ${formatDuration(analytics.summary.totalDuration)}`, items: [{ label: 'Entrada', value: formatDuration(analytics.directionDurations.inbound) }, { label: 'Saída', value: formatDuration(analytics.directionDurations.outbound) }, { label: 'Internas', value: formatDuration(analytics.directionDurations.internal) }] },
              { title: `Duração média: ${formatDuration(analytics.summary.avgDuration)}`, items: [{ label: 'Entrada', value: directionAvg('inbound') }, { label: 'Saída', value: directionAvg('outbound') }, { label: 'Internas', value: directionAvg('internal') }] },
            ].map((block) => (
              <div key={block.title} style={{ padding: 12, borderRadius: 12, background: 'var(--bg-3)', border: '1px solid var(--line)' }}>
                <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink-0)' }}>{block.title}</p>
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--ink-2)' }}>
                  {block.items.map((item) => <p key={item.label}>{item.label}: {item.value}</p>)}
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 14, minWidth: 0 }}>
            <TrendBars title="Total de chamadas" highlight={String(analytics.summary.callsWeek)} points={analytics.trend.map((p) => ({ label: p.label, value: p.calls }))} barColor="rgba(59,130,246,0.8)" />
            <TrendBars title="Duração total" highlight={formatDuration(analytics.summary.totalDuration)} points={analytics.trend.map((p) => ({ label: p.label, value: p.duration }))} barColor="rgba(139,92,246,0.8)" />
          </div>

          <TrendBars title="Duração média por chamada" highlight={formatDuration(analytics.summary.avgDuration)} points={analytics.trend.map((p) => ({ label: p.label, value: p.avgDuration }))} barColor="rgba(34,197,94,0.8)" />

          <section style={{ minWidth: 0, borderRadius: 12, padding: 14, border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-0)' }}>Relatórios de chamadas — {analytics.summary.selectedGroupLabel}</h3>
              <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-3)' }}>{periodLabel}</span>
            </div>
            <div style={{ overflowX: 'auto', maxHeight: 320, overflowY: 'auto' }}>
              <table style={{ width: '100%', minWidth: 720, textAlign: 'left', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ color: 'var(--ink-3)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em', borderBottom: '1px solid var(--line)' }}>
                    <th style={{ paddingBottom: 12 }}>Data</th>
                    <th style={{ paddingBottom: 12 }}>Duração</th>
                    <th style={{ paddingBottom: 12 }}>Direção</th>
                    <th style={{ paddingBottom: 12 }}>De</th>
                    <th style={{ paddingBottom: 12 }}>Participantes</th>
                    <th style={{ paddingBottom: 12 }}>Resultado</th>
                  </tr>
                </thead>
                <tbody style={{ fontSize: 12 }}>
                  {analytics.recentCalls.length > 0 ? (
                    analytics.recentCalls.map((call) => (
                      <tr key={call.id} style={{ borderBottom: '1px solid var(--line)' }}>
                        <td style={{ padding: '8px 0', color: 'var(--ink-1)' }}>{formatDateTime(call.when)}</td>
                        <td style={{ padding: '8px 0', color: 'var(--ink-0)' }}>{formatDuration(call.duration)}</td>
                        <td style={{ padding: '8px 0', color: 'var(--ink-2)' }}>{call.directionLabel}</td>
                        <td style={{ padding: '8px 0', color: 'var(--ink-0)' }}>{call.caller}</td>
                        <td style={{ padding: '8px 0', color: 'var(--ink-2)', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{call.participants}</td>
                        <td style={{ padding: '8px 0', color: 'var(--ink-2)', maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{call.result}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} style={{ padding: '24px 0', textAlign: 'center', fontStyle: 'italic', color: 'var(--ink-3)' }}>
                        Sem chamadas no período para o grupo selecionado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: 12 }}>
            <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-3)', border: '1px solid var(--line)' }}>
              <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>Dia final do período</p>
              <p style={{ fontSize: 20, fontWeight: 700, marginTop: 4, color: 'var(--ink-0)' }}>{analytics.summary.callsToday}</p>
              <p style={{ fontSize: 12, marginTop: 4, color: 'var(--ink-3)' }}>{formatPeriodEndDate(dateEnd)}</p>
            </div>
            <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-3)', border: '1px solid var(--line)' }}>
              <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>Top caller</p>
              <p style={{ fontSize: 14, fontWeight: 700, marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--ink-0)' }}>{topCaller?.name || '—'}</p>
              <p style={{ fontSize: 12, marginTop: 4, color: 'var(--ink-3)' }}>{topCaller ? `${topCaller.calls} chamadas` : 'Sem dados'}</p>
            </div>
            <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-3)', border: '1px solid var(--line)' }}>
              <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>Média por colaborador</p>
              <p style={{ fontSize: 20, fontWeight: 700, marginTop: 4, color: 'var(--ink-0)' }}>{avgCallsPerAgent}</p>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'center', padding: 14, borderRadius: 12, background: 'var(--bg-3)', border: '1px solid var(--line)' }}>
            <span style={{ fontSize: 14, color: 'var(--ink-3)' }}>Taxa de Atendimento</span>
            <span style={{ fontSize: 20, fontWeight: 700, color: analytics.summary.attendanceRate >= 70 ? 'var(--pos)' : 'var(--brand)' }}>
              {analytics.summary.attendanceRate}%
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {canSyncGoTo && (
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-3)', border: '1px solid var(--line)' }}>
                <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-3)', fontWeight: 800 }}>Última sincronização</p>
                {isSyncStatusLoading ? (
                  <p style={{ marginTop: 4, fontSize: 11, color: 'var(--ink-3)' }}>Consultando status...</p>
                ) : syncStatusError ? (
                  <p style={{ marginTop: 4, fontSize: 11, color: 'var(--warn)' }}>{syncStatusError}</p>
                ) : latestSync ? (
                  <p style={{ marginTop: 4, fontSize: 11, color: latestSync.status === 'success' ? 'var(--ink-2)' : 'var(--warn)' }}>
                    {formatDateTime(latestSync.started_at ? new Date(latestSync.started_at) : null)} · {latestSync.status} · {Number(latestSync.calls_upserted || 0).toLocaleString('pt-BR')} chamadas
                    {latestSync.error_message ? ` · ${latestSync.error_message}` : ''}
                  </p>
                ) : (
                  <p style={{ marginTop: 4, fontSize: 11, color: 'var(--ink-3)' }}>Nenhuma sincronização registrada.</p>
                )}
              </div>
            )}
            {reconcileMessage && <p style={{ fontSize: 11, color: 'var(--pos)' }}>{reconcileMessage}</p>}
            {reconcileError && <p style={{ fontSize: 11, color: 'var(--warn)' }}>{reconcileError}</p>}
            <div style={{ display: 'grid', gridTemplateColumns: canSyncGoTo ? 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))' : '1fr', gap: 8 }}>
              <button
                onClick={() => void loadData()}
                disabled={isLoading}
                style={{ width: '100%', padding: '12px 0', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', fontWeight: 900, borderRadius: 12, color: 'var(--ink-3)', border: '1px solid var(--line)', background: 'transparent', cursor: isLoading ? 'not-allowed' : 'pointer', opacity: isLoading ? 0.5 : 1 }}
              >
                Recarregar dados
              </button>
              {canSyncGoTo && (
                <button
                  onClick={() => void handleReconcile()}
                  disabled={isReconciling}
                  style={{ width: '100%', padding: '12px 0', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', fontWeight: 900, borderRadius: 12, color: 'var(--brand-ink)', border: '1px solid var(--brand-line)', background: 'var(--brand)', cursor: isReconciling ? 'not-allowed' : 'pointer', opacity: isReconciling ? 0.6 : 1 }}
                >
                  {isReconciling ? 'Sincronizando...' : 'Sincronizar GoTo'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
