import { NextRequest, NextResponse } from 'next/server';
import { hasDashboardAccess } from '@/lib/auth/dashboard-access';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface RouteParams {
  params: Promise<{ conversationSpaceId: string }>;
}

export interface GoToCallDetailRouteDeps {
  getRequestAccess: (request: NextRequest) => Promise<{
    access: {
      dashboards: string[];
      canManageUsers: boolean;
    };
  } | null>;
  getSupabase: () => any;
  getSyncIntegration: () => Promise<any>;
  getAccessToken: (userId: string, config: any) => Promise<string | null>;
  fetchReport: (accessToken: string, conversationSpaceId: string) => Promise<any>;
  broadcastChange: (event: string, payload: Record<string, unknown>) => Promise<void>;
}

async function loadDefaultDeps(): Promise<GoToCallDetailRouteDeps> {
  const [
    { getAppRequestAccess },
    { getSupabaseServiceClient },
    { getGoToSyncIntegration, getValidGoToAccessToken, fetchGoToCallReport },
    { broadcastDashboardChange },
  ] = await Promise.all([
    import('@/lib/auth/request-access'),
    import('@/lib/supabase/server'),
    import('@/lib/goto/connect'),
    import('@/lib/realtime/server'),
  ]);

  return {
    getRequestAccess: getAppRequestAccess,
    getSupabase: getSupabaseServiceClient,
    getSyncIntegration: getGoToSyncIntegration,
    getAccessToken: getValidGoToAccessToken,
    fetchReport: fetchGoToCallReport,
    broadcastChange: broadcastDashboardChange,
  };
}

export async function handleGetGoToCallDetail(
  request: NextRequest,
  { params }: RouteParams,
  deps?: GoToCallDetailRouteDeps,
) {
  const activeDeps = deps || await loadDefaultDeps();
  const current = await activeDeps.getRequestAccess(request);
  if (!current) return NextResponse.json({ error: 'Nao autorizado' }, { status: 401 });
  if (!hasDashboardAccess(current.access, 'goto')) {
    return NextResponse.json({ ok: false, error: 'Sem permissão para detalhes GoTo.' }, { status: 403 });
  }

  const { conversationSpaceId: rawConversationSpaceId } = await params;
  const conversationSpaceId = decodeURIComponent(rawConversationSpaceId || '').trim();
  if (!conversationSpaceId) return NextResponse.json({ error: 'conversationSpaceId ausente' }, { status: 400 });

  try {
    const supabase = activeDeps.getSupabase();
    const existing = await supabase
      .from('goto_call_reports')
      .select('conversation_space_id,raw_report_json,fetched_at,updated_at')
      .eq('conversation_space_id', conversationSpaceId)
      .maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data) {
      return NextResponse.json({ ok: true, cached: true, report: existing.data.raw_report_json }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const integration = await activeDeps.getSyncIntegration();
    if (!integration?.connected) throw new Error('Nenhuma integracao GoTo central conectada.');
    const accessToken = await activeDeps.getAccessToken(integration.userId, integration.config);
    if (!accessToken) throw new Error('Token GoTo central expirado. Reconecte a conta.');

    const report = await activeDeps.fetchReport(accessToken, conversationSpaceId);
    const { error } = await supabase.from('goto_call_reports').upsert({
      conversation_space_id: conversationSpaceId,
      raw_report_json: report,
      fetched_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'conversation_space_id' });

    if (error && !String(error.message || '').includes('violates foreign key')) throw error;
    if (!error) {
      await activeDeps.broadcastChange('goto_change', {
        area: 'goto_call_reports',
        targetId: conversationSpaceId,
        action: 'fetch_report',
      });
    }
    return NextResponse.json({ ok: true, cached: false, report }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}

export async function GET(request: NextRequest, context: RouteParams) {
  return handleGetGoToCallDetail(request, context);
}
