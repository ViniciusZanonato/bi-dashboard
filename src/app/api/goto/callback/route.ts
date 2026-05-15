import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/audit';
import {
  exchangeGoToCode,
  fetchGoToAccount,
  getGoToIntegration,
  getGoToOAuthConfig,
  saveGoToIntegration,
  verifyGoToOAuthState,
} from '@/lib/goto/connect';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code') || '';
  const rawState = request.nextUrl.searchParams.get('state') || '';
  const oauthError = request.nextUrl.searchParams.get('error') || '';
  const fallbackUrl = new URL('/dashboard/minhas-informacoes', request.url);

  try {
    const { stateSecret } = getGoToOAuthConfig(request);
    const state = verifyGoToOAuthState(rawState, stateSecret);
    if (!state) throw new Error('State OAuth GoTo inválido ou expirado.');

    const nextUrl = new URL(state.next || '/dashboard/minhas-informacoes', request.url);
    if (oauthError) {
      nextUrl.searchParams.set('goto', 'denied');
      return NextResponse.redirect(nextUrl);
    }
    if (!code) throw new Error('Code OAuth GoTo ausente.');

    const token = await exchangeGoToCode(request, code);
    const account = await fetchGoToAccount(token.access_token);
    if (!account.accountKey) throw new Error('Conta GoTo não encontrada no usuário autorizado.');

    const existing = await getGoToIntegration(state.userId);
    const refreshToken = token.refresh_token || existing?.config.refresh_token || '';
    const expiresAt = new Date(Date.now() + Number(token.expires_in || 3600) * 1000).toISOString();

    await saveGoToIntegration(state.userId, {
      ...existing?.config,
      access_token: token.access_token,
      refresh_token: refreshToken,
      expires_at: expiresAt,
      scope: token.scope || '',
      token_type: token.token_type || 'Bearer',
      principal: token.principal || existing?.config.principal || state.email,
      account_key: account.accountKey,
      account_name: account.accountName,
      connected_at: new Date().toISOString(),
    });

    await writeAuditLog({
      request,
      actor: { id: state.userId, email: state.email },
      eventType: 'integration',
      eventArea: 'goto_connect',
      eventAction: 'oauth_callback',
      status: 'success',
      targetType: 'profile',
      targetId: state.userId,
      targetLabel: account.accountName || state.email,
    });

    nextUrl.searchParams.set('goto', 'connected');
    return NextResponse.redirect(nextUrl);
  } catch (error) {
    await writeAuditLog({
      request,
      eventType: 'integration',
      eventArea: 'goto_connect',
      eventAction: 'oauth_callback',
      status: 'failure',
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    fallbackUrl.searchParams.set('goto', 'error');
    return NextResponse.redirect(fallbackUrl);
  }
}
