'use client'

import React, { useEffect, useRef } from 'react'

export interface FilterSelectOption {
  id: string | number
  label: string
  count?: number
}

export interface FilterSelectProps {
  /** Label text shown in filter button */
  label: string
  /** Icon emoji (optional) */
  icon?: string
  /** List of available options */
  options: FilterSelectOption[]
  /** Currently selected option IDs */
  selectedIds: Set<any>
  /** Change handler - receives new Set of selected IDs */
  onChange: (selected: Set<any>) => void
  /** "Select All" handler (optional) */
  onSelectAll?: () => void
  /** "Clear selection" handler (optional) */
  onClearSelection?: () => void
  /** Whether filter is open */
  isOpen?: boolean
  /** Toggle open/close handler */
  onToggle?: () => void
  /** Whether to show as multi-select (checkboxes) or single-select (radio) */
  multi?: boolean
  /** Additional button styles */
  buttonStyle?: React.CSSProperties
  /** Additional panel styles */
  panelStyle?: React.CSSProperties
}

/**
 * Standardized filter select component with dropdown
 * Combines FilterButton + FilterPanel + checkboxes/radios
 * 
 * Usage:
 * ```tsx
 * <FilterSelect
 *   icon="📚"
 *   label="Cursos"
 *   options={cursos.map(c => ({ id: c.name, label: c.name, count: c.value }))}
 *   selectedIds={selectedCursos}
 *   onChange={setSelectedCursos}
 *   isOpen={showCursoFilter}
 *   onToggle={() => setShowCursoFilter(!showCursoFilter)}
 *   multi
 * />
 * ```
 */
export const FilterSelect: React.FC<FilterSelectProps> = ({
  label,
  icon,
  options,
  selectedIds,
  onChange,
  onSelectAll,
  onClearSelection,
  isOpen = false,
  onToggle,
  multi = true,
  buttonStyle = {},
  panelStyle = {},
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!isOpen || !onToggle) return

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (target && containerRef.current?.contains(target)) return
      onToggle()
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onToggle()
    }

    document.addEventListener('pointerdown', handlePointerDown, true)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onToggle])

  const handleToggleOption = (id: string | number) => {
    const newSet = new Set(selectedIds)
    if (newSet.has(id)) {
      newSet.delete(id)
    } else {
      if (!multi) {
        // Single select: clear all others
        newSet.clear()
      }
      newSet.add(id)
    }
    onChange(newSet)
  }

  const handleSelectAll = () => {
    if (onSelectAll) {
      onSelectAll()
    } else {
      const allIds = new Set(options.map(o => o.id))
      onChange(allIds)
    }
  }

  const handleClearSelection = () => {
    if (onClearSelection) {
      onClearSelection()
    } else {
      onChange(new Set())
    }
  }

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {/* Filter Button */}
      <button
        type="button"
        onClick={onToggle}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '8px 14px',
          backgroundColor: isOpen ? 'var(--brand)' : 'var(--bg-2)',
          color: isOpen ? 'var(--brand-ink)' : 'var(--ink-0)',
          border: `1px solid ${isOpen ? 'var(--brand)' : 'var(--line-2)'}`,
          borderRadius: 'var(--radius-sm)',
          fontSize: '12px',
          fontWeight: 500,
          cursor: 'pointer',
          transition: 'all 0.2s ease',
          whiteSpace: 'nowrap',
          ...buttonStyle,
        }}
        onMouseEnter={(e) => {
          if (!isOpen) {
            ;(e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--bg-3)'
          }
        }}
        onMouseLeave={(e) => {
          if (!isOpen) {
            ;(e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--bg-2)'
          }
        }}
      >
        {icon && <span>{icon}</span>}
        <span>{label}</span>
        <span style={{ fontSize: '10px', fontWeight: 600, opacity: 0.9 }}>
          ({selectedIds.size}/{options.length})
        </span>
      </button>

      {/* Filter Panel */}
      {isOpen && (
        <div
          style={{
            flex: 1,
            padding: '14px 16px',
            background: 'var(--bg-2)',
            border: '1px solid var(--line-2)',
            borderRadius: 'var(--radius-md)',
            ...panelStyle,
          }}
        >
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
            <span
              style={{
                fontSize: '12px',
                fontWeight: 700,
                color: 'var(--ink-0)',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              {label}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                onClick={handleSelectAll}
                style={{
                  fontSize: '11px',
                  color: 'var(--brand)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                  padding: 0,
                  fontWeight: 500,
                }}
              >
                Todos
              </button>
              <button
                type="button"
                onClick={handleClearSelection}
                style={{
                  fontSize: '11px',
                  color: 'var(--ink-3)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                  padding: 0,
                  fontWeight: 500,
                }}
              >
                Limpar
              </button>
            </div>
          </div>

          {/* Options Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '8px',
            }}
          >
            {options.map((option) => (
              <label
                key={option.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '12px',
                  color: 'var(--ink-1)',
                  cursor: 'pointer',
                  padding: '6px 8px',
                  borderRadius: 'var(--radius-xs)',
                  background: selectedIds.has(option.id) ? 'var(--bg-3)' : 'transparent',
                  transition: 'all 0.15s',
                }}
                onMouseEnter={(e) => {
                  if (!selectedIds.has(option.id)) {
                    ;(e.currentTarget as HTMLLabelElement).style.background = 'rgba(0,0,0,0.2)'
                  }
                }}
                onMouseLeave={(e) => {
                  if (!selectedIds.has(option.id)) {
                    ;(e.currentTarget as HTMLLabelElement).style.background = 'transparent'
                  }
                }}
              >
                <input
                  type={multi ? 'checkbox' : 'radio'}
                  checked={selectedIds.has(option.id)}
                  onChange={() => handleToggleOption(option.id)}
                  style={{
                    cursor: 'pointer',
                    accentColor: 'var(--brand)',
                  }}
                />
                <span style={{ flex: 1 }}>{option.label}</span>
                {option.count !== undefined && (
                  <span style={{ color: 'var(--ink-3)', fontSize: '10px', fontWeight: 600 }}>
                    {option.count}
                  </span>
                )}
              </label>
            ))}
          </div>

          {options.length === 0 && (
            <p style={{ fontSize: '12px', color: 'var(--ink-3)', textAlign: 'center', padding: '12px' }}>
              Nenhuma opção disponível
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export default FilterSelect
