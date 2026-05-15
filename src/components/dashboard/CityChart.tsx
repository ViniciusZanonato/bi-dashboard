'use client';

import dynamic from 'next/dynamic';
import { CityCount } from '@/types/dashboard';
import { MapPin } from 'lucide-react';
import { TV } from '@/lib/tv-scale';
import { cn } from '@/lib/utils';

const LeafletMapInner = dynamic<{
  cities: CityCount[];
  isTV?: boolean;
  showTvLeadCount?: boolean;
  hideLegend?: boolean;
  forceLight?: boolean;
  fillContainer?: boolean;
  permanentLabels?: boolean;
  zoom?: number;
  maxPermanentLabels?: number;
}>(() => import('./LeafletMapInner'), {
  ssr: false,
  loading: () => (
    <div style={{ width: '100%', height: 420, display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--color-bg-subtle)', borderRadius: 12 }}>
      <p style={{ color: 'var(--color-text-muted)', fontSize: '0.8rem' }}>Carregando mapa…</p>
    </div>
  ),
});

export default function CityChart({ cities, isTV = false }: { cities: CityCount[], isTV?: boolean }) {
  const heatLegend = [
    { color: 'oklch(72% 0.2 148)', label: 'Verde: 1 a 3 leads' },
    { color: 'oklch(72% 0.2 52)', label: 'Laranja: 4 a 7 leads' },
    { color: 'oklch(64% 0.25 28)', label: 'Quente: 8+ leads' },
  ];

  return (
    <div 
      className={cn("flex flex-col dashboard-surface h-full", !isTV && "p-6 gap-4")} 
      style={{ 
        padding: isTV ? `${TV.md(isTV)}px` : undefined,
        gap: isTV ? `${TV.sm(isTV)}px` : undefined
      }}
    >
      <div 
        className={cn("flex flex-col items-center text-center mt-1 overflow-visible relative", !isTV && "mb-6")}
        style={{ marginBottom: isTV ? `${TV.xs(isTV)}px` : undefined }}
      >
        <span 
          className={cn("uppercase font-bold tracking-[0.18em] text-on-surface-secondary mb-1 opacity-90", !isTV && "text-[10px]")}
          style={{ fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : undefined }}
        >
          Localização dos Leads • Últimos 90 Dias
        </span>
        <h2 
          className={cn("font-bold text-[var(--brand)] leading-tight tracking-tight uppercase", !isTV && "text-xl")}
          style={{ fontSize: isTV ? `${TV.title(isTV)}rem` : undefined }}
        >
          Origem Geográfica
        </h2>
        <div className={`flex items-center gap-1.5 mt-2 opacity-60`}>
          <MapPin size={Math.round(TV.v(11, 18, isTV))} style={{ color: 'var(--brand)' }} />
          <span 
            className={cn("text-[var(--color-text-muted)] font-mono uppercase tracking-wider font-bold", !isTV && "text-[10px]")}
            style={{ fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : undefined }}
          >
            {cities.length} cidades mapeadas
          </span>
        </div>
      </div>

      <div className="flex-1 min-h-0">
        <LeafletMapInner
          cities={cities}
          isTV={isTV}
          showTvLeadCount={false}
          hideLegend={isTV}
          forceLight={isTV}
          fillContainer={isTV}
          permanentLabels={isTV}
          zoom={isTV ? 6.7 : undefined}
          maxPermanentLabels={isTV ? 6 : undefined}
        />
      </div>

      {isTV && (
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
          {heatLegend.map((item) => (
            <span key={item.label} style={{ display: 'inline-flex', alignItems: 'center', gap: TV.xs(isTV), fontWeight: 800 }}>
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
      )}
    </div>
  );
}
