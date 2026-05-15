'use client';

import { ReactElement, cloneElement, isValidElement } from 'react';
import { TV } from '@/lib/tv-scale';
import { MetricCard } from '@/components/ui/MetricCard';

interface KPICardProps {
  title: string;
  value: string | number;
  subtitle?: React.ReactNode;
  icon: React.ReactNode;
  color?: string;
  dim?: string;
  stagger?: number;
  isTV?: boolean;
}

export default function KPICard({ 
  title, 
  value, 
  subtitle, 
  icon, 
  color, 
  dim, 
  stagger = 1, 
  isTV = false 
}: KPICardProps) {
  const iconSize = isTV ? Math.round(24 * TV.getDynamicScale(isTV)) : 14;
  const iconNode = isValidElement(icon)
    ? cloneElement(icon as ReactElement<{ size?: number }>, { size: iconSize })
    : icon;

  return (
    <MetricCard
      label={title}
      value={value}
      helper={subtitle}
      isTV={isTV}
      accentColor={color}
      align="center"
      className="animate-fade-in"
      style={{
          animationDelay: `${stagger * 100}ms`,
          minHeight: isTV ? Math.round(118 * TV.getDynamicScale(isTV)) : undefined,
      }}
    >
      <div
        className="flex items-center justify-center rounded-2xl shadow-inner"
        style={{
          width: isTV ? `${Math.round(56 * TV.getDynamicScale(isTV))}px` : '44px',
          height: isTV ? `${Math.round(56 * TV.getDynamicScale(isTV))}px` : '44px',
          background: dim || 'var(--color-surface-variant)',
          color: color || 'var(--color-primary)',
        }}
      >
        {iconNode}
      </div>
    </MetricCard>
  );
}
