import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextRequest } from 'next/server';
import { getSupabaseServiceClient } from '@/lib/supabase/server';

export const GOOGLE_CALENDAR_SERVICE = 'google_calendar';
export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly';
const GOOGLE_USERINFO_SCOPE = 'https://www.googleapis.com/auth/userinfo.email';
const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo';
const GOOGLE_CALENDAR_EVENTS_URL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

export interface GoogleOAuthState {
  userId: string;
  email: string;
  next: string;
  iat: number;
  exp: number;
}

export interface GoogleTokenConfig {
  access_token?: string;
  refresh_token?: string;
  expires_at?: string;
  scope?: string;
  token_type?: string;
  google_email?: string;
  connected_at?: string;
  disconnected_at?: string;
}

export interface GoogleCalendarEvent {
  id: string;
  summary: string;
  description: string;
  location: string;
  htmlLink: string;
  status: string;
  start: string;
  end: string;
  isAllDay: boolean;
  attendees: Array<{ email: string; displayName: string; responseStatus: string }>;
}

const readEnv = (...keys: string[]) => {
  for (const key of keys) {
    const value = String(process.env[key] || '').trim();
    if (value) return value;
  }
  return '';
};

export function getGoogleOAuthConfig(request?: NextRequest) {
  const clientId = readEnv('GOOGLE_CLIENT_ID');
  const clientSecret = readEnv('GOOGLE_CLIENT_SECRET');
  const explicitRedirect = readEnv('GOOGLE_REDIRECT_URI');
  const redirectUri = explicitRedirect || (request ? new URL('/api/google/callback', request.url).toString() : '');
  const stateSecret = readEnv('GOOGLE_OAUTH_STATE_SECRET', 'DASHBOARD_PIN_SESSION_SECRET', 'INTERNAL_API_KEY');

  return { clientId, clientSecret, redirectUri, stateSecret };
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

export function createGoogleOAuthState(
  state: Omit<GoogleOAuthState, 'iat' | 'exp'>,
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

export function verifyGoogleOAuthState(token: string, secret: string): GoogleOAuthState | null {
  const [payload, signature] = token.split('.');
  if (!payload || !signature || !secret) return null;
  const expected = signState(payload, secret);
  if (!expected || !safeEqual(signature, expected)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as GoogleOAuthState;
    if (!parsed.userId || !parsed.email || !parsed.next || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function buildGoogleAuthUrl(request: NextRequest, stateToken: string) {
  const { clientId, redirectUri } = getGoogleOAuthConfig(request);
  if (!clientId || !redirectUri) throw new Error('Google OAuth não configurado.');

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: `${GOOGLE_CALENDAR_SCOPE} ${GOOGLE_USERINFO_SCOPE}`,
    access_type: 'offline',
    include_granted_scopes: 'true',
    prompt: 'consent',
    state: stateToken,
  });

  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

export async function exchangeGoogleCode(request: NextRequest, code: string) {
  const { clientId, clientSecret, redirectUri } = getGoogleOAuthConfig(request);
  if (!clientId || !clientSecret || !redirectUri) throw new Error('Google OAuth não configurado.');

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(String(payload.error_description || payload.error || 'Falha ao trocar code Google.'));
  }

  return payload as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    token_type?: string;
  };
}

export async function fetchGoogleUserInfo(accessToken: string) {
  const response = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) return null;
  const payload = await response.json().catch(() => ({}));
  return {
    email: String(payload.email || ''),
  };
}

export async function getGoogleIntegration(userId: string) {
  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from('user_integrations')
    .select('id,config,connected,updated_at')
    .eq('user_id', userId)
    .eq('service', GOOGLE_CALENDAR_SERVICE)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return {
    id: String((data as any).id),
    connected: Boolean((data as any).connected),
    config: ((data as any).config || {}) as GoogleTokenConfig,
    updatedAt: String((data as any).updated_at || ''),
  };
}

export async function saveGoogleIntegration(userId: string, nextConfig: GoogleTokenConfig) {
  const supabase = getSupabaseServiceClient();
  const existing = await getGoogleIntegration(userId);
  const payload = {
    user_id: userId,
    service: GOOGLE_CALENDAR_SERVICE,
    config: nextConfig,
    connected: true,
    updated_at: new Date().toISOString(),
  };

  if (existing?.id) {
    const { error } = await supabase.from('user_integrations').update(payload).eq('id', existing.id);
    if (error) throw error;
    return;
  }

  const { error } = await supabase.from('user_integrations').insert(payload);
  if (error) throw error;
}

export async function disconnectGoogleIntegration(userId: string) {
  const existing = await getGoogleIntegration(userId);
  if (!existing?.id) return;
  const supabase = getSupabaseServiceClient();
  const { error } = await supabase
    .from('user_integrations')
    .update({
      connected: false,
      config: {
        google_email: existing.config.google_email || null,
        disconnected_at: new Date().toISOString(),
      },
      updated_at: new Date().toISOString(),
    })
    .eq('id', existing.id);
  if (error) throw error;
}

async function refreshGoogleAccessToken(userId: string, config: GoogleTokenConfig) {
  const { clientId, clientSecret } = getGoogleOAuthConfig();
  if (!clientId || !clientSecret || !config.refresh_token) return null;

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: config.refresh_token,
      grant_type: 'refresh_token',
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) return null;

  const refreshed: GoogleTokenConfig = {
    ...config,
    access_token: String(payload.access_token || ''),
    expires_at: new Date(Date.now() + Number(payload.expires_in || 3600) * 1000).toISOString(),
    scope: String(payload.scope || config.scope || ''),
    token_type: String(payload.token_type || config.token_type || 'Bearer'),
  };
  await saveGoogleIntegration(userId, refreshed);
  return refreshed.access_token || null;
}

export async function getValidGoogleAccessToken(userId: string, config: GoogleTokenConfig) {
  const expiresAt = config.expires_at ? new Date(config.expires_at).getTime() : 0;
  if (config.access_token && expiresAt > Date.now() + 60 * 1000) return config.access_token;
  return refreshGoogleAccessToken(userId, config);
}

export async function fetchPrimaryCalendarEvents(accessToken: string, timeMin: Date, timeMax: Date) {
  const params = new URLSearchParams({
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '50',
    timeZone: 'America/Sao_Paulo',
  });

  const response = await fetch(`${GOOGLE_CALENDAR_EVENTS_URL}?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) throw new Error(`Google Calendar error: ${response.status}`);

  const payload = await response.json().catch(() => ({}));
  const items = Array.isArray(payload.items) ? payload.items : [];
  return items.map((event: any): GoogleCalendarEvent => {
    const start = String(event.start?.dateTime || event.start?.date || '');
    const end = String(event.end?.dateTime || event.end?.date || '');
    return {
      id: String(event.id || ''),
      summary: String(event.summary || 'Sem título'),
      description: String(event.description || ''),
      location: String(event.location || ''),
      htmlLink: String(event.htmlLink || ''),
      status: String(event.status || ''),
      start,
      end,
      isAllDay: Boolean(event.start?.date && !event.start?.dateTime),
      attendees: Array.isArray(event.attendees)
        ? event.attendees.map((attendee: any) => ({
            email: String(attendee.email || ''),
            displayName: String(attendee.displayName || ''),
            responseStatus: String(attendee.responseStatus || ''),
          }))
        : [],
    };
  });
}
