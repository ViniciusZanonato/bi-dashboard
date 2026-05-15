import { NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/audit';
import { resolveProfileAccess } from '@/lib/access-control';
import { verifyPasswordHash } from '@/lib/auth/password';
import { APP_SESSION_COOKIE, APP_SESSION_MAX_AGE_SECONDS, createAppSessionToken } from '@/lib/auth/session';
import { getTrustedClientIp } from '@/lib/request-ip';
import { getSupabaseServiceClient } from '@/lib/supabase/server';

const makeSuccessResponse = (
  profile: Record<string, unknown> | null,
  extra: Record<string, unknown> = {}
) => {
  const res = NextResponse.json({ ok: true, ...extra, profile });
  if (profile?.id) {
    const isProduction = process.env.NODE_ENV === 'production';
    const access = resolveProfileAccess(profile);
    const token = createAppSessionToken({
      id: String(profile.id),
      email: String(profile.email || profile.login || ''),
      dashboards: access.dashboards,
      canManageUsers: access.canManageUsers,
    });
    res.cookies.set(APP_SESSION_COOKIE, token, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      maxAge: APP_SESSION_MAX_AGE_SECONDS,
      path: '/',
    });
  }
  return res;
};

const readEnv = (...keys: string[]) => {
  for (const key of keys) {
    const value = String(process.env[key] || '').trim();
    if (value) return value;
  }
  return '';
};

const getPayloadMessage = (payload: unknown) => {
  if (typeof payload === 'string' && payload.trim()) return payload.trim();
  if (payload && typeof payload === 'object') {
    const message = String(
      (payload as { error?: string; message?: string }).error ||
        (payload as { message?: string }).message ||
        ''
    ).trim();
    if (message) return message;
  }
  return 'Falha ao autenticar.';
};

const parseJson = async (response: Response) => {
  const text = await response.text().catch(() => '');
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
};

const isAuthGatewayError = (payload: unknown) => {
  const code = String((payload as { code?: string })?.code || '').toUpperCase();
  return code === 'UNAUTHORIZED_NO_AUTH_HEADER' || code === 'UNAUTHORIZED_INVALID_JWT_FORMAT';
};

const stripPrivateProfileFields = (profile: Record<string, unknown>) => {
  const safeProfile = { ...profile };
  delete safeProfile.password;
  delete safeProfile.password_hash;
  delete safeProfile.password_salt;
  delete safeProfile.password_hash_algorithm;
  delete safeProfile.password_hash_iterations;
  delete safeProfile.pin_hash;
  delete safeProfile.senha_hash;
  return safeProfile;
};

const touchProfileLastSeen = async (profile: Record<string, unknown> | null) => {
  if (!profile?.id) return profile;
  const now = new Date().toISOString();
  try {
    const supabase = getSupabaseServiceClient();
    await supabase.from('profiles').update({ last_seen_at: now }).eq('id', String(profile.id));
    return { ...profile, last_seen_at: now };
  } catch {
    return profile;
  }
};

const profilePasswordMatches = async (profile: Record<string, unknown>, password: string) => {
  const passwordHash = String(profile.password_hash || '');
  const passwordSalt = String(profile.password_salt || '');
  const passwordAlgorithm = String(profile.password_hash_algorithm || '');
  const passwordIterations = Number(profile.password_hash_iterations || 0);

  return verifyPasswordHash(password, {
    hash: passwordHash,
    salt: passwordSalt,
    algorithm: passwordAlgorithm,
    iterations: passwordIterations,
  });
};

const authenticateFromProfiles = async (identifier: string, password: string) => {
  const supabase = getSupabaseServiceClient();
  const selectFields = [
    'id',
    'email',
    'login',
    'name',
    'role',
    'function_key',
    'function_name',
    'dashboard_permissions',
    'can_manage_users',
    'active',
    'last_seen_at',
    'password_hash',
    'password_salt',
    'password_hash_algorithm',
    'password_hash_iterations',
  ].join(',');

  const normalizedIdentifier = identifier.trim().toLowerCase();
  const byEmail = await supabase
    .from('profiles')
    .select(selectFields)
    .eq('email', normalizedIdentifier)
    .maybeSingle();

  if (byEmail.error) throw byEmail.error;

  const result = byEmail.data
    ? byEmail
    : await supabase
        .from('profiles')
        .select(selectFields)
        .eq('login', normalizedIdentifier)
        .maybeSingle();

  if (result.error) throw result.error;
  const profile = result.data as Record<string, unknown> | null;
  if (!profile || profile.active === false) return null;

  const matches = await profilePasswordMatches(profile, password);
  return matches ? stripPrivateProfileFields(profile) : null;
};

// Fallback local apenas para desenvolvimento quando a migration de rate limit ainda não existe.
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutos
const RATE_WINDOW_SECONDS = RATE_WINDOW_MS / 1000;

function getRateLimitKey(request: Request): string {
  const ip = getTrustedClientIp(request);
  return `login:${ip}`;
}

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT) return false;
  entry.count++;
  return true;
}

async function checkDistributedRateLimit(key: string): Promise<'allowed' | 'limited' | 'unavailable'> {
  try {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .rpc('increment_rate_limit', { p_key: key, p_window_seconds: RATE_WINDOW_SECONDS })
      .maybeSingle();
    if (error) throw error;

    const attemptCount = Number((data as { attempt_count?: unknown } | null)?.attempt_count || 0);
    return attemptCount <= RATE_LIMIT ? 'allowed' : 'limited';
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[Auth] Rate limit distribuído indisponível; usando fallback local:', message);
      return checkRateLimit(key) ? 'allowed' : 'limited';
    }
    console.error('[Auth] Rate limit distribuído indisponível:', message);
    return 'unavailable';
  }
}

function maskIdentifier(identifier: string): string {
  const [name, domain] = identifier.split('@');
  if (!domain) return `${identifier.slice(0, 3)}***`;
  return `${name.slice(0, 3)}***@***`;
}

export async function POST(request: Request) {
  try {
    const isDev = process.env.NODE_ENV !== 'production';
    const payload = await request.json().catch(() => ({}));
    const identifier = String(payload?.identifier || '').trim();
    const password = String(payload?.password || '');
    if (!identifier || password.length === 0) {
      await writeAuditLog({
        request,
        eventType: 'auth',
        eventArea: 'auth',
        eventAction: 'login',
        status: 'failure',
        targetType: 'profile',
        targetLabel: identifier || null,
        errorMessage: 'Credenciais inválidas.',
      });
      return NextResponse.json({ ok: false, reason: 'invalid_credentials', message: 'Credenciais inválidas.' });
    }

    const rateLimitKey = getRateLimitKey(request);
    const rateLimit = await checkDistributedRateLimit(rateLimitKey);
    if (rateLimit === 'unavailable') {
      return NextResponse.json(
        { ok: false, reason: 'rate_limit_unavailable', message: 'Controle de tentativas indisponível. Tente novamente em instantes.' },
        { status: 503 }
      );
    }
    if (rateLimit === 'limited') {
      await writeAuditLog({
        request,
        eventType: 'auth',
        eventArea: 'auth',
        eventAction: 'login_rate_limited',
        status: 'warning',
        targetType: 'profile',
        targetLabel: identifier,
      });
      return NextResponse.json(
        { ok: false, reason: 'rate_limited', message: 'Muitas tentativas. Aguarde 15 minutos.' },
        { status: 429 }
      );
    }

    const supabaseUrl = readEnv('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL');
    const publishableKey = readEnv(
      'SUPABASE_PUBLISHABLE_KEY',
      'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
      'SUPABASE_ANON_KEY',
      'NEXT_PUBLIC_SUPABASE_ANON_KEY'
    );
    const legacyAnonJwt = readEnv('SUPABASE_LEGACY_ANON_KEY', 'SUPABASE_ANON_JWT', 'SUPABASE_FUNCTIONS_JWT');
    if (!supabaseUrl || !publishableKey) {
      return NextResponse.json(
        {
          ok: false,
          reason: 'misconfigured',
          message: 'Supabase não configurado. Defina SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY.',
        },
        { status: 500 }
      );
    }

    const endpoint = `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/auth-login`;
    const authTokenCandidates = [
      legacyAnonJwt, 
      publishableKey,
    ].filter(Boolean);
    
    let sawInvalidCredentials = false;
    let sawGatewayAuthError = false;

    if (isDev) console.log(`[Auth] Iniciando tentativa de login para: ${maskIdentifier(identifier)}`);
    if (isDev) console.log(`[Auth] Candidatos a token: ${authTokenCandidates.length}`);

    const attempts: Array<{ authToken: string | null; apikey: string }> = [
      ...Array.from(new Set(authTokenCandidates)).map((token) => ({ authToken: token, apikey: publishableKey })),
    ];

    for (let i = 0; i < attempts.length; i++) {
      const attempt = attempts[i];
      if (isDev) console.log(`[Auth] Tentativa ${i + 1}/${attempts.length} (Token: ${attempt.authToken ? (attempt.authToken.startsWith('sb_') ? 'Publishable' : 'JWT') : 'Nulo'})`);
      
      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: attempt.apikey,
          ...(attempt.authToken ? { Authorization: `Bearer ${attempt.authToken}` } : {}),
        },
        body: JSON.stringify({ identifier, password }),
      }).catch((err) => {
        console.error(`[Auth] Erro no fetch upstream (Tentativa ${i + 1}):`, err.message);
        return null;
      });

      if (!upstream) continue;

      const upstreamPayload = await parseJson(upstream);
      
      if (upstream.ok) {
        if (isDev) console.log(`[Auth] Sucesso via Edge Function (Tentativa ${i + 1})`);
        let profile = (upstreamPayload?.profile && typeof upstreamPayload.profile === 'object')
          ? upstreamPayload.profile as Record<string, unknown>
          : null;
        profile = await touchProfileLastSeen(profile);
        await writeAuditLog({
          request,
          actor: profile ? {
            id: String(profile.id || ''),
            email: String(profile.email || profile.login || identifier),
            name: String(profile.name || ''),
          } : null,
          eventType: 'auth',
          eventArea: 'auth',
          eventAction: 'login',
          status: 'success',
          targetType: 'profile',
          targetId: profile?.id ? String(profile.id) : null,
          targetLabel: String(profile?.email || profile?.login || identifier),
          metadata: { source: 'edge-function' },
        });
        return makeSuccessResponse(profile, isDev ? { source: 'edge-function' } : {});
      }

      const message = getPayloadMessage(upstreamPayload);
      if (upstream.status === 401) {
        const normalizedMessage = message.toLowerCase();
        if (normalizedMessage.includes('credenciais inválidas') || normalizedMessage.includes('credenciais invalidas')) {
          sawInvalidCredentials = true;
          continue;
        }
        if (isAuthGatewayError(upstreamPayload)) {
          sawGatewayAuthError = true;
          continue;
        }
      }
      
      if (isDev) console.warn(`[Auth] Upstream status ${upstream.status}: ${message}`);
    }

    let profilesFallbackChecked = false;
    try {
      let profile = await authenticateFromProfiles(identifier, password);
      profilesFallbackChecked = true;
      if (profile) {
        const touchedProfile = await touchProfileLastSeen(profile);
        profile = touchedProfile || profile;
        await writeAuditLog({
          request,
          actor: {
            id: String(profile.id || ''),
            email: String(profile.email || profile.login || identifier),
            name: String(profile.name || ''),
          },
          eventType: 'auth',
          eventArea: 'auth',
          eventAction: 'login',
          status: 'success',
          targetType: 'profile',
          targetId: profile.id ? String(profile.id) : null,
          targetLabel: String(profile.email || profile.login || identifier),
          metadata: { source: 'profiles-fallback' },
        });
        return makeSuccessResponse(profile, isDev ? { source: 'profiles-fallback' } : {});
      }
    } catch (fallbackError) {
      if (isDev) {
        console.error(
          '[Auth] Fallback profiles falhou:',
          fallbackError instanceof Error ? fallbackError.message : String(fallbackError)
        );
      }
    }

    if (profilesFallbackChecked) {
      await writeAuditLog({
        request,
        eventType: 'auth',
        eventArea: 'auth',
        eventAction: 'login',
        status: 'failure',
        targetType: 'profile',
        targetLabel: identifier,
        metadata: { source: 'profiles-fallback' },
        errorMessage: 'Credenciais inválidas.',
      });
      return NextResponse.json({ ok: false, reason: 'invalid_credentials', message: 'Credenciais inválidas.' });
    }

    if (sawInvalidCredentials) {
      await writeAuditLog({
        request,
        eventType: 'auth',
        eventArea: 'auth',
        eventAction: 'login',
        status: 'failure',
        targetType: 'profile',
        targetLabel: identifier,
        errorMessage: 'Credenciais inválidas.',
      });
      return NextResponse.json({ ok: false, reason: 'invalid_credentials', message: 'Credenciais inválidas.' });
    }

    await writeAuditLog({
      request,
      eventType: 'auth',
      eventArea: 'auth',
      eventAction: 'login',
      status: 'failure',
      targetType: 'profile',
      targetLabel: identifier,
      errorMessage: sawGatewayAuthError ? 'Gateway auth inválido.' : 'Não foi possível autenticar no Supabase.',
    });
    return NextResponse.json({
      ok: false,
      reason: 'gateway_auth',
      message:
        sawGatewayAuthError
          ? 'A Edge Function auth-login exige JWT válido. Configure SUPABASE_LEGACY_ANON_KEY (anon JWT legado) no servidor, ou publique a function com verify_jwt=false.'
          : 'Não foi possível autenticar no Supabase.',
    }, { status: 500 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao autenticar.';
    await writeAuditLog({
      request,
      eventType: 'auth',
      eventArea: 'auth',
      eventAction: 'login',
      status: 'failure',
      errorMessage: message,
    });
    return NextResponse.json({ ok: false, reason: 'unexpected_error', message }, { status: 500 });
  }
}
