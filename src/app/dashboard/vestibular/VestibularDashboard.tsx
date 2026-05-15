'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { useData } from '@/contexts/DataContext';
import { RSCitiesHeatMap } from '@/components/dashboard-bi/RSCitiesHeatMap';
import { PublicKpiGrid } from '@/components/dashboard-bi/PublicKpiGrid';
import { KPICard } from '@/components/dashboard-bi/KPICard';
import { DashboardFilterBar, Badge } from '@/components/dashboard';
import { buildVestibularKpis } from '@/lib/dashboard/public-kpis';
import { VESTIBULAR_FRONT_GOALS, normalizeVestibularFrontKey, resolveVestibularMeta } from '@/lib/dashboard/vestibular-meta';
import {
  normalize,
  isYes,
  parseDate,
  phaseOf,
  nameOf,
  courseOf,
  originOf,
  dateOf,
  isScheduled,
  isNegotiating,
  isEnrolled,
  fmtDM,
  timeAgo,
  toIsoDate,
  currentSemesterStart,
  countRowsWithoutDate,
  filterByDateRange,
  formatRangeLabel,
  hasActiveDateRange,
  ORIGIN_COLORS,
} from '@/lib/vestibular/helpers';
import { allOptionIds, buildFilterOptions, leadAdset, leadCampaign } from '@/lib/dashboard/filters';
import { uniqueOwnerNames } from '@/lib/owners';

const fmtCount = (value: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(value);

// ─── Helpers ──────────────────────────────────────────────────────────────────

const buildLeadTrend = (leads: any[], fromDate: string, toDate: string) => {
  const fromTs = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : -Infinity
  const toTs = toDate ? new Date(`${toDate}T23:59:59`).getTime() : Infinity
  
  const grouped: Record<string, Record<string, number>> = {}
  
  leads.forEach(l => {
    const d = parseDate(l.data_criacao) || parseDate(l.data_atualizacao)
    if (!d) return
    
    const t = d.getTime()
    if (t < fromTs || t > toTs) return
    
    const dateKey = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
    if (!grouped[dateKey]) grouped[dateKey] = { landingPage: 0, metaAds: 0, organic: 0, other: 0 }
    
    const origin = normalize(originOf(l))
    if (origin.includes('LANDING')) grouped[dateKey].landingPage++
    else if (origin.includes('META') || origin.includes('WHATSAPP') || origin.includes('FACEBOOK')) grouped[dateKey].metaAds++
    else if (origin.includes('ORGANICO') || origin.includes('ORGANIC')) grouped[dateKey].organic++
    else grouped[dateKey].other++
  })
  
  const all = Object.entries(grouped)
    .sort((a, b) => {
      const [dayA, monthA] = a[0].split('/')
      const [dayB, monthB] = b[0].split('/')
      const dateA = new Date(new Date().getFullYear(), Number(monthA) - 1, Number(dayA))
      const dateB = new Date(new Date().getFullYear(), Number(monthB) - 1, Number(dayB))
      return dateA.getTime() - dateB.getTime()
    })
    .map(([date, counts]) => ({
      date,
      landingPage: counts.landingPage,
      metaAds: counts.metaAds,
      organic: counts.organic,
      other: counts.other || 0,
    }))
  
  return {
    all,
    byCourse: {},
    courseNames: {}
  }
}

const historyPhases = (lead: any): string[] => {
  const raw = lead.phases_history_json
  if (!raw) return []
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (!Array.isArray(parsed)) return []
    return parsed
      .map((entry) => normalize(entry?.phase?.name || entry?.phase || entry?.name || ''))
      .filter(Boolean)
  } catch {
    return []
  }
}

const reachedPhase = (lead: any, matcher: string) => {
  const phase = phaseOf(lead)
  if (phase.includes(matcher)) return true
  return historyPhases(lead).some((item) => item.includes(matcher))
}

const buildFunnel = (leads: any[]) => {
  const PHASES = ['Novo Lead', 'Contato Realizado', 'Agendado', 'Prova Realizada', 'Em Negociação', 'Matriculado']

  const currentPhaseOf = (lead: any): string | null => {
    const phase = phaseOf(lead)
    if (phase.includes('PERDIDO') || phase.includes('REAGENDAR')) return null
    if (isEnrolled(lead)) return 'Matriculado'
    if (phase.includes('NEGOCI')) return 'Em Negociação'
    if (phase.includes('PROVA') || phase.includes('REALIZADA') || isYes(lead.passou_por_realizada)) return 'Prova Realizada'
    if (phase.includes('AGEND')) return 'Agendado'
    if (phase.includes('CONTATO')) return 'Contato Realizado'
    return 'Novo Lead'
  }

  const currentCounts = leads.reduce<Record<string, number>>((acc, lead) => {
    const phase = currentPhaseOf(lead)
    if (!phase) return acc
    acc[phase] = (acc[phase] || 0) + 1
    return acc
  }, {})
  
  // Mapeamento de fases para detecção
  const phaseMatchers = {
    'Novo Lead': () => true, // Todos começam como Novo Lead
    'Contato Realizado': (l: any) => reachedPhase(l, 'CONTATO') || isScheduled(l) || isYes(l.lead_atendeu),
    'Agendado': (l: any) => isScheduled(l) || reachedPhase(l, 'AGEND'),
    'Prova Realizada': (l: any) => reachedPhase(l, 'PROVA') || reachedPhase(l, 'REALIZADA') || isYes(l.passou_por_realizada),
    'Em Negociação': (l: any) => isNegotiating(l) || reachedPhase(l, 'NEGOCI'),
    'Matriculado': (l: any) => isEnrolled(l),
  }
  
  // Calcular quantos leads passaram por cada fase (histórico)
  const steps = PHASES.map((phase, idx) => {
    const countPassedThrough = leads.filter(phaseMatchers[phase as keyof typeof phaseMatchers]).length
    const nextPhase = PHASES[idx + 1]
    const countPassedThroughNext = nextPhase 
      ? leads.filter(phaseMatchers[nextPhase as keyof typeof phaseMatchers]).length 
      : 0
    
    const conversionToNext = countPassedThrough > 0 
      ? (countPassedThroughNext / countPassedThrough) * 100 
      : 0
    
    return {
      label: phase,
      countAtPhase: currentCounts[phase] || 0,
      countPassedThroughHistorical: countPassedThrough,
      countPassedThroughNext,
      conversionToNext,
    }
  }).filter(s => s.countPassedThroughHistorical > 0)
  
  return steps
}

const buildLossReasons = (leads: any[]) => {
  const lostLeads = leads.filter(l => normalize(phaseOf(l)).includes('PERDIDO'))
  const grouped = lostLeads.reduce<Record<string, number>>((acc, l) => {
    const reason = String(l.motivo_perda || l.motivo || 'Não informado').trim()
    acc[reason] = (acc[reason] || 0) + 1
    return acc
  }, {})
  
  return Object.entries(grouped)
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
}

const buildCategoryBreakdown = (leads: any[], getter: (lead: any) => string, limit = 6) => {
  const grouped = leads.reduce<Record<string, number>>((acc, lead) => {
    const key = getter(lead).trim() || 'Não informado'
    acc[key] = (acc[key] || 0) + 1
    return acc
  }, {})

  return Object.entries(grouped)
    .map(([name, value]) => ({ name, value }))
    .filter((item) => item.name !== 'Não informado')
    .sort((a, b) => b.value - a.value)
    .slice(0, limit)
}

// Ranking de consultores por leads
const buildRanking = (leads: any[]) => {
  const grouped = leads.reduce<Record<string, { count: number; enrolled: number }>>((acc, l) => {
    const consultores = uniqueOwnerNames([l.consultor || l.responsavel])
    const owners = consultores.length > 0 ? consultores : ['Sem consultor']
    const weight = 1 / owners.length
    const enrolledWeight = isEnrolled(l) ? weight : 0

    owners.forEach((consultor) => {
      if (!acc[consultor]) acc[consultor] = { count: 0, enrolled: 0 }
      acc[consultor].count += weight
      acc[consultor].enrolled += enrolledWeight
    })
    return acc
  }, {})
  
  return Object.entries(grouped)
    .map(([consultor, stats]) => ({ consultor, ...stats }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)
}

// Mapa de cidades - TODAS as cidades com dados para RSCitiesHeatMap
const buildCitiesMap = (leads: any[]) => {
  const grouped = leads.reduce<Record<string, { leads: number; enrolled: number }>>((acc, l) => {
    const city = String(l.cidade || l.cidade_lead || 'Não informado').trim()
    if (!acc[city]) acc[city] = { leads: 0, enrolled: 0 }
    acc[city].leads++
    if (isEnrolled(l)) acc[city].enrolled++
    return acc
  }, {})
  
  return Object.entries(grouped)
    .map(([city, { leads: leadsCount, enrolled }]) => ({
      city,
      leads: leadsCount,
      sales: enrolled,
      conversion: leadsCount > 0 ? (enrolled / leadsCount) * 100 : 0
    }))
    .sort((a, b) => b.leads - a.leads)
}

// Performance por frente/origem
const campaignOf = (lead: any) => leadCampaign(lead);
const adsetOf = (lead: any) => leadAdset(lead);

const frontOf = (lead: any) => {
  const text = normalize(`${originOf(lead)} ${campaignOf(lead)} ${String(lead.campanha_de_origem || '')}`);
  if (text.includes('INDIQUE') || text.includes('INDICACAO')) return 'Indique e Ganhe';
  if (text.includes('TRANSFER')) return 'Transferência';
  if (text.includes('EVENT')) return 'Eventos';
  if (text.includes('ANTIGO') || text.includes('BASE') || text.includes('REATIV')) return 'Contato Antigo';
  if (text.includes('ORGANIC') || text.includes('ORGANICO')) return 'Orgânico';
  if (text.includes('META') || text.includes('FACEBOOK') || text.includes('INSTAGRAM') || text.includes('ADS') || text.includes('PAGO') || text.includes('LANDING')) return 'Tráfego Pago';
  return originOf(lead) || 'Não informado';
}

const buildPerformance = (leads: any[], frontGoals: Record<string, number>) => {
  const grouped = leads.reduce<Record<string, { totalLeads: number; scheduled: number; enrolled: number }>>((acc, l) => {
    const front = frontOf(l)
    if (!acc[front]) acc[front] = { totalLeads: 0, scheduled: 0, enrolled: 0 }
    acc[front].totalLeads++
    if (isScheduled(l)) acc[front].scheduled++
    if (isEnrolled(l)) acc[front].enrolled++
    return acc
  }, {})

  const rows = Object.entries(grouped)
    .map(([segment, { totalLeads, scheduled, enrolled }]) => ({
      segment,
      totalLeads,
      scheduledLeads: scheduled,
      convertedLeads: enrolled,
      conversionRate: totalLeads > 0 ? (enrolled / totalLeads) * 100 : 0,
      meta: frontGoals[normalizeVestibularFrontKey(segment)] || 0,
      reachedPercentage: frontGoals[normalizeVestibularFrontKey(segment)] > 0 ? (enrolled / frontGoals[normalizeVestibularFrontKey(segment)]) * 100 : 0
    }))
  VESTIBULAR_FRONT_GOALS.forEach((front) => {
    if (!rows.some((row) => normalizeVestibularFrontKey(row.segment) === front.key) && (frontGoals[front.key] || 0) > 0) {
      rows.push({ segment: front.label, totalLeads: 0, scheduledLeads: 0, convertedLeads: 0, conversionRate: 0, meta: frontGoals[front.key] || 0, reachedPercentage: 0 });
    }
  });
  return rows.sort((a, b) => b.totalLeads - a.totalLeads || b.meta - a.meta)
}

const sameCalendarDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

const buildAgendaStats = (leads: any[]) => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const tomorrow = new Date(today.getTime() + 86400_000)

  let todayCount = 0
  let tomorrowCount = 0
  leads.forEach((lead) => {
    if (!isScheduled(lead)) return
    const date = dateOf(lead)
    if (!date) return
    if (sameCalendarDay(date, today)) todayCount += 1
    if (sameCalendarDay(date, tomorrow)) tomorrowCount += 1
  })

  return { today: todayCount, tomorrow: tomorrowCount }
}

const buildAttemptStats = (leads: any[]) => {
  const attempts = (lead: any) => parseInt(String(lead.qtd_tentativas || '0'), 10) || 0
  const enrolled = leads.filter(isEnrolled)
  const totalAttemptsEnrolled = enrolled.reduce((acc, lead) => acc + attempts(lead), 0)
  const highAttemptsNoAnswer = leads.filter((lead) => attempts(lead) >= 3 && !isYes(lead.lead_atendeu) && !isEnrolled(lead)).length
  const answeredFilled = leads.filter((lead) => String(lead.lead_atendeu || '').trim()).length

  return {
    enrolledCount: enrolled.length,
    attemptsPerEnrollment: enrolled.length > 0 ? totalAttemptsEnrolled / enrolled.length : 0,
    highAttemptsNoAnswer,
    answerCoverage: leads.length > 0 ? (answeredFilled / leads.length) * 100 : 0,
    answeredFilled,
  }
}

export function VestibularDashboard() {
  const { leadsVestibular, config, tvSettings, isLoading } = useData();
  const [fromDate, setFromDate] = useState<string>(toIsoDate(currentSemesterStart()));
  const [toDate, setToDate] = useState<string>('');
  const [selectedCursos, setSelectedCursos] = useState<Set<string>>(new Set());
  const [selectedOrigens, setSelectedOrigens] = useState<Set<string>>(new Set());
  const [selectedCampanhas, setSelectedCampanhas] = useState<Set<string>>(new Set());
  const [selectedConjuntos, setSelectedConjuntos] = useState<Set<string>>(new Set());
  const [openFilter, setOpenFilter] = useState<string | null>(null);
  const hasDateFilter = hasActiveDateRange(fromDate, toDate);

  const dateScope = useMemo(
    () => filterByDateRange(leadsVestibular, fromDate, toDate),
    [leadsVestibular, fromDate, toDate]
  );
  const excludedUndatedCount = useMemo(
    () => hasDateFilter ? countRowsWithoutDate(leadsVestibular) : 0,
    [hasDateFilter, leadsVestibular]
  );

  const cursoOptions = useMemo(() => buildFilterOptions(dateScope, courseOf), [dateScope]);
  const origemOptions = useMemo(() => buildFilterOptions(dateScope, originOf), [dateScope]);
  const campanhaOptions = useMemo(() => buildFilterOptions(dateScope, campaignOf), [dateScope]);
  const conjuntoOptions = useMemo(() => buildFilterOptions(dateScope, adsetOf), [dateScope]);

  useEffect(() => { if (selectedCursos.size === 0 && cursoOptions.length > 0) setSelectedCursos(allOptionIds(cursoOptions)); }, [cursoOptions, selectedCursos.size]);
  useEffect(() => { if (selectedOrigens.size === 0 && origemOptions.length > 0) setSelectedOrigens(allOptionIds(origemOptions)); }, [origemOptions, selectedOrigens.size]);
  useEffect(() => { if (selectedCampanhas.size === 0 && campanhaOptions.length > 0) setSelectedCampanhas(allOptionIds(campanhaOptions)); }, [campanhaOptions, selectedCampanhas.size]);
  useEffect(() => { if (selectedConjuntos.size === 0 && conjuntoOptions.length > 0) setSelectedConjuntos(allOptionIds(conjuntoOptions)); }, [conjuntoOptions, selectedConjuntos.size]);

  const filteredScope = useMemo(() => {
    if (selectedCursos.size === 0 || selectedOrigens.size === 0 || selectedCampanhas.size === 0 || selectedConjuntos.size === 0) return [];
    return dateScope.filter((lead) =>
      selectedCursos.has(courseOf(lead)) &&
      selectedOrigens.has(originOf(lead)) &&
      selectedCampanhas.has(campaignOf(lead)) &&
      selectedConjuntos.has(adsetOf(lead))
    );
  }, [dateScope, selectedCursos, selectedOrigens, selectedCampanhas, selectedConjuntos]);

  const scope = filteredScope;
  const rangeLabel = formatRangeLabel(fromDate, toDate);
  const metaInfo = useMemo(() => resolveVestibularMeta(config, tvSettings), [config, tvSettings]);

  const stats = useMemo(() => {
    const list = scope;
    const totalLeads = list.length;
    const inscricoesConfirmadas = list.filter(isEnrolled).length;
    const pctMeta = metaInfo.total > 0 ? (inscricoesConfirmadas / metaInfo.total) * 100 : 0;
    const now = new Date();
    const in7 = new Date(now.getTime() + 7 * 86400_000);
    const provasSemana = list.filter((l) => {
      if (!isScheduled(l)) return false;
      const d = dateOf(l);
      return d && d >= now && d <= in7;
    }).length;
    const agendadasTotal = list.filter(isScheduled).length;
    const atendidos = list.filter((lead) => isYes(lead.lead_atendeu)).length;
    const tentativas = list.reduce((sum, lead) => sum + (parseInt(String(lead.qtd_tentativas || ''), 10) || 0), 0);
    const emNegociacao = list.filter(isNegotiating).length;
    const conversao = totalLeads > 0 ? (inscricoesConfirmadas / totalLeads) * 100 : 0;
    const taxaAtendimento = totalLeads > 0 ? (atendidos / totalLeads) * 100 : 0;
    const taxaAgendamento = totalLeads > 0 ? (agendadasTotal / totalLeads) * 100 : 0;
    const mediaTentativas = totalLeads > 0 ? tentativas / totalLeads : 0;
    return {
      totalLeads,
      inscricoesConfirmadas,
      pctMeta,
      provasSemana,
      agendadasTotal,
      atendidos,
      emNegociacao,
      conversao,
      taxaAtendimento,
      taxaAgendamento,
      mediaTentativas,
    };
  }, [metaInfo.total, scope]);

  const publicKpis = useMemo(() => buildVestibularKpis(scope), [scope]);

  const agenda14 = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days: { date: Date; count: number }[] = [];
    for (let i = 0; i < 14; i++) {
      const d = new Date(today.getTime() + i * 86400_000);
      days.push({ date: d, count: 0 });
    }
    scope.forEach((l) => {
      if (!isScheduled(l)) return;
      const d = dateOf(l);
      if (!d) return;
      const day = days.find(
        (x) =>
          x.date.getDate() === d.getDate() &&
          x.date.getMonth() === d.getMonth() &&
          x.date.getFullYear() === d.getFullYear()
      );
      if (day) day.count += 1;
    });
    return days;
  }, [scope]);

  const agendaTotal = agenda14.reduce((a, b) => a + b.count, 0);
  const agendaMax = Math.max(1, ...agenda14.map((d) => d.count));

  const origens = useMemo(() => {
    const grouped = scope.reduce<Record<string, number>>((acc, l) => {
      const k = originOf(l);
      acc[k] = (acc[k] || 0) + 1;
      return acc;
    }, {});
    const total = scope.length || 1;
    return Object.entries(grouped)
      .map(([name, value]) => ({ name, value, pct: (value / total) * 100 }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
  }, [scope]);

  const cursos = useMemo(() => {
    const grouped = scope.reduce<Record<string, number>>((acc, l) => {
      const k = courseOf(l);
      acc[k] = (acc[k] || 0) + 1;
      return acc;
    }, {});
    const total = scope.length || 1;
    return Object.entries(grouped)
      .map(([name, value]) => ({ name, value, pct: (value / total) * 100 }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [scope]);

  const proximas = useMemo(() => {
    const enriched = scope.map((l) => ({
      name: nameOf(l),
      curso: courseOf(l),
      data: dateOf(l),
      origem: originOf(l),
      fase: String(l.etapa_atual || l.fase || '—'),
      ultimaInteracao: parseDate(l.data_atualizacao),
      scheduled: isScheduled(l),
      negotiating: isNegotiating(l),
    }));
    const withDate = enriched.filter((x) => x.scheduled && x.data);
    const rest = enriched.filter((x) => !x.data).sort((a, b) => {
      const rank = (p: typeof a) => (p.negotiating ? 0 : p.scheduled ? 1 : 2);
      return rank(a) - rank(b);
    });
    return [
      ...withDate.sort((a, b) => (a.data?.getTime() || 0) - (b.data?.getTime() || 0)),
      ...rest,
    ].slice(0, 10);
  }, [scope]);

  // Calcular dados dos gráficos
  const trendData = useMemo(() => buildLeadTrend(scope, fromDate, toDate), [scope, fromDate, toDate])
  const funnelData = useMemo(() => buildFunnel(scope), [scope])
  const lossData = useMemo(() => buildLossReasons(scope), [scope])
  const rankingData = useMemo(() => buildRanking(scope), [scope])
  const citiesData = useMemo(() => buildCitiesMap(scope), [scope])
  const performanceData = useMemo(() => buildPerformance(scope, metaInfo.frontGoals), [metaInfo.frontGoals, scope])
  const visitTypeData = useMemo(() => buildCategoryBreakdown(scope, (lead) => String(lead.tipo_visita || '')), [scope])
  const answeredData = useMemo(() => buildCategoryBreakdown(scope, (lead) => String(lead.lead_atendeu || '')), [scope])
  const agendaStats = useMemo(() => buildAgendaStats(scope), [scope])
  const attemptStats = useMemo(() => buildAttemptStats(scope), [scope])

  const salesCycleStats = useMemo(() => {
    const enrolled = scope.filter((l: any) => {
      const phase = String(l.fase || l.etapa_atual || '').toUpperCase()
      return phase.includes('MATR') || isYes(l.venda_confirmada)
    })

    const withDates = enrolled
      .map((l: any) => {
        const startDate = parseDate(l.data_entrada) || parseDate(l.data_criacao)
        const endDate = parseDate(l.data_matricula)
        if (!startDate || !endDate) return null
        const days = Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24))
        if (days < 0 || days > 365) return null
        return {
          days,
          consultor: String(l.consultor || l.responsavel || '').trim() || 'Não atribuído',
          origin: String(l.origem || '').trim() || 'Não informado',
          course: courseOf(l),
        }
      })
      .filter(Boolean) as { days: number; consultor: string; origin: string; course: string }[]

    if (withDates.length === 0) return null

    const avg = withDates.reduce((s, d) => s + d.days, 0) / withDates.length
    const median = [...withDates].sort((a, b) => a.days - b.days)[Math.floor(withDates.length / 2)].days

    const byConsultor: Record<string, number[]> = {}
    withDates.forEach(d => {
      if (!byConsultor[d.consultor]) byConsultor[d.consultor] = []
      byConsultor[d.consultor].push(d.days)
    })
    const consultorRanking = Object.entries(byConsultor)
      .map(([name, days]) => ({ name, avg: days.reduce((s, d) => s + d, 0) / days.length, count: days.length }))
      .filter(c => c.count >= 2)
      .sort((a, b) => a.avg - b.avg)
      .slice(0, 6)

    const buckets = [
      { label: '0–7 dias', min: 0, max: 7, count: 0 },
      { label: '8–14 dias', min: 8, max: 14, count: 0 },
      { label: '15–30 dias', min: 15, max: 30, count: 0 },
      { label: '31–60 dias', min: 31, max: 60, count: 0 },
      { label: '61–90 dias', min: 61, max: 90, count: 0 },
      { label: '90+ dias', min: 91, max: Infinity, count: 0 },
    ]
    withDates.forEach(d => {
      const bucket = buckets.find(b => d.days >= b.min && d.days <= b.max)
      if (bucket) bucket.count++
    })

    return { avg, median, total: withDates.length, buckets, consultorRanking }
  }, [scope])

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center" style={{ background: 'var(--bg-0)' }}>
        <div className="animate-spin rounded-full h-8 w-8" style={{ border: '2px solid var(--line-2)', borderBottomColor: 'var(--brand)' }} />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto px-6 py-6" style={{ background: 'var(--bg-0)' }}>
      {/* ── HEADER ── */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] mb-1" style={{ color: 'var(--ink-3)' }}>
            SETORES / VESTIBULAR
          </p>
          <h1 className="text-xl font-bold" style={{ color: 'var(--ink-0)' }}>
            Leads, agenda e origem · {rangeLabel}
          </h1>
        </div>
        <div className="flex flex-col items-end gap-2">
          <DashboardFilterBar
            fromDate={fromDate}
            toDate={toDate}
            onDateChange={(from, to) => { setFromDate(from); setToDate(to); }}
            onSemester={() => { setFromDate(toIsoDate(currentSemesterStart())); setToDate(''); }}
            onAllDates={() => { setFromDate(''); setToDate(''); }}
            groups={[
              { key: 'curso', label: 'Cursos', options: cursoOptions, selectedIds: selectedCursos, onChange: setSelectedCursos, onSelectAll: () => setSelectedCursos(allOptionIds(cursoOptions)), isOpen: openFilter === 'curso', onToggle: () => setOpenFilter(openFilter === 'curso' ? null : 'curso') },
              { key: 'origem', label: 'Origem', options: origemOptions, selectedIds: selectedOrigens, onChange: setSelectedOrigens, onSelectAll: () => setSelectedOrigens(allOptionIds(origemOptions)), isOpen: openFilter === 'origem', onToggle: () => setOpenFilter(openFilter === 'origem' ? null : 'origem') },
              { key: 'campanha', label: 'Campanha', options: campanhaOptions, selectedIds: selectedCampanhas, onChange: setSelectedCampanhas, onSelectAll: () => setSelectedCampanhas(allOptionIds(campanhaOptions)), isOpen: openFilter === 'campanha', onToggle: () => setOpenFilter(openFilter === 'campanha' ? null : 'campanha') },
              { key: 'conjunto', label: 'Conjunto', options: conjuntoOptions, selectedIds: selectedConjuntos, onChange: setSelectedConjuntos, onSelectAll: () => setSelectedConjuntos(allOptionIds(conjuntoOptions)), isOpen: openFilter === 'conjunto', onToggle: () => setOpenFilter(openFilter === 'conjunto' ? null : 'conjunto') },
            ]}
          />
          <p className="text-right text-[11px]" style={{ color: 'var(--ink-3)' }}>
            {fmtCount(scope.length)} leads · {rangeLabel}
          </p>
          {excludedUndatedCount > 0 ? (
            <p className="text-right text-[11px]" style={{ color: 'var(--warn)' }}>
              {fmtCount(excludedUndatedCount)} lead(s) sem data fora do período
            </p>
          ) : null}
          <span
            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold"
            style={{ background: 'var(--bg-3)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}
          >
            Meta atual: {metaInfo.total.toLocaleString('pt-BR')} matrículas
          </span>
        </div>
      </div>

      {/* ── KPIs ── */}
      <PublicKpiGrid
        kpis={publicKpis}
        setor="vestibular"
        metaTotal={metaInfo.total}
        metaSourceLabel={metaInfo.sourceLabel}
        compact
      />

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <KPICard
          title="Taxa de atendimento"
          value={`${stats.taxaAtendimento.toFixed(1)}%`}
          isAccent
          accent="yellow"
        />
        <KPICard
          title="Taxa de agendamento"
          value={`${stats.taxaAgendamento.toFixed(1)}%`}
          isAccent
          accent="yellow"
        />
        <KPICard title="Provas em 7 dias" value={stats.provasSemana.toLocaleString('pt-BR')} />
        <KPICard title="Tentativas por lead" value={stats.mediaTentativas.toFixed(1)} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <KPICard title="Provas hoje · Vestibular" value={agendaStats.today.toLocaleString('pt-BR')} isAccent accent="yellow" />
        <KPICard title="Provas amanhã · Vestibular" value={agendaStats.tomorrow.toLocaleString('pt-BR')} accent="yellow" isAccent />
        <KPICard title="3+ tentativas sem atender" value={attemptStats.highAttemptsNoAnswer.toLocaleString('pt-BR')} />
        <KPICard title="Tentativas por matrícula" value={attemptStats.attemptsPerEnrollment > 0 ? attemptStats.attemptsPerEnrollment.toFixed(1) : '—'} />
      </div>

      {/* ── FUNIL ── */}
      <div className="rounded-xl p-5 mb-6" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
        <h2 className="text-sm font-semibold mb-4" style={{ color: 'var(--ink-0)' }}>Funil por Etapa · Vestibular</h2>

        <div className="space-y-0">
          {funnelData.map((f, i) => {
            const isLast = i === funnelData.length - 1
            const base = Math.max(1, ...funnelData.map((stage) => stage.countAtPhase))
            const barPct = (f.countAtPhase / base) * 100
            const conversion = Math.min(f.conversionToNext, 100)
            const conversionColor = conversion > 75 ? 'var(--pos)' : conversion > 50 ? '#FFA500' : 'var(--neg)'
            
            return (
              <div key={f.label}>
                <div className="grid grid-cols-[200px_1fr_auto] gap-3 items-center py-3">
                  <span className="text-[12px]" style={{ color: isLast ? 'var(--ink-0)' : 'var(--ink-1)', fontWeight: isLast ? 600 : 400 }}>
                    {f.label}
                  </span>
                  <div className="h-6 rounded-md overflow-hidden" style={{ background: 'var(--bg-3)' }}>
                    <div
                      className="h-full rounded-md"
                      style={{
                        width: f.countAtPhase > 0 ? `${Math.max(2, barPct)}%` : '0%',
                        background: 'var(--brand)',
                        opacity: isLast ? 1 : 0.85 - i * 0.05,
                      }}
                    />
                  </div>
                  <span className="tabular-nums text-[13px] font-semibold text-right w-16" style={{ color: isLast ? 'var(--brand)' : 'var(--ink-0)' }}>
                    {f.countAtPhase.toLocaleString('pt-BR')}
                  </span>
                </div>
                {!isLast && (
                  <div className="ml-6 py-1.5 pl-2 border-l-2" style={{ borderColor: 'var(--bg-3)', color: 'var(--ink-2)' }}>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span>↓</span>
                      <span className="font-medium" style={{ color: conversionColor }}>
                        {conversion.toFixed(0)}% conversão
                      </span>
                      <span className="text-[10px]" style={{ color: 'var(--ink-3)' }}>
                        (De {f.countPassedThroughHistorical.toLocaleString('pt-BR')} leads passaram {f.countPassedThroughNext.toLocaleString('pt-BR')})
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* ── AGENDA 2 SEMANAS + ORIGEM + CURSOS ── */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className="col-span-2 rounded-xl p-5" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-0)' }}>
                Agenda · próximas 2 semanas
              </h2>
              <p className="mt-1 text-[11px]" style={{ color: 'var(--ink-3)' }}>
                Parcial · usa agenda operacional com <code>passou_por_agendada</code> e data de prova/visita.
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold"
              style={{ background: 'var(--bg-3)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}>
              {agendaTotal} provas
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5 mb-2">
            {agenda14.slice(0, 14).map((d, i) => {
              const intensity = d.count / agendaMax;
              const bg =
                d.count === 0
                  ? 'var(--bg-2)'
                  : intensity > 0.66
                    ? 'var(--brand)'
                    : intensity > 0.33
                      ? 'color-mix(in oklab, var(--brand) 60%, var(--bg-2))'
                      : 'color-mix(in oklab, var(--brand) 30%, var(--bg-2))';
              return (
                <div key={i}
                  className="rounded-md p-1.5 flex flex-col items-center justify-center aspect-[1.2/1]"
                  style={{
                    background: bg,
                    border: '1px solid var(--line)',
                    color: d.count === 0 ? 'var(--ink-3)' : 'var(--brand-ink)',
                  }}>
                  <span className="text-[9px] opacity-80 leading-tight">{fmtDM(d.date)}</span>
                  <span className="text-lg font-bold leading-tight">{d.count > 0 ? d.count : '—'}</span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--ink-3)' }}>
            <span>
              Total agendado: <span className="font-semibold" style={{ color: 'var(--ink-1)' }}>{agendaTotal} provas</span>
            </span>
            <div className="flex items-center gap-1">
              <span className="text-[9px] uppercase tracking-wider">menos</span>
              <span className="w-3 h-3 rounded" style={{ background: 'var(--bg-2)' }} />
              <span className="w-3 h-3 rounded" style={{ background: 'color-mix(in oklab, var(--brand) 30%, var(--bg-2))' }} />
              <span className="w-3 h-3 rounded" style={{ background: 'color-mix(in oklab, var(--brand) 60%, var(--bg-2))' }} />
              <span className="w-3 h-3 rounded" style={{ background: 'var(--brand)' }} />
              <span className="text-[9px] uppercase tracking-wider">mais</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl p-5" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
          <h2 className="text-sm font-semibold mb-4" style={{ color: 'var(--ink-0)' }}>Origem dos leads</h2>
          <div className="space-y-3">
            {origens.length > 0 ? (
              origens.map((o, i) => (
                <div key={o.name}>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span style={{ color: 'var(--ink-1)' }}>{o.name}</span>
                    <span style={{ color: 'var(--ink-3)' }} className="tabular-nums">
                      {o.value} · {o.pct.toFixed(0)}%
                    </span>
                  </div>
                  <div className="w-full h-1 rounded-full overflow-hidden" style={{ background: 'var(--bg-3)' }}>
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.max(4, o.pct)}%`, background: ORIGIN_COLORS[i % ORIGIN_COLORS.length] }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs italic" style={{ color: 'var(--ink-3)' }}>Sem dados.</p>
            )}
          </div>
        </div>

        <div className="rounded-xl p-5" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
          <h2 className="text-sm font-semibold mb-4" style={{ color: 'var(--ink-0)' }}>Cursos</h2>
          <div className="space-y-3">
            {cursos.length > 0 ? (
              cursos.map((c, i) => (
                <div key={c.name}>
                  <div className="flex justify-between text-[11px] mb-1 gap-2">
                    <span className="truncate" style={{ color: 'var(--ink-1)' }}>{c.name}</span>
                    <span style={{ color: 'var(--ink-3)' }} className="tabular-nums shrink-0">
                      {c.value} · {c.pct.toFixed(0)}%
                    </span>
                  </div>
                  <div className="w-full h-1 rounded-full overflow-hidden" style={{ background: 'var(--bg-3)' }}>
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.max(4, c.pct)}%`, background: ORIGIN_COLORS[i % ORIGIN_COLORS.length] }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs italic" style={{ color: 'var(--ink-3)' }}>Sem dados.</p>
            )}
          </div>
        </div>
      </div>

      {/* ── PRÓXIMOS LEADS ── */}
      <div className="rounded-xl" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
        <div className="flex items-center justify-between px-5 py-3 border-b" style={{ borderColor: 'var(--line)' }}>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-0)' }}>Próximos leads</h2>
          <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold"
            style={{ background: 'var(--bg-3)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}>
            {scope.length} leads · {rangeLabel}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-[10px] uppercase tracking-widest"
                style={{ color: 'var(--ink-3)', borderBottom: '1px solid var(--line)' }}>
                <th className="px-5 py-2.5 font-semibold">CANDIDATO</th>
                <th className="px-3 py-2.5 font-semibold">CURSO</th>
                <th className="px-3 py-2.5 font-semibold">PROVA/VISITA</th>
                <th className="px-3 py-2.5 font-semibold">ORIGEM</th>
                <th className="px-3 py-2.5 font-semibold">FASE</th>
                <th className="px-3 py-2.5 font-semibold">ATUALIZADO</th>
              </tr>
            </thead>
            <tbody className="text-xs">
              {proximas.length > 0 ? (
                proximas.map((p, i) => (
                  <tr key={`${p.name}-${i}`} style={{ borderBottom: i === proximas.length - 1 ? 'none' : '1px solid var(--line)' }}>
                    <td className="px-5 py-3 font-semibold" style={{ color: 'var(--ink-0)' }}>{p.name}</td>
                    <td className="px-3 py-3" style={{ color: 'var(--ink-2)' }}>{p.curso}</td>
                    <td className="px-3 py-3 tabular-nums" style={{ color: 'var(--ink-1)' }}>
                      {p.data
                        ? `${fmtDM(p.data)} · ${String(p.data.getHours()).padStart(2, '0')}h`
                        : '—'}
                    </td>
                    <td className="px-3 py-3">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-medium"
                        style={{ background: 'var(--bg-3)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}>
                        {p.origem}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <PhaseBadge fase={p.fase} />
                    </td>
                    <td className="px-3 py-3" style={{ color: 'var(--ink-3)' }}>
                      {timeAgo(p.ultimaInteracao)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-5 py-6 text-center text-xs italic" style={{ color: 'var(--ink-3)' }}>
                    Sem leads.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── MOTIVOS DE PERDA (PIZZA) ── */}
      {(visitTypeData.length > 0 || answeredData.length > 0) && (
        <div className="grid grid-cols-2 gap-4 mb-6">
          <CategoryDonut title="Tipo de visita" items={visitTypeData} />
          <CategoryDonut title="Resposta do lead" items={answeredData} />
        </div>
      )}

      {/* ── MOTIVOS DE PERDA + TENDÊNCIA ── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-6">
        <div className="rounded-xl p-5" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
          <h2 className="text-sm font-semibold mb-4" style={{ color: 'var(--ink-0)' }}>Motivos de Perda</h2>
          {lossData && lossData.length > 0 ? (
            <div>
              <div style={{ width: '100%', height: '180px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                    <Pie
                      data={lossData}
                      dataKey="count"
                      cx="50%"
                      cy="50%"
                      outerRadius={60}
                      fill="var(--neg)"
                      label={(entry) => `${(entry as any).count}`}
                      labelLine={false}
                    >
                      {lossData.map((_, i) => {
                        const colors = [
                          '#ef4444', // red-500
                          '#f97316', // orange-500
                          '#eab308', // yellow-500
                          '#a16207', // amber-700
                          '#dc2626', // red-600
                          '#ea580c', // orange-600
                          '#ca8a04', // yellow-600
                          '#92400e', // amber-800
                        ]
                        const color = colors[i % colors.length]
                        return <Cell key={`cell-${i}`} fill={color} />
                      })}
                    </Pie>
                    <Tooltip formatter={(value) => value ? value.toLocaleString('pt-BR') : '0'} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              {/* Legenda com cores */}
              <div className="mt-3 space-y-1.5">
                {lossData.map((item, i) => {
                  const colors = [
                    '#ef4444', // red-500
                    '#f97316', // orange-500
                    '#eab308', // yellow-500
                    '#a16207', // amber-700
                    '#dc2626', // red-600
                    '#ea580c', // orange-600
                    '#ca8a04', // yellow-600
                    '#92400e', // amber-800
                  ]
                  const color = colors[i % colors.length]
                  return (
                    <div key={i} className="flex items-center gap-2">
                      <div
                        style={{
                          width: '10px',
                          height: '10px',
                          borderRadius: '2px',
                          backgroundColor: color,
                          flexShrink: 0,
                        }}
                      />
                      <span className="text-[10px]" style={{ color: 'var(--ink-2)' }}>
                        {item.reason} ({item.count})
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            <p className="text-xs italic" style={{ color: 'var(--ink-3)' }}>Sem dados</p>
          )}
        </div>

        <div className="rounded-xl p-5" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
          <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--ink-0)' }}>Tendência de leads · {rangeLabel}</h2>
          {trendData.all && trendData.all.length > 0 ? (
            <div style={{ width: '100%', height: '220px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={trendData.all.length > 20 ? trendData.all.filter((_, i) => i % Math.ceil(trendData.all.length / 15) === 0) : trendData.all}
                  margin={{ top: 5, right: 10, left: -20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="date" stroke="var(--ink-3)" style={{ fontSize: '10px' }} />
                  <YAxis stroke="var(--ink-3)" style={{ fontSize: '10px' }} />
                  <Tooltip
                    contentStyle={{ background: 'var(--bg-2)', border: '1px solid var(--line)', borderRadius: '6px' }}
                    labelStyle={{ color: 'var(--ink-0)' }}
                    itemStyle={{ color: 'var(--ink-1)' }}
                  />
                  <Line type="monotone" dataKey="landingPage" stroke="var(--brand)" dot={false} strokeWidth={2} name="Landing" />
                  <Line type="monotone" dataKey="metaAds" stroke="rgba(235, 126, 36, 0.8)" dot={false} strokeWidth={2} name="Meta" />
                  <Line type="monotone" dataKey="organic" stroke="rgba(34, 197, 94, 0.8)" dot={false} strokeWidth={2} name="Orgânico" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs italic" style={{ color: 'var(--ink-3)' }}>Sem dados no período</p>
          )}
        </div>
      </div>

      {/* ── TOP CONSULTORES (TABELA) ── */}
      <div className="grid grid-cols-1 gap-4 mb-6">
        <div className="rounded-xl p-5" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-0)' }}>Ranking · Vestibular</h2>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold"
              style={{ background: 'var(--bg-3)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}>
              {rangeLabel}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--ink-3)', borderBottom: '1px solid var(--line)' }}>
                  <th className="px-5 py-2.5 font-semibold">#</th>
                  <th className="px-3 py-2.5 font-semibold">CONSULTOR</th>
                  <th className="px-3 py-2.5 font-semibold text-center">LEADS</th>
                  <th className="px-3 py-2.5 font-semibold text-center">MATRICULADOS</th>
                  <th className="px-5 py-2.5 font-semibold text-center">CONV.</th>
                </tr>
              </thead>
              <tbody className="text-xs">
                {rankingData && rankingData.length > 0 ? (
                  rankingData.map((r, i) => {
                    const convRate = r.count > 0 ? (r.enrolled / r.count) * 100 : 0
                    return (
                      <tr key={r.consultor} style={{ borderBottom: i === rankingData.length - 1 ? 'none' : '1px solid var(--line)' }}>
                        <td className="px-5 py-3 tabular-nums" style={{ color: 'var(--ink-3)' }}>
                          {String(i + 1).padStart(2, '0')}
                        </td>
                        <td className="px-3 py-3 font-semibold" style={{ color: 'var(--ink-0)' }}>{r.consultor}</td>
                        <td className="px-3 py-3 tabular-nums text-center" style={{ color: 'var(--ink-1)' }}>{fmtCount(r.count)}</td>
                        <td className="px-3 py-3 tabular-nums text-center" style={{ color: 'var(--ink-1)' }}>{fmtCount(r.enrolled)}</td>
                        <td className="px-5 py-3 text-center">
                          <span
                            className="px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums"
                            style={{
                              background: convRate >= 50 ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                              color: convRate >= 50 ? 'var(--pos)' : 'var(--neg)'
                            }}
                          >
                            {convRate.toFixed(0)}%
                          </span>
                        </td>
                      </tr>
                    )
                  })
                ) : (
                  <tr>
                    <td colSpan={5} className="px-5 py-3 text-center" style={{ color: 'var(--ink-3)' }}>
                      Sem dados
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ── PERFORMANCE VESTIBULAR (POR FRENTE) ── */}
      <div className="grid grid-cols-1 gap-4 mb-6">
        <div className="rounded-xl p-5" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold" style={{ color: 'var(--ink-0)' }}>Performance Vestibular</h3>
              <p className="text-[10px] mt-1" style={{ color: 'var(--ink-3)' }}>Metas por Frente</p>
            </div>
            <div className="text-right">
              <p className="text-xs tabular-nums" style={{ color: 'var(--ink-0)' }}>
                <span style={{ fontWeight: 600, fontSize: '18px' }}>{scope.filter(isEnrolled).length}</span>
                <span style={{ color: 'var(--ink-2)', fontWeight: 400 }}> / {metaInfo.total}</span>
              </p>
              <div className="flex items-center gap-2 mt-2">
                <div className="w-24 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--line)' }}>
                  <div 
                    className="h-full rounded-full transition-all duration-1000"
                    style={{ 
                      width: `${Math.min((scope.filter(isEnrolled).length / metaInfo.total) * 100, 100)}%`,
                      background: 'var(--brand)'
                    }} 
                  />
                </div>
                <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--brand)' }}>
                  {(metaInfo.total > 0 ? ((scope.filter(isEnrolled).length / metaInfo.total) * 100) : 0).toFixed(0)}%
                </span>
              </div>
            </div>
          </div>

          {/* Tabela de Performance por Frente */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead>
                <tr style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)' }}>
                  <th className="px-3 py-2 font-semibold uppercase tracking-wider">Frente</th>
                  <th className="px-3 py-2 font-semibold uppercase tracking-wider text-center">Leads</th>
                  <th className="px-3 py-2 font-semibold uppercase tracking-wider text-center">Agendamento</th>
                  <th className="px-3 py-2 font-semibold uppercase tracking-wider text-center">Matrículas</th>
                  <th className="px-3 py-2 font-semibold uppercase tracking-wider text-center">Conv.</th>
                  <th className="px-3 py-2 font-semibold uppercase tracking-wider text-center">Meta</th>
                </tr>
              </thead>
              <tbody>
                {performanceData && performanceData.length > 0 ? (
                  performanceData.map((p, i) => {
                    const convRate = p.totalLeads > 0 ? (p.convertedLeads / p.totalLeads) * 100 : 0
                    return (
                      <tr 
                        key={p.segment}
                        style={{ borderBottom: i === performanceData.length - 1 ? 'none' : '1px solid var(--line)' }}
                      >
                        <td className="px-3 py-2.5 font-semibold" style={{ color: 'var(--ink-0)' }}>{p.segment}</td>
                        <td className="px-3 py-2.5 text-center tabular-nums" style={{ color: 'var(--ink-2)' }}>{p.totalLeads}</td>
                        <td className="px-3 py-2.5 text-center tabular-nums" style={{ color: 'var(--ink-2)' }}>{p.scheduledLeads}</td>
                        <td className="px-3 py-2.5 text-center font-semibold tabular-nums" style={{ color: 'var(--ink-0)' }}>{p.convertedLeads}</td>
                        <td className="px-3 py-2.5 text-center font-semibold tabular-nums" style={{ color: 'var(--brand)' }}>
                          {convRate.toFixed(1)}%
                        </td>
                        <td className="px-3 py-2.5 text-center font-semibold tabular-nums" style={{ color: p.meta > 0 ? 'var(--ink-0)' : 'var(--ink-3)' }}>
                          {p.meta > 0 ? `${p.convertedLeads} / ${p.meta} (${Math.min(p.reachedPercentage, 999).toFixed(0)}%)` : '—'}
                        </td>
                      </tr>
                    )
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="px-3 py-3 text-center" style={{ color: 'var(--ink-3)' }}>
                      Sem dados de frentes
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Conversão Média */}
          <div className="mt-4 pt-4 border-t" style={{ borderColor: 'var(--line)' }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink-3)' }}>Conversão Média</p>
                <p className="text-lg font-bold mt-1" style={{ color: 'var(--ink-0)' }}>
                  {scope.length > 0 ? ((scope.filter(isEnrolled).length / scope.length) * 100).toFixed(1) : '0'}%
                </p>
              </div>
              <div className="px-3 py-2 rounded-lg" style={{ background: 'rgba(var(--brand-rgb), 0.1)', border: '1px solid var(--brand)' }}>
                <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--brand)' }}>
                  Foco Comercial
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── MAPA CIDADES (FULL WIDTH) ── */}
      <div className="grid grid-cols-1 gap-4 mb-6">
        <div className="col-span-1 rounded-xl p-5" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-0)' }}>Distribuição Geográfica</h2>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold"
              style={{ background: 'var(--bg-3)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}>
              densidade de leads
            </span>
          </div>
          <div style={{ borderRadius: 10, overflow: 'hidden', border: '1px solid var(--line)', minHeight: '420px' }}>
            <RSCitiesHeatMap cities={citiesData} heightClass="h-[420px]" />
          </div>
        </div>
      </div>

      {/* ── CICLO DE VENDA ── */}
      {salesCycleStats && (
        <section className="rounded-xl p-6 mb-6" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
          <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-0)', marginBottom: 16 }}>
            Ciclo de Venda — Tempo até Matrícula
          </h2>
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* KPIs do ciclo */}
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl p-4" style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
                  <p style={{ fontSize: 11, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Média</p>
                  <p style={{ fontSize: 28, fontWeight: 700, color: 'var(--brand)' }}>
                    {salesCycleStats.avg.toFixed(0)}
                    <span style={{ fontSize: 13, color: 'var(--ink-2)', marginLeft: 4 }}>dias</span>
                  </p>
                </div>
                <div className="rounded-xl p-4" style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
                  <p style={{ fontSize: 11, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Mediana</p>
                  <p style={{ fontSize: 28, fontWeight: 700, color: 'var(--ink-0)' }}>
                    {salesCycleStats.median}
                    <span style={{ fontSize: 13, color: 'var(--ink-2)', marginLeft: 4 }}>dias</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Distribuição em barras */}
            <div>
              <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-2)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Distribuição</p>
              <div className="space-y-2">
                {salesCycleStats.buckets.map(b => {
                  const maxCount = Math.max(...salesCycleStats.buckets.map(x => x.count), 1)
                  return (
                    <div key={b.label}>
                      <div className="flex justify-between text-xs mb-1">
                        <span style={{ color: 'var(--ink-2)' }}>{b.label}</span>
                        <span style={{ fontWeight: 700, color: 'var(--ink-0)' }}>{b.count}</span>
                      </div>
                      <div style={{ height: 6, borderRadius: 3, overflow: 'hidden', background: 'var(--bg-3)' }}>
                        <div style={{ height: '100%', borderRadius: 3, width: `${Math.round((b.count / maxCount) * 100)}%`, background: 'var(--brand)' }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Top consultores mais rápidos */}
            {salesCycleStats.consultorRanking.length > 0 && (
              <div>
                <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-2)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Consultores mais rápidos</p>
                <div className="space-y-2">
                  {salesCycleStats.consultorRanking.map((c, i) => (
                    <div key={c.name} className="flex items-center gap-3">
                      <span style={{ fontSize: 11, color: 'var(--brand)', fontWeight: 700, minWidth: 16 }}>{i + 1}</span>
                      <span className="flex-1 text-xs truncate" style={{ color: 'var(--ink-1)' }}>{c.name}</span>
                      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--pos)' }}>{c.avg.toFixed(0)}d</span>
                      <span style={{ fontSize: 10, color: 'var(--ink-3)' }}>({c.count})</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

const PhaseBadge: React.FC<{ fase: string }> = ({ fase }) => {
  const n = normalize(fase);
  let variant: 'pos' | 'neg' | 'warn' | 'info' | 'brand' | 'default' = 'default';

  if (n.includes('MATRICULA') || n.includes('GANHO') || n.includes('CONFIRMOU')) variant = 'pos';
  else if (n.includes('NEGOCI')) variant = 'warn';
  else if (n.includes('PERDIDO')) variant = 'neg';
  else if (n.includes('CONTATO')) variant = 'info';

  return <Badge label={fase} variant={variant} />;
};

const DONUT_COLORS = ['#60a5fa', '#34d399', '#fbbf24', '#f472b6', '#a78bfa', '#fb7185']

const CategoryDonut: React.FC<{ title: string; subtitle?: string; items: { name: string; value: number }[] }> = ({ title, subtitle, items }) => (
  <div className="rounded-xl p-5" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
    <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--ink-0)' }}>{title}</h2>
    {subtitle ? (
      <p className="text-xs mb-3" style={{ color: 'var(--ink-3)' }}>{subtitle}</p>
    ) : null}
    {items.length > 0 ? (
      <div className="grid grid-cols-[180px_1fr] gap-4 items-center">
        <div style={{ width: '100%', height: 170 }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={items} dataKey="value" nameKey="name" innerRadius={42} outerRadius={68} paddingAngle={2}>
                {items.map((_, index) => <Cell key={index} fill={DONUT_COLORS[index % DONUT_COLORS.length]} />)}
              </Pie>
              <Tooltip formatter={(value) => Number(value).toLocaleString('pt-BR')} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="space-y-2">
          {items.map((item, index) => (
            <div key={item.name} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="truncate flex items-center gap-2" style={{ color: 'var(--ink-2)' }}>
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: DONUT_COLORS[index % DONUT_COLORS.length] }} />
                {item.name}
              </span>
              <span className="tabular-nums font-semibold" style={{ color: 'var(--ink-0)' }}>{item.value}</span>
            </div>
          ))}
        </div>
      </div>
    ) : (
      <p className="text-xs italic" style={{ color: 'var(--ink-3)' }}>Sem cobertura suficiente no período.</p>
    )}
  </div>
)
