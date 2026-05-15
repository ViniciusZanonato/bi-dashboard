'use client';

import { useState, useEffect } from 'react';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  Legend, CartesianGrid,
} from 'recharts';
import { LeadTrendData } from '@/types/dashboard';
import { TVChartWrapper, getChartFontSize } from '@/components/ui/TVChartWrapper';
import { TV } from '@/lib/tv-scale';

const LINES = [
  { key: 'landingPage', label: 'Landing Page', color: '#3b8cff' },
  { key: 'metaAds', label: 'Meta / WhatsApp', color: '#f59e0b' },
  { key: 'organic', label: 'Orgânico', color: '#22c55e' },
] as const;

const AXIS_TICK_COLOR = 'var(--color-on-surface-secondary)';
const AXIS_TICK_STROKE = 'var(--color-background)';

function CustomTooltip({ active, payload, label, isTV }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: 'var(--color-bg-card-hover)', border: '1px solid var(--color-border)',
      borderRadius: 10, padding: isTV ? `${TV.sm(isTV)}px` : '10px 14px', boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
    }}>
      <p style={{ fontWeight: 700, fontSize: isTV ? `${TV.body(isTV)}rem` : '0.78rem', color: 'var(--color-gold)', marginBottom: 6 }}>{label}</p>
      {payload.map((p: any) => (
        <div key={p.dataKey} style={{ display: 'flex', justifyContent: 'space-between', gap: 16, marginTop: 3 }}>
          <span style={{ fontSize: isTV ? `${TV.subtitle(isTV)}rem` : '0.74rem', color: p.color }}>{p.name}</span>
          <strong style={{ fontSize: isTV ? `${TV.subtitle(isTV)}rem` : undefined, fontFamily: 'var(--font-mono)', color: 'var(--color-text-primary)' }}>{p.value}</strong>
        </div>
      ))}
    </div>
  );
}

export default function LeadTrendChart({ trend, isTV = false }: { trend: LeadTrendData | any, isTV?: boolean }) {
  const [selectedCourse, setSelectedCourse] = useState<string>('__all__');

  const trendData: LeadTrendData = Array.isArray(trend)
    ? { all: trend, byCourse: {}, courseNames: {} }
    : (trend ?? { all: [], byCourse: {}, courseNames: {} });

  const cleanName = (key: string) =>
    (trendData.courseNames?.[key] || key).replace(/[✪★☆●]/g, '').trim();

  const courseKeys = Object.keys(trendData.byCourse || {})
    .filter(k => cleanName(k).length > 0)
    .sort((a, b) => cleanName(a).localeCompare(cleanName(b)));

  const activeData: any[] = Array.isArray(
    selectedCourse === '__all__' ? trendData.all : (trendData.byCourse?.[selectedCourse])
  )
    ? (selectedCourse === '__all__' ? trendData.all : trendData.byCourse[selectedCourse])
    : (trendData.all ?? []);

  const courseKeySignature = courseKeys.join('|');

  useEffect(() => {
    const allKeys = ['__all__', ...courseKeySignature.split('|').filter(Boolean)];
    if (!isTV || allKeys.length <= 1) return;
    const timer = setInterval(() => {
      setSelectedCourse(prev => {
        const idx = allKeys.indexOf(prev);
        return allKeys[(idx + 1) % allKeys.length];
      });
    }, 5000);
    return () => clearInterval(timer);
  }, [isTV, courseKeySignature]);

  const tickEvery = isTV ? 5 : 7;
  const activeCourseLabel = selectedCourse === '__all__' ? 'Todos os cursos' : cleanName(selectedCourse);
  const chartFonts = getChartFontSize(isTV);

  return (
    <TVChartWrapper
      title="Volume de Leads por Origem"
      subtitle={isTV ? `Últimos 35 dias • ${activeCourseLabel}` : "Últimos 35 dias"}
      className="h-full"
    >
      {/* Course selector tabs — shown in normal mode only */}
      {courseKeys.length > 0 && !isTV && (
        <div className="flex flex-wrap gap-2 justify-center mb-6">
          <button
            onClick={() => setSelectedCourse('__all__')}
            className="px-3 py-1 rounded-full text-[0.7rem] font-semibold border transition-all"
            style={{
              background: selectedCourse === '__all__' ? 'var(--color-gold)' : 'transparent',
              borderColor: selectedCourse === '__all__' ? 'var(--color-gold)' : 'var(--color-border)',
              color: selectedCourse === '__all__' ? '#000' : 'var(--color-text-secondary)',
            }}
          >
            Todos os cursos
          </button>
          {courseKeys.map(key => (
            <button
              key={key}
              onClick={() => setSelectedCourse(key)}
              className="px-3 py-1 rounded-full text-[0.7rem] font-semibold border transition-all"
              style={{
                background: selectedCourse === key ? 'var(--color-gold)' : 'transparent',
                borderColor: selectedCourse === key ? 'var(--color-gold)' : 'var(--color-border)',
                color: selectedCourse === key ? '#000' : 'var(--color-text-secondary)',
              }}
            >
              {cleanName(key)}
            </button>
          ))}
        </div>
      )}

      {/* Chart Container */}
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={activeData} margin={{ top: 10, right: 20, bottom: 20, left: -10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
            <XAxis
              dataKey="date"
              tick={{
                fontSize: chartFonts.tick,
                fill: AXIS_TICK_COLOR,
                fontFamily: 'var(--font-mono)',
                fontWeight: 700,
                paintOrder: 'stroke',
                stroke: AXIS_TICK_STROKE,
                strokeWidth: Math.round(TV.v(1.5, 3.5, isTV))
              }}
              axisLine={false}
              tickLine={false}
              interval={tickEvery - 1}
            />
            <YAxis
              tick={{
                fontSize: chartFonts.tick,
                fill: AXIS_TICK_COLOR,
                fontFamily: 'var(--font-mono)',
                fontWeight: 700,
                paintOrder: 'stroke',
                stroke: AXIS_TICK_STROKE,
                strokeWidth: Math.round(TV.v(1.5, 3.5, isTV))
              }}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
              width={Math.round(TV.v(24, 50, isTV))}
            />
            <Tooltip content={<CustomTooltip isTV={isTV} />} />
            <Legend
              verticalAlign="bottom"
              align="center"
              iconType="circle"
              wrapperStyle={{ paddingTop: Math.round(TV.v(12, 30, isTV)) }}
              formatter={(value) => (
                <span style={{ fontSize: isTV ? `${TV.body(isTV)}rem` : '0.7rem', color: 'var(--color-text-secondary)', fontWeight: 600 }}>
                  {value}
                </span>
              )}
            />
            {LINES.map(({ key, label, color }) => (
              <Line
                key={key}
                type="monotone"
                dataKey={key}
                name={label}
                stroke={color}
                strokeWidth={Math.round(TV.v(2, 6, isTV))}
                dot={false}
                isAnimationActive={!isTV}
                animationDuration={600}
                activeDot={{ r: Math.round(TV.v(5, 10, isTV)), fill: color, strokeWidth: 0 }}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </TVChartWrapper>
  );
}
