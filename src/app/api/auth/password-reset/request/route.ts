import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/audit';
import { getTrustedClientIp } from '@/lib/request-ip';
import { getSupabaseServiceClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const PASSWORD_RESET_PATH = '/dashboard/reset-password';

const resetAttempts = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_WINDOW_SECONDS = RATE_WINDOW_MS / 1000;

const readEnv = (...keys: string[]) => {
  for (const key of keys) {
    const value = String(process.env[key] || '').trim();
    if (value) return value;
  }
  return '';
};

const jsonOk = () =>
  NextResponse.json({
    ok: true,
    message: 'Se o e-mail estiver cadastrado, enviaremos um link para trocar a senha.',
  });

const normalizeAppBaseUrl = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return '';

  const hasProtocol = /^[a-z][a-z\d+\-.]*:\/\//i.test(trimmed);
  const assumeHttp = /^(localhost|127(?:\.\d{1,3}){3})(:\d+)?(\/|$)/i.test(trimmed);
  const normalized = hasProtocol ? trimmed : `${assumeHttp ? 'http' : 'https'}://${trimmed}`;
  return new URL(normalized).origin;
};

const readCanonicalAppBaseUrl = (request: Request, env: NodeJS.ProcessEnv = process.env) => {
  const configured = [
    env.APP_BASE_URL,
    env.NEXT_PUBLIC_APP_BASE_URL,
    env.SITE_URL,
    env.NEXT_PUBLIC_SITE_URL,
    env.VERCEL_PROJECT_PRODUCTION_URL,
    env.VERCEL_URL,
  ]
    .map((value) => String(value || '').trim())
    .find(Boolean);

  if (configured) return normalizeAppBaseUrl(configured);
  if (env.NODE_ENV !== 'production') return new URL(request.url).origin;

  throw new Error('Base canonica do app nao configurada. Defina APP_BASE_URL.');
};

export const buildPasswordResetRedirectTo = (
  request: Request,
  env: NodeJS.ProcessEnv = process.env
) => new URL(PASSWORD_RESET_PATH, readCanonicalAppBaseUrl(request, env)).toString();

const getErrorText = (error: unknown) => {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === 'object' && 'message' in error) return String((error as { message?: unknown }).message || '');
  return 'Falha ao solicitar redefinição de senha.';
};

const getRateLimitKey = (request: Request) => {
  const ip = getTrustedClientIp(request);
  return `password-reset:${ip}`;
};

const checkRateLimitLocal = (key: string) => {
  const now = Date.now();
  const entry = resetAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    resetAttempts.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT) return false;
  entry.count++;
  return true;
};

const checkRateLimit = async (key: string): Promise<boolean> => {
  try {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .rpc('increment_rate_limit', { p_key: key, p_window_seconds: RATE_WINDOW_SECONDS })
      .maybeSingle();
    if (error) throw error;
    const count = Number((data as { attempt_count?: unknown } | null)?.attempt_count || 0);
    return count <= RATE_LIMIT;
  } catch {
    return checkRateLimitLocal(key);
  }
};

const getPublicSupabaseClient = () => {
  const url = readEnv('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL');
  const key = readEnv(
    'SUPABASE_PUBLISHABLE_KEY',
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    'SUPABASE_ANON_KEY',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY'
  );
  if (!url || !key) throw new Error('Supabase público não configurado.');
  return createClient(url, key, {
    auth: {
      flowType: 'implicit',
      persistSession: false,
      autoRefreshToken: false,
    },
  });
};

const ensureAuthUser = async (
  supabase: ReturnType<typeof getSupabaseServiceClient>,
  email: string,
  profile: { id: string; name: string }
) => {
  const normalizedEmail = email.toLowerCase();
  const password = `amf-${crypto.randomUUID()}`;
  const created = await supabase.auth.admin.createUser({
    email: normalizedEmail,
    password,
    email_confirm: true,
    user_metadata: {
      profile_id: profile.id,
      name: profile.name,
      source: 'bi_site_password_reset',
    },
  });

  if (created.error) {
    const message = getErrorText(created.error).toLowerCase();
    if (!message.includes('already') && !message.includes('registered') && !message.includes('exists')) {
      throw created.error;
    }
  }

  return created.data.user;
};

export interface PasswordResetRequestRouteDeps {
  checkRateLimit: (key: string) => Promise<boolean>;
  getSupabase: typeof getSupabaseServiceClient;
  getPublicSupabase: typeof getPublicSupabaseClient;
  writeAuditLog: typeof writeAuditLog;
  buildRedirectTo: (request: Request) => string;
}

const defaultDeps: PasswordResetRequestRouteDeps = {
  checkRateLimit,
  getSupabase: getSupabaseServiceClient,
  getPublicSupabase: getPublicSupabaseClient,
  writeAuditLog,
  buildRedirectTo: (request) => buildPasswordResetRedirectTo(request),
};

export async function handlePasswordResetRequest(
  request: Request,
  deps: PasswordResetRequestRouteDeps = defaultDeps
) {
  const payload = await request.json().catch(() => ({}));
  const identifier = String(payload?.email || payload?.identifier || '').trim().toLowerCase();

  try {
    if (!(await deps.checkRateLimit(getRateLimitKey(request)))) {
      return NextResponse.json(
        { ok: false, error: 'Muitas solicitações. Aguarde alguns minutos e tente novamente.' },
        { status: 429 }
      );
    }

    if (!identifier || !identifier.includes('@')) return jsonOk();

    const supabase = deps.getSupabase();
    const profileByEmail = await supabase
      .from('profiles')
      .select('id,email,login,name,active')
      .eq('email', identifier)
      .maybeSingle();
    if (profileByEmail.error) throw profileByEmail.error;

    const profileResult = profileByEmail.data
      ? profileByEmail
      : await supabase
          .from('profiles')
          .select('id,email,login,name,active')
          .eq('login', identifier)
          .maybeSingle();
    if (profileResult.error) throw profileResult.error;

    const profile = profileResult.data as Record<string, unknown> | null;
    if (!profile || profile.active === false) {
      await writeAuditLog({
        request,
        eventType: 'auth',
        eventArea: 'auth',
        eventAction: 'password_reset_request',
        status: 'warning',
        targetType: 'profile',
        targetLabel: identifier,
        errorMessage: 'Perfil não encontrado ou inativo.',
      });
      return jsonOk();
    }

    const email = String(profile.email || profile.login || identifier).trim().toLowerCase();
    await ensureAuthUser(supabase, email, {
      id: String(profile.id || ''),
      name: String(profile.name || email),
    });

    const redirectTo = deps.buildRedirectTo(request);
    const publicSupabase = deps.getPublicSupabase();
    const reset = await publicSupabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (reset.error) throw reset.error;

    await deps.writeAuditLog({
      request,
      eventType: 'auth',
      eventArea: 'auth',
      eventAction: 'password_reset_request',
      status: 'success',
      targetType: 'profile',
      targetId: String(profile.id || ''),
      targetLabel: email,
      metadata: { redirectPath: PASSWORD_RESET_PATH },
    });

    return jsonOk();
  } catch (error) {
    await deps.writeAuditLog({
      request,
      eventType: 'auth',
      eventArea: 'auth',
      eventAction: 'password_reset_request',
      status: 'failure',
      targetType: 'profile',
      targetLabel: identifier,
      errorMessage: getErrorText(error),
    });
    return NextResponse.json({ ok: false, error: 'Não foi possível enviar o e-mail de recuperação.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return handlePasswordResetRequest(request);
}
