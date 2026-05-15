import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LabelList,
} from 'recharts';
import { LeadOriginStat } from '@/types/dashboard';
import { cn } from '@/lib/utils';
import { Share2 } from 'lucide-react';
import { TV } from '@/lib/tv-scale';

function CustomTooltip({ active, payload, label, isTV }: {
  active?: boolean;
  payload?: any[];
  label?: string;
  isTV?: boolean;
}) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="bg-surface-variant border border-border rounded-xl p-3 shadow-2xl min-w-[200px]">
      <p className="font-bold mb-2 text-on-surface" style={{ fontSize: isTV ? `${TV.subtitle(isTV)}rem` : '0.8rem' }}>{label}</p>
      
      <div className="flex items-center justify-between gap-8 py-1.5 border-b border-white/5">
        <span className="text-on-surface-secondary" style={{ fontSize: isTV ? `${TV.body(isTV)}rem` : '0.74rem' }}>Leads (SDR):</span>
        <strong className="font-mono text-on-surface" style={{ fontSize: isTV ? `${TV.body(isTV)}rem` : '0.8rem' }}>{item.leadCount}</strong>
      </div>
      
      <div className="flex items-center justify-between gap-8 py-1.5">
        <span className="text-on-surface-secondary" style={{ fontSize: isTV ? `${TV.body(isTV)}rem` : '0.74rem' }}>Confirmados:</span>
        <strong className="font-mono text-gold" style={{ fontSize: isTV ? `${TV.body(isTV)}rem` : '0.8rem' }}>{item.confirmedCount}</strong>
      </div>

      <div className="mt-2 pt-2 border-t border-border flex items-center justify-between">
        <span className="text-on-surface-tertiary font-bold uppercase" style={{ fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : '0.65rem' }}>Total:</span>
        <strong className="text-on-surface" style={{ fontSize: isTV ? `${TV.subtitle(isTV)}rem` : '0.9rem' }}>{item.count}</strong>
      </div>
    </div>
  );
}

export default function LeadOriginChart({ origins, courseName, isTV = false }: { origins: LeadOriginStat[], courseName?: string, isTV?: boolean }) {
  if (origins.length === 0) {
    return (
      <div 
        className={cn("flex flex-col dashboard-surface h-full", !isTV && "p-5 gap-4")}
        style={{ 
          padding: isTV ? `${TV.md(isTV)}px` : undefined,
          gap: isTV ? `${TV.sm(isTV)}px` : undefined
        }}
      >
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex items-center gap-2">
            <Share2 size={Math.round(TV.v(14, 24, isTV))} className="text-[var(--brand)]" />
            <h2 
              className="font-bold uppercase tracking-widest text-[var(--brand)]" 
              style={{ fontSize: isTV ? `${TV.subtitle(isTV)}rem` : '0.65rem' }}
            >
              Origem dos Leads
            </h2>
          </div>
          {courseName && (
            <span 
              className="text-on-surface-secondary font-black uppercase tracking-tight" 
              style={{ fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : '0.75rem' }}
            >
              {courseName}
            </span>
          )}
        </div>
        <p 
          className="text-on-surface-tertiary text-center py-8 font-medium" 
          style={{ fontSize: isTV ? `${TV.body(isTV)}rem` : '0.85rem' }}
        >
          Nenhum dado de origem para este curso
        </p>
      </div>
    );
  }

  const top = origins.slice(0, 12);

  return (
    <div 
      className={cn("flex flex-col dashboard-surface h-full animate-fade-in", !isTV && "p-6 gap-4")}
      style={{ 
          padding: isTV ? `${TV.md(isTV)}px` : undefined,
        gap: isTV ? `${TV.sm(isTV)}px` : undefined
      }}
    >

      <div 
        className={cn("flex flex-col items-center text-center mt-1", !isTV && "mb-6")}
        style={{ marginBottom: isTV ? `${TV.sm(isTV)}px` : undefined }}
      >
        <span 
          className={cn("uppercase font-bold tracking-[0.18em] text-on-surface-secondary opacity-90", !isTV && "text-[10px] mb-1")}
          style={{ 
            fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : undefined,
            marginBottom: isTV ? `${TV.xs(isTV)}px` : undefined
          }}
        >
          Origem dos Leads
        </span>
        <h2 
          className={cn("font-black text-[var(--brand)] leading-tight tracking-tight uppercase", !isTV && "text-xl")}
          style={{ fontSize: isTV ? `${TV.title(isTV)}rem` : undefined }}
        >
          {courseName || 'Geral'}
        </h2>
        <div className="flex items-center gap-5 mt-3">
           <div className="flex items-center gap-2">
             <div 
                className={cn("rounded-full bg-on-surface-tertiary opacity-60")} 
                style={{ 
                  width: Math.round(TV.v(10, 16, isTV)),
                  height: Math.round(TV.v(10, 16, isTV))
                }} 
             />
             <span 
                className={cn("uppercase font-black text-on-surface-secondary", !isTV && "text-[10px]")}
                style={{ fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : undefined }}
             >
                Leads
             </span>
           </div>
           <div className="flex items-center gap-2">
             <div 
                className={cn("rounded-full bg-gold shadow-sm")} 
                style={{ 
                  width: Math.round(TV.v(10, 16, isTV)),
                  height: Math.round(TV.v(10, 16, isTV))
                }} 
             />
             <span 
                className={cn("uppercase font-black text-on-surface-secondary", !isTV && "text-[10px]")}
                style={{ fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : undefined }}
             >
                Confirmados
             </span>
           </div>
        </div>
      </div>

      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart 
            data={top} 
            layout="vertical" 
            margin={{ top: 5, right: Math.round(TV.v(50, 80, isTV)), bottom: 5, left: 10 }}
            stackOffset="none"
          >
            <XAxis type="number" hide />
            <YAxis
              type="category"
              dataKey="origin"
              tick={{ 
                fontSize: Math.round(TV.v(12, 16, isTV)), 
                fill: 'var(--color-on-surface)', 
                fontFamily: 'var(--font-sans)', 
                fontWeight: 800 
              }}
              width={Math.round(TV.v(120, 170, isTV))}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<CustomTooltip isTV={isTV} />} cursor={{ fill: 'var(--color-surface-hover)', opacity: 0.4 }} />
            
            <Bar dataKey="leadCount" stackId="a" fill="oklch(60% 0.02 264)" fillOpacity={0.8} radius={[0, 0, 0, 0]} barSize={Math.round(TV.v(32, 48, isTV))} isAnimationActive={false}>
              <LabelList 
                dataKey="leadCount" 
                position="center" 
                content={(props: any) => {
                  const { x, y, width, value } = props;
                  if (!value || value === 0 || width < 30) return null;
                  return (
                    <text x={x + width / 2} y={y + (isTV ? Math.round(TV.v(20, 38, isTV)) : 20)} fill="white" textAnchor="middle" style={{ fontSize: isTV ? '24px' : '14px', fontWeight: 900, fontFamily: 'var(--font-mono)', textShadow: '0 0 4px rgba(0,0,0,0.5)' }}>
                      {value}
                    </text>
                  );
                }}
              />
            </Bar>
            <Bar dataKey="confirmedCount" stackId="a" fill="var(--brand)" fillOpacity={1} radius={[0, 6, 6, 0]} barSize={Math.round(TV.v(32, 48, isTV))} isAnimationActive={false}>
              <LabelList 
                dataKey="confirmedCount" 
                position="center" 
                content={(props: any) => {
                  const { x, y, width, value } = props;
                  if (!value || value === 0 || width < 30) return null;
                  return (
                    <text x={x + width / 2} y={y + (isTV ? Math.round(TV.v(20, 38, isTV)) : 20)} fill="black" textAnchor="middle" style={{ fontSize: isTV ? '28px' : '16px', fontWeight: 950, fontFamily: 'var(--font-mono)' }}>
                      {value}
                    </text>
                  );
                }}
              />
              <LabelList
                dataKey="count"
                position="right"
                offset={Math.round(TV.v(12, 20, isTV))}
                style={{ fontSize: isTV ? `${TV.title(isTV)}rem` : '1.1rem', fill: 'var(--color-on-surface)', fontFamily: 'var(--font-mono)', fontWeight: 900 }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
