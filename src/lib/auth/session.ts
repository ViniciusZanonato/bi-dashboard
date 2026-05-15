import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { NextRequest } from 'next/server';
import type { DashboardKey } from '@/lib/access-control';

export const APP_SESSION_COOKIE = 'bi_session_v1';
export const TV_SESSION_COOKIE = 'bi_tv_session_v1';
export const APP_SESSION_MAX_AGE_SECONDS = 4 * 60 * 60;
const APP_SESSION_MAX_AGE_MS = APP_SESSION_MAX_AGE_SECONDS * 1000;
const DEV_SESSION_SECRET = 'dev-only-insecure-session-secret';

function secret(): string {
  const value = process.env.DASHBOARD_PIN_SESSION_SECRET?.trim();
  if (value) return value;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('DASHBOARD_PIN_SESSION_SECRET não configurado em produção.');
  }
  return DEV_SESSION_SECRET;
}

function safeEqual(left: string, right: string): boolean {
  try {
    const a = Buffer.from(left);
    const b = Buffer.from(right);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function sign(payload: string): string {
  const key = secret();
  if (!key) return '';
  return createHmac('sha256', key).update(payload).digest('base64url');
}

export function createTvSessionToken(): string {
  const payload = Buffer.from(JSON.stringify({
    scope: 'tv',
    iat: Date.now(),
    exp: Date.now() + 12 * 60 * 60 * 1000,
  })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

function readSignedPayload<T extends Record<string, unknown>>(token: string): T | null {
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = sign(payload);
  if (!expected || !safeEqual(signature, expected)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed && typeof parsed === 'object' ? parsed as T : null;
  } catch {
    return null;
  }
}

export interface AppSessionProfile {
  id: string;
  email: string;
  dashboards?: DashboardKey[];
  canManageUsers?: boolean;
}

export interface AppSession {
  id: string;
  email: string;
  jti: string;
  dashboards: DashboardKey[];
  canManageUsers: boolean;
}

export function createAppSessionToken(profile: AppSessionProfile): string {
  const payload = Buffer.from(JSON.stringify({
    scope: 'app',
    jti: randomUUID(),
    id: profile.id,
    email: profile.email,
    dashboards: Array.isArray(profile.dashboards) ? profile.dashboards : [],
    canManageUsers: Boolean(profile.canManageUsers),
    iat: Date.now(),
    exp: Date.now() + APP_SESSION_MAX_AGE_MS,
  })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function getAppSession(request: NextRequest): AppSession | null {
  const token = request.cookies.get(APP_SESSION_COOKIE)?.value || '';
  const session = readSignedPayload<{
    scope?: string;
    jti?: string;
    id?: string;
    email?: string;
    dashboards?: DashboardKey[];
    canManageUsers?: boolean;
    exp?: number;
  }>(token);
  if (
    session?.scope !== 'app' ||
    !session.jti ||
    !session.id ||
    !session.email ||
    typeof session.exp !== 'number' ||
    session.exp <= Date.now()
  ) {
    return null;
  }
  return {
    id: String(session.id),
    email: String(session.email),
    jti: String(session.jti),
    dashboards: Array.isArray(session.dashboards) ? session.dashboards : [],
    canManageUsers: Boolean(session.canManageUsers),
  };
}

export function hasAppSession(request: NextRequest): boolean {
  return Boolean(getAppSession(request));
}

export function isValidTvSessionToken(token: string): boolean {
  const parsed = readSignedPayload<{
    scope?: string;
    exp?: number;
  }>(token);
  return parsed?.scope === 'tv' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
}

export function hasTvSession(request: NextRequest): boolean {
  const token = request.cookies.get(TV_SESSION_COOKIE)?.value || '';
  return Boolean(token) && isValidTvSessionToken(token);
}

export function hasInternalKey(request: NextRequest): boolean {
  const key = request.headers.get('x-internal-key')?.trim();
  const expected = process.env.INTERNAL_API_KEY?.trim();
  return Boolean(key && expected && safeEqual(key, expected));
}

export function isApiRequestAuthenticated(request: NextRequest): boolean {
  return hasInternalKey(request) || hasAppSession(request) || hasTvSession(request);
}
