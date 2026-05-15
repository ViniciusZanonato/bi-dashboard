'use client'

import React from 'react'
import type { AlertRule } from '@/types/dashboard'

interface AlertsPanelProps {
  alerts: AlertRule[]
  title?: string
  emptyMessage?: string
  compact?: boolean
}

const SEVERITY_STYLES: Record<AlertRule['severity'], React.CSSProperties> = {
  critical: {
    background: 'oklch(0.65 0.18 25 / 0.07)',
    border: '1px solid oklch(0.65 0.18 25 / 0.3)',
  },
  warning: {
    background: 'oklch(0.72 0.13 80 / 0.07)',
    border: '1px solid oklch(0.72 0.13 80 / 0.3)',
  },
}

const SEVERITY_ICON: Record<AlertRule['severity'], string> = {
  critical: '●',
  warning: '▲',
}

const SEVERITY_ICON_COLOR: Record<AlertRule['severity'], string> = {
  critical: 'var(--neg)',
  warning: 'var(--warn)',
}

const SEVERITY_LABEL: Record<AlertRule['severity'], string> = {
  critical: 'CRÍTICO',
  warning: 'ATENÇÃO',
}

export const AlertsPanel: React.FC<AlertsPanelProps> = ({
  alerts,
  title = 'Alertas de KPI',
  emptyMessage = 'Nenhum alerta no momento.',
  compact = false,
}) => {
  const active = alerts.filter((a) => a.triggered)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? '0' : '6px' }}>
      {!compact && (
        <p style={{
          fontSize: '12px', fontWeight: 600, textTransform: 'uppercase',
          letterSpacing: '0.06em', color: 'var(--ink-2)', marginBottom: '8px',
        }}>
          {title}
        </p>
      )}

      {active.length === 0 ? (
        <div style={{
          display: 'flex', alignItems: 'center', gap: '8px',
          padding: compact ? '6px 10px' : '10px 14px', borderRadius: '6px',
          background: 'oklch(0.65 0.15 145 / 0.07)', border: '1px solid oklch(0.65 0.15 145 / 0.3)',
        }}>
          <span style={{ color: 'var(--pos)', fontSize: compact ? '12px' : '14px' }}>✓</span>
          <span style={{ color: 'var(--pos)', fontSize: compact ? '12px' : '13px' }}>{emptyMessage}</span>
        </div>
      ) : (
        active.map((alert) => (
          <div key={alert.id} style={{
            ...SEVERITY_STYLES[alert.severity],
            display: 'flex', alignItems: 'center', gap: compact ? '8px' : '10px',
            padding: compact ? '6px 10px' : '10px 14px', borderRadius: '6px',
          }}>
            <span style={{ color: SEVERITY_ICON_COLOR[alert.severity], fontSize: compact ? '10px' : '12px', flexShrink: 0 }}>
              {SEVERITY_ICON[alert.severity]}
            </span>
            <span style={{ flex: 1, color: 'var(--ink-1)', fontSize: compact ? '12px' : '13px', lineHeight: '1.4' }}>
              {alert.message}
            </span>
            <span style={{
              fontSize: '10px', fontWeight: 700, letterSpacing: '0.04em',
              color: SEVERITY_ICON_COLOR[alert.severity],
              background: SEVERITY_STYLES[alert.severity].background,
              border: SEVERITY_STYLES[alert.severity].border,
              borderRadius: '4px', padding: '2px 6px', flexShrink: 0, whiteSpace: 'nowrap',
            }}>
              {SEVERITY_LABEL[alert.severity]}
            </span>
          </div>
        ))
      )}
    </div>
  )
}
