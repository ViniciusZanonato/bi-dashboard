'use client';

import { CourseStats } from '@/types/dashboard';
import { Users, Target, CheckCircle, TrendingUp, DollarSign } from 'lucide-react';
import { TV } from '@/lib/tv-scale';
import { cn } from '@/lib/utils';

interface CourseCycleCardProps {
  courses: CourseStats[];
  currentIndex: number;
  progress: number;
  isTV?: boolean;
}

export default function CourseCycleCard({ courses, currentIndex, progress, isTV = false }: CourseCycleCardProps) {
  if (courses.length === 0) {
    return (
      <div 
        className={cn("flex flex-col items-center justify-center rounded-xl border bg-[var(--color-bg-card)] border-[var(--color-border)] h-full min-h-[400px]", !isTV && "p-8")}
        style={{ padding: isTV ? `${TV.md(isTV)}px` : undefined }}
      >
        <p 
          className={cn("text-[var(--color-text-muted)] italic", !isTV && "text-sm")}
          style={{ fontSize: isTV ? `${TV.body(isTV)}rem` : undefined }}
        >
          Nenhum dado de curso disponível
        </p>
      </div>
    );
  }

  const currentCourse = courses[currentIndex];

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(value);
  };

  return (
    <div 
      className={cn("relative flex flex-col dashboard-surface overflow-hidden h-full", !isTV && "p-6")}
      style={{ padding: isTV ? `${TV.md(isTV)}px` : undefined }}
    >
      
      {/* Progress Bar (in flow) */}
      <div 
        className={cn("w-full flex gap-1 bg-[var(--color-bg-subtle)] -mt-2", !isTV && "h-1.5 mb-6")}
        style={{ 
          height: isTV ? `${Math.round(TV.v(6, 12, isTV))}px` : undefined,
          marginBottom: isTV ? `${TV.sm(isTV)}px` : undefined
        }}
      >
        {courses.map((_, idx) => (
          <div 
            key={idx} 
            className="h-full relative overflow-hidden"
            style={{ width: `${100 / courses.length}%`, background: 'rgba(255,255,255,0.05)' }}
          >
            {idx === currentIndex && (
              <div 
                className="absolute top-0 left-0 h-full bg-[var(--color-gold)] transition-all duration-100 ease-linear shadow-[0_0_8px_var(--color-gold)]"
                style={{ width: `${progress}%` }}
              />
            )}
            {idx < currentIndex && (
              <div className="absolute top-0 left-0 h-full w-full bg-[var(--color-gold)] opacity-30" />
            )}
          </div>
        ))}
      </div>

      {/* Header with Title & Course Indicator */}
      <div 
        className={cn("relative flex flex-col items-center text-center", !isTV && "mb-8")}
        style={{ marginBottom: isTV ? `${TV.sm(isTV)}px` : undefined }}
      >
        <span 
          className={cn("uppercase font-bold tracking-[0.18em] text-on-surface-secondary mb-1 opacity-90", !isTV && "text-[10px]")}
          style={{ fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : undefined }}
        >
          Performance por Curso
        </span>
        <h2 
          className={cn("font-bold text-[var(--brand)] leading-tight tracking-tight", !isTV && "text-2xl")}
          style={{ fontSize: isTV ? `${TV.title(isTV)}rem` : undefined }}
        >
          {currentCourse.displayName}
        </h2>
        <div 
          className={cn("absolute top-0 right-0 rounded-md bg-[var(--color-bg-subtle)] border border-[var(--color-border-subtle)] opacity-60", !isTV && "px-2 py-0.5")}
          style={{ 
            padding: isTV ? `${Math.round(TV.v(4, 16, isTV))}px ${Math.round(TV.v(8, 24, isTV))}px` : undefined 
          }}
        >
          <span 
            className={cn("font-mono text-[var(--color-text-secondary)]", !isTV && "text-[9px]")}
            style={{ fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : undefined }}
          >
            {String(currentIndex + 1).padStart(2, '0')} / {String(courses.length).padStart(2, '0')}
          </span>
        </div>
      </div>

      {/* Main Metrics Grid */}
      <div 
        className={cn("grid grid-cols-2 flex-grow", !isTV && "gap-5")}
        style={{ gap: isTV ? `${TV.sm(isTV)}px` : undefined }}
      >
        
        {/* Confirmados (Sales) */}
        <div 
          className={cn("flex flex-col items-center justify-center rounded-xl bg-[rgba(29,184,122,0.03)] border border-[rgba(29,184,122,0.08)]", !isTV && "p-4")}
          style={{ padding: isTV ? `${TV.sm(isTV)}px` : undefined }}
        >
          <div 
            className={cn("flex items-center gap-2 text-[var(--color-green)] opacity-90", !isTV && "mb-3")}
            style={{ marginBottom: isTV ? `${TV.sm(isTV)}px` : undefined }}
          >
            <CheckCircle size={Math.round(TV.v(14, 24, isTV))} />
            <span 
              className={cn("uppercase font-bold tracking-widest text-center", !isTV && "text-[9px]")}
              style={{ fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : undefined }}
            >
              Vendas (Ganhos)
            </span>
          </div>
          <span 
            className={cn("font-black text-[var(--color-text-primary)] font-mono leading-none", !isTV && "text-4xl")}
            style={{ fontSize: isTV ? `${TV.dataValue(isTV)}rem` : undefined }}
          >
            {currentCourse.sales}
          </span>
        </div>

        {/* Faturamento (Revenue) */}
        <div 
          className={cn("flex flex-col items-center justify-center rounded-xl bg-[rgba(200,151,58,0.03)] border border-[rgba(200,151,58,0.08)]", !isTV && "p-4")}
          style={{ padding: isTV ? `${TV.sm(isTV)}px` : undefined }}
        >
          <div 
            className={cn("flex items-center gap-2 text-[var(--color-gold)] opacity-90", !isTV && "mb-3")}
            style={{ marginBottom: isTV ? `${TV.sm(isTV)}px` : undefined }}
          >
            <DollarSign size={Math.round(TV.v(14, 24, isTV))} />
            <span 
              className={cn("uppercase font-bold tracking-widest text-center", !isTV && "text-[9px]")}
              style={{ fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : undefined }}
            >
              Faturamento
            </span>
          </div>
          <span 
            className={cn("font-black text-[var(--color-text-primary)] font-mono leading-none truncate w-full text-center", !isTV && "text-2xl")}
            style={{ fontSize: isTV ? `${TV.v(1.5, 3.2, isTV)}rem` : undefined }}
          >
            {formatCurrency(currentCourse.revenue)}
          </span>
        </div>

        {/* Leads */}
        <div 
          className={cn("flex flex-col items-center justify-center rounded-xl bg-[rgba(42,127,255,0.03)] border border-[rgba(42,127,255,0.08)]", !isTV && "p-4")}
          style={{ padding: isTV ? `${TV.sm(isTV)}px` : undefined }}
        >
          <div 
            className={cn("flex items-center gap-2 text-[var(--color-blue)] opacity-90", !isTV && "mb-1")}
            style={{ marginBottom: isTV ? `${TV.xs(isTV)}px` : undefined }}
          >
            <Users size={Math.round(TV.v(14, 24, isTV))} />
            <span 
              className={cn("uppercase font-bold tracking-widest text-center", !isTV && "text-[9px]")}
              style={{ fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : undefined }}
            >
              Leads Totais
            </span>
          </div>
          <div className="flex flex-col items-center w-full">
            <span 
              className={cn("font-black text-[var(--color-text-primary)] font-mono leading-none", !isTV && "text-3xl mb-4")}
              style={{ 
                fontSize: isTV ? `${TV.headline(isTV)}rem` : undefined,
                marginBottom: isTV ? `${TV.sm(isTV)}px` : undefined
              }}
            >
              {currentCourse.leads}
            </span>
            
            <div 
              className={cn("grid grid-cols-3 w-full border-t border-[rgba(42,127,255,0.1)]", !isTV && "pt-3")}
              style={{ paddingTop: isTV ? `${TV.sm(isTV)}px` : undefined }}
            >
              <div className="flex flex-col items-center">
                <span 
                  className={cn("text-[var(--color-text-secondary)] font-bold uppercase tracking-tighter mb-1", !isTV && "text-[8px]")}
                  style={{ fontSize: isTV ? `${TV.v(0.5, 1.0, isTV)}rem` : undefined }}
                >
                  LP
                </span>
                <span 
                  className={cn("font-bold text-[var(--color-text-primary)] font-mono", !isTV && "text-sm")}
                  style={{ fontSize: isTV ? `${TV.body(isTV)}rem` : undefined }}
                >
                  {currentCourse.leadsLandingPage}
                </span>
              </div>
              <div className="flex flex-col items-center border-x border-[rgba(42,127,255,0.1)]">
                <span 
                  className={cn("text-[var(--color-text-secondary)] font-bold uppercase tracking-tighter mb-1", !isTV && "text-[8px]")}
                  style={{ fontSize: isTV ? `${TV.v(0.5, 1.0, isTV)}rem` : undefined }}
                >
                  Meta
                </span>
                <span 
                  className={cn("font-bold text-[var(--color-text-primary)] font-mono", !isTV && "text-sm")}
                  style={{ fontSize: isTV ? `${TV.body(isTV)}rem` : undefined }}
                >
                  {currentCourse.leadsMetaAds}
                </span>
              </div>
              <div className="flex flex-col items-center">
                <span 
                  className={cn("text-[var(--color-text-secondary)] font-bold uppercase tracking-tighter mb-1", !isTV && "text-[8px]")}
                  style={{ fontSize: isTV ? `${TV.v(0.5, 1.0, isTV)}rem` : undefined }}
                >
                  Org
                </span>
                <span 
                  className={cn("font-bold text-[var(--color-text-primary)] font-mono", !isTV && "text-sm")}
                  style={{ fontSize: isTV ? `${TV.body(isTV)}rem` : undefined }}
                >
                  {currentCourse.leadsOrganic}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Conversão */}
        <div 
          className={cn("flex flex-col items-center justify-center rounded-xl bg-[rgba(124,92,232,0.03)] border border-[rgba(124,92,232,0.08)]", !isTV && "p-4")}
          style={{ padding: isTV ? `${TV.sm(isTV)}px` : undefined }}
        >
          <div 
            className={cn("flex items-center gap-2 text-[var(--color-purple)] opacity-90", !isTV && "mb-3")}
            style={{ marginBottom: isTV ? `${TV.sm(isTV)}px` : undefined }}
          >
            <TrendingUp size={Math.round(TV.v(14, 24, isTV))} />
            <span 
              className={cn("uppercase font-bold tracking-widest text-center", !isTV && "text-[9px]")}
              style={{ fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : undefined }}
            >
              Conversão
            </span>
          </div>
          <div className="flex items-baseline gap-1">
            <span 
              className={cn("font-black text-[var(--color-text-primary)] font-mono leading-none", !isTV && "text-3xl")}
              style={{ fontSize: isTV ? `${TV.headline(isTV)}rem` : undefined }}
            >
              {currentCourse.conversionRate.toFixed(1)}
            </span>
            <span 
              className={cn("font-bold text-[var(--color-text-secondary)] opacity-50", !isTV && "text-xs")}
              style={{ fontSize: isTV ? `${TV.subtitle(isTV)}rem` : undefined }}
            >
              %
            </span>
          </div>
        </div>

        {/* Ticket Médio */}
        <div 
          className={cn("col-span-2 flex flex-col items-center justify-center rounded-xl bg-[rgba(255,165,0,0.03)] border border-[rgba(255,165,0,0.08)]", !isTV && "p-4")}
          style={{ padding: isTV ? `${TV.sm(isTV)}px` : undefined }}
        >
          <div 
            className={cn("flex items-center gap-2 text-[var(--color-gold)] opacity-90", !isTV && "mb-3")}
            style={{ marginBottom: isTV ? `${TV.sm(isTV)}px` : undefined }}
          >
            <DollarSign size={Math.round(TV.v(14, 24, isTV))} />
            <span 
              className={cn("uppercase font-bold tracking-widest text-center", !isTV && "text-[9px]")}
              style={{ fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : undefined }}
            >
              Ticket Médio
            </span>
          </div>
          <span 
            className={cn("font-black text-[var(--color-text-primary)] font-mono leading-none truncate w-full text-center", !isTV && "text-2xl")}
            style={{ fontSize: isTV ? `${TV.v(1.5, 3.2, isTV)}rem` : undefined }}
          >
            {formatCurrency(currentCourse.averageTicket)}
          </span>
        </div>
      </div>

      {/* Footer */}
      <div 
        className={cn("border-t border-[var(--color-border-subtle)] flex items-center justify-center text-[var(--color-text-secondary)]", !isTV && "mt-8 pt-4 text-[11px]")}
        style={{ 
          marginTop: isTV ? `${TV.sm(isTV)}px` : undefined,
          paddingTop: isTV ? `${TV.sm(isTV)}px` : undefined,
          fontSize: isTV ? `${TV.eyebrow(isTV)}rem` : undefined
        }}
      >
        <div className="flex items-center gap-2 opacity-70">
          <Target size={Math.round(TV.v(12, 18, isTV))} className="text-[var(--color-gold)]" />
          <span className="tracking-wide">Reuniões Realizadas: <strong className="text-[var(--color-text-primary)] font-mono ml-1">{currentCourse.meetings}</strong></span>
        </div>
      </div>

    </div>
  );
}
