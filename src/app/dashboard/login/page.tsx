'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useAuth } from '@/contexts/AuthContext';
import { Eye, EyeOff, Loader2, Mail, Shield } from 'lucide-react';

export default function DashboardLoginPage() {
  const [pin, setPin] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [error, setError] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [resetError, setResetError] = useState('');
  const { login, user, isLoading } = useAuth();
  const router = useRouter();
  const pinInputRef = useRef<HTMLInputElement>(null);
  const getErrorText = (err: unknown) =>
    err instanceof Error && err.message.trim()
      ? err.message
      : 'Erro ao conectar. Tente novamente.';

  useEffect(() => {
    if (!isLoading && user) router.replace('/dashboard');
  }, [isLoading, user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const success = await login(identifier, pin);
      if (success) {
        router.replace('/dashboard');
      } else {
        setError('Credenciais inválidas. Verifique seu login/e-mail e senha.');
      }
    } catch (err) {
      setError(getErrorText(err));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    const email = identifier.trim().toLowerCase();
    setResetMessage('');
    setResetError('');

    if (!email || !email.includes('@')) {
      setResetError('Informe seu e-mail no campo de login para receber o link.');
      return;
    }

    setResetLoading(true);
    try {
      const response = await fetch('/api/auth/password-reset/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.ok === false) {
        throw new Error(String(payload.error || 'Não foi possível enviar o e-mail.'));
      }
      setResetMessage(String(payload.message || 'Se o e-mail estiver cadastrado, enviaremos um link para trocar a senha.'));
    } catch (err) {
      setResetError(getErrorText(err));
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div
      className="amf-scope"
      style={{
        width: '100vw',
        height: '100vh',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        background: 'var(--bg-0)',
        overflow: 'hidden',
      }}
    >
      {/* ── LEFT PANEL ── */}
      <div
        style={{
          background: 'linear-gradient(180deg, #131418 0%, #0b0d10 100%)',
          borderRight: '1px solid var(--line)',
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 80px',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'radial-gradient(circle at 20% 30%, oklch(0.52 0.14 25 / 0.15) 0%, transparent 45%), radial-gradient(circle at 80% 80%, oklch(0.52 0.14 25 / 0.07) 0%, transparent 50%)',
            pointerEvents: 'none',
          }}
        />

        <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 44,
              height: 44,
              background: 'var(--brand)',
              borderRadius: 8,
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
              overflow: 'hidden',
            }}
          >
            <Image src="/icon.png" alt="Logo" width={32} height={32} unoptimized style={{ objectFit: 'contain' }} />
          </div>
          <div>
            <div style={{ fontSize: 10, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.18em' }}>
              {process.env.NEXT_PUBLIC_ORG_NAME ?? 'BI Dashboard'}
            </div>
            <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink-0)' }}>{process.env.NEXT_PUBLIC_ORG_NAME ?? 'BI Dashboard'}</div>
          </div>
        </div>

        <div style={{ position: 'relative', zIndex: 2 }}>
          <h1
            style={{
              margin: 0,
              fontFamily: 'var(--font-display)',
              fontSize: 52,
              lineHeight: 1.1,
              fontWeight: 500,
              letterSpacing: '-0.02em',
              color: 'var(--ink-0)',
            }}
          >
            Comece o seu turno
            <br />
            com{' '}
            <em style={{ color: 'var(--brand)', fontStyle: 'italic', fontWeight: 400 }}>
              contexto.
            </em>
          </h1>
          <p style={{ marginTop: 20, color: 'var(--ink-2)', fontSize: 15, lineHeight: 1.6, maxWidth: 440 }}>
            Tudo que você precisa para o seu setor — Pipefy, GoTo, Meta Ads,
            Google Sheets — em uma única tela limpa.
          </p>
        </div>

        <div
          style={{
            position: 'relative',
            zIndex: 2,
            display: 'flex',
            alignItems: 'center',
            gap: 20,
            color: 'var(--ink-3)',
            fontSize: 10,
            textTransform: 'uppercase',
            letterSpacing: '0.16em',
            fontFamily: 'var(--font-mono)',
          }}
        >
          <span>v1.0.0</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 6, height: 6, background: 'var(--pos)', borderRadius: '50%', boxShadow: '0 0 6px var(--pos)' }} />
            Online
          </span>
          <span style={{ marginLeft: 'auto' }}>© 2026 {process.env.NEXT_PUBLIC_ORG_NAME ?? 'BI Dashboard'}</span>
        </div>
      </div>

      {/* ── RIGHT PANEL ── */}
      <div
        style={{
          background: 'var(--bg-0)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: '80px 100px',
        }}
      >
        <div style={{ maxWidth: 400, width: '100%' }}>
          <div
            style={{
              fontSize: 10,
              color: 'var(--ink-3)',
              textTransform: 'uppercase',
              letterSpacing: '0.18em',
              marginBottom: 8,
              fontFamily: 'var(--font-mono)',
            }}
          >
            Acesso institucional
          </div>
          <h2
            style={{ margin: '0 0 28px', fontSize: 32, fontWeight: 600, color: 'var(--ink-0)', letterSpacing: '-0.02em' }}
          >
            Entrar no sistema
          </h2>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 10, color: 'var(--ink-2)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.12em' }}>
                Login ou E‑mail
              </span>
              <div
                style={{
                  height: 44,
                  background: 'var(--bg-2)',
                  border: '1px solid var(--line-2)',
                  borderRadius: 8,
                  display: 'flex',
                  alignItems: 'center',
                  padding: '0 14px',
                  gap: 10,
                }}
              >
                <Mail size={14} style={{ color: 'var(--ink-3)', flexShrink: 0 }} />
                <input
                  id="login-identifier"
                  name="identifier"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="user@example.com"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    color: 'var(--ink-0)',
                    fontSize: 14,
                    flex: 1,
                    fontFamily: 'var(--font-sans)',
                  }}
                  onFocus={(e) => {
                    const w = e.currentTarget.parentElement!;
                    w.style.borderColor = 'var(--brand-line)';
                    w.style.boxShadow = '0 0 0 3px var(--brand-soft)';
                  }}
                  onBlur={(e) => {
                    const w = e.currentTarget.parentElement!;
                    w.style.borderColor = 'var(--line-2)';
                    w.style.boxShadow = 'none';
                  }}
                />
              </div>
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 10, color: 'var(--ink-2)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.12em' }}>
                Senha
              </span>
              <div
                style={{
                  height: 44,
                  background: 'var(--bg-2)',
                  border: '1px solid var(--line-2)',
                  borderRadius: 8,
                  display: 'flex',
                  alignItems: 'center',
                  padding: '0 14px',
                  gap: 10,
                }}
              >
                <Shield size={14} style={{ color: 'var(--ink-3)', flexShrink: 0 }} />
                <input
                  ref={pinInputRef}
                  id="login-password"
                  name="password"
                  type={showPin ? 'text' : 'password'}
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    color: 'var(--ink-0)',
                    fontSize: 14,
                    flex: 1,
                    fontFamily: 'var(--font-sans)',
                    letterSpacing: showPin ? 'normal' : '0.25em',
                  }}
                  onFocus={(e) => {
                    const w = e.currentTarget.parentElement!;
                    w.style.borderColor = 'var(--brand-line)';
                    w.style.boxShadow = '0 0 0 3px var(--brand-soft)';
                  }}
                  onBlur={(e) => {
                    const w = e.currentTarget.parentElement!;
                    w.style.borderColor = 'var(--line-2)';
                    w.style.boxShadow = 'none';
                  }}
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setShowPin((prev) => !prev);
                    requestAnimationFrame(() => {
                      const input = pinInputRef.current;
                      if (!input) return;
                      input.focus();
                      const end = input.value.length;
                      input.setSelectionRange(end, end);
                    });
                  }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-3)', display: 'flex', alignItems: 'center', padding: 0 }}
                >
                  {showPin ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
              <button
                type="button"
                onClick={handlePasswordReset}
                disabled={resetLoading}
                style={{
                  alignSelf: 'flex-start',
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  color: 'var(--ink-2)',
                  fontSize: 11,
                  cursor: resetLoading ? 'wait' : 'pointer',
                  textDecoration: 'underline',
                  textUnderlineOffset: 3,
                }}
              >
                {resetLoading ? 'Enviando link...' : 'Esqueceu a senha? Enviar link por e-mail'}
              </button>
            </label>

            {error && (
              <p style={{ margin: 0, fontSize: 12, color: 'var(--neg)', background: 'var(--neg-soft)', padding: '8px 12px', borderRadius: 6 }}>
                {error}
              </p>
            )}

            {resetError && (
              <p style={{ margin: 0, fontSize: 12, color: 'var(--neg)', background: 'var(--neg-soft)', padding: '8px 12px', borderRadius: 6 }}>
                {resetError}
              </p>
            )}

            {resetMessage && (
              <p style={{ margin: 0, fontSize: 12, color: 'var(--pos)', background: 'var(--pos-soft)', padding: '8px 12px', borderRadius: 6 }}>
                {resetMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || pin.length < 4}
              style={{
                height: 44,
                background: 'var(--brand)',
                border: '1px solid var(--brand)',
                borderRadius: 8,
                color: 'var(--brand-ink)',
                fontSize: 13,
                fontWeight: 600,
                fontFamily: 'var(--font-sans)',
                cursor: loading || pin.length < 4 ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                transition: 'filter 0.15s',
                opacity: loading || pin.length < 4 ? 0.7 : 1,
                marginTop: 4,
              }}
              onMouseEnter={(e) => { if (!loading) e.currentTarget.style.filter = 'brightness(1.1)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.filter = 'none'; }}
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : 'Entrar no sistema →'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
