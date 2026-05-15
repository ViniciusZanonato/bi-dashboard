import { NextRequest, NextResponse } from 'next/server';
import { getAppSession } from '@/lib/auth/session';
import { writeAuditLog } from '@/lib/audit';
import {
  buildGoToAuthUrl,
  createGoToOAuthState,
  getGoToOAuthConfig,
} from '@/lib/goto/connect';

export async function GET(request: NextRequest) {
  const session = getAppSession(request);
  if (!session) return NextResponse.redirect(new URL('/dashboard/login', request.url));

  try {
    const { stateSecret } = getGoToOAuthConfig(request);
    if (!stateSecret) throw new Error('GOTO_OAUTH_STATE_SECRET ausente.');

    const next = request.nextUrl.searchParams.get('next') || '/dashboard/minhas-informacoes';
    const state = createGoToOAuthState({
      userId: session.id,
      email: session.email,
      next: next.startsWith('/dashboard') ? next : '/dashboard/minhas-informacoes',
    }, stateSecret);

    return NextResponse.redirect(buildGoToAuthUrl(request, state));
  } catch (error) {
    await writeAuditLog({
      request,
      actor: session,
      eventType: 'integration',
      eventArea: 'goto_connect',
      eventAction: 'oauth_start',
      status: 'failure',
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.redirect(new URL('/dashboard/minhas-informacoes?goto=misconfigured', request.url));
  }
}
