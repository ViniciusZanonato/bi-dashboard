'use client'

import React from 'react'

export interface FormInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Label shown above input */
  label?: string
  /** Help text shown below input */
  hint?: string
  /** Error message - shows red border and error color */
  error?: string
  /** Icon/emoji to show before input */
  prefixIcon?: string
  /** Icon/emoji to show after input */
  suffixIcon?: string
  /** Container class names */
  containerClassName?: string
  /** Whether to show required indicator */
  required?: boolean
}

/**
 * Standardized form input following .amf-scope design system
 * 
 * Usage:
 * ```tsx
 * <FormInput
 *   label="Email"
 *   type="email"
 *   placeholder="user@example.com"
 *   value={email}
 *   onChange={(e) => setEmail(e.target.value)}
 *   error={emailError}
 * />
 * ```
 */
export const FormInput = React.forwardRef<HTMLInputElement, FormInputProps>(
  (
    {
      label,
      hint,
      error,
      prefixIcon,
      suffixIcon,
      containerClassName = '',
      required = false,
      className = '',
      disabled = false,
      ...props
    },
    ref
  ) => {
    const hasError = !!error

    const inputStyle: React.CSSProperties = {
      width: '100%',
      padding: prefixIcon ? '10px 12px 10px 32px' : suffixIcon ? '10px 32px 10px 12px' : '10px 12px',
      backgroundColor: 'var(--bg-2)',
      color: 'var(--ink-0)',
      border: `1px solid ${hasError ? 'var(--neg)' : 'var(--line-2)'}`,
      borderRadius: 'var(--radius-sm)',
      fontSize: '13px',
      fontFamily: 'var(--font-sans)',
      transition: 'all 0.2s ease',
      opacity: disabled ? 0.6 : 1,
      cursor: disabled ? 'not-allowed' : 'text',
    }

    const labelStyle: React.CSSProperties = {
      display: 'block',
      fontSize: '12px',
      fontWeight: 600,
      marginBottom: '6px',
      color: hasError ? 'var(--neg)' : 'var(--ink-0)',
      textTransform: 'uppercase',
      letterSpacing: '0.04em',
    }

    const containerStyle: React.CSSProperties = {
      position: 'relative',
      marginBottom: hint || error ? '8px' : '0',
    }

    return (
      <div className={containerClassName}>
        {label && (
          <label style={labelStyle}>
            {label}
            {required && <span style={{ color: 'var(--neg)' }}>*</span>}
          </label>
        )}

        <div style={containerStyle}>
          {prefixIcon && (
            <span
              style={{
                position: 'absolute',
                left: '8px',
                top: '50%',
                transform: 'translateY(-50%)',
                fontSize: '14px',
                pointerEvents: 'none',
              }}
            >
              {prefixIcon}
            </span>
          )}

          <input
            ref={ref}
            style={inputStyle}
            disabled={disabled}
            className={className}
            {...props}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = 'var(--brand)'
              props.onFocus?.(e)
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = hasError ? 'var(--neg)' : 'var(--line-2)'
              props.onBlur?.(e)
            }}
          />

          {suffixIcon && (
            <span
              style={{
                position: 'absolute',
                right: '8px',
                top: '50%',
                transform: 'translateY(-50%)',
                fontSize: '14px',
                pointerEvents: 'none',
              }}
            >
              {suffixIcon}
            </span>
          )}
        </div>

        {error && (
          <p
            style={{
              fontSize: '11px',
              color: 'var(--neg)',
              marginTop: '4px',
              fontWeight: 500,
            }}
          >
            ⚠ {error}
          </p>
        )}

        {hint && !error && (
          <p
            style={{
              fontSize: '11px',
              color: 'var(--ink-3)',
              marginTop: '4px',
            }}
          >
            {hint}
          </p>
        )}
      </div>
    )
  }
)

FormInput.displayName = 'FormInput'

export default FormInput
