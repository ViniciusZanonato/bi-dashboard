'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useData } from '@/contexts/DataContext';
import { KPICard } from '@/components/dashboard-bi/KPICard';
import { DashboardHeader } from '@/components/dashboard-bi/DashboardHeader';
import { DashboardFilterBar } from '@/components/dashboard';
import { getOfficialRevenueValue } from '@/lib/dashboard/revenue';
import { allOptionIds, buildFilterOptions, countRowsWithoutDate, currentSemesterStart, filterByDateRange, formatRangeLabel, hasActiveDateRange, toIsoDate } from '@/lib/dashboard/filters';
import {
  normalize,
  canonicalPhase,
  parseDate,
  isSaleExt,
  isSaleVest,
  isScheduled,
  isMeetingDone,
  formatCurrencyRounded,
} from '@/lib/consolidado/helpers';

type ConsolidatedLead = {
  id: string;
  sector: 'Extensão' | 'Vestibular';
  name: string;
  origin: string;
  campaign: string;
  course: string;
  adset: string;
  owner: string;
  phase: string;
  revenue: number;
  createdAt: string;
  updatedAt: string;
  raw: Record<string, any>;
};

function consolidatedLeadDate(row: ConsolidatedLead) {
  const ts = parseDate(row.createdAt || row.updatedAt);
  return ts ? new Date(ts) : null;
}

const isSale = (lead: ConsolidatedLead) => lead.sector === 'Extensão' ? isSaleExt(lead.phase) : isSaleVest(lead.phase);
const isPaidLead = (lead: ConsolidatedLead) => {
  const text = normalize(`${lead.origin} ${lead.campaign} ${lead.adset}`);
  return ['META ADS', 'LANDING PAGE', 'FACEBOOK', 'INSTAGRAM', 'WHATSAPP', 'ADS', 'PAGO'].some((marker) => text.includes(marker));
};

const isBlank = (value: unknown) => !String(value || '').trim();
const isOpenLead = (lead: ConsolidatedLead) => !isSale(lead) && !lead.phase.includes('PERDIDO');
const daysSinceUpdate = (lead: ConsolidatedLead) => {
  const ts = parseDate(lead.updatedAt || lead.createdAt);
  if (!ts) return null;
  return Math.max(0, Math.floor((Date.now() - ts) / 86400_000));
};

const MetricBars: React.FC<{ title: string; items: { name: string; value: number }[]; formatCurrency?: boolean }> = ({ title, items, formatCurrency }) => (
  <section className="panel p-6">
    <h2 style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink-0)', marginBottom: 16 }}>{title}</h2>
    <div className="space-y-2">
      {items.length > 0 ? items.map((item) => {
        const pct = Math.round((item.value / (items[0]?.value || 1)) * 100);
        return (
          <div key={item.name} className="space-y-1">
            <div className="flex justify-between text-xs">
              <span style={{ color: 'var(--ink-2)' }} className="truncate pr-2">{item.name}</span>
              <span style={{ color: 'var(--brand)', fontWeight: 600 }}>
                {formatCurrency ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(item.value) : item.value}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--line-2)' }}>
              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--brand)' }} />
            </div>
          </div>
        );
      }) : <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem dados.</p>}
    </div>
  </section>
);

const SectorComparisonTable: React.FC<{
  rows: {
    sector: string
    leads: number
    sales: number
    conversion: number
    revenue: number
    open: number
    stale14: number
    qualityScore: number
  }[]
}> = ({ rows }) => (
  <section className="panel p-6">
    <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-0)', marginBottom: 16 }}>Contexto operacional por setor</h2>
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <thead>
          <tr style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
            <th className="pb-3">Setor</th>
            <th className="pb-3 text-center">Leads</th>
            <th className="pb-3 text-center">Conversões</th>
            <th className="pb-3 text-right">Conversão</th>
            <th className="pb-3 text-right">Receita Ext.</th>
            <th className="pb-3 text-center">Abertos</th>
            <th className="pb-3 text-center">14+ dias</th>
            <th className="pb-3 text-right">Qualidade</th>
          </tr>
        </thead>
        <tbody className="text-sm">
          {rows.map((row) => (
            <tr key={row.sector} style={{ borderBottom: '1px solid var(--line)' }}>
              <td className="py-3 font-semibold" style={{ color: 'var(--ink-0)' }}>{row.sector}</td>
              <td className="py-3 text-center" style={{ color: 'var(--ink-1)' }}>{row.leads}</td>
              <td className="py-3 text-center font-bold" style={{ color: 'var(--ink-0)' }}>{row.sales}</td>
              <td className="py-3 text-right font-bold" style={{ color: 'var(--brand)' }}>{row.conversion.toFixed(1)}%</td>
              <td className="py-3 text-right" style={{ color: row.revenue > 0 ? 'var(--pos)' : 'var(--ink-3)' }}>{row.revenue > 0 ? formatCurrencyRounded(row.revenue) : '—'}</td>
              <td className="py-3 text-center" style={{ color: 'var(--ink-1)' }}>{row.open}</td>
              <td className="py-3 text-center" style={{ color: row.stale14 > 0 ? 'var(--warn)' : 'var(--ink-2)' }}>{row.stale14}</td>
              <td className="py-3 text-right font-bold" style={{ color: row.qualityScore >= 75 ? 'var(--pos)' : row.qualityScore >= 50 ? 'var(--warn)' : 'var(--neg)' }}>{row.qualityScore.toFixed(0)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </section>
);

export default function DashboardConsolidadoPage() {
  const { leads, leadsVestibular, isLoading, refreshData } = useData();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [fromDate, setFromDate] = useState<string>(toIsoDate(currentSemesterStart()));
  const [toDate, setToDate] = useState<string>('');
  const [selectedSetores, setSelectedSetores] = useState<Set<string>>(new Set());
  const [selectedCursos, setSelectedCursos] = useState<Set<string>>(new Set());
  const [selectedOrigens, setSelectedOrigens] = useState<Set<string>>(new Set());
  const [selectedCampanhas, setSelectedCampanhas] = useState<Set<string>>(new Set());
  const [selectedConjuntos, setSelectedConjuntos] = useState<Set<string>>(new Set());
  const [openFilter, setOpenFilter] = useState<string | null>(null);
  const hasDateFilter = hasActiveDateRange(fromDate, toDate);

  const mapped = useMemo<ConsolidatedLead[]>(() => [
    ...leads.map((l) => ({
      id: String(l.card_id || l.id || ''), sector: 'Extensão' as const,
      name: String(l.nome_lead || l.nome || 'Lead sem nome'),
      origin: String(l.origem_lead || l.campanha_de_origem || l.origem || 'Não informado'),
      campaign: String(l.campanha_de_origem || 'Não informado'),
      course: String(l.curso_etiqueta || l.curso_final || l.segmento || 'Não informado').split(/[|,;]+/)[0].trim() || 'Não informado',
      adset: String(l.conjunto_anuncios || 'Não informado'),
      owner: String(l.responsavel_closer || l.responsavel_sdr || l.vendedor || l.responsavel || 'Sem responsável'),
      phase: canonicalPhase(l.etapa_atual || l.fase),
      revenue: getOfficialRevenueValue(l),
      createdAt: String(l.data_criacao || ''),
      updatedAt: String(l.data_atualizacao || l.data_criacao || ''), raw: l as Record<string, any>,
    })),
    ...leadsVestibular.map((l) => ({
      id: String(l.card_id || l.id || ''), sector: 'Vestibular' as const,
      name: String(l.nome_lead || l.nome || 'Lead sem nome'),
      origin: String(l.origem_lead || l.campanha_de_origem || l.origem || 'Não informado'),
      campaign: String(l.campanha_de_origem || 'Não informado'),
      course: String(l.curso_final || l.curso_interesse || l.etiquetas || 'Não informado').split(/[|,;]+/)[0].trim() || 'Não informado',
      adset: String(l.conjunto_anuncios || 'Não informado'),
      owner: String(l.responsavel || l.consultor || l.vendedor || 'Sem responsável'),
      phase: canonicalPhase(l.etapa_atual || l.fase),
      revenue: 0,
      createdAt: String(l.data_criacao || ''),
      updatedAt: String(l.data_atualizacao || l.data_criacao || ''), raw: l as Record<string, any>,
    })),
  ], [leads, leadsVestibular]);

  const dateMapped = useMemo(
    () => filterByDateRange(mapped, fromDate, toDate, consolidatedLeadDate),
    [mapped, fromDate, toDate]
  );
  const excludedUndatedCount = useMemo(
    () => hasDateFilter ? countRowsWithoutDate(mapped, consolidatedLeadDate) : 0,
    [hasDateFilter, mapped]
  );
  const setorOptions = useMemo(() => buildFilterOptions(dateMapped, (row) => row.sector), [dateMapped]);
  const cursoOptions = useMemo(() => buildFilterOptions(dateMapped, (row) => row.course), [dateMapped]);
  const origemOptions = useMemo(() => buildFilterOptions(dateMapped, (row) => row.origin), [dateMapped]);
  const campanhaOptions = useMemo(() => buildFilterOptions(dateMapped, (row) => row.campaign), [dateMapped]);
  const conjuntoOptions = useMemo(() => buildFilterOptions(dateMapped, (row) => row.adset), [dateMapped]);

  useEffect(() => { if (selectedSetores.size === 0 && setorOptions.length > 0) setSelectedSetores(allOptionIds(setorOptions)); }, [setorOptions, selectedSetores.size]);
  useEffect(() => { if (selectedCursos.size === 0 && cursoOptions.length > 0) setSelectedCursos(allOptionIds(cursoOptions)); }, [cursoOptions, selectedCursos.size]);
  useEffect(() => { if (selectedOrigens.size === 0 && origemOptions.length > 0) setSelectedOrigens(allOptionIds(origemOptions)); }, [origemOptions, selectedOrigens.size]);
  useEffect(() => { if (selectedCampanhas.size === 0 && campanhaOptions.length > 0) setSelectedCampanhas(allOptionIds(campanhaOptions)); }, [campanhaOptions, selectedCampanhas.size]);
  useEffect(() => { if (selectedConjuntos.size === 0 && conjuntoOptions.length > 0) setSelectedConjuntos(allOptionIds(conjuntoOptions)); }, [conjuntoOptions, selectedConjuntos.size]);

  const filteredMapped = useMemo(() => {
    if (selectedSetores.size === 0 || selectedCursos.size === 0 || selectedOrigens.size === 0 || selectedCampanhas.size === 0 || selectedConjuntos.size === 0) return [];
    return dateMapped.filter((row) =>
      selectedSetores.has(row.sector) && selectedCursos.has(row.course) && selectedOrigens.has(row.origin) &&
      selectedCampanhas.has(row.campaign) && selectedConjuntos.has(row.adset)
    );
  }, [dateMapped, selectedSetores, selectedCursos, selectedOrigens, selectedCampanhas, selectedConjuntos]);
  const rangeLabel = formatRangeLabel(fromDate, toDate);

  const dataQuality = useMemo(() => {
    return {
      noOrigin: filteredMapped.filter((row) => isBlank(row.raw.origem_lead || row.raw.origem)).length,
      noCampaign: filteredMapped.filter((row) => isBlank(row.raw.campanha_de_origem)).length,
      noAdset: filteredMapped.filter((row) => isBlank(row.raw.conjunto_anuncios || row.raw.conjunto_nome || row.raw.adset_name)).length,
      noCity: filteredMapped.filter((row) => isBlank(row.raw.cidade || row.raw.cidade_lead)).length,
    };
  }, [filteredMapped]);

  const qualityScore = useMemo(() => {
    const totalChecks = filteredMapped.length * 4;
    if (totalChecks === 0) return 0;
    const missing = dataQuality.noOrigin + dataQuality.noCampaign + dataQuality.noAdset + dataQuality.noCity;
    return Math.max(0, ((totalChecks - missing) / totalChecks) * 100);
  }, [dataQuality, filteredMapped.length]);

  const sectorComparison = useMemo(() => {
    const sectors: Array<ConsolidatedLead['sector']> = ['Extensão', 'Vestibular'];
    return sectors.map((sector) => {
      const rows = filteredMapped.filter((lead) => lead.sector === sector);
      const sales = rows.filter(isSale);
      const open = rows.filter(isOpenLead);
      const missing = rows.reduce((acc, row) => {
        return acc +
          (isBlank(row.raw.origem_lead || row.raw.origem) ? 1 : 0) +
          (isBlank(row.raw.campanha_de_origem) ? 1 : 0) +
          (isBlank(row.raw.conjunto_anuncios || row.raw.conjunto_nome || row.raw.adset_name) ? 1 : 0) +
          (isBlank(row.raw.cidade || row.raw.cidade_lead) ? 1 : 0);
      }, 0);
      const checks = rows.length * 4;
      return {
        sector,
        leads: rows.length,
        sales: sales.length,
        conversion: rows.length > 0 ? (sales.length / rows.length) * 100 : 0,
        revenue: sector === 'Extensão' ? sales.reduce((acc, row) => acc + row.revenue, 0) : 0,
        open: open.length,
        stale14: open.filter((lead) => (daysSinceUpdate(lead) ?? 0) >= 14).length,
        qualityScore: checks > 0 ? ((checks - missing) / checks) * 100 : 0,
      };
    });
  }, [filteredMapped]);

  const sectorStopPhases = useMemo(() => {
    const grouped = filteredMapped.filter(isOpenLead).reduce<Record<string, { sector: string; phase: string; value: number }>>((acc, lead) => {
      const phase = lead.phase || 'SEM FASE';
      const key = `${lead.sector}__${phase}`;
      if (!acc[key]) acc[key] = { sector: lead.sector, phase, value: 0 };
      acc[key].value += 1;
      return acc;
    }, {});
    return Object.values(grouped)
      .sort((a, b) => b.value - a.value)
      .slice(0, 8)
      .map((row) => ({ name: `${row.sector} · ${row.phase}`, value: row.value }));
  }, [filteredMapped]);

  const attributionBySector = useMemo(() => {
    return (['Extensão', 'Vestibular'] as const).map((sector) => {
      const rows = filteredMapped.filter((lead) => lead.sector === sector);
      const missingCampaign = rows.filter((row) => isBlank(row.raw.campanha_de_origem)).length;
      const missingAdset = rows.filter((row) => isBlank(row.raw.conjunto_anuncios || row.raw.conjunto_nome || row.raw.adset_name)).length;
      return {
        sector,
        leads: rows.length,
        missingCampaign,
        missingAdset,
        paidTraceable: rows.filter(isPaidLead).length,
      };
    });
  }, [filteredMapped]);

  const groupedOriginSector = useMemo(() => {
    const grouped = filteredMapped.reduce<Record<string, any>>((acc, row) => {
      const key = `${row.origin}__${row.sector}`;
      if (!acc[key]) acc[key] = { origin: row.origin, sector: row.sector, leads: 0, sales: 0, meetings: 0, scheduled: 0, revenue: 0 };
      acc[key].leads += 1;
      if (isSale(row)) {
        acc[key].sales += 1;
        // Regra comercial: Vestibular não entra no faturamento do consolidado.
        // A leitura financeira aqui é exclusiva da Extensão, em valor negociado.
        if (row.sector === 'Extensão') acc[key].revenue += row.revenue;
      }
      if (isScheduled(row.phase, row.raw)) acc[key].scheduled += 1;
      if (isMeetingDone(row.phase, row.raw)) acc[key].meetings += 1;
      return acc;
    }, {});
    return Object.values(grouped).map((r) => ({ ...r, conversion: r.leads > 0 ? (r.sales / r.leads) * 100 : 0 })).sort((a: any, b: any) => b.leads - a.leads).slice(0, 20);
  }, [filteredMapped]);

  const stopPhases = useMemo(() => {
    const grouped = filteredMapped.filter((r) => !isSale(r)).reduce<Record<string, number>>((acc, r) => {
      acc[r.phase || 'SEM FASE'] = (acc[r.phase || 'SEM FASE'] || 0) + 1; return acc;
    }, {});
    return Object.entries(grouped).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 10);
  }, [filteredMapped]);

  const journey = useMemo(() => [
    { name: 'Novas oportunidades', value: filteredMapped.filter((r) => r.phase.includes('NOVAS') || r.phase.includes('OPORTUN')).length },
    { name: 'Contato', value: filteredMapped.filter((r) => r.phase.includes('CONTATO')).length },
    { name: 'Agendado', value: filteredMapped.filter((r) => r.phase.includes('AGEND')).length },
    { name: 'Realizado', value: filteredMapped.filter((r) => r.phase.includes('REALIZ')).length },
    { name: 'Negociação', value: filteredMapped.filter((r) => r.phase.includes('NEGOCI') || r.phase.includes('ATENCAO')).length },
    { name: 'Fechamento', value: filteredMapped.filter(isSale).length },
  ], [filteredMapped]);

  const trail = useMemo(() => [...filteredMapped].sort((a, b) => parseDate(b.updatedAt) - parseDate(a.updatedAt)).slice(0, 50), [filteredMapped]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshData();
    } finally {
      setIsRefreshing(false);
    }
  };

  if (isLoading) return (
    <div className="flex-1 flex items-center justify-center" style={{ background: 'var(--bg-0)' }}>
      <div className="animate-spin rounded-full h-10 w-10" style={{ border: '2px solid var(--line-2)', borderBottomColor: 'var(--brand)' }} />
    </div>
  );

  return (
    <div className="flex-1 overflow-auto px-6 pb-10" style={{ background: 'var(--bg-0)' }}>
      <DashboardHeader title="Dashboard Consolidado" subtitle="Diagnóstico operacional, qualidade dos dados e rastreabilidade entre Extensão e Vestibular. Receita Extensão usa sempre valor negociado." breadcrumb="OPERAÇÃO / CONSOLIDADO" onRefresh={handleRefresh} isRefreshing={isRefreshing} />

      <div className="mt-4">
        <DashboardFilterBar
          fromDate={fromDate}
          toDate={toDate}
          onDateChange={(from, to) => { setFromDate(from); setToDate(to); }}
          onSemester={() => { setFromDate(toIsoDate(currentSemesterStart())); setToDate(''); }}
          onAllDates={() => { setFromDate(''); setToDate(''); }}
          groups={[
            { key: 'setor', label: 'Setor', options: setorOptions, selectedIds: selectedSetores, onChange: setSelectedSetores, onSelectAll: () => setSelectedSetores(allOptionIds(setorOptions)), isOpen: openFilter === 'setor', onToggle: () => setOpenFilter(openFilter === 'setor' ? null : 'setor') },
            { key: 'curso', label: 'Curso', options: cursoOptions, selectedIds: selectedCursos, onChange: setSelectedCursos, onSelectAll: () => setSelectedCursos(allOptionIds(cursoOptions)), isOpen: openFilter === 'curso', onToggle: () => setOpenFilter(openFilter === 'curso' ? null : 'curso') },
            { key: 'origem', label: 'Origem', options: origemOptions, selectedIds: selectedOrigens, onChange: setSelectedOrigens, onSelectAll: () => setSelectedOrigens(allOptionIds(origemOptions)), isOpen: openFilter === 'origem', onToggle: () => setOpenFilter(openFilter === 'origem' ? null : 'origem') },
            { key: 'campanha', label: 'Campanha', options: campanhaOptions, selectedIds: selectedCampanhas, onChange: setSelectedCampanhas, onSelectAll: () => setSelectedCampanhas(allOptionIds(campanhaOptions)), isOpen: openFilter === 'campanha', onToggle: () => setOpenFilter(openFilter === 'campanha' ? null : 'campanha') },
            { key: 'conjunto', label: 'Conjunto', options: conjuntoOptions, selectedIds: selectedConjuntos, onChange: setSelectedConjuntos, onSelectAll: () => setSelectedConjuntos(allOptionIds(conjuntoOptions)), isOpen: openFilter === 'conjunto', onToggle: () => setOpenFilter(openFilter === 'conjunto' ? null : 'conjunto') },
          ]}
        />
        <p className="mt-2 text-right text-[11px]" style={{ color: 'var(--ink-3)' }}>{filteredMapped.length} leads · {rangeLabel}</p>
        {excludedUndatedCount > 0 ? (
          <p className="mt-1 text-right text-[11px]" style={{ color: 'var(--warn)' }}>
            {excludedUndatedCount} lead(s) sem data fora do período
          </p>
        ) : null}
      </div>

      <div className="mt-8 space-y-8">
        <section>
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-0)' }}>Saúde dos dados</h2>
              <p className="text-sm mt-1" style={{ color: 'var(--ink-2)' }}>
                Campos vazios que afetam leitura por origem, campanha, conjunto e geografia. Resultado comercial consolidado fica no Diretoria.
              </p>
            </div>
            <span className="px-2 py-1 rounded-lg text-[10px] uppercase tracking-widest" style={{ background: 'var(--bg-3)', border: '1px solid var(--line)', color: 'var(--ink-3)' }}>
              {filteredMapped.length} leads no escopo
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <KPICard title="Score qualidade" value={`${qualityScore.toFixed(0)}%`} subtitle="origem, campanha, conjunto e cidade" isAccent />
            <KPICard title="Sem origem" value={dataQuality.noOrigin} subtitle="lead sem origem preenchida" />
            <KPICard title="Sem campanha" value={dataQuality.noCampaign} subtitle="lead sem campanha preenchida" />
            <KPICard title="Sem conjunto" value={dataQuality.noAdset} subtitle="lead sem conjunto de anúncios preenchido" />
            <KPICard title="Sem cidade" value={dataQuality.noCity} subtitle="lead sem cidade preenchida" />
          </div>
        </section>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2">
            <SectorComparisonTable rows={sectorComparison} />
          </div>
          <MetricBars title="Gargalos por setor" items={sectorStopPhases} />
        </div>

        <section className="panel p-6">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-0)' }}>Rastreabilidade de mídia por setor</h2>
              <p className="text-sm mt-1" style={{ color: 'var(--ink-2)' }}>
                Valida se Extensão e Vestibular têm campanha/conjunto suficientes para leitura de Meta e origem paga.
              </p>
            </div>
            <span className="px-2 py-1 rounded-lg text-[10px] uppercase tracking-widest" style={{ background: 'var(--bg-3)', border: '1px solid var(--line)', color: 'var(--ink-3)' }}>
              separado por setor
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {attributionBySector.map((row) => (
              <div key={row.sector} className="rounded-xl p-4" style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
                <h3 className="text-sm font-semibold mb-3" style={{ color: 'var(--ink-0)' }}>{row.sector}</h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink-3)' }}>Leads rastreáveis</p>
                    <p className="text-xl font-bold" style={{ color: 'var(--brand)' }}>{row.paidTraceable}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink-3)' }}>Total do setor</p>
                    <p className="text-xl font-bold" style={{ color: 'var(--ink-0)' }}>{row.leads}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink-3)' }}>Sem campanha</p>
                    <p className="text-xl font-bold" style={{ color: row.missingCampaign > 0 ? 'var(--warn)' : 'var(--pos)' }}>{row.missingCampaign}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink-3)' }}>Sem conjunto</p>
                    <p className="text-xl font-bold" style={{ color: row.missingAdset > 0 ? 'var(--warn)' : 'var(--pos)' }}>{row.missingAdset}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 panel p-6">
            <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-0)', marginBottom: 16 }}>Cruzamento de origem (setor, avanço e parada)</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                    <th className="pb-3">Origem</th><th className="pb-3">Setor</th>
                    <th className="pb-3 text-center">Leads</th><th className="pb-3 text-center">Agend.</th>
                    <th className="pb-3 text-center">Realiz.</th><th className="pb-3 text-center">Vendas</th>
                    <th className="pb-3 text-right">Receita Ext.</th>
                    <th className="pb-3 text-right">Conversão</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {groupedOriginSector.map((row: any, idx: number) => (
                    <tr key={`${row.origin}-${row.sector}-${idx}`} style={{ borderBottom: '1px solid var(--line)' }}>
                      <td className="py-3" style={{ color: 'var(--ink-0)' }}>{row.origin}</td>
                      <td className="py-3" style={{ color: 'var(--ink-2)' }}>{row.sector}</td>
                      <td className="py-3 text-center" style={{ color: 'var(--ink-0)' }}>{row.leads}</td>
                      <td className="py-3 text-center" style={{ color: 'var(--ink-1)' }}>{row.scheduled}</td>
                      <td className="py-3 text-center" style={{ color: 'var(--ink-1)' }}>{row.meetings}</td>
                      <td className="py-3 text-center font-bold" style={{ color: 'var(--ink-0)' }}>{row.sales}</td>
                      <td className="py-3 text-right" style={{ color: 'var(--pos)', fontSize: 12 }}>{row.revenue > 0 ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(row.revenue) : '—'}</td>
                      <td className="py-3 text-right font-bold" style={{ color: 'var(--brand)' }}>{row.conversion.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <MetricBars title="Onde o lead para (fases abertas)" items={stopPhases} />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <MetricBars title="Desenrolar do lead (funil consolidado)" items={journey} />
          <section className="panel p-6 xl:col-span-2">
            <h2 style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink-0)', marginBottom: 16 }}>Rastreamento individual (origem → fase atual)</h2>
            <div className="overflow-x-auto max-h-[360px]">
              <table className="w-full text-left">
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                    <th className="pb-3">Lead</th><th className="pb-3">Setor</th><th className="pb-3">Origem</th>
                    <th className="pb-3">Campanha</th><th className="pb-3">Fase atual</th><th className="pb-3">Responsável</th>
                  </tr>
                </thead>
                <tbody className="text-xs">
                  {trail.map((lead, idx) => (
                    <tr key={`${lead.id}-${idx}`} style={{ borderBottom: '1px solid var(--line)' }}>
                      <td className="py-2" style={{ color: 'var(--ink-0)' }}>{lead.name}</td>
                      <td className="py-2" style={{ color: 'var(--ink-2)' }}>{lead.sector}</td>
                      <td className="py-2" style={{ color: 'var(--ink-2)' }}>{lead.origin}</td>
                      <td className="py-2" style={{ color: 'var(--ink-3)' }}>{lead.campaign}</td>
                      <td className="py-2" style={{ color: 'var(--brand)' }}>{lead.phase || 'SEM FASE'}</td>
                      <td className="py-2" style={{ color: 'var(--ink-2)' }}>{lead.owner}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
