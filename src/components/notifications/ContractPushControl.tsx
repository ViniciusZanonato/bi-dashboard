'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Bell, BellOff, Loader2, Send } from 'lucide-react';

type PushState = 'checking' | 'unsupported' | 'denied' | 'disabled' | 'enabled' | 'saving' | 'error';
type TestState = 'idle' | 'sending' | 'sent' | 'error';

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let index = 0; index < rawData.length; index += 1) {
    outputArray[index] = rawData.charCodeAt(index);
  }

  return outputArray;
}

async function getRegistration() {
  if (!('serviceWorker' in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (existing) return existing;
  return navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

export function ContractPushControl() {
  const [state, setState] = useState<PushState>('checking');
  const [message, setMessage] = useState('');
  const [testState, setTestState] = useState<TestState>('idle');
  const [testMessage, setTestMessage] = useState('');

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';

  const refreshState = useCallback(async () => {
    if (!publicKey || typeof window === 'undefined' || !('Notification' in window) || !('PushManager' in window)) {
      setState('unsupported');
      setMessage('Indisponível');
      return;
    }

    if (Notification.permission === 'denied') {
      setState('denied');
      setMessage('Bloqueado');
      return;
    }

    const registration = await getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    setState(subscription ? 'enabled' : 'disabled');
    setMessage(subscription ? 'Notificações ativas' : 'Ativar notificações');
  }, [publicKey]);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  const enable = async () => {
    setState('saving');
    setMessage('Ativando...');

    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'disabled');
        setMessage(permission === 'denied' ? 'Bloqueado' : 'Permissão pendente');
        return;
      }

      const registration = await getRegistration();
      if (!registration) throw new Error('Service worker indisponível.');

      const current = await registration.pushManager.getSubscription();
      const subscription = current || await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });

      const response = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subscription),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || `HTTP ${response.status}`);
      }

      setState('enabled');
      setMessage('Notificações ativas');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Falha ao ativar');
    }
  };

  const disable = async () => {
    setState('saving');
    setMessage('Desativando...');

    try {
      const registration = await getRegistration();
      const subscription = await registration?.pushManager.getSubscription();

      if (subscription) {
        await fetch('/api/push/unsubscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }

      setState('disabled');
      setMessage('Ativar notificações');
      setTestState('idle');
      setTestMessage('');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Falha ao desativar');
    }
  };

  const sendTest = async () => {
    setTestState('sending');
    setTestMessage('Enviando teste...');

    try {
      const response = await fetch('/api/notifications/contracts/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(payload.error || `HTTP ${response.status}`);
      }

      if (Number(payload.sent || 0) <= 0) {
        throw new Error('Nenhuma inscrição ativa encontrada.');
      }

      setTestState('sent');
      setTestMessage('Teste enviado');
      setTimeout(() => {
        setTestState('idle');
        setTestMessage('');
      }, 3500);
    } catch (error) {
      setTestState('error');
      setTestMessage(error instanceof Error ? error.message : 'Falha no teste');
    }
  };

  const isBusy = state === 'checking' || state === 'saving';
  const isEnabled = state === 'enabled';
  const isUnavailable = state === 'unsupported' || state === 'denied';
  const label = state === 'checking' ? 'Verificando...' : message;
  const isTesting = testState === 'sending';

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
      <button
        type="button"
        onClick={() => {
          if (isBusy || isUnavailable) return;
          setTestState('idle');
          setTestMessage('');
          void (isEnabled ? disable() : enable());
        }}
        disabled={isBusy || isUnavailable}
        title={label}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '8px 10px',
          borderRadius: 12,
          fontSize: 11,
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
          background: isEnabled ? 'var(--brand-soft)' : 'var(--bg-3)',
          color: isEnabled ? 'var(--brand-ink)' : state === 'error' ? 'var(--neg)' : 'var(--ink-2)',
          border: `1px solid ${isEnabled ? 'var(--brand-line)' : 'var(--line)'}`,
          cursor: isBusy || isUnavailable ? 'not-allowed' : 'pointer',
          opacity: isUnavailable ? 0.55 : 1,
          maxWidth: 180,
        }}
      >
        {isBusy ? (
          <Loader2 style={{ width: 14, height: 14, animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />
        ) : isEnabled ? (
          <Bell style={{ width: 14, height: 14, flexShrink: 0 }} />
        ) : (
          <BellOff style={{ width: 14, height: 14, flexShrink: 0 }} />
        )}
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      </button>

      {isEnabled && (
        <button
          type="button"
          onClick={() => {
            if (isTesting) return;
            void sendTest();
          }}
          disabled={isTesting}
          title={testMessage || 'Enviar notificação de teste'}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 10px',
            borderRadius: 12,
            fontSize: 11,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            background: 'var(--bg-3)',
            color: testState === 'error' ? 'var(--neg)' : testState === 'sent' ? 'var(--pos)' : 'var(--ink-2)',
            border: '1px solid var(--line)',
            cursor: isTesting ? 'wait' : 'pointer',
            maxWidth: 150,
          }}
        >
          {isTesting ? (
            <Loader2 style={{ width: 14, height: 14, animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />
          ) : (
            <Send style={{ width: 14, height: 14, flexShrink: 0 }} />
          )}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {testMessage || 'Testar'}
          </span>
        </button>
      )}
    </div>
  );
}