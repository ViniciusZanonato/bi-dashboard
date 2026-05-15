'use client';

import React from 'react';
import { MetricCard } from '@/components/ui/MetricCard';

interface MarketingKpiCardProps {
  label: string;
  value: string;
  sub: string;
  isTV: boolean;
  accentColor?: string;
  unavailable?: boolean;
}

export function MarketingKpiCard({
  label,
  value,
  sub,
  isTV,
  accentColor = 'var(--brand)',
  unavailable,
}: MarketingKpiCardProps) {
  return (
    <MetricCard
      label={label}
      value={value}
      helper={sub}
      isTV={isTV}
      accentColor={accentColor}
      unavailable={unavailable}
      align="center"
      labelScale={isTV ? 2 : 2.25}
      style={{ justifyContent: 'center', gap: isTV ? 10 : 6 }}
    />
  );
}
