'use client';

import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/contexts/ThemeContext';

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      gap: 12,
      padding: 24,
      borderRadius: 16,
      border: '1px solid var(--line)',
      background: 'var(--bg-1)'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <Sun style={{ width: 16, height: 16, color: 'var(--brand)' }} />
        <h4 style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-0)' }}>Aparência</h4>
      </div>

      {/* Theme Selector */}
      <div style={{ display: 'flex', gap: 12 }}>
        {/* Dark Mode */}
        <button
          onClick={() => setTheme('dark')}
          style={{
            flex: 1,
            padding: '16px 12px',
            borderRadius: 12,
            border: `2px solid ${theme === 'dark' ? 'var(--brand)' : 'var(--line)'}`,
            background: theme === 'dark' ? 'var(--brand-soft)' : 'var(--bg-2)',
            cursor: 'pointer',
            transition: 'all 0.2s',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
          }}
          onMouseEnter={(e) => {
            if (theme !== 'dark') {
              e.currentTarget.style.background = 'var(--bg-3)';
            }
          }}
          onMouseLeave={(e) => {
            if (theme !== 'dark') {
              e.currentTarget.style.background = 'var(--bg-2)';
            }
          }}
        >
          <Moon
            style={{
              width: 20,
              height: 20,
              color: theme === 'dark' ? 'var(--brand)' : 'var(--ink-2)',
              transition: 'color 0.2s',
            }}
          />
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: theme === 'dark' ? 'var(--ink-0)' : 'var(--ink-1)',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
            }}
          >
            Escuro
          </span>
          {theme === 'dark' && (
            <span
              style={{
                fontSize: 10,
                color: 'var(--brand)',
                fontWeight: 700,
                marginTop: 2,
              }}
            >
              ✓ Ativo
            </span>
          )}
        </button>

        {/* Light Mode */}
        <button
          onClick={() => setTheme('light')}
          style={{
            flex: 1,
            padding: '16px 12px',
            borderRadius: 12,
            border: `2px solid ${theme === 'light' ? 'var(--brand)' : 'var(--line)'}`,
            background: theme === 'light' ? 'var(--brand-soft)' : 'var(--bg-2)',
            cursor: 'pointer',
            transition: 'all 0.2s',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
          }}
          onMouseEnter={(e) => {
            if (theme !== 'light') {
              e.currentTarget.style.background = 'var(--bg-3)';
            }
          }}
          onMouseLeave={(e) => {
            if (theme !== 'light') {
              e.currentTarget.style.background = 'var(--bg-2)';
            }
          }}
        >
          <Sun
            style={{
              width: 20,
              height: 20,
              color: theme === 'light' ? 'var(--brand)' : 'var(--ink-2)',
              transition: 'color 0.2s',
            }}
          />
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: theme === 'light' ? 'var(--ink-0)' : 'var(--ink-1)',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
            }}
          >
            Claro
          </span>
          {theme === 'light' && (
            <span
              style={{
                fontSize: 10,
                color: 'var(--brand)',
                fontWeight: 700,
                marginTop: 2,
              }}
            >
              ✓ Ativo
            </span>
          )}
        </button>
      </div>

      {/* Description */}
      <p style={{
        fontSize: 12,
        color: 'var(--ink-2)',
        marginTop: 8,
        lineHeight: 1.5,
      }}>
        Escolha seu modo preferido de visualização. O tema é salvo automaticamente e se sincroniza em todos os dispositivos.
      </p>
    </div>
  );
}
