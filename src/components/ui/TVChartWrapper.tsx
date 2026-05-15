'use client';

import React from 'react';
import { TV } from '@/lib/tv-scale';
import { useTV } from '@/contexts/TVContext';

interface TVChartWrapperProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  height?: 'default' | 'tall';
  className?: string;
}

/**
 * TV Chart Wrapper Component
 * 
 * Provides responsive scaling for chart containers
 * Wraps Recharts ResponsiveContainer and applies TV-scaled dimensions
 * 
 * Props:
 *   children: Chart component
 *   title: Optional chart title
 *   subtitle: Optional chart subtitle
 *   height: 'default' (450px/1100px) or 'tall' (600px/1400px)
 *   className: Additional CSS classes
 * 
 * Usage:
 *   const TVChartExample = () => {
 *     const { isTV } = useTV()
 *     return (
 *       <TVChartWrapper title="Sales Trend">
 *         <ResponsiveContainer width="100%" height={TV.chartHeight(isTV)}>
 *           <LineChart data={data}>
 *             Chart content here
 *           </LineChart>
 *         </ResponsiveContainer>
 *       </TVChartWrapper>
 *     )
 *   }
 */

export function TVChartWrapper({
  children,
  title,
  subtitle,
  height = 'default',
  className = '',
}: TVChartWrapperProps) {
  const { isTV } = useTV();

  const chartHeight = height === 'default'
    ? TV.chartHeight(isTV)
    : isTV ? Math.round(1120 * TV.getDynamicScale(isTV)) : 600;

  const padding = TV.chartPadding(isTV);
  const labelSize = TV.chartLabelSize(isTV);
  const md = isTV ? TV.sm(isTV) : TV.md(isTV);

  return (
    <div
      className={`dashboard-surface flex flex-col ${className}`}
      style={{ padding: `${padding}px`, minHeight: 0, overflow: 'hidden' }}
    >
      {/* Header */}
      {(title || subtitle) && (
        <div style={{ marginBottom: `${md}px` }}>
          {title && (
            <h3
              style={{
                fontSize: `${TV.subtitle(isTV)}rem`,
                fontWeight: 800,
                color: 'var(--brand)',
                marginBottom: '2px',
              }}
            >
              {title}
            </h3>
          )}
          {subtitle && (
            <p
              style={{
                fontSize: `${TV.eyebrow(isTV)}rem`,
                color: 'var(--ink-2)',
                fontFamily: 'var(--font-mono)',
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
              }}
            >
              {subtitle}
            </p>
          )}
        </div>
      )}

      {/* Chart Container */}
      <div
        style={{
          height: isTV ? '100%' : `${chartHeight}px`,
          minHeight: 0,
          flex: isTV ? 1 : undefined,
          width: '100%',
          fontSize: `${labelSize}rem`,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Helper function to get responsive chart font sizes
 * Use in Recharts components for consistent scaling
 */
export function getChartFontSize(isTV: boolean) {
  return {
    label: TV.chartLabelSize(isTV),
    tick: TV.chartTickSize(isTV),
    legend: TV.body(isTV),
  };
}

export default TVChartWrapper;
