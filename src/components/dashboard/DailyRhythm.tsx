'use client';

import { DailyRhythm } from '@/types/dashboard';
import { UserPlus, CheckCircle2, TrendingUp } from 'lucide-react';
import { TV } from '@/lib/tv-scale';

export default function DailyRhythmPanel({ 
  rhythm, 
  isTV = false, 
  compact = false, 
  setor = 'extensao' 
}: { 
  rhythm: DailyRhythm, 
  isTV?: boolean, 
  compact?: boolean, 
  setor?: string 
}) {
  const isVestibular = setor === 'vestibular';

  const metrics = [
    {
      key: 'newLeads' as const,
      label: 'Criados Hoje',
      sub: 'novos leads hoje',
      Icon: UserPlus,
      color: 'var(--color-blue)',
      dim: 'var(--color-blue-dim)',
    },
    {
      key: 'meetingsScheduled' as const,
      label: 'Agendados Hoje',
      sub: 'marcados hoje',
      Icon: TrendingUp,
      color: 'var(--color-teal)',
      dim: 'var(--color-teal-dim)',
    },
    {
      key: 'meetingsDone' as const,
      label: isVestibular ? 'Contatos Hoje' : 'Reuniões Hoje',
      sub: 'hoje',
      Icon: CheckCircle2,
      color: 'var(--color-green)',
      dim: 'var(--color-green-dim)',
    },
    {
      key: 'closedToday' as const,
      label: isVestibular ? 'Matrículas Hoje' : 'Vendas Hoje',
      sub: 'hoje',
      Icon: CheckCircle2,
      color: 'var(--color-gold)',
      dim: 'var(--color-gold-dim)',
    },
  ];

  const dateValue = rhythm.date.includes('T') ? rhythm.date : `${rhythm.date}T12:00:00`;
  const dateFormatted = new Date(dateValue).toLocaleDateString('pt-BR', {
    weekday: 'long', day: '2-digit', month: 'long',
  });

  if (compact) {
    return (
      <div 
        className="grid grid-cols-4 dashboard-surface bg-surface border-border"
        style={{ 
          padding: isTV ? `${TV.md(isTV)}px` : '1rem',
          gap: isTV ? `${TV.md(isTV)}px` : '1rem'
        }}
      >
        {metrics.map(({ key, label, Icon, color, dim }) => (
          <div 
            key={key} 
            className="flex items-center rounded-lg border border-border-subtle bg-surface-variant/50"
            style={{ 
              gap: isTV ? `${TV.md(isTV)}px` : '1rem',
              padding: isTV ? `${TV.sm(isTV)}px ${TV.md(isTV)}px` : '0.75rem 1rem'
            }}
          >
            <div className="flex items-center justify-center rounded-lg shrink-0"
              style={{ 
                width: Math.round(TV.v(32, 48, isTV)), 
                height: Math.round(TV.v(32, 48, isTV)), 
                background: dim, 
                color 
              }}>
              <Icon size={Math.round(TV.v(16, 24, isTV))} />
            </div>
            <div className="flex flex-col">
              <span className="font-bold uppercase tracking-widest text-on-surface-secondary"
                style={{ fontSize: isTV ? `${TV.dataLabel(isTV)}rem` : '0.82rem' }}>
                {label}
              </span>
              <span className="font-mono font-extrabold tabular-nums leading-none"
                style={{ fontSize: isTV ? `${TV.headline(isTV)}rem` : '1.7rem', color }}>
                {rhythm[key]}
              </span>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div 
      className="flex flex-col dashboard-surface h-full animate-fade-in bg-surface border-border"
      style={{ 
        padding: isTV ? `${TV.md(isTV)}px` : '1.25rem',
        gap: isTV ? `${TV.sm(isTV)}px` : '1rem'
      }}
    >
      <div 
        className="flex flex-col items-center text-center"
        style={{ marginBottom: isTV ? `${TV.xs(isTV)}px` : '0.5rem' }}
      >
        <span 
          className="uppercase font-bold tracking-[0.18em] text-on-surface-secondary opacity-90"
          style={{ 
            fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : '10px',
            marginBottom: isTV ? `${TV.xs(isTV)}px` : '0.375rem'
          }}
        >
          Ritmo do Dia
        </span>
        <h2 
          className="font-bold text-[var(--brand)] leading-tight tracking-tight capitalize"
          style={{ fontSize: isTV ? `${TV.subtitle(isTV)}rem` : '1.25rem' }}
        >
          {dateFormatted}
        </h2>
      </div>

      <div 
        className="grid grid-cols-2 flex-1"
        style={{ gap: isTV ? `${TV.sm(isTV)}px` : '1rem' }}
      >
        {metrics.map(({ key, label, sub, Icon, color, dim }) => (
          <div key={key}
            className="relative flex flex-col items-center justify-center text-center border border-border-subtle bg-surface-variant/40 rounded-2xl transition-all duration-300 hover:bg-surface-variant/60 hover:border-gold/20 group"
            style={{ 
              padding: isTV ? `${TV.sm(isTV)}px` : '1rem',
              gap: isTV ? `${TV.xs(isTV)}px` : '0.5rem'
            }}>
            
            <div className="absolute top-0 left-0 w-full h-1 opacity-40 transition-opacity group-hover:opacity-100"
              style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }} />

            <div className="flex items-center justify-center rounded-xl mb-1 shadow-sm" 
              style={{ 
                width: Math.round(TV.v(40, 58, isTV)), 
                height: Math.round(TV.v(40, 58, isTV)), 
                background: dim, 
                color 
              }}>
              <Icon size={Math.round(TV.v(16, 24, isTV))} />
            </div>

            <div className="flex flex-col items-center gap-1 z-10 w-full">
              <span className="font-bold tracking-widest uppercase text-on-surface-secondary"
                style={{ fontSize: isTV ? `${TV.dataLabel(isTV)}rem` : '0.85rem' }}>
                {label}
              </span>

              <span className="font-mono font-black text-on-surface leading-none tabular-nums tracking-tighter"
                style={{
                  fontSize: isTV ? `${TV.headline(isTV)}rem` : '2.4rem',
                }}>
                {rhythm[key]}
              </span>

              <p className="font-semibold text-on-surface-tertiary"
                style={{ fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : '0.85rem' }}>
                {sub}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
