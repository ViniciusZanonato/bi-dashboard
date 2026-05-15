'use client';

import React, { useMemo } from 'react';
import dynamic from 'next/dynamic';
import { TV } from '@/lib/tv-scale';
import { MarketingCityMetric } from '@/lib/marketing/metrics';
import { Panel, PanelHeading } from '@/components/ui/Panel';

const LeafletMapInner = dynamic(
  () => import('@/components/dashboard/LeafletMapInner'),
  {
    ssr: false,
    loading: () => (
      <div
        className="h-full w-full"
        style={{ border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', background: '#ffffff', minHeight: 220 }}
      />
    ),
  }
);

interface MarketingHeatmapProps {
  cities: MarketingCityMetric[];
  isTV: boolean;
}

export function MarketingHeatmap({ cities, isTV }: MarketingHeatmapProps) {
  const mapCities = useMemo(
    () => cities.map((city) => ({
      city: city.city,
      count: city.leads,
      conversions: city.sales,
    })),
    [cities]
  );

  return (
    <Panel
      isTV={isTV}
      padding="sm"
      layout="grid"
      style={{
        height: '100%',
        gridTemplateRows: 'auto minmax(0, 1fr) auto',
        gap: Math.max(3, TV.xs(isTV)),
      }}
    >
      <PanelHeading eyebrow="Leads por cidade" title="Mapa de calor" isTV={isTV} />

      <div style={{ minHeight: 0, minWidth: 0 }}>
        <LeafletMapInner
          cities={mapCities}
          isTV={isTV}
          hideLegend
          forceLight
          fillContainer
          permanentLabels
          zoom={6.7}
          maxPermanentLabels={6}
        />
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          gap: TV.sm(isTV),
          flexWrap: 'wrap',
          color: 'var(--ink-3)',
          fontFamily: 'var(--font-mono)',
          fontSize: `${TV.eyebrow(isTV) * 0.88}rem`,
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
        }}
      >
        {[
          { color: 'oklch(72% 0.2 148)', label: 'Verde: 1 a 3 leads' },
          { color: 'oklch(72% 0.2 52)', label: 'Laranja: 4 a 7 leads' },
          { color: 'oklch(64% 0.25 28)', label: 'Quente: 8+ leads' },
        ].map((item) => (
          <span key={item.label} style={{ display: 'inline-flex', alignItems: 'center', gap: TV.xs(isTV) }}>
            <span
              style={{
                width: TV.v(8, 16, isTV),
                height: TV.v(8, 16, isTV),
                borderRadius: 999,
                background: item.color,
                display: 'inline-block',
              }}
            />
            {item.label}
          </span>
        ))}
      </div>
    </Panel>
  );
}
