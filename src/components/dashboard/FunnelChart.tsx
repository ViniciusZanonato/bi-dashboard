'use client';

import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, LabelList } from 'recharts';
import { FunnelStage } from '@/types/dashboard';
import { phaseColors } from '@/assets/theme';
import { WINNER_PHASES } from '@/lib/transforms/normalize';
import { cn } from '@/lib/utils';
import { TV } from '@/lib/tv-scale';

function getBarColor(stage: FunnelStage): string {
  if (stage.phase === 'no-show') return phaseColors.noShow;
  if (WINNER_PHASES.includes(stage.phase)) return phaseColors.ganho;
  if (stage.phase === 'ganho')   return phaseColors.ganho;
  if (stage.phase === 'perdido') return phaseColors.noShow; 
  return stage.pipe === 'SDR' ? phaseColors.sdr : phaseColors.closer;
}

function CustomTooltip({ active, payload, isTV = false }: { active?: boolean; payload?: { payload: FunnelStage }[], isTV?: boolean }) {
  if (!active || !payload?.length) return null;
  const s = payload[0].payload;
  return (
    <div className="bg-surface-hover border border-border rounded-xl shadow-xl p-3 flex flex-col gap-2 min-w-[180px]">
      <p className={cn(
        "font-bold text-on-surface",
        !isTV && "text-sm"
      )} style={{ fontSize: isTV ? `${TV.subtitle(isTV)}rem` : undefined }}>
        {s.displayName}
      </p>
      <div className="flex flex-col gap-1">
        <p className={cn("text-on-surface-secondary", !isTV && "text-xs")} style={{ fontSize: isTV ? `${TV.body(isTV)}rem` : undefined }}>
          Cards: <strong className="text-on-surface font-mono">{s.count}</strong>
        </p>
        {s.conversionFromPrev !== undefined && (
          <p className={cn("text-on-surface-secondary", !isTV && "text-xs")} style={{ fontSize: isTV ? `${TV.body(isTV)}rem` : undefined }}>
            Conv. etapa anterior: <strong className="text-[var(--brand)] font-mono">{s.conversionFromPrev.toFixed(0)}%</strong>
          </p>
        )}
      </div>
      <p className={cn(
        "text-on-surface-tertiary uppercase tracking-widest font-bold mt-1",
        !isTV && "text-[10px]"
      )} style={{ fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : undefined }}>
        Pipe {s.pipe}
      </p>
    </div>
  );
}

export default function FunnelChart({ funnel, isTV = false, setor = 'extensao' }: { funnel: FunnelStage[], isTV?: boolean, setor?: string }) {
  const isVestibular = setor === 'vestibular';
  const mainFunnel = funnel.filter((s) => s.phase !== 'perdido' && s.phase !== 'no-show' && s.phase !== 'reagendar');
  const sideStages = funnel.filter((s) => s.phase === 'perdido' || s.phase === 'no-show' || s.phase === 'reagendar');

  return (
    <div 
      className={cn("flex flex-col dashboard-surface h-full animate-fade-in", !isTV && "p-6")}
      style={{ padding: isTV ? `${TV.md(isTV)}px` : undefined }}
    >
      <div 
        className={cn("flex flex-col items-center text-center mt-1", !isTV && "mb-6")}
        style={{ marginBottom: isTV ? `${TV.sm(isTV)}px` : undefined }}
      >
        <span 
          className={cn("uppercase font-bold tracking-[0.18em] text-on-surface-secondary opacity-90", !isTV && "text-[10px] mb-1.5")}
          style={{ 
            fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : undefined,
            marginBottom: isTV ? `${TV.xs(isTV)}px` : undefined
          }}
        >
          {isVestibular ? 'Jornada do Candidato' : 'Funil de Vendas'}
        </span>
        <h2 
          className={cn("font-bold text-[var(--brand)] leading-tight tracking-tight uppercase", !isTV && "text-xl")}
          style={{ fontSize: isTV ? `${TV.title(isTV)}rem` : undefined }}
        >
          {isVestibular ? 'Fluxo do Pipeline' : 'Fluxo SDR → Closer'}
        </h2>
        
        {/* Legend */}
        <div 
          className={cn("flex mt-3", !isTV && "gap-5")}
          style={{ gap: isTV ? `${TV.sm(isTV)}px` : undefined }}
        >
          {[
            [isVestibular ? 'Início' : 'SDR', phaseColors.sdr], 
            [isVestibular ? 'Conversão' : 'Closer', phaseColors.closer]
          ].map(([label, color]) => (
            <span key={label} className="flex items-center gap-2 text-on-surface-secondary font-medium" 
              style={{ fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : '0.68rem' }}>
              <span 
                className={cn("rounded-sm inline-block shadow-sm")} 
                style={{ 
                  background: color as string,
                  width: Math.round(TV.v(10, 16, isTV)),
                  height: Math.round(TV.v(10, 16, isTV))
                }} 
              />
              {label}
            </span>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height={Math.round(TV.v(450, 800, isTV))}>
          <BarChart 
            data={mainFunnel} 
            margin={{ 
              top: Math.round(TV.v(40, 60, isTV)), 
              right: 10, 
              bottom: Math.round(TV.v(100, 120, isTV)), 
              left: 0 
            }}
          >
            <XAxis 
              dataKey="displayName" 
              tick={{ 
                fontSize: Math.round(TV.v(10, 16, isTV)), 
                fill: 'var(--color-on-surface)', 
                fontFamily: 'var(--font-sans)', 
                fontWeight: 700 
              }}
              angle={-35} 
              textAnchor="end" 
              interval={0}
              height={Math.round(TV.v(80, 120, isTV))}
              axisLine={{ stroke: 'var(--color-border)' }}
              tickLine={false}
            />
            <YAxis 
              tick={{ 
                fontSize: Math.round(TV.v(10, 15, isTV)), 
                fill: 'var(--color-on-surface-secondary)', 
                fontFamily: 'var(--font-mono)', 
                fontWeight: 600 
              }} 
              width={Math.round(TV.v(35, 50, isTV))}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip 
              content={<CustomTooltip isTV={isTV} />} 
              cursor={{ fill: 'var(--color-surface-hover)', opacity: 0.5 }} 
            />
            <Bar 
              dataKey="count" 
              radius={[8, 8, 0, 0]} 
              barSize={Math.round(TV.v(36, 78, isTV))} 
              isAnimationActive={!isTV}
            >
              {mainFunnel.map((s, i) => (
                <Cell 
                  key={i} 
                  fill={getBarColor(s)} 
                  fillOpacity={0.95} 
                  className="transition-all duration-300 hover:fill-opacity-100 cursor-pointer filter saturate-[1.2] brightness-[1.1]"
                />
              ))}
              <LabelList 
                dataKey="count" 
                position="top"
                offset={Math.round(TV.v(10, 25, isTV))}
                style={{ 
                  fontSize: Math.round(TV.v(12, 22, isTV)), 
                  fill: 'var(--color-on-surface)', 
                  fontFamily: 'var(--font-mono)', 
                  fontWeight: 900 
                }} 
              />
              {/* Custom Conversion Labels between bars */}
              {mainFunnel.map((s, i) => {
                if (i === 0 || !s.conversionFromPrev) return null;
                return (
                  <LabelList
                    key={`conv-${i}`}
                    dataKey="count"
                    content={(props: any) => {
                      const { x, y, height, index } = props;
                      if (index !== i) return null;
                      
                      const labelWidth = Math.round(TV.v(30, 65, isTV));
                      const labelHeight = Math.round(TV.v(18, 38, isTV));
                      
                      return (
                        <g>
                          <line 
                            x1={x - 5} y1={y + height / 2} 
                            x2={x - 20} y2={y + height / 2} 
                            stroke="var(--color-gold)" 
                            strokeWidth={isTV ? 4 : 2} 
                            strokeOpacity={0.6}
                          />
                          <rect 
                            x={x - (labelWidth + 5)} 
                            y={y + height / 2 - (labelHeight / 2)} 
                            width={labelWidth} 
                            height={labelHeight} 
                            rx={isTV ? 10 : 5} 
                            fill="var(--color-background)"
                            stroke="var(--color-gold)"
                            strokeWidth={isTV ? 3 : 1.5}
                            className="shadow-lg"
                          />
                          <text
                            x={x - (labelWidth / 2 + 5)}
                            y={y + height / 2 + (isTV ? 7 : 5)}
                            textAnchor="middle"
                            style={{ 
                              fontSize: isTV ? '18px' : '10px', 
                              fill: 'var(--color-on-surface)', 
                              fontWeight: 900, 
                              fontFamily: 'var(--font-mono)' 
                            }}
                          >
                            {s.conversionFromPrev?.toFixed(0)}%
                          </text>
                        </g>
                      );
                    }}
                  />
                );
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {sideStages.length > 0 && (
        <div 
          className={cn("flex justify-center border-t border-border-subtle", !isTV && "gap-5 pt-6")}
          style={{ 
            gap: isTV ? `${TV.sm(isTV)}px` : undefined,
            paddingTop: isTV ? `${TV.sm(isTV)}px` : undefined
          }}
        >
          {sideStages.map((s) => (
            <div key={s.phase} className="flex items-center gap-3 px-5 py-2.5 rounded-full bg-surface-variant/50 border border-border-subtle shadow-sm">
              <span 
                className={cn("rounded-full inline-block")} 
                style={{ 
                  background: getBarColor(s), 
                  boxShadow: `0 0 12px ${getBarColor(s)}66`,
                  width: Math.round(TV.v(8, 12, isTV)),
                  height: Math.round(TV.v(8, 12, isTV))
                }} 
              />
              <span className="font-semibold text-on-surface-secondary" style={{ fontSize: isTV ? `${TV.subtitle(isTV)}rem` : '0.8rem' }}>
                {s.displayName}:{' '}
                <strong className="font-mono text-on-surface" style={{ fontSize: isTV ? `${TV.body(isTV)}rem` : '0.9rem' }}>{s.count}</strong>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
