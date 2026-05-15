'use client'

import React from 'react'

export interface FilterButtonProps {
  /** Label/text displayed in button */
  label: string
  /** Icon emoji or character (optional) */
  icon?: string
  /** Whether filter is currently active/open */
  isActive?: boolean
  /** Click handler */
  onClick?: () => void
  /** Badge count to display (e.g. "2/5") */
  badge?: string
  /** Additional CSS class names */
  className?: string
  /** Additional inline styles */
  style?: React.CSSProperties
  /** Disabled state */
  disabled?: boolean
}

/**
 * Standardized filter button following .amf-scope design system
 * 
 * Usage:
 * ```tsx
 * <FilterButton
 *   icon="📚"
 *   label="Cursos"
 *   badge={`${selected.size}/${total}`}
 *   isActive={showFilter}
 *   onClick={() => setShowFilter(!showFilter)}
 * />
 * ```
 */
export const FilterButton: React.FC<FilterButtonProps> = ({
  label,
  icon,
  isActive = false,
  onClick,
  badge,
  className = '',
  style = {},
  disabled = false,
}) => {
  const isActiveState = isActive && !disabled

  const baseStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 14px',
    backgroundColor: isActiveState ? 'var(--brand)' : 'var(--bg-2)',
    color: isActiveState ? 'var(--brand-ink)' : 'var(--ink-0)',
    border: `1px solid ${isActiveState ? 'var(--brand)' : 'var(--line-2)'}`,
    borderRadius: 'var(--radius-sm)',
    fontSize: '12px',
    fontWeight: 500,
    cursor: disabled ? 'not-allowed' : 'pointer',
    transition: 'all 0.2s ease',
    opacity: disabled ? 0.5 : 1,
    whiteSpace: 'nowrap',
    ...style,
  }

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault()
    if (!disabled && onClick) {
      onClick()
    }
  }

  return (
    <button
      type="button"
      style={baseStyle}
      onClick={handleClick}
      disabled={disabled}
      className={className}
      onMouseEnter={(e) => {
        if (!disabled && !isActiveState) {
          ;(e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--bg-3)'
        }
      }}
      onMouseLeave={(e) => {
        if (!disabled && !isActiveState) {
          ;(e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--bg-2)'
        }
      }}
    >
      {icon && <span>{icon}</span>}
      <span>{label}</span>
      {badge && (
        <span
          style={{
            fontSize: '10px',
            fontWeight: 600,
            opacity: 0.9,
          }}
        >
          ({badge})
        </span>
      )}
    </button>
  )
}

export default FilterButton
