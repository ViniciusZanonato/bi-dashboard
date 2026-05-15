'use client'

import React from 'react'

export interface FilterPanelProps {
  /** Title shown at the top of the panel */
  title: string
  /** Icon emoji (optional) */
  icon?: string
  /** Whether panel is visible */
  isOpen?: boolean
  /** Close handler */
  onClose?: () => void
  /** "Select all" button handler (optional) */
  onSelectAll?: () => void
  /** "Clear selection" button handler (optional) */
  onClearSelection?: () => void
  /** Panel content */
  children: React.ReactNode
  /** Additional container styles */
  style?: React.CSSProperties
  /** Additional class names */
  className?: string
}

/**
 * Standardized filter panel following .amf-scope design system
 * 
 * Wraps filter UI (checkboxes, radio buttons, etc) with consistent styling.
 */
export const FilterPanel: React.FC<FilterPanelProps> = ({
  title,
  icon,
  isOpen = true,
  onClose,
  onSelectAll,
  onClearSelection,
  children,
  style = {},
  className = '',
}) => {
  if (!isOpen) return null

  return (
    <div
      style={{
        flex: 1,
        padding: '14px 16px',
        background: 'var(--bg-2)',
        border: '1px solid var(--line-2)',
        borderRadius: 'var(--radius-md)',
        ...style,
      }}
      className={className}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', gap: '8px' }}>
        <span
          style={{
            fontSize: '12px',
            fontWeight: 700,
            color: 'var(--ink-0)',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          {icon && <span>{icon}</span>}
          {title}
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {onSelectAll && (
            <button
              type="button"
              onClick={onSelectAll}
              style={{
                fontSize: '11px',
                color: 'var(--brand)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                textDecoration: 'underline',
                padding: 0,
                fontWeight: 500,
                transition: 'opacity 0.2s',
              }}
              onMouseEnter={(e) => {
                ;(e.currentTarget as HTMLButtonElement).style.opacity = '0.8'
              }}
              onMouseLeave={(e) => {
                ;(e.currentTarget as HTMLButtonElement).style.opacity = '1'
              }}
            >
              Todos
            </button>
          )}

          {onClearSelection && (
            <button
              type="button"
              onClick={onClearSelection}
              style={{
                fontSize: '11px',
                color: 'var(--ink-3)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                textDecoration: 'underline',
                padding: 0,
                fontWeight: 500,
                transition: 'opacity 0.2s',
              }}
              onMouseEnter={(e) => {
                ;(e.currentTarget as HTMLButtonElement).style.opacity = '0.8'
              }}
              onMouseLeave={(e) => {
                ;(e.currentTarget as HTMLButtonElement).style.opacity = '1'
              }}
            >
              Limpar
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              style={{
                fontSize: '12px',
                color: 'var(--ink-2)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                padding: '2px 4px',
                fontWeight: 600,
                transition: 'color 0.2s',
              }}
              onMouseEnter={(e) => {
                ;(e.currentTarget as HTMLButtonElement).style.color = 'var(--ink-0)'
              }}
              onMouseLeave={(e) => {
                ;(e.currentTarget as HTMLButtonElement).style.color = 'var(--ink-2)'
              }}
              title="Fechar"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div>{children}</div>
    </div>
  )
}

export default FilterPanel
