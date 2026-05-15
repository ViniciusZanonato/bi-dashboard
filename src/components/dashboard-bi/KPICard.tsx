'use client';

import React from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

interface KPICardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  trend?: 'up' | 'down' | 'neutral';
  trendValue?: string;
  isAccent?: boolean;
  icon?: React.ReactNode;
  accent?: string;
}

const accentMap: Record<string, string> = {
  blue: 'var(--info)',
  emerald: 'var(--pos)',
  green: 'var(--pos)',
  yellow: 'var(--warn)',
  amber: 'var(--warn)',
  red: 'var(--neg)',
  danger: 'var(--neg)',
  brand: 'var(--brand)',
};

export const KPICard: React.FC<KPICardProps> = ({
  title,
  value,
  subtitle,
  trend,
  trendValue,
  isAccent = false,
  icon,
  accent,
}) => {
  const isPos = trend === 'up' || (trendValue && !trendValue.startsWith('-') && !trendValue.startsWith('−'));
  const isNeg = trend === 'down' || (trendValue && (trendValue.startsWith('-') || trendValue.startsWith('−')));
  const accentColor = accent ? accentMap[accent] ?? 'var(--brand)' : 'var(--brand)';
  const hasTrend = Boolean((trendValue || trend) && trend !== 'neutral');
  const trendColor = isPos ? 'var(--pos)' : isNeg ? 'var(--neg)' : 'var(--ink-3)';

  return (
    <div
      className="kpi-card"
      style={{
        borderTop: isAccent ? `2px solid ${accentColor}` : '1px solid var(--line)',
        minHeight: 108,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div
          style={{
            fontSize: 10,
            color: 'var(--ink-2)',
            textTransform: 'uppercase',
            letterSpacing: '0.12em',
            fontFamily: 'var(--font-mono)',
            fontWeight: 700,
            lineHeight: 1.35,
          }}
        >
          {title}
        </div>
        {icon && (
          <div
            style={{
              color: isAccent ? accentColor : 'var(--ink-3)',
              display: 'flex',
              alignItems: 'center',
              flexShrink: 0,
            }}
          >
            {icon}
          </div>
        )}
      </div>

      <div
        style={{
          fontSize: 32,
          fontWeight: 700,
          color: 'var(--ink-0)',
          letterSpacing: 0,
          fontVariantNumeric: 'tabular-nums',
          lineHeight: 1,
          marginTop: 'auto',
        }}
      >
        {value}
      </div>

      {hasTrend && (
        <div
          style={{
            fontSize: 11,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            color: trendColor,
            fontWeight: 700,
          }}
        >
          {isPos && <ArrowUpRight size={12} aria-hidden="true" />}
          {isNeg && <ArrowDownRight size={12} aria-hidden="true" />}
          {trendValue}
        </div>
      )}

      {subtitle && (
        <div
          style={{
            fontSize: 11,
            color: 'var(--ink-3)',
            lineHeight: 1.35,
            minHeight: 15,
            maxWidth: '100%',
          }}
        >
          {subtitle}
        </div>
      )}
    </div>
  );
};
