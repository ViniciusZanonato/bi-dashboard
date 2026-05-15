'use client';

import { useEffect, useMemo, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import { CityCount } from '@/types/dashboard';
import { getCityCoords } from '@/lib/geo/brazilianCities';
import { cn } from '@/lib/utils';
import { TV } from '@/lib/tv-scale';

interface MapPoint {
  city: string;
  count: number;
  conversions: number;
  lat: number;
  lng: number;
}

const RIO_GRANDE_DO_SUL_CENTER: [number, number] = [-30.05, -53.2];
const RIO_GRANDE_DO_SUL_BOUNDS: [[number, number], [number, number]] = [
  [-34.2, -58.9],
  [-26.7, -49.0],
];

function getRadius(count: number, max: number): number {
  const ratio = Math.sqrt(count / max);
  return 5 + ratio * 12;
}

function getColor(count: number): string {
  if (count >= 8) return 'oklch(64% 0.25 28)';
  if (count >= 4) return 'oklch(72% 0.2 52)';
  return 'oklch(72% 0.2 148)';
}

function getStrokeColor(count: number): string {
  if (count >= 8) return 'oklch(64% 0.25 28 / 55%)';
  if (count >= 4) return 'oklch(72% 0.2 52 / 55%)';
  return 'oklch(72% 0.2 148 / 55%)';
}

interface LeafletMapInnerProps {
  cities: CityCount[];
  isTV?: boolean;
  showTvLeadCount?: boolean;
  hideLegend?: boolean;
  forceLight?: boolean;
  fillContainer?: boolean;
  permanentLabels?: boolean;
  fitToPoints?: boolean;
  focusRioGrandeDoSul?: boolean;
  scrollWheelZoom?: boolean;
  zoom?: number;
  maxPermanentLabels?: number;
}

export default function LeafletMapInner({
  cities,
  isTV = false,
  showTvLeadCount = false,
  hideLegend = false,
  forceLight = false,
  fillContainer = false,
  permanentLabels = false,
  fitToPoints = false,
  focusRioGrandeDoSul = false,
  scrollWheelZoom = false,
  zoom,
  maxPermanentLabels = 7,
}: LeafletMapInnerProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const useLightMap = isTV || forceLight;
  const showPermanentLabels = isTV || permanentLabels;
  const bgColor = useLightMap ? '#ffffff' : '#0a0b10';
  const tileUrl = useLightMap
    ? "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
    : "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";

  const points: MapPoint[] = useMemo(
    () => cities
      .map((c) => {
        const coords = getCityCoords(c.city);
        if (!coords) return null;
        return {
          city: c.city,
          count: c.count,
          conversions: c.conversions || 0,
          lat: coords[0],
          lng: coords[1],
        };
      })
      .filter((p): p is MapPoint => p !== null),
    [cities]
  );

  const max = Math.max(...points.map((p) => p.count), 1);
  const hasCities = points.length > 0;

  const dynamicScale = TV.getDynamicScale(isTV);
  const markerScale = showPermanentLabels ? (isTV ? 2.5 * dynamicScale : 1.5) : 1;
  const labelFontSize = showPermanentLabels ? (isTV ? `${TV.dataLabel(isTV)}rem` : '0.68rem') : '0.875rem';
  const labelCountFontSize = showPermanentLabels ? (isTV ? `${TV.eyebrow(isTV) * 0.82}rem` : '0.58rem') : '0.75rem';

  useEffect(() => {
    if (!containerRef.current) return;

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const L = require('leaflet');
    delete L.Icon.Default.prototype._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: '/leaflet/marker-icon-2x.png',
      iconUrl: '/leaflet/marker-icon.png',
      shadowUrl: '/leaflet/marker-shadow.png',
    });

    const container = containerRef.current as HTMLDivElement & { _leaflet_id?: number };
    if (container._leaflet_id) delete container._leaflet_id;

    const map = L.map(container, {
      center: focusRioGrandeDoSul ? RIO_GRANDE_DO_SUL_CENTER : [-29.6, -53.8],
      zoom: zoom ?? (isTV ? 8.5 : 8),
      zoomControl: false,
      scrollWheelZoom,
      minZoom: focusRioGrandeDoSul ? 6 : undefined,
      maxBounds: focusRioGrandeDoSul ? RIO_GRANDE_DO_SUL_BOUNDS : undefined,
      maxBoundsViscosity: focusRioGrandeDoSul ? 0.85 : undefined,
      attributionControl: false,
    });

    L.tileLayer(tileUrl, {
      attribution: '&copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 19,
    }).addTo(map);

    points.forEach((p, index) => {
      const showPointLabel = showPermanentLabels && index < maxPermanentLabels;
      const marker = L.circleMarker([p.lat, p.lng], {
        radius: getRadius(p.count, max) * markerScale,
        color: getStrokeColor(p.count),
        weight: p.count / max > 0.4 ? (isTV ? Math.round(5 * dynamicScale) : 2) : 1.5,
        fillColor: getColor(p.count),
        fillOpacity: isTV ? 0.75 : 0.85,
      }).addTo(map);

      const tooltipContent = showPointLabel
        ? `
          <div class="rounded-xl transition-all relative bg-white border-2 border-gray-100 shadow-xl" style="padding:${Math.max(2, Math.round(TV.xs(isTV) * 0.45))}px ${Math.max(4, Math.round(TV.sm(isTV) * 0.5))}px">
            <p class="font-black uppercase tracking-tight text-center text-gray-900" style="font-size:${labelFontSize}">${p.city}</p>
            ${showTvLeadCount ? `<p class="text-center font-mono font-black text-gray-600" style="font-size:${labelCountFontSize}; margin-top:${TV.xs(isTV)}px">${p.count} leads</p>` : ''}
            <div class="absolute -bottom-2 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-t-[8px] border-t-white"></div>
          </div>
        `
        : `
          <div class="rounded-xl transition-all relative bg-surface-variant border border-border p-3 min-w-[160px] shadow-2xl">
            <p class="font-black uppercase tracking-tight text-center text-gold mb-1.5" style="font-size:${labelFontSize}">${p.city}</p>
            <div class="space-y-1">
              <p class="flex justify-between gap-4 text-xs text-on-surface">Leads: <strong class="font-mono text-on-surface-secondary">${p.count}</strong></p>
              <p class="flex justify-between gap-4 text-xs text-on-surface">Matrículas: <strong class="font-mono text-on-surface-secondary">${p.conversions}</strong></p>
              ${p.count > 0 ? `<p class="border-t mt-1.5 pt-1.5 flex justify-between text-gold border-border-subtle">Conversão: <strong class="font-mono">${((p.conversions / p.count) * 100).toFixed(1)}%</strong></p>` : ''}
            </div>
          </div>
        `;

      marker.bindTooltip(tooltipContent, {
        sticky: !showPointLabel,
        permanent: showPointLabel,
        direction: showPointLabel ? 'top' : 'auto',
        offset: showPointLabel ? [0, Math.round(-14 * dynamicScale)] : [0, 0],
        className: cn('custom-map-tooltip', showPointLabel && 'tv-tooltip'),
        opacity: showPointLabel ? 0.95 : 1,
      });
    });

    if (fitToPoints && hasCities) {
      const bounds = points.map((point) => [point.lat, point.lng] as [number, number]);
      if (bounds.length === 1) map.setView(bounds[0], 8);
      else map.fitBounds(bounds, { padding: [72, 72], maxZoom: 8, animate: false });
    }

    const invalidateTimer = window.setTimeout(() => map.invalidateSize(false), 0);

    return () => {
      window.clearTimeout(invalidateTimer);
      map.remove();
      if (container._leaflet_id) delete container._leaflet_id;
    };
  }, [
    bgColor,
    dynamicScale,
    fitToPoints,
    focusRioGrandeDoSul,
    hasCities,
    isTV,
    labelCountFontSize,
    labelFontSize,
    markerScale,
    max,
    maxPermanentLabels,
    points,
    scrollWheelZoom,
    showPermanentLabels,
    showTvLeadCount,
    tileUrl,
    zoom,
  ]);

  return (
    <div 
      className={cn(
        "w-full overflow-hidden relative flex-1 border border-border shadow-inner",
        useLightMap ? "bg-white" : "bg-[#0a0b10]",
        fillContainer ? "h-full rounded-xl" : "rounded-2xl",
        !isTV && !fillContainer && "h-[420px]"
      )}
      style={{ minHeight: fillContainer ? 0 : (isTV ? `${Math.max(350, Math.round(600 * dynamicScale))}px` : undefined) }}
    >
      <div ref={containerRef} className="w-full h-full" style={{ background: bgColor }} />

      {!hasCities && (
        <div className={cn(
          "absolute inset-0 flex flex-col items-center justify-center gap-3 backdrop-blur-sm z-[1000]",
          isTV ? "bg-white/80" : "bg-background/80"
        )}>
          <p 
            className={cn(
              "font-bold tracking-widest uppercase",
              isTV ? "text-gray-400" : "text-on-surface-tertiary"
            )}
            style={{ fontSize: `${TV.subtitle(isTV)}rem` }}
          >
            Nenhuma cidade mapeada
          </p>
        </div>
      )}

      {/* Legend */}
      {hasCities && !hideLegend && (
        <div 
          className={cn(
            "absolute z-[1000] backdrop-blur-md border shadow-2xl",
            isTV ? "bg-white/90 border-gray-200" : "bg-surface/90 border-border",
            !isTV && "bottom-4 right-4 p-3 rounded-xl"
          )}
          style={isTV ? { 
            bottom: `${TV.md(isTV)}px`, 
            right: `${TV.md(isTV)}px`, 
            padding: `${TV.md(isTV)}px`, 
            borderRadius: `${TV.sm(isTV)}px` 
          } : undefined}
        >
          <p 
            className={cn(
              "font-black tracking-[0.2em] mb-3 uppercase",
              isTV ? "text-gray-400" : "text-on-surface-tertiary"
            )}
            style={{ fontSize: `${TV.eyebrow(isTV)}rem` }}
          >
            Concentração
          </p>
          <div style={{ gap: isTV ? `${TV.sm(isTV)}px` : '0.75rem', display: 'flex', flexDirection: 'column' }}>
            {[
              { color: 'oklch(80% 0.2 150)', label: 'Baixa' },
              { color: 'oklch(85% 0.15 85)', label: 'Média' },
              { color: 'oklch(75% 0.2 45)', label: 'Alta' },
              { color: 'oklch(70% 0.25 25)', label: 'Muito alta' },
            ].map(({ color, label }) => (
              <div key={label} className="flex items-center" style={{ gap: isTV ? `${TV.sm(isTV)}px` : '1rem' }}>
                <span className={cn(
                  "rounded-full shadow-sm ring-1",
                  isTV ? "ring-black/5" : "ring-white/10",
                  !isTV && "w-2.5 h-2.5"
                )} style={{ 
                  background: color,
                  width: isTV ? `${Math.round(24 * dynamicScale)}px` : undefined,
                  height: isTV ? `${Math.round(24 * dynamicScale)}px` : undefined
                }} />
                <span 
                  className={cn(
                    "font-bold",
                    isTV ? "text-gray-700" : "text-on-surface-secondary"
                  )}
                  style={{ fontSize: `${TV.body(isTV)}rem` }}
                >{label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  );
}
