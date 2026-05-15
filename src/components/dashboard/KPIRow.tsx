'use client';

import { TV } from '@/lib/tv-scale';
import { KPIData } from '@/types/dashboard';
import KPICard from './KPICard';
import { cn } from '@/lib/utils';
import { DEFAULT_VESTIBULAR_META_TOTAL } from '@/lib/dashboard/vestibular-meta';
import {
  Target, CalendarCheck, CheckCircle2, TrendingUp, BarChart3, DollarSign,
} from 'lucide-react';

function formatCurrency(v: number): string {
  const truncate = (value: number, decimals: number) => {
    const factor = 10 ** decimals;
    return Math.trunc(value * factor) / factor;
  };

  if (v >= 1_000_000) {
    const milhoes = truncate(v / 1_000_000, 2);
    return `R$ ${milhoes.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}Mi`;
  }

  if (v >= 1_000) {
    const milhares = truncate(v / 1_000, 1);
    return `R$ ${milhares.toLocaleString('pt-BR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })}k`;
  }

  return `R$ ${Math.trunc(v).toLocaleString('pt-BR')}`;
}

export default function KPIRow({
  kpis,
  isTV = false,
  setor = 'extensao',
  metaTotal = DEFAULT_VESTIBULAR_META_TOTAL,
}: {
  kpis: KPIData
  isTV?: boolean
  setor?: string
  metaTotal?: number
}) {
  const isVestibular = setor === 'vestibular';
  const resolvedMetaTotal = metaTotal > 0 ? metaTotal : DEFAULT_VESTIBULAR_META_TOTAL;
  const metaReached = resolvedMetaTotal > 0 ? (kpis.closedSales / resolvedMetaTotal) * 100 : 0;

  const iconSize = isTV ? Math.round(32 * TV.getDynamicScale(isTV)) : 15;

  const kpiColors = [
    { color: 'var(--color-blue)', dim: 'var(--color-blue-dim)' },
    { color: 'var(--color-purple)', dim: 'var(--color-purple-dim)' },
    { color: 'var(--color-green)', dim: 'var(--color-green-dim)' },
    { color: 'var(--color-gold)', dim: 'var(--color-gold-dim)' },
    { color: 'var(--color-teal)', dim: 'var(--color-teal-dim)' },
    { color: 'var(--color-blue)', dim: 'var(--color-blue-dim)' },
  ];

  const cards = [
    {
      title: 'Total de Leads',
      value: kpis.totalLeads.toLocaleString('pt-BR'),
      subtitle: isVestibular ? 'Leads Vestibular' : 'Leads no pipe SDR',
      icon: <Target size={iconSize} />,
      ...kpiColors[0],
    },
    {
      title: isVestibular ? 'Agendamento' : 'Reuniões Agendadas',
      value: kpis.meetingsScheduled.toLocaleString('pt-BR'),
      subtitle: isVestibular ? 'Fase: Agendado' : 'SDR + Closer',
      icon: <CalendarCheck size={iconSize} />,
      ...kpiColors[1],
    },
    {
      title: isVestibular ? 'Contato Efetivado' : 'Reuniões Realizadas',
      value: kpis.meetingsDone.toLocaleString('pt-BR'),
      subtitle: isVestibular ? 'Leads em Atendimento' : 'Closer — downstream',
      icon: <CheckCircle2 size={iconSize} />,
      ...kpiColors[2],
    },
    {
      title: isVestibular ? 'Matrículas' : 'Vendas Fechadas',
      value: kpis.closedSales.toLocaleString('pt-BR'),
      subtitle: isVestibular ? 'Matrícula / Pré-Matrícula' : 'Cards na fase Ganho',
      icon: <TrendingUp size={iconSize} />,
      ...kpiColors[3],
    },
    {
      title: 'Conversão Geral',
      value: `${kpis.conversionRate.toFixed(1)}%`,
      subtitle: (
        <div className="flex flex-col gap-0.5">
          <span>Real: {kpis.realConversionRate.toFixed(1)}% ({isVestibular ? 'Cont. → Matr.' : 'Reun. → Ganho'})</span>
          <span className="text-on-surface-secondary font-semibold">Tráfego Pago: {kpis.paidTrafficConversion.toFixed(1)}%</span>
        </div>
      ),
      icon: <BarChart3 size={iconSize} />,
      ...kpiColors[4],
    },
    {
      title: isVestibular ? 'Progresso Meta' : 'Faturamento',
      value: isVestibular ? `${metaReached.toFixed(0)}%` : (kpis.totalRevenue > 0 ? formatCurrency(kpis.totalRevenue) : '—'),
      subtitle: isVestibular ? (
          <div className="flex flex-col gap-2 w-full min-w-[120px]">
            <div className="h-1.5 w-full bg-surface-variant rounded-full overflow-hidden">
             <div
               className="h-full bg-gold transition-all duration-1000"
               style={{ width: `${Math.min(metaReached, 100)}%` }}
             />
            </div>
          <span>{kpis.closedSales} de {resolvedMetaTotal} matrículas</span>
        </div>
      ) : 'Soma do valor negociado nos cards Ganho',
      icon: isVestibular ? <Target size={iconSize} /> : <DollarSign size={iconSize} />,
      ...kpiColors[5],
    },
  ];

  const orderedCards = isVestibular
    ? [cards[0], cards[2], cards[1], cards[3], cards[4], cards[5]]
    : cards;

  return (
    <div 
      className={cn(
        "grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6",
      )} 
      style={{ gap: `${isTV ? TV.sm(isTV) : TV.md(isTV)}px` }}
    >
      {orderedCards.map((c, i) => (
        <KPICard key={c.title} {...c} isTV={isTV} stagger={i + 1} />
      ))}
    </div>
  );
}

