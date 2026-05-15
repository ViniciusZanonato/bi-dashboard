'use client';

import React from 'react';
import { TV } from '@/lib/tv-scale';
import { Panel } from './Panel';

type MetricTone = 'brand' | 'success' | 'info' | 'warning' | 'danger' | 'neutral';

const toneColor: Record<MetricTone, string> = {
  brand: 'var(--brand)',
  success: 'var(--pos)',
  info: 'var(--info)',
  warning: 'var(--warn)',
  danger: 'var(--neg)',
  neutral: 'var(--ink-1)',
};

interface MetricCardProps {
  label: string;
  value: string | number;
  helper?: React.ReactNode;
  children?: React.ReactNode;
  isTV?: boolean;
  tone?: MetricTone;
  accentColor?: string;
  align?: 'start' | 'center';
  unavailable?: boolean;
  unavailableLabel?: string;
  className?: string;
  style?: React.CSSProperties;
  labelScale?: number;
}

export function MetricCard({
  label,
  value,
  helper,
  children,
  isTV = false,
  tone = 'brand',
  accentColor,
  align = 'start',
  unavailable = false,
  unavailableLabel = 'sem dados',
  className,
  style,
  labelScale = 1,
}: MetricCardProps) {
  const color = accentColor ?? toneColor[tone];
  const displayValue = unavailable && value === '-' ? '0' : value;
  const isSimpleHelper = typeof helper === 'string' || typeof helper === 'number';
  const labelSize = TV.eyebrow(isTV) * labelScale;
  const compactValueSize = TV.dataValue(isTV) * (isTV ? 0.82 : 1);
  const compactHelperSize = TV.dataLabel(isTV) * (isTV ? 0.86 : 1);

  return (
    <Panel
      className={className}
      isTV={isTV}
      padding="none"
      layout="flex"
      style={{
        padding: TV.v(12, 18, isTV),
        flexDirection: 'column',
        justifyContent: 'space-between',
        borderColor: unavailable ? 'var(--line)' : `${color}66`,
        background: unavailable
          ? 'linear-gradient(180deg, var(--bg-1), var(--bg-2))'
          : `linear-gradient(180deg, ${color}12, var(--bg-2) 46%)`,
        boxShadow: unavailable ? 'none' : `inset 0 3px 0 ${color}`,
        ...style,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: align === 'center' ? 'center' : 'space-between',
          gap: Math.max(3, TV.xs(isTV)),
          textAlign: align === 'center' ? 'center' : 'left',
        }}
      >
        <div
          style={{
            fontSize: `${labelSize}rem`,
            textTransform: 'uppercase',
            letterSpacing: labelScale > 1 ? '0.04em' : '0.12em',
            color: 'var(--brand)',
            fontFamily: 'var(--font-mono)',
            fontWeight: 800,
            lineHeight: 1.05,
          }}
        >
          {label}
        </div>
        {unavailable && (
          <span
            style={{
              border: '1px solid var(--line)',
              borderRadius: 999,
              color: 'var(--ink-2)',
              fontFamily: 'var(--font-mono)',
              fontSize: `${TV.eyebrow(isTV) * 0.72}rem`,
              fontWeight: 800,
              letterSpacing: '0.08em',
              padding: `${TV.v(2, 4, isTV)}px ${TV.v(6, 10, isTV)}px`,
              textTransform: 'uppercase',
              whiteSpace: 'nowrap',
            }}
          >
            {unavailableLabel}
          </span>
        )}
      </div>

      {children && (
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: Math.max(2, Math.round(TV.xs(isTV) * 0.7)) }}>
          {children}
        </div>
      )}

      <div
        style={{
          fontSize: `${compactValueSize}rem`,
          fontWeight: 800,
          color: unavailable ? 'var(--ink-1)' : color,
          lineHeight: 0.95,
          fontVariantNumeric: 'tabular-nums',
          textAlign: align === 'center' ? 'center' : 'left',
        }}
      >
        {displayValue}
      </div>

      {helper && (
        <div
          style={{
            fontSize: `${compactHelperSize}rem`,
            color: 'var(--ink-2)',
            fontFamily: 'var(--font-mono)',
            whiteSpace: isSimpleHelper ? 'nowrap' : 'normal',
            overflow: isSimpleHelper ? 'hidden' : 'visible',
            textOverflow: isSimpleHelper ? 'ellipsis' : undefined,
            textAlign: align === 'center' ? 'center' : 'left',
          }}
        >
          {helper}
        </div>
      )}
    </Panel>
  );
}

export default MetricCard;
