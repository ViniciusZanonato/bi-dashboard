import { NextRequest, NextResponse } from 'next/server';
import { getAppSession } from '@/lib/auth/session';
import { writeAuditLog } from '@/lib/audit';
import { disconnectGoToIntegration } from '@/lib/goto/connect';

export async function POST(request: NextRequest) {
  const session = getAppSession(request);
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });

  try {
    await disconnectGoToIntegration(session.id);
    await writeAuditLog({
      request,
      actor: session,
      eventType: 'integration',
      eventArea: 'goto_connect',
      eventAction: 'disconnect',
      status: 'success',
      targetType: 'profile',
      targetId: session.id,
      targetLabel: session.email,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    await writeAuditLog({
      request,
      actor: session,
      eventType: 'integration',
      eventArea: 'goto_connect',
      eventAction: 'disconnect',
      status: 'failure',
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: 'Falha ao desconectar GoTo' }, { status: 500 });
  }
}
