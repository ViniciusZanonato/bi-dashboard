'use client';

import React from 'react';
import { KPIData } from '@/types/dashboard';
import { KPICard } from './KPICard';
import { formatCompactCurrency } from '@/lib/dashboard/public-kpis';
import { DEFAULT_VESTIBULAR_META_TOTAL } from '@/lib/dashboard/vestibular-meta';

interface PublicKpiGridProps {
  kpis: KPIData;
  setor: 'extensao' | 'vestibular';
  metaTotal?: number;
  metaSourceLabel?: string;
  compact?: boolean;
}

function fmtInt(value: number) {
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(value || 0);
}

function fmtPct(value: number) {
  return `${(value || 0).toFixed(1)}%`;
}

export function PublicKpiGrid({
  kpis,
  setor,
  metaTotal = DEFAULT_VESTIBULAR_META_TOTAL,
  metaSourceLabel = 'Fallback interno',
  compact = false,
}: PublicKpiGridProps) {
  const isVestibular = setor === 'vestibular';
  const metaReached = metaTotal > 0 ? (kpis.closedSales / metaTotal) * 100 : 0;

  const cards = isVestibular
    ? [
        { title: 'Total de Leads', value: fmtInt(kpis.totalLeads), subtitle: compact ? undefined : 'Base filtrada do Vestibular', accent: true },
        {
          title: 'Contato Efetivado',
          value: fmtInt(kpis.meetingsDone),
          subtitle: compact ? undefined : 'Parcial · fase de contato/negociação/agendamento/matrícula ou lead_atendeu',
        },
        {
          title: 'Agendamento',
          value: fmtInt(kpis.meetingsScheduled),
          subtitle: compact ? undefined : 'Parcial · flag passou_por_agendada, fase atual ou histórico AGEND',
        },
        { title: 'Matrículas', value: fmtInt(kpis.closedSales), subtitle: compact ? undefined : 'Matrícula / Pré-Matrícula', accent: true },
        {
          title: 'Conversão Geral',
          value: fmtPct(kpis.conversionRate),
          subtitle: compact ? undefined : `Real: ${fmtPct(kpis.realConversionRate)} (Contato parcial -> Matr.) · Tráfego Pago: ${fmtPct(kpis.paidTrafficConversion)}`,
        },
        {
          title: 'Progresso Meta',
          value: `${metaReached.toFixed(0)}%`,
          subtitle: compact ? `${fmtInt(kpis.closedSales)} / ${fmtInt(metaTotal)}` : `${fmtInt(kpis.closedSales)} de ${fmtInt(metaTotal)} matrículas · Fonte: ${metaSourceLabel}`,
          accent: true,
        },
      ]
    : [
        { title: 'Total de Leads', value: fmtInt(kpis.totalLeads), subtitle: 'Leads no pipe SDR', accent: true },
        { title: 'Reuniões Agendadas', value: fmtInt(kpis.meetingsScheduled), subtitle: 'SDR + Closer' },
        { title: 'Reuniões Realizadas', value: fmtInt(kpis.meetingsDone), subtitle: 'Closer downstream' },
        { title: 'Vendas Fechadas', value: fmtInt(kpis.closedSales), subtitle: 'Cards na fase Ganho', accent: true },
        {
          title: 'Conversão Geral',
          value: fmtPct(kpis.conversionRate),
          subtitle: `Real: ${fmtPct(kpis.realConversionRate)} (Reun. -> Ganho) · Tráfego Pago: ${fmtPct(kpis.paidTrafficConversion)}`,
        },
        { title: 'Faturamento', value: kpis.totalRevenue > 0 ? formatCompactCurrency(kpis.totalRevenue) : '—', subtitle: 'Soma do valor negociado nos cards Ganho', accent: true },
      ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-4 mb-6">
      {cards.map((card) => (
        <KPICard
          key={card.title}
          title={card.title}
          value={card.value}
          subtitle={card.subtitle}
          isAccent={card.accent}
        />
      ))}
    </div>
  );
}
