import { NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/audit';
import { createPasswordHash } from '@/lib/auth/password';
import { getSupabaseServiceClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const getErrorText = (error: unknown) => {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === 'object' && 'message' in error) return String((error as { message?: unknown }).message || '');
  return 'Falha ao redefinir senha.';
};

export async function POST(request: Request) {
  const authorization = request.headers.get('authorization') || '';
  const accessToken = authorization.replace(/^Bearer\s+/i, '').trim();
  const body = await request.json().catch(() => ({}));
  const password = String(body?.password || '').trim();

  try {
    if (!accessToken) {
      return NextResponse.json({ ok: false, error: 'Link de recuperação inválido ou expirado.' }, { status: 401 });
    }
    if (password.length < 8) {
      return NextResponse.json({ ok: false, error: 'A nova senha precisa ter pelo menos 8 caracteres.' }, { status: 400 });
    }

    const supabase = getSupabaseServiceClient();
    const userResult = await supabase.auth.getUser(accessToken);
    if (userResult.error || !userResult.data.user?.email) {
      return NextResponse.json({ ok: false, error: 'Link de recuperação inválido ou expirado.' }, { status: 401 });
    }

    const authUser = userResult.data.user;
    const email = String(authUser.email || '').toLowerCase();
    const profileResult = await supabase
      .from('profiles')
      .select('id,email,login,name,active')
      .eq('email', email)
      .maybeSingle();
    if (profileResult.error) throw profileResult.error;
    const profile = profileResult.data as Record<string, unknown> | null;
    if (!profile || profile.active === false) {
      return NextResponse.json({ ok: false, error: 'Perfil não encontrado ou inativo.' }, { status: 404 });
    }

    const passwordPayload = await createPasswordHash(password);
    const profileUpdate = await supabase
      .from('profiles')
      .update({
        password_hash: passwordPayload.hash,
        password_salt: passwordPayload.salt,
        password_hash_algorithm: passwordPayload.algorithm,
        password_hash_iterations: passwordPayload.iterations,
        updated_at: new Date().toISOString(),
      })
      .eq('id', String(profile.id));
    if (profileUpdate.error) throw profileUpdate.error;

    const authUpdate = await supabase.auth.admin.updateUserById(authUser.id, { password });
    if (authUpdate.error) throw authUpdate.error;

    await writeAuditLog({
      request,
      actor: {
        id: String(profile.id || ''),
        email,
        name: String(profile.name || ''),
      },
      eventType: 'auth',
      eventArea: 'auth',
      eventAction: 'password_reset_complete',
      status: 'success',
      targetType: 'profile',
      targetId: String(profile.id || ''),
      targetLabel: email,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    await writeAuditLog({
      request,
      eventType: 'auth',
      eventArea: 'auth',
      eventAction: 'password_reset_complete',
      status: 'failure',
      errorMessage: getErrorText(error),
    });
    return NextResponse.json({ ok: false, error: 'Não foi possível redefinir a senha.' }, { status: 500 });
  }
}
