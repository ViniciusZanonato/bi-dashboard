import { NextRequest, NextResponse } from 'next/server';
import { getAppSession } from '@/lib/auth/session';
import { writeAuditLog } from '@/lib/audit';
import {
  buildGoogleAuthUrl,
  createGoogleOAuthState,
  getGoogleOAuthConfig,
} from '@/lib/google/calendar';

export async function GET(request: NextRequest) {
  const session = getAppSession(request);
  if (!session) return NextResponse.redirect(new URL('/dashboard/login', request.url));

  try {
    const { stateSecret } = getGoogleOAuthConfig(request);
    if (!stateSecret) throw new Error('GOOGLE_OAUTH_STATE_SECRET ausente.');

    const next = request.nextUrl.searchParams.get('next') || '/dashboard/minhas-informacoes';
    const state = createGoogleOAuthState({
      userId: session.id,
      email: session.email,
      next: next.startsWith('/dashboard') ? next : '/dashboard/minhas-informacoes',
    }, stateSecret);

    return NextResponse.redirect(buildGoogleAuthUrl(request, state));
  } catch (error) {
    await writeAuditLog({
      request,
      actor: session,
      eventType: 'integration',
      eventArea: 'google_calendar',
      eventAction: 'oauth_start',
      status: 'failure',
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.redirect(new URL('/dashboard/minhas-informacoes?google=misconfigured', request.url));
  }
}
