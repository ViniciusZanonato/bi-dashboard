'use client'

import React from 'react'

export interface BadgeProps {
  /** Badge label/text */
  label: string
  /** Badge color variant: 'brand', 'pos', 'neg', 'warn', 'info', 'default' */
  variant?: 'brand' | 'pos' | 'neg' | 'warn' | 'info' | 'default'
  /** Size: 'sm', 'md', 'lg' */
  size?: 'sm' | 'md' | 'lg'
  /** Icon/emoji before label */
  icon?: string
  /** Close button handler - if provided, shows close button */
  onClose?: () => void
  /** Additional container styles */
  style?: React.CSSProperties
  /** Additional class names */
  className?: string
  /** Whether badge is interactive/clickable */
  interactive?: boolean
}

const variantColors: Record<string, { bg: string; fg: string }> = {
  brand: { bg: 'var(--brand-soft)', fg: 'var(--brand)' },
  pos: { bg: 'var(--pos-soft)', fg: 'var(--pos)' },
  neg: { bg: 'var(--neg-soft)', fg: 'var(--neg)' },
  warn: { bg: 'var(--warn-soft)', fg: 'var(--warn)' },
  info: { bg: 'var(--info-soft)', fg: 'var(--info)' },
  default: { bg: 'var(--bg-2)', fg: 'var(--ink-1)' },
}

const sizeStyles = {
  sm: { padding: '3px 8px', fontSize: '11px', gap: '4px' },
  md: { padding: '6px 12px', fontSize: '12px', gap: '6px' },
  lg: { padding: '8px 16px', fontSize: '13px', gap: '6px' },
}

/**
 * Standardized badge component following .amf-scope design system
 * 
 * Usage:
 * ```tsx
 * <Badge label="Em progresso" variant="info" />
 * <Badge label="Sucesso" variant="pos" icon="✓" />
 * <Badge label="Tech Stack" onClose={() => removeTag()} />
 * ```
 */
export const Badge: React.FC<BadgeProps> = ({
  label,
  variant = 'default',
  size = 'md',
  icon,
  onClose,
  style = {},
  className = '',
  interactive = false,
}) => {
  const colors = variantColors[variant]
  const sizeStyle = sizeStyles[size]

  const badgeStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: sizeStyle.gap as any,
    padding: sizeStyle.padding as any,
    backgroundColor: colors.bg,
    color: colors.fg,
    fontSize: sizeStyle.fontSize,
    fontWeight: 600,
    borderRadius: 'var(--radius-sm)',
    border: `1px solid ${colors.fg}80`,
    whiteSpace: 'nowrap',
    cursor: interactive ? 'pointer' : 'default',
    transition: 'all 0.2s ease',
    ...style,
  }

  return (
    <div
      style={badgeStyle}
      className={className}
      onMouseEnter={(e) => {
        if (interactive) {
          ;(e.currentTarget as HTMLDivElement).style.opacity = '0.8'
        }
      }}
      onMouseLeave={(e) => {
        if (interactive) {
          ;(e.currentTarget as HTMLDivElement).style.opacity = '1'
        }
      }}
    >
      {icon && <span>{icon}</span>}
      <span>{label}</span>
      {onClose && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            onClose()
          }}
          style={{
            background: 'none',
            border: 'none',
            color: 'inherit',
            cursor: 'pointer',
            padding: '0 2px',
            display: 'flex',
            alignItems: 'center',
            fontSize: 'inherit',
            fontWeight: 700,
            opacity: 0.7,
            transition: 'opacity 0.2s',
          }}
          onMouseEnter={(e) => {
            ;(e.currentTarget as HTMLButtonElement).style.opacity = '1'
          }}
          onMouseLeave={(e) => {
            ;(e.currentTarget as HTMLButtonElement).style.opacity = '0.7'
          }}
        >
          ✕
        </button>
      )}
    </div>
  )
}

export default Badge
