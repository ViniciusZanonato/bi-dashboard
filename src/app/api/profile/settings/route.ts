import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/audit';
import { getAppSession } from '@/lib/auth/session';
import { getSupabaseServiceClient } from '@/lib/supabase/server';
import { broadcastDashboardChange } from '@/lib/realtime/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const getErrorText = (error: unknown) => {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null) {
    const maybeMessage = (error as { message?: string }).message;
    if (maybeMessage) return maybeMessage;
  }
  return 'Falha ao acessar perfil.';
};

const getCurrentUser = (request: NextRequest) => {
  const session = getAppSession(request);
  if (!session) return null;
  return session;
};

export async function GET(request: NextRequest) {
  try {
    const session = getCurrentUser(request);
    if (!session) return NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 401 });

    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from('profiles')
      .select('name,display_name,bio,avatar_color,avatar_url')
      .eq('id', session.id)
      .maybeSingle();

    if (error) throw error;

    return NextResponse.json({ ok: true, profile: data || null });
  } catch (error) {
    return NextResponse.json({ ok: false, error: getErrorText(error) }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = getCurrentUser(request);
    if (!session) return NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 401 });

    const supabase = getSupabaseServiceClient();
    const form = await request.formData();
    const displayName = String(form.get('displayName') || '').trim();
    const bio = String(form.get('bio') || '').trim();
    const avatarColor = String(form.get('avatarColor') || '#6366f1').trim();
    const removeAvatar = String(form.get('removeAvatar') || '') === 'true';
    const avatar = form.get('avatar');

    let avatarUrl: string | null | undefined = removeAvatar ? null : undefined;

    if (avatar instanceof File && avatar.size > 0) {
      if (!avatar.type.startsWith('image/')) {
        return NextResponse.json({ ok: false, error: 'Selecione uma imagem válida (JPG, PNG, WebP).' }, { status: 400 });
      }
      if (avatar.size > 2 * 1024 * 1024) {
        return NextResponse.json({ ok: false, error: 'A imagem deve ter no máximo 2 MB.' }, { status: 400 });
      }

      const extension = avatar.name.split('.').pop()?.toLowerCase() || 'jpg';
      const path = `${session.id}/avatar.${extension}`;
      const bytes = await avatar.arrayBuffer();
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(path, bytes, { upsert: true, contentType: avatar.type || 'image/jpeg' });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(path);
      avatarUrl = `${urlData.publicUrl}?t=${Date.now()}`;
    }

    const updatePayload: Record<string, unknown> = {
      display_name: displayName || null,
      bio: bio || null,
      avatar_color: avatarColor,
      updated_at: new Date().toISOString(),
    };
    if (avatarUrl !== undefined) updatePayload.avatar_url = avatarUrl;

    const { error } = await supabase.from('profiles').update(updatePayload).eq('id', session.id);
    if (error) throw error;

    await writeAuditLog({
      request,
      actor: session,
      eventType: 'config',
      eventArea: 'profile',
      eventAction: 'update_self',
      status: 'success',
      targetType: 'profile',
      targetId: session.id,
      metadata: { avatarChanged: avatar instanceof File && avatar.size > 0, hasBio: Boolean(bio) },
    });
    await broadcastDashboardChange('profile_change', {
      area: 'profile',
      targetId: session.id,
      action: 'update_self',
    });

    return NextResponse.json({ ok: true, avatarUrl: avatarUrl ?? null });
  } catch (error) {
    return NextResponse.json({ ok: false, error: getErrorText(error) }, { status: 500 });
  }
}
