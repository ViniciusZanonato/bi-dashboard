import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextRequest } from 'next/server';
import { getSupabaseServiceClient } from '@/lib/supabase/server';

export const GOTO_CONNECT_SERVICE = 'goto_connect';
const GOTO_AUTH_URL = 'https://authentication.logmeininc.com/oauth/authorize';
const GOTO_TOKEN_URL = 'https://authentication.logmeininc.com/oauth/token';
const GOTO_ME_URL = 'https://api.getgo.com/admin/rest/v1/me';
const GOTO_API_BASE_URL = 'https://api.goto.com';
const GOTO_REPORT_SUMMARIES_URL = 'https://api.goto.com/call-events-report/v1/report-summaries';
const GOTO_SCOPES = 'cr.v1.read voice-admin.v1.read';

export interface GoToOAuthState {
  userId: string;
  email: string;
  next: string;
  iat: number;
  exp: number;
}

export interface GoToTokenConfig {
  access_token?: string;
  refresh_token?: string;
  expires_at?: string;
  scope?: string;
  token_type?: string;
  account_key?: string;
  account_name?: string;
  principal?: string;
  sync_source?: boolean;
  connected_at?: string;
  disconnected_at?: string;
}

export interface PersonalGoToCall {
  id: string;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number;
  direction: string;
  result: string;
  participants: string;
}

const readEnv = (...keys: string[]) => {
  for (const key of keys) {
    const value = String(process.env[key] || '').trim();
    if (value) return value;
  }
  return '';
};

export function getGoToOAuthConfig(request?: NextRequest) {
  const clientId = readEnv('GOTO_CLIENT_ID');
  const clientSecret = readEnv('GOTO_CLIENT_SECRET');
  const explicitRedirect = readEnv('GOTO_REDIRECT_URI');
  const redirectUri = explicitRedirect || (request ? new URL('/api/goto/callback', request.url).toString() : '');
  const stateSecret = readEnv('GOTO_OAUTH_STATE_SECRET', 'DASHBOARD_PIN_SESSION_SECRET', 'INTERNAL_API_KEY');

  return { clientId, clientSecret, redirectUri, stateSecret };
}

function getGoToRefreshCredentials(config: GoToTokenConfig) {
  if (config.sync_source) {
    const syncClientId = readEnv('GOTO_SYNC_CLIENT_ID');
    const syncClientSecret = readEnv('GOTO_SYNC_CLIENT_SECRET');
    if (syncClientId && syncClientSecret) {
      return { clientId: syncClientId, clientSecret: syncClientSecret };
    }
  }

  const { clientId, clientSecret } = getGoToOAuthConfig();
  return { clientId, clientSecret };
}

function safeEqual(left: string, right: string) {
  try {
    const a = Buffer.from(left);
    const b = Buffer.from(right);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function signState(payload: string, secret: string) {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function createGoToOAuthState(
  state: Omit<GoToOAuthState, 'iat' | 'exp'>,
  secret: string
) {
  const now = Date.now();
  const payload = Buffer.from(JSON.stringify({
    ...state,
    iat: now,
    exp: now + 10 * 60 * 1000,
  })).toString('base64url');
  return `${payload}.${signState(payload, secret)}`;
}

export function verifyGoToOAuthState(token: string, secret: string): GoToOAuthState | null {
  const [payload, signature] = token.split('.');
  if (!payload || !signature || !secret) return null;
  const expected = signState(payload, secret);
  if (!expected || !safeEqual(signature, expected)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as GoToOAuthState;
    if (!parsed.userId || !parsed.email || !parsed.next || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function buildGoToAuthUrl(request: NextRequest, stateToken: string) {
  const { clientId, redirectUri } = getGoToOAuthConfig(request);
  if (!clientId || !redirectUri) throw new Error('GoTo OAuth não configurado.');

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: GOTO_SCOPES,
    state: stateToken,
  });

  return `${GOTO_AUTH_URL}?${params.toString()}`;
}

function basicAuthHeader(clientId: string, clientSecret: string) {
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`;
}

export async function exchangeGoToCode(request: NextRequest, code: string) {
  const { clientId, clientSecret, redirectUri } = getGoToOAuthConfig(request);
  if (!clientId || !clientSecret || !redirectUri) throw new Error('GoTo OAuth não configurado.');

  const response = await fetch(GOTO_TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: basicAuthHeader(clientId, clientSecret),
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      code,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(String(payload.error_description || payload.error || 'Falha ao trocar code GoTo.'));
  }

  return payload as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    token_type?: string;
    principal?: string;
  };
}

export async function fetchGoToAccount(accessToken: string) {
  const response = await fetch(GOTO_ME_URL, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(String(payload.message || payload.error || `GoTo /me error ${response.status}`));

  const accounts = Array.isArray(payload.accounts) ? payload.accounts : [];
  const account = accounts[0] || {};
  return {
    accountKey: String(account.key || account.accountKey || ''),
    accountName: String(account.name || account.accountName || ''),
  };
}

export async function getGoToIntegration(userId?: string) {
  const supabase = getSupabaseServiceClient();
  let query = supabase
    .from('user_integrations')
    .select('id,user_id,config,connected,updated_at')
    .eq('service', GOTO_CONNECT_SERVICE)
    .eq('connected', true)
    .order('updated_at', { ascending: false })
    .limit(1);

  if (userId) query = query.eq('user_id', userId);

  const { data, error } = await query.maybeSingle();
  if (error) throw error;

  if (!data) return null;
  return {
    id: String((data as any).id),
    userId: String((data as any).user_id || ''),
    connected: Boolean((data as any).connected),
    config: ((data as any).config || {}) as GoToTokenConfig,
    updatedAt: String((data as any).updated_at || ''),
  };
}

export async function getGoToSyncIntegration() {
  const syncUserId = readEnv('GOTO_SYNC_USER_ID');
  if (syncUserId) return getGoToIntegration(syncUserId);

  const supabase = getSupabaseServiceClient();
  const preferred = await supabase
    .from('user_integrations')
    .select('id,user_id,config,connected,updated_at')
    .eq('service', GOTO_CONNECT_SERVICE)
    .eq('connected', true)
    .eq('config->>sync_source', 'true')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (preferred.error) throw preferred.error;
  const data = preferred.data || (await supabase
    .from('user_integrations')
    .select('id,user_id,config,connected,updated_at')
    .eq('service', GOTO_CONNECT_SERVICE)
    .eq('connected', true)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle()).data;

  if (!data) return null;
  return {
    id: String((data as any).id),
    userId: String((data as any).user_id || ''),
    connected: Boolean((data as any).connected),
    config: ((data as any).config || {}) as GoToTokenConfig,
    updatedAt: String((data as any).updated_at || ''),
  };
}

export async function saveGoToIntegration(userId: string, nextConfig: GoToTokenConfig) {
  const supabase = getSupabaseServiceClient();
  const existing = await getGoToIntegration(userId);
  const payload = {
    user_id: userId,
    service: GOTO_CONNECT_SERVICE,
    config: nextConfig,
    connected: true,
    updated_at: new Date().toISOString(),
  };

  if (existing?.userId === userId && existing.id) {
    const { error } = await supabase.from('user_integrations').update(payload).eq('id', existing.id);
    if (error) throw error;
    return;
  }

  const { error } = await supabase.from('user_integrations').insert(payload);
  if (error) throw error;
}

export async function disconnectGoToIntegration(userId: string) {
  const existing = await getGoToIntegration(userId);
  if (!existing?.id || existing.userId !== userId) return;
  const supabase = getSupabaseServiceClient();
  const { error } = await supabase
    .from('user_integrations')
    .update({
      connected: false,
      config: {
        account_key: existing.config.account_key || null,
        account_name: existing.config.account_name || null,
        disconnected_at: new Date().toISOString(),
      },
      updated_at: new Date().toISOString(),
    })
    .eq('id', existing.id);
  if (error) throw error;
}

async function refreshGoToAccessToken(userId: string, config: GoToTokenConfig) {
  const { clientId, clientSecret } = getGoToRefreshCredentials(config);
  if (!clientId || !clientSecret || !config.refresh_token) return null;

  const response = await fetch(GOTO_TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: basicAuthHeader(clientId, clientSecret),
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      refresh_token: config.refresh_token,
      grant_type: 'refresh_token',
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) return null;

  const refreshed: GoToTokenConfig = {
    ...config,
    access_token: String(payload.access_token || ''),
    refresh_token: String(payload.refresh_token || config.refresh_token || ''),
    expires_at: new Date(Date.now() + Number(payload.expires_in || 3600) * 1000).toISOString(),
    scope: String(payload.scope || config.scope || ''),
    token_type: String(payload.token_type || config.token_type || 'Bearer'),
  };
  await saveGoToIntegration(userId, refreshed);
  return refreshed.access_token || null;
}

export async function getValidGoToAccessToken(userId: string, config: GoToTokenConfig) {
  const expiresAt = config.expires_at ? new Date(config.expires_at).getTime() : 0;
  if (config.access_token && expiresAt > Date.now() + 60 * 1000) return config.access_token;
  return refreshGoToAccessToken(userId, config);
}

const normalize = (value: unknown) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

const unique = (values: string[]) => Array.from(new Set(values.map((item) => item.trim()).filter(Boolean)));

const getNested = (source: any, paths: string[]) => {
  for (const path of paths) {
    const value = path.split('.').reduce((acc, key) => acc?.[key], source);
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return '';
};

const toDateString = (value: unknown) => {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

export const getGoToSummaryDurationSeconds = (summary: any) => {
  const start = toDateString(summary.callCreated || summary.startTime || summary.startedAt);
  const end = toDateString(summary.callEnded || summary.endTime || summary.endedAt);
  if (start && end) return Math.max(0, Math.floor((new Date(end).getTime() - new Date(start).getTime()) / 1000));
  const raw = Number(summary.durationSeconds || summary.duration || summary.callDuration || 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return raw > 604800 ? Math.floor(raw / 1000) : Math.floor(raw);
};

const participantText = (participant: any) =>
  String(
    participant?.name ||
      participant?.displayName ||
      participant?.user?.name ||
      participant?.email ||
      participant?.number ||
      participant?.phoneNumber ||
      ''
  ).trim();

const participantEmail = (participant: any) =>
  String(participant?.email || participant?.user?.email || participant?.userEmail || '').trim();

const summaryParticipants = (summary: any) => {
  const candidates = [
    summary.participants,
    summary.callParticipants,
    summary.users,
    summary.parties,
    summary.legs,
  ].find(Array.isArray);
  return Array.isArray(candidates) ? candidates : [];
};

export function callMatchesPerson(summary: any, aliases: string[]) {
  const matchSet = new Set(aliases.map(normalize).filter(Boolean));
  if (matchSet.size === 0) return false;

  const directValues = [
    summary.userEmail,
    summary.userName,
    summary.agentEmail,
    summary.agentName,
    summary.callerEmail,
    summary.callerName,
    summary.ownerEmail,
    summary.ownerName,
    getNested(summary, ['user.email', 'user.name', 'agent.email', 'agent.name', 'caller.email', 'caller.name']),
  ];

  const participantValues = summaryParticipants(summary).flatMap((participant: any) => [
    participantText(participant),
    participantEmail(participant),
  ]);

  return [...directValues, ...participantValues].some((value) => matchSet.has(normalize(value)));
}

export async function fetchGoToReportSummaries(accessToken: string, accountKey: string, timeMin: Date, timeMax: Date) {
  const params = new URLSearchParams({
    accountKey,
    startTime: timeMin.toISOString(),
    endTime: timeMax.toISOString(),
    pageSize: '100',
  });

  const response = await fetch(`${GOTO_REPORT_SUMMARIES_URL}?${params.toString()}`, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(
      new Error(String(payload.message || payload.error_description || payload.error || `GoTo reports error ${response.status}`)),
      { status: response.status, payload }
    );
  }

  return Array.isArray(payload.items) ? payload.items : [];
}

async function goToApiRequest(accessToken: string, path: string, query?: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();
  Object.entries(query || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') params.set(key, String(value));
  });
  const url = `${GOTO_API_BASE_URL}${path}${params.size > 0 ? `?${params.toString()}` : ''}`;
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(
      new Error(String(payload.message || payload.error_description || payload.error || `GoTo API error ${response.status}`)),
      { status: response.status, payload }
    );
  }
  return payload;
}

export async function fetchGoToReportSummariesPage(
  accessToken: string,
  accountKey: string,
  timeMin: Date,
  timeMax: Date,
  pageMarker?: string,
  pageSize = 100
) {
  return goToApiRequest(accessToken, '/call-events-report/v1/report-summaries', {
    accountKey,
    startTime: timeMin.toISOString(),
    endTime: timeMax.toISOString(),
    pageMarker,
    pageSize,
  }) as Promise<{ items?: any[]; nextPageMarker?: string; pageSize?: number }>;
}

export async function fetchGoToUsersLinesPage(accessToken: string, accountKey: string, pageMarker?: string, pageSize = 100) {
  return goToApiRequest(accessToken, '/users/v1/users', {
    accountKey,
    pageMarker,
    pageSize,
  }) as Promise<{ items?: any[]; nextPageMarker?: string; pageSize?: number }>;
}

export async function fetchGoToPhoneNumbersPage(accessToken: string, accountKey: string, pageMarker?: string, pageSize = 100) {
  return goToApiRequest(accessToken, '/voice-admin/v1/phone-numbers', {
    accountKey,
    pageMarker,
    pageSize,
  }) as Promise<{ items?: any[]; nextPageMarker?: string; pageSize?: number }>;
}

export async function fetchGoToCallReport(accessToken: string, conversationSpaceId: string) {
  return goToApiRequest(accessToken, `/call-events-report/v1/reports/${encodeURIComponent(conversationSpaceId)}`);
}

export function summarizePersonalGoToCalls(summaries: any[], aliases: string[]) {
  const matched = summaries.filter((summary) => callMatchesPerson(summary, aliases));
  const totalDuration = matched.reduce((sum, summary) => sum + getGoToSummaryDurationSeconds(summary), 0);
  const inbound = matched.filter((summary) => normalize(summary.direction).includes('inbound')).length;
  const outbound = matched.filter((summary) => normalize(summary.direction).includes('outbound')).length;
  const answered = matched.filter((summary) => {
    const result = normalize(summary.result || summary.status || summary.disposition || summary.outcome || '');
    return ['answer', 'answered', 'completed', 'connected', 'normal'].some((token) => result.includes(token));
  }).length;

  const recent: PersonalGoToCall[] = matched
    .sort((a, b) => String(b.callCreated || b.startTime || '').localeCompare(String(a.callCreated || a.startTime || '')))
    .slice(0, 8)
    .map((summary, index) => {
      const participants = unique(summaryParticipants(summary).map(participantText));
      return {
        id: String(summary.conversationSpaceId || summary.id || `goto-${index}`),
        startedAt: toDateString(summary.callCreated || summary.startTime || summary.startedAt),
        endedAt: toDateString(summary.callEnded || summary.endTime || summary.endedAt),
        durationSeconds: getGoToSummaryDurationSeconds(summary),
        direction: String(summary.direction || '—'),
        result: String(summary.result || summary.status || summary.disposition || 'Sem status'),
        participants: participants.join(', ') || '—',
      };
    });

  return {
    total: matched.length,
    inbound,
    outbound,
    answered,
    totalDuration,
    avgDuration: matched.length > 0 ? Math.floor(totalDuration / matched.length) : 0,
    recent,
  };
}
