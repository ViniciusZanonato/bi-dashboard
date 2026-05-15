'use client';

import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from 'recharts';
import { LossReasonStat } from '@/types/dashboard';
import { chartPalette } from '@/assets/theme';
import { TV } from '@/lib/tv-scale';
import { cn } from '@/lib/utils';

export default function LossReasonsChart({ reasons, isTV = false }: { reasons: LossReasonStat[], isTV?: boolean }) {
  if (reasons.length === 0) {
    return (
      <div 
        className={cn("flex flex-col items-center justify-center rounded-xl border bg-[var(--color-bg-card)] border-[var(--color-border)] h-full", !isTV && "p-8")}
        style={{ padding: isTV ? `${TV.md(isTV)}px` : undefined }}
      >
        <p 
          className={cn("text-[var(--color-text-muted)] italic", !isTV && "text-sm")}
          style={{ fontSize: isTV ? `${TV.body(isTV)}rem` : undefined }}
        >
          Nenhum motivo de perda registrado
        </p>
      </div>
    );
  }

  const data = reasons;
  const total = reasons.reduce((sum, r) => sum + r.count, 0);

  return (
    <div 
      className={cn("flex flex-col dashboard-surface h-full", !isTV && "p-6")} 
      style={{ 
        padding: isTV ? `${TV.md(isTV)}px` : undefined,
        minHeight: 0 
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
          Análise de Perdas
        </span>
        <h2 
          className={cn("font-bold text-[var(--brand)] leading-tight tracking-tight uppercase", !isTV && "text-xl")}
          style={{ fontSize: isTV ? `${TV.title(isTV)}rem` : undefined }}
        >
          Motivos de Desistência
        </h2>
      </div>

      <div className="flex-1 min-h-0 relative">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            {/* Outer ring: shows percentage label + leader line */}
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={Math.round(TV.v(75, 130, isTV))}
              outerRadius={Math.round(TV.v(145, 250, isTV))}
              paddingAngle={4}
              dataKey="count"
              nameKey="reason"
              isAnimationActive={false}
              stroke="none"
              label={({ payload, x, y, midAngle }) => {
                const angle = midAngle || 0;
                const isLeft = angle > 90 && angle < 270;
                const pct = ((payload.count / total) * 100).toFixed(0);
                return (
                  <text
                    x={x}
                    y={y}
                    fill="var(--color-on-surface)"
                    textAnchor={isLeft ? 'end' : 'start'}
                    dominantBaseline="central"
                    style={{
                      fontSize: isTV ? `${TV.subtitle(isTV)}rem` : '0.78rem',
                      fontWeight: 700,
                      paintOrder: 'stroke',
                      stroke: 'var(--color-background)',
                      strokeWidth: Math.round(TV.v(2, 4, isTV))
                    }}
                  >
                    {pct}%
                  </text>
                );
              }}
              labelLine={{ stroke: 'var(--color-border-subtle)', strokeWidth: 1 }}
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={chartPalette[index % chartPalette.length]} fillOpacity={0.9} />
              ))}
            </Pie>

            {/* Inner transparent ring: shows count number centered inside each slice */}
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={Math.round(TV.v(75, 130, isTV))}
              outerRadius={Math.round(TV.v(145, 250, isTV))}
              dataKey="count"
              isAnimationActive={false}
              stroke="none"
              fill="transparent"
              legendType="none"
              labelLine={false}
              label={({ cx, cy, midAngle, innerRadius, outerRadius, payload }) => {
                if (midAngle === undefined) return null;
                const RADIAN = Math.PI / 180;
                const radius = innerRadius + (outerRadius - innerRadius) * 0.55;
                const x = cx + radius * Math.cos(-midAngle * RADIAN);
                const y = cy + radius * Math.sin(-midAngle * RADIAN);
                return (
                  <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central"
                    style={{ fontSize: isTV ? `${TV.v(0.9, 1.8, isTV)}rem` : '0.9rem', fontWeight: 900 }}>
                    {payload.count}
                  </text>
                );
              }}
            />

            <Tooltip
              contentStyle={{ background: 'var(--color-bg-card-hover)', border: '1px solid var(--color-border)', borderRadius: 10 }}
              itemStyle={{ fontSize: isTV ? `${TV.body(isTV)}rem` : '0.8rem' }}
              formatter={(value: any, name: any, props: any) => [
                `${value} perdas (${((props.payload.count / total) * 100).toFixed(0)}%)`,
                name
              ]}
            />

            <Legend
              layout="horizontal"
              verticalAlign="bottom"
              align="center"
              iconType="circle"
              wrapperStyle={{ paddingTop: isTV ? `${TV.md(isTV)}px` : 20 }}
              formatter={(value) => (
                <span style={{ color: 'var(--color-text-secondary)', fontSize: isTV ? `${TV.subtitle(isTV)}rem` : '0.7rem', fontWeight: 600 }}>
                  {value}
                </span>
              )}
            />
          </PieChart>
        </ResponsiveContainer>

        {/* Center total */}
        <div 
          className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none"
          style={{ transform: `translateY(${Math.round(TV.v(-18, -25, isTV))}px)` }}
        >
          <span style={{ fontSize: isTV ? `${TV.headline(isTV)}rem` : '2rem', fontWeight: 900, color: 'var(--color-text-primary)', lineHeight: 1 }}>{total}</span>
          <span 
            style={{ 
              fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : '0.58rem', 
              color: 'var(--color-text-muted)', 
              textTransform: 'uppercase', 
              fontWeight: 700, 
              letterSpacing: '0.1em', 
              marginTop: isTV ? `${TV.xs(isTV)}px` : 4 
            }}
          >
            Perdidos
          </span>
        </div>
      </div>
    </div>
  );
}
