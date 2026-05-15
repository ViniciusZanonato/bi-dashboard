import { NextRequest, NextResponse } from 'next/server';
import { getAppSession } from '@/lib/auth/session';
import { writeAuditLog } from '@/lib/audit';

export async function POST(request: NextRequest) {
  const session = getAppSession(request);
  await writeAuditLog({
    request,
    actor: session,
    eventType: 'auth',
    eventArea: 'auth',
    eventAction: 'logout',
    status: 'success',
    targetType: 'profile',
    targetId: session?.id || null,
    targetLabel: session?.email || null,
  });
  const res = NextResponse.json({ ok: true });
  res.cookies.set('amf_session_v1', '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 0,
    path: '/',
  });
  return res;
}
