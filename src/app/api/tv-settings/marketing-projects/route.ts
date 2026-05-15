import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/audit';
import { getTvAdminActor } from '@/lib/tv-admin';
import { createTvMarketingProject } from '@/lib/tv-marketing-projects';
import { broadcastDashboardChange } from '@/lib/realtime/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function validateProjectBody(body: Record<string, unknown>) {
  const name = String(body.name || '').trim();
  const dateEnd = String(body.dateEnd || '').trim();
  if (!name) return 'Informe o nome do projeto.';
  if (!dateEnd) return 'Informe a data final/meta do projeto.';
  return '';
}

export async function POST(request: NextRequest) {
  const actor = await getTvAdminActor(request, 'marketing');
  if (!actor) {
    await writeAuditLog({
      request,
      eventType: 'config',
      eventArea: 'tv_marketing_projects',
      eventAction: 'create',
      status: 'failure',
      errorMessage: 'Usuário sem permissão administrativa.',
    });
    return NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const validationError = validateProjectBody(body);
  if (validationError) return NextResponse.json({ ok: false, error: validationError }, { status: 400 });

  try {
    const project = await createTvMarketingProject(body, actor.id);
    await writeAuditLog({
      request,
      actor,
      eventType: 'config',
      eventArea: 'tv_marketing_projects',
      eventAction: 'create',
      status: 'success',
      targetType: 'tv_marketing_project',
      targetId: project.id,
      targetLabel: project.name,
      metadata: { active: project.active, goalLeads: project.goalLeads },
    });
    await broadcastDashboardChange('tv_settings_change', {
      area: 'tv_marketing_projects',
      scope: 'marketing',
      targetId: project.id,
      action: 'create',
    });
    return NextResponse.json({ ok: true, project }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao criar projeto TV.';
    await writeAuditLog({
      request,
      actor,
      eventType: 'config',
      eventArea: 'tv_marketing_projects',
      eventAction: 'create',
      status: 'failure',
      errorMessage: message,
    });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
