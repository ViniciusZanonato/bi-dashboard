import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/audit';
import { getSupabaseServiceClient } from '@/lib/supabase/server';
import { getTvAdminActor } from '@/lib/tv-admin';
import { normalizeMarketingProjectKey } from '@/lib/marketing/projects';
import { broadcastDashboardChange } from '@/lib/realtime/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const BUCKET = 'marketing-projects';

export async function POST(request: NextRequest) {
  const actor = await getTvAdminActor(request, 'marketing');
  if (!actor) {
    await writeAuditLog({
      request,
      eventType: 'config',
      eventArea: 'tv_marketing_projects',
      eventAction: 'upload_logo',
      status: 'failure',
      errorMessage: 'Usuário sem permissão administrativa.',
    });
    return NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 403 });
  }

  try {
    const form = await request.formData();
    const file = form.get('image');
    const projectName = String(form.get('projectName') || 'projeto').trim();
    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json({ ok: false, error: 'Selecione uma imagem.' }, { status: 400 });
    }
    if (!file.type.startsWith('image/')) {
      return NextResponse.json({ ok: false, error: 'Selecione uma imagem válida.' }, { status: 400 });
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ ok: false, error: 'A imagem deve ter no máximo 5 MB.' }, { status: 400 });
    }

    const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
    const projectKey = normalizeMarketingProjectKey(projectName).toLowerCase().replace(/_/g, '-') || 'projeto';
    const path = `${projectKey}/${Date.now()}.${extension}`;
    const bytes = await file.arrayBuffer();
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, bytes, { contentType: file.type || 'image/png', upsert: true });

    if (error) throw error;
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
    const logoUrl = `${data.publicUrl}?t=${Date.now()}`;

    await writeAuditLog({
      request,
      actor,
      eventType: 'config',
      eventArea: 'tv_marketing_projects',
      eventAction: 'upload_logo',
      status: 'success',
      targetType: 'storage_object',
      targetId: path,
      metadata: { size: file.size, type: file.type },
    });
    await broadcastDashboardChange('tv_settings_change', {
      area: 'tv_marketing_projects',
      scope: 'marketing',
      targetId: path,
      action: 'upload_logo',
    });

    return NextResponse.json({ ok: true, logoUrl }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao enviar imagem.';
    await writeAuditLog({
      request,
      actor,
      eventType: 'config',
      eventArea: 'tv_marketing_projects',
      eventAction: 'upload_logo',
      status: 'failure',
      errorMessage: message,
    });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
