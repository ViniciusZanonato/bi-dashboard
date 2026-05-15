import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { createTvSessionToken, hasTvSession, TV_SESSION_COOKIE } from '@/lib/auth/session';

function readPin(): string {
  return String(process.env.DASHBOARD_PIN || '').trim();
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

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const pin = String(body.pin || '').trim();
  const expected = readPin();

  if (!expected || !pin || !safeEqual(pin, expected)) {
    return NextResponse.json({ ok: false, reason: 'invalid_pin' }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(TV_SESSION_COOKIE, createTvSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 12,
    path: '/',
  });
  return response;
}

export async function GET(request: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' };

  if (!hasTvSession(request)) {
    return NextResponse.json({ ok: false, reason: 'invalid_session' }, { headers });
  }

  return NextResponse.json({ ok: true }, { headers });
}
