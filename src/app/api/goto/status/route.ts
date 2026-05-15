import { NextRequest, NextResponse } from 'next/server';
import { getAppSession } from '@/lib/auth/session';
import { getGoToIntegration, getGoToOAuthConfig } from '@/lib/goto/connect';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: NextRequest) {
  const session = getAppSession(request);
  if (!session) return NextResponse.json({ error: 'Nao autorizado' }, { status: 401 });

  try {
    const integration = await getGoToIntegration(session.id);
    if (!integration?.connected) {
      return NextResponse.json({
        connected: false,
        accountName: null,
        principal: null,
        updatedAt: null,
        needsReconnect: false,
        error: null,
      }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const { clientId, clientSecret } = getGoToOAuthConfig(request);
    const expiresAt = integration.config.expires_at ? new Date(integration.config.expires_at).getTime() : 0;
    const hasRefresh = Boolean(integration.config.refresh_token);
    const hasAccess = Boolean(integration.config.access_token);
    const envReady = Boolean(clientId && clientSecret);
    const needsReconnect = !envReady || !hasAccess || (expiresAt > 0 && expiresAt <= Date.now() && !hasRefresh);

    return NextResponse.json({
      connected: true,
      accountName: integration.config.account_name || null,
      principal: integration.config.principal || null,
      updatedAt: integration.updatedAt || null,
      needsReconnect,
      error: needsReconnect
        ? (!envReady ? 'GoTo OAuth nao configurado no servidor.' : 'Sessao GoTo expirada. Reconecte sua conta.')
        : null,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({
      connected: false,
      accountName: null,
      principal: null,
      updatedAt: null,
      needsReconnect: true,
      error: error instanceof Error ? error.message : String(error),
    }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
