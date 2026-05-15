'use client';

import { ReactElement, ReactNode, cloneElement, isValidElement } from 'react';
import { TV } from '@/lib/tv-scale';
import { useTV } from '@/contexts/TVContext';
import { DataLabel, DataValue, Subtitle } from './Typography';

interface KPICardProps {
  title: string;
  value: string | number;
  subtitle?: ReactNode;
  icon: ReactNode;
  color: string;
  dim: string;
  stagger?: number;
}

/**
 * KPI Card Component
 * 
 * Standardized KPI display card with responsive TV scaling
 * Used in KPI rows to display metrics (leads, conversions, etc.)
 * 
 * Props:
 *   title: String label (e.g., "Total Leads")
 *   value: Main metric value (e.g., "245")
 *   subtitle: Optional secondary text or element
 *   icon: React icon component (receives size prop)
 *   color: Brand/accent color (hex)
 *   dim: Dimmed background color for icon container
 *   stagger: Animation delay (1-6)
 * 
 * Usage:
 *   <KPICard
 *     title="Leads"
 *     value={245}
 *     subtitle="Total leads today"
 *     icon={<Target />}
 *     color="#0066cc"
 *     dim="rgba(0, 102, 204, 0.1)"
 *   />
 */

export default function KPICard({
  title,
  value,
  subtitle,
  icon,
  color,
  dim,
  stagger = 1,
}: KPICardProps) {
  const { isTV } = useTV();

  // Clone icon with appropriate size
  const iconNode = isValidElement(icon)
    ? cloneElement(icon as ReactElement<{ size?: number }>, {
        size: isTV ? 32 : 14,
      })
    : icon;

  const cardPadding = isTV ? TV.md(isTV) : TV.lg(isTV);
  const sm = TV.sm(isTV);
  const iconSize = isTV ? 46 : 40;

  return (
    <div
      className={`relative flex flex-col items-center justify-center text-center gap-3 dashboard-surface animate-fade-in-up stagger-${stagger} overflow-hidden`}
      style={{
        padding: `${cardPadding}px`,
        borderTop: `2px solid ${isTV ? color : 'var(--color-border)'}`,
        minHeight: isTV ? '128px' : '160px',
      }}
    >
      {/* Icon Container */}
      <div
        className="flex items-center justify-center rounded-lg transition-all duration-300"
        style={{
          width: `${iconSize}px`,
          height: `${iconSize}px`,
          background: dim,
          color,
        }}
      >
        {iconNode}
      </div>

      {/* Content */}
      <div
        className="flex flex-col items-center z-10 w-full"
        style={{ gap: `${sm}px` }}
      >
        {/* Title */}
        <DataLabel>{title}</DataLabel>

        {/* Value */}
        <DataValue>{value}</DataValue>

        {/* Subtitle */}
        {subtitle && (
          <Subtitle style={{ marginTop: '4px' }}>
            {subtitle}
          </Subtitle>
        )}
      </div>
    </div>
  );
}
