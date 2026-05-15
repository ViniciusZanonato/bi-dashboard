import { NextRequest, NextResponse } from 'next/server';
import { getAppSession } from '@/lib/auth/session';
import { writeAuditLog } from '@/lib/audit';
import { disconnectGoogleIntegration } from '@/lib/google/calendar';

export async function POST(request: NextRequest) {
  const session = getAppSession(request);
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });

  try {
    await disconnectGoogleIntegration(session.id);
    await writeAuditLog({
      request,
      actor: session,
      eventType: 'integration',
      eventArea: 'google_calendar',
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
      eventArea: 'google_calendar',
      eventAction: 'disconnect',
      status: 'failure',
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: 'Falha ao desconectar Google Agenda' }, { status: 500 });
  }
}
