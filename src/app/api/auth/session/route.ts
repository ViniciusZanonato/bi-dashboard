import { NextRequest, NextResponse } from 'next/server';
import { getAppRequestAccess } from '@/lib/auth/request-access';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' };
  let current;

  try {
    current = await getAppRequestAccess(request);
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error: error instanceof Error ? error.message : 'Falha ao validar sessão.',
    }, { status: 500, headers });
  }

  if (!current) {
    return NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 401, headers });
  }

  return NextResponse.json({
    ok: true,
    profile: {
      id: String(current.profile.id),
      email: String(current.profile.email || current.profile.login || current.session.email),
      name: String(current.profile.name || current.profile.login || current.session.email),
      roleKey: current.access.functionKey,
      functionLabel: current.access.functionLabel,
      dashboards: current.access.dashboards,
      canManageUsers: current.access.canManageUsers,
    },
  }, { headers });
}
