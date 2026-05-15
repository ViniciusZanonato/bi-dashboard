'use client'

import React from 'react'

export interface DashboardKPICardProps {
  /** Main label/title of the KPI */
  label: string
  /** Primary value displayed */
  value: string
  /** Suffix shown after value (e.g. "BRL", "%") */
  suffix?: string
  /** Trend percentage/text */
  trend?: string
  /** Trend direction - 'up' or 'down' */
  trendDir?: 'up' | 'down'
  /** Whether to show accent border (brand color on top) */
  accent?: boolean
  /** Additional container styles */
  style?: React.CSSProperties
  /** Additional class names */
  className?: string
  /** Click handler */
  onClick?: () => void
  /** Whether this is a loading state */
  loading?: boolean
}

/**
 * Standardized KPI card for dashboard following .amf-scope design system
 * 
 * Displays a key performance indicator with optional trend indicator
 * and accent border for important metrics.
 * 
 * Usage:
 * ```tsx
 * <DashboardKPICard
 *   label="Total de Vendas"
 *   value="242"
 *   suffix="leads"
 *   trend="+12.5%"
 *   trendDir="up"
 *   accent
 * />
 * ```
 */
export const DashboardKPICard: React.FC<DashboardKPICardProps> = ({
  label,
  value,
  suffix,
  trend,
  trendDir = 'up',
  accent = false,
  style = {},
  className = '',
  onClick,
  loading = false,
}) => {
  const cardStyle: React.CSSProperties = {
    borderRadius: 'var(--radius-lg)',
    padding: '16px',
    background: 'var(--bg-1)',
    border: '1px solid var(--line)',
    borderTop: accent ? '2px solid var(--brand)' : '1px solid var(--line)',
    transition: 'all 0.2s ease',
    cursor: onClick ? 'pointer' : 'default',
    ...style,
  }

  const handleMouseEnter = (e: React.MouseEvent<HTMLDivElement>) => {
    if (onClick) {
      ;(e.currentTarget as HTMLDivElement).style.background = 'var(--bg-2)'
      ;(e.currentTarget as HTMLDivElement).style.borderColor = 'var(--brand)'
    }
  }

  const handleMouseLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    if (onClick) {
      ;(e.currentTarget as HTMLDivElement).style.background = 'var(--bg-1)'
      ;(e.currentTarget as HTMLDivElement).style.borderColor = 'var(--line)'
    }
  }

  return (
    <div
      style={cardStyle}
      className={className}
      onClick={onClick}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Label */}
      <p
        style={{
          fontSize: '10px',
          textTransform: 'uppercase',
          letterSpacing: '0.12em',
          fontWeight: 600,
          marginBottom: '8px',
          color: 'var(--ink-3)',
        }}
      >
        {label}
      </p>

      {/* Value + Suffix */}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginBottom: trend ? '10px' : '0' }}>
        <span
          style={{
            fontSize: '32px',
            fontWeight: 700,
            fontVariantNumeric: 'tabular-nums',
            color: 'var(--ink-0)',
            lineHeight: 1,
          }}
        >
          {loading ? '—' : value}
        </span>
        {suffix && (
          <span
            style={{
              fontSize: '14px',
              fontWeight: 500,
              color: 'var(--ink-3)',
            }}
          >
            {suffix}
          </span>
        )}
      </div>

      {/* Trend Indicator */}
      {trend && (
        <p
          style={{
            fontSize: '11px',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            color: trendDir === 'up' ? 'var(--pos)' : 'var(--neg)',
            fontWeight: 500,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <span>{trendDir === 'up' ? '▲' : '▼'}</span>
          {trend}
        </p>
      )}
    </div>
  )
}

export default DashboardKPICard
