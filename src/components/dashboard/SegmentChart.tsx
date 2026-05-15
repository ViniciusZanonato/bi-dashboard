'use client';

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { SegmentStat } from '@/types/dashboard';
import { TV } from '@/lib/tv-scale';
import { cn } from '@/lib/utils';

export default function SegmentChart({ segments, isTV = false }: { segments: SegmentStat[], isTV?: boolean }) {
  if (segments.length === 0) return null;

  const OTHERS_LABEL = 'Outros';
  const OTHERS_COLOR = 'oklch(70% 0.02 255)';
  const maxLegendItems = isTV ? 6 : 7;

  const normalize = (value: string) =>
    String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();

  const isOthers = (value: string) => {
    const normalized = normalize(value);
    return normalized === 'outro' || normalized === 'outros';
  };

  const mergedBySegment = new Map<string, { segment: string; revenue: number; count: number }>();
  for (const item of segments) {
    const segmentName = isOthers(item.segment) ? OTHERS_LABEL : String(item.segment || '').trim();
    const key = segmentName || OTHERS_LABEL;
    const previous = mergedBySegment.get(key) || { segment: key, revenue: 0, count: 0 };
    previous.revenue += item.revenue || 0;
    previous.count += item.count || 0;
    mergedBySegment.set(key, previous);
  }

  const allMerged = Array.from(mergedBySegment.values()).sort((a, b) => b.revenue - a.revenue);
  const existingOthers = allMerged.find((s) => s.segment === OTHERS_LABEL);
  const nonOthers = allMerged.filter((s) => s.segment !== OTHERS_LABEL);
  const topNonOthers = nonOthers.slice(0, Math.max(0, maxLegendItems - 1));
  const hiddenNonOthers = nonOthers.slice(Math.max(0, maxLegendItems - 1));

  const hiddenRevenue = hiddenNonOthers.reduce((sum, s) => sum + s.revenue, 0);
  const hiddenCount = hiddenNonOthers.reduce((sum, s) => sum + s.count, 0);
  const othersRevenue = (existingOthers?.revenue || 0) + hiddenRevenue;
  const othersCount = (existingOthers?.count || 0) + hiddenCount;

  const data = [...topNonOthers];
  if (othersRevenue > 0 || othersCount > 0) {
    data.push({ segment: OTHERS_LABEL, revenue: othersRevenue, count: othersCount });
  }

  const totalRevenue = data.reduce((sum, s) => sum + s.revenue, 0);

  // Cores vibrantes
  const segmentPalette = [
    'oklch(75% 0.18 250)', // Blue
    'oklch(80% 0.2 150)',  // Green
    'oklch(75% 0.2 285)',  // Purple
    'oklch(85% 0.15 85)',  // Gold
    'oklch(80% 0.15 180)', // Teal
    'oklch(70% 0.25 25)',  // Red
    'oklch(75% 0.15 45)',  // Orange
    'oklch(80% 0.12 120)', // Lime
  ];

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    }).format(value);
  };

  const formatLegendLabel = (value: string) =>
    isTV && value.length > 32 ? `${value.slice(0, 31)}…` : value;

  const pieInnerRadius = Math.round(TV.v(60, 100, isTV));
  const pieOuterRadius = Math.round(TV.v(135, 200, isTV));
  const showSliceValues = !isTV || data.length <= 10;
  const showSliceCounts = !isTV || data.length <= 12;
  const sliceColor = (segment: string, index: number) =>
    segment === OTHERS_LABEL ? OTHERS_COLOR : segmentPalette[index % segmentPalette.length];
  
  const revenueLabelRenderer = ({ payload, x, y, midAngle }: any) => {
    if (!showSliceValues) return null;
    const angle = midAngle || 0;
    const isLeft = angle > 90 && angle < 270;
    return (
      <text
        x={x}
        y={y}
        fill="var(--color-on-surface)"
        textAnchor={isLeft ? 'end' : 'start'}
        dominantBaseline="central"
        style={{ fontSize: isTV ? `${TV.body(isTV)}rem` : '0.8rem', fontWeight: 800 }}
      >
        {formatCurrency(payload.revenue)}
      </text>
    );
  };
  const countLabelRenderer = ({ cx, cy, midAngle, innerRadius, outerRadius, payload }: any) => {
    if (!showSliceCounts || midAngle === undefined) return null;
    const RADIAN = Math.PI / 180;
    const radius = innerRadius + (outerRadius - innerRadius) * 0.55;
    const x = cx + radius * Math.cos(-midAngle * RADIAN);
    const y = cy + radius * Math.sin(-midAngle * RADIAN);
    return (
      <text
        x={x}
        y={y}
        fill="white"
        textAnchor="middle"
        dominantBaseline="central"
        style={{ fontSize: isTV ? `${TV.subtitle(isTV)}rem` : '1rem', fontWeight: 900, textShadow: '0 0 8px rgba(0,0,0,1)' }}
      >
        {payload.count}
      </text>
    );
  };

  return (
    <div 
      className={cn("flex flex-col rounded-xl border bg-surface border-border shadow-lg h-full overflow-hidden", !isTV && "p-6")} 
      style={{ 
        padding: isTV ? `${TV.md(isTV)}px` : undefined,
        minHeight: isTV ? 0 : 280 
      }}
    >
      <div 
        className={cn("flex flex-col items-center text-center", !isTV && "mb-6")}
        style={{ marginBottom: isTV ? `${TV.sm(isTV)}px` : undefined }}
      >
        <span 
          className={cn("uppercase font-bold tracking-[0.18em] text-on-surface-secondary mb-1 opacity-90", !isTV && "text-[10px]")}
          style={{ fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : undefined }}
        >
          Mix de Faturamento
        </span>
        <h2 
          className={cn("font-extrabold text-[var(--brand)] leading-tight tracking-tight uppercase", !isTV && "text-xl")}
          style={{ fontSize: isTV ? `${TV.subtitle(isTV)}rem` : undefined }}
        >
          Receitas por Segmento
        </h2>
      </div>

      <div className="flex-1 min-h-0 flex flex-col">
        <div className="relative flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={pieInnerRadius}
              outerRadius={pieOuterRadius}
              paddingAngle={4}
              dataKey="revenue"
              nameKey="segment"
              isAnimationActive={false}
              stroke="none"
              label={revenueLabelRenderer}
              labelLine={showSliceValues ? { stroke: 'var(--color-on-surface-tertiary)', strokeWidth: 1.5 } : false}
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={sliceColor(entry.segment, index)} fillOpacity={1} />
              ))}
            </Pie>
            
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={pieInnerRadius}
              outerRadius={pieOuterRadius}
              dataKey="revenue"
              isAnimationActive={false}
              stroke="none"
              fill="transparent"
              legendType="none"
              labelLine={false}
              label={countLabelRenderer}
            />

            <Tooltip
              contentStyle={{ background: 'var(--color-surface-variant)', border: '1px solid var(--color-border)', borderRadius: 12 }}
              itemStyle={{ fontSize: isTV ? `${TV.body(isTV)}rem` : '0.8rem', color: 'var(--color-on-surface)', fontWeight: 700 }}
            />
          </PieChart>
        </ResponsiveContainer>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span style={{ fontSize: isTV ? `${TV.subtitle(isTV)}rem` : '1.3rem', fontWeight: 900, color: 'var(--color-on-surface)', fontFamily: 'var(--font-mono)', lineHeight: 1 }}>
            {formatCurrency(totalRevenue)}
          </span>
          <span 
            style={{ 
              fontSize: isTV ? `${TV.eyebrow(isTV) * 0.78}rem` : '0.65rem', 
              color: 'var(--color-on-surface-tertiary)', 
              textTransform: 'uppercase', 
              fontWeight: 800, 
              letterSpacing: '0.08em', 
              marginTop: 2,
              maxWidth: '70%',
            }}
          >
            Faturamento Total
          </span>
        </div>
        </div>

        <div
          className={cn("mt-2 border-t border-border-subtle pt-3 overflow-y-auto")}
          style={{ maxHeight: isTV ? `${Math.round(TV.v(96, 200, isTV))}px` : '96px' }}
        >
          <div 
            className={cn("grid", isTV ? 'grid-cols-2' : 'grid-cols-1 gap-y-1.5')}
            style={{ 
              columnGap: isTV ? `${TV.sm(isTV)}px` : undefined,
              rowGap: isTV ? `${TV.xs(isTV)}px` : undefined
            }}
          >
            {data.map((item, index) => (
              <div key={`${item.segment}-${index}`} className="flex items-center gap-2 min-w-0">
                <span
                  className="shrink-0 rounded-full"
                  style={{
                    width: Math.round(TV.v(8, 12, isTV)),
                    height: Math.round(TV.v(8, 12, isTV)),
                    background: sliceColor(item.segment, index),
                  }}
                />
                <span
                  className="truncate"
                  title={item.segment}
                  style={{
                    fontSize: isTV ? `${TV.body(isTV)}rem` : '0.75rem',
                    color: 'var(--color-on-surface)',
                    fontWeight: 700,
                  }}
                >
                  {formatLegendLabel(item.segment)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
