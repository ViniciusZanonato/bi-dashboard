import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/audit';
import { getTvAdminActor } from '@/lib/tv-admin';
import { deleteTvMarketingProject, updateTvMarketingProject } from '@/lib/tv-marketing-projects';
import { broadcastDashboardChange } from '@/lib/realtime/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface RouteContext {
  params: Promise<{ id: string }>;
}

function validateProjectBody(body: Record<string, unknown>) {
  const name = String(body.name || '').trim();
  const dateEnd = String(body.dateEnd || '').trim();
  if (!name) return 'Informe o nome do projeto.';
  if (!dateEnd) return 'Informe a data final/meta do projeto.';
  return '';
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const actor = await getTvAdminActor(request, 'marketing');
  const { id } = await context.params;
  if (!actor) {
    await writeAuditLog({
      request,
      eventType: 'config',
      eventArea: 'tv_marketing_projects',
      eventAction: 'update',
      status: 'failure',
      targetId: id,
      errorMessage: 'Usuário sem permissão administrativa.',
    });
    return NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const validationError = validateProjectBody(body);
  if (validationError) return NextResponse.json({ ok: false, error: validationError }, { status: 400 });

  try {
    const project = await updateTvMarketingProject(id, body, actor.id);
    await writeAuditLog({
      request,
      actor,
      eventType: 'config',
      eventArea: 'tv_marketing_projects',
      eventAction: 'update',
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
      action: 'update',
    });
    return NextResponse.json({ ok: true, project }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao atualizar projeto TV.';
    await writeAuditLog({
      request,
      actor,
      eventType: 'config',
      eventArea: 'tv_marketing_projects',
      eventAction: 'update',
      status: 'failure',
      targetId: id,
      errorMessage: message,
    });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const actor = await getTvAdminActor(request, 'marketing');
  const { id } = await context.params;
  if (!actor) {
    await writeAuditLog({
      request,
      eventType: 'config',
      eventArea: 'tv_marketing_projects',
      eventAction: 'delete',
      status: 'failure',
      targetId: id,
      errorMessage: 'Usuário sem permissão administrativa.',
    });
    return NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 403 });
  }

  try {
    await deleteTvMarketingProject(id);
    await writeAuditLog({
      request,
      actor,
      eventType: 'config',
      eventArea: 'tv_marketing_projects',
      eventAction: 'delete',
      status: 'success',
      targetType: 'tv_marketing_project',
      targetId: id,
    });
    await broadcastDashboardChange('tv_settings_change', {
      area: 'tv_marketing_projects',
      scope: 'marketing',
      targetId: id,
      action: 'delete',
    });
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao excluir projeto TV.';
    await writeAuditLog({
      request,
      actor,
      eventType: 'config',
      eventArea: 'tv_marketing_projects',
      eventAction: 'delete',
      status: 'failure',
      targetId: id,
      errorMessage: message,
    });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
