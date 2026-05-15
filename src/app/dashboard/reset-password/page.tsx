'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Eye, EyeOff, Loader2, Shield } from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabase/client';

export default function DashboardResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [sessionToken, setSessionToken] = useState('');
  const [email, setEmail] = useState('');
  const [isReady, setIsReady] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError('Supabase não está configurado no browser.');
      setIsReady(true);
      return;
    }

    const loadSession = async () => {
      await new Promise((resolve) => setTimeout(resolve, 250));
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      const session = data.session;
      setSessionToken(session?.access_token || '');
      setEmail(session?.user?.email || '');
      setIsReady(true);
      if (!session?.access_token) setError('Link de recuperação inválido ou expirado. Solicite um novo link.');
      if (window.location.hash || window.location.search.includes('code=')) {
        window.history.replaceState({}, document.title, '/dashboard/reset-password');
      }
    };

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setSessionToken(session?.access_token || '');
      setEmail(session?.user?.email || '');
      if (session?.access_token) setError('');
    });

    void loadSession();
    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');

    if (password.length < 6) {
      setError('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setError('As senhas não conferem.');
      return;
    }
    if (!sessionToken) {
      setError('Link de recuperação inválido ou expirado. Solicite um novo link.');
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch('/api/auth/password-reset/complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ password }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.ok === false) {
        throw new Error(String(payload.error || 'Não foi possível redefinir a senha.'));
      }

      await getSupabaseClient()?.auth.signOut();
      setPassword('');
      setConfirmPassword('');
      setSessionToken('');
      setMessage('Senha atualizada. Você já pode entrar com a nova senha.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível redefinir a senha.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="amf-scope" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg-0)', padding: 24 }}>
      <div style={{ width: '100%', maxWidth: 420, border: '1px solid var(--line)', borderRadius: 16, padding: 28, background: 'var(--bg-1)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, display: 'grid', placeItems: 'center', background: 'var(--brand-soft)', border: '1px solid var(--brand-line)' }}>
            <Shield size={18} style={{ color: 'var(--brand)' }} />
          </div>
          <div>
            <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.16em', color: 'var(--ink-3)' }}>Acesso institucional</p>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: 'var(--ink-0)' }}>Trocar senha</h1>
          </div>
        </div>

        {email && <p style={{ margin: '0 0 16px', fontSize: 12, color: 'var(--ink-2)' }}>Conta: {email}</p>}

        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 10, color: 'var(--ink-2)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.12em' }}>Nova senha</span>
            <div style={{ height: 44, display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', borderRadius: 8, border: '1px solid var(--line-2)', background: 'var(--bg-2)' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="mínimo 6 caracteres"
                style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', color: 'var(--ink-0)', fontSize: 14 }}
              />
              <button type="button" onClick={() => setShowPassword((value) => !value)} style={{ display: 'flex', border: 'none', background: 'transparent', color: 'var(--ink-3)', cursor: 'pointer', padding: 0 }}>
                {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 10, color: 'var(--ink-2)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.12em' }}>Confirmar senha</span>
            <input
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              style={{ height: 44, borderRadius: 8, border: '1px solid var(--line-2)', background: 'var(--bg-2)', color: 'var(--ink-0)', outline: 'none', padding: '0 12px', fontSize: 14 }}
            />
          </label>

          {error && <p style={{ margin: 0, fontSize: 12, color: 'var(--neg)', background: 'var(--neg-soft)', padding: '8px 12px', borderRadius: 6 }}>{error}</p>}
          {message && (
            <p style={{ margin: 0, fontSize: 12, color: 'var(--pos)', background: 'var(--pos-soft)', padding: '8px 12px', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={14} /> {message}
            </p>
          )}

          <button
            type="submit"
            disabled={!isReady || isSaving || !sessionToken}
            style={{ height: 44, borderRadius: 8, border: '1px solid var(--brand)', background: 'var(--brand)', color: 'var(--brand-ink)', fontSize: 13, fontWeight: 700, cursor: !isReady || isSaving || !sessionToken ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: !isReady || isSaving || !sessionToken ? 0.65 : 1 }}
          >
            {isSaving ? <Loader2 size={16} className="animate-spin" /> : 'Salvar nova senha'}
          </button>

          <Link href="/dashboard/login" style={{ marginTop: 2, fontSize: 12, color: 'var(--ink-2)', textAlign: 'center', textDecoration: 'underline', textUnderlineOffset: 3 }}>
            Voltar para o login
          </Link>
        </form>
      </div>
    </div>
  );
}
