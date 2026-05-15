import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getDashboardRouteRequirement, hasDashboardAccess } from '@/lib/auth/dashboard-access';
import type { DashboardKey } from '@/lib/access-control';

const APP_SESSION_COOKIE = 'amf_session_v1';
const DEV_SESSION_SECRET = 'dev-only-insecure-session-secret';

interface EdgeAppSession {
  id: string;
  email: string;
  jti: string;
  dashboards: DashboardKey[];
  canManageUsers: boolean;
}

function createCsp(nonce: string): string {
  const isDev = process.env.NODE_ENV !== 'production';
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${isDev ? " 'unsafe-eval'" : ''}`,
    `script-src-elem 'self' 'nonce-${nonce}'`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "style-src-elem 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "style-src-attr 'unsafe-inline'",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://app.pipefy.com https://*.supabase.co https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com",
    "connect-src 'self' https://docs.google.com https://sheets.googleapis.com https://api.pipefy.com https://app.pipefy.com https://*.basemaps.cartocdn.com https://nominatim.openstreetmap.org https://*.supabase.co https://*.supabase.net wss://*.supabase.co wss://*.supabase.net https://*.make.com https://us1.make.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

function sessionSecret(): string {
  const value = process.env.DASHBOARD_PIN_SESSION_SECRET?.trim();
  if (value) return value;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('DASHBOARD_PIN_SESSION_SECRET não configurado em produção.');
  }
  return DEV_SESSION_SECRET;
}

function base64UrlToBytes(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function bytesToBase64Url(bytes: ArrayBuffer): string {
  const binary = String.fromCharCode(...new Uint8Array(bytes));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function safeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index++) diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return diff === 0;
}

async function sign(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return bytesToBase64Url(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload)));
}

async function getValidAppSession(request: NextRequest): Promise<EdgeAppSession | null> {
  const token = request.cookies.get(APP_SESSION_COOKIE)?.value || '';
  const secret = sessionSecret();
  const [payload, signature] = token.split('.');
  if (!payload || !signature || !secret) return null;

  const expected = await sign(payload, secret);
  if (!expected || !safeEqual(signature, expected)) return null;

  try {
    const parsed = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload))) as {
      scope?: string;
      jti?: string;
      id?: string;
      email?: string;
      dashboards?: DashboardKey[];
      canManageUsers?: boolean;
      exp?: number;
    };
    if (
      parsed.scope !== 'app' ||
      !parsed.jti ||
      !parsed.id ||
      !parsed.email ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }

    return {
      id: parsed.id,
      email: parsed.email,
      jti: parsed.jti,
      dashboards: Array.isArray(parsed.dashboards) ? parsed.dashboards : [],
      canManageUsers: Boolean(parsed.canManageUsers),
    };
  } catch {
    return null;
  }
}

function withCsp(response: NextResponse, csp: string) {
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

function redirectToLogin(request: NextRequest, csp: string) {
  const loginUrl = new URL('/dashboard/login', request.url);
  const response = NextResponse.redirect(loginUrl);
  response.cookies.delete(APP_SESSION_COOKIE);
  return withCsp(response, csp);
}

function rewriteForbidden(request: NextRequest, csp: string, requestHeaders: Headers) {
  const forbiddenUrl = new URL('/dashboard/403', request.url);
  const response = NextResponse.rewrite(forbiddenUrl, {
    status: 403,
    request: { headers: requestHeaders },
  });
  return withCsp(response, csp);
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const nonce = btoa(crypto.randomUUID());
  const csp = createCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const next = () => {
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set('Content-Security-Policy', csp);
    return response;
  };

  if (pathname.startsWith('/dashboard') && !pathname.startsWith('/dashboard/login')) {
    const session = await getValidAppSession(request);
    if (!session) return redirectToLogin(request, csp);

    const requirement = getDashboardRouteRequirement(pathname);
    if (requirement) {
      if (requirement.kind === 'manager') {
        if (!session.canManageUsers) return rewriteForbidden(request, csp, requestHeaders);
      } else if (requirement.kind === 'dashboard') {
        if (!hasDashboardAccess({ dashboards: session.dashboards, canManageUsers: session.canManageUsers }, requirement.dashboard || 'config')) {
          return rewriteForbidden(request, csp, requestHeaders);
        }
      } else {
        return rewriteForbidden(request, csp, requestHeaders);
      }
    }
  }

  if (pathname === '/dashboard/login' && (await getValidAppSession(request))) {
    return withCsp(NextResponse.redirect(new URL('/dashboard', request.url)), csp);
  }

  return next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
