import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/audit';
import {
  exchangeGoogleCode,
  fetchGoogleUserInfo,
  getGoogleIntegration,
  getGoogleOAuthConfig,
  saveGoogleIntegration,
  verifyGoogleOAuthState,
} from '@/lib/google/calendar';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code') || '';
  const rawState = request.nextUrl.searchParams.get('state') || '';
  const oauthError = request.nextUrl.searchParams.get('error') || '';
  const fallbackUrl = new URL('/dashboard/minhas-informacoes', request.url);

  try {
    const { stateSecret } = getGoogleOAuthConfig(request);
    const state = verifyGoogleOAuthState(rawState, stateSecret);
    if (!state) throw new Error('State OAuth inválido ou expirado.');

    const nextUrl = new URL(state.next || '/dashboard/minhas-informacoes', request.url);
    if (oauthError) {
      nextUrl.searchParams.set('google', 'denied');
      return NextResponse.redirect(nextUrl);
    }
    if (!code) throw new Error('Code OAuth ausente.');

    const token = await exchangeGoogleCode(request, code);
    const userInfo = await fetchGoogleUserInfo(token.access_token);
    const existing = await getGoogleIntegration(state.userId);
    const refreshToken = token.refresh_token || existing?.config.refresh_token || '';
    const expiresAt = new Date(Date.now() + Number(token.expires_in || 3600) * 1000).toISOString();

    await saveGoogleIntegration(state.userId, {
      ...existing?.config,
      access_token: token.access_token,
      refresh_token: refreshToken,
      expires_at: expiresAt,
      scope: token.scope || '',
      token_type: token.token_type || 'Bearer',
      google_email: userInfo?.email || existing?.config.google_email || state.email,
      connected_at: new Date().toISOString(),
    });

    await writeAuditLog({
      request,
      actor: { id: state.userId, email: state.email },
      eventType: 'integration',
      eventArea: 'google_calendar',
      eventAction: 'oauth_callback',
      status: 'success',
      targetType: 'profile',
      targetId: state.userId,
      targetLabel: userInfo?.email || state.email,
    });

    nextUrl.searchParams.set('google', 'connected');
    return NextResponse.redirect(nextUrl);
  } catch (error) {
    await writeAuditLog({
      request,
      eventType: 'integration',
      eventArea: 'google_calendar',
      eventAction: 'oauth_callback',
      status: 'failure',
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    fallbackUrl.searchParams.set('google', 'error');
    return NextResponse.redirect(fallbackUrl);
  }
}
