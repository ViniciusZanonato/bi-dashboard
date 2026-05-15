import React, { useEffect, useMemo, useState } from 'react'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import { useData } from '@/contexts/DataContext'
import { RSCitiesHeatMap } from '@/components/dashboard-bi/RSCitiesHeatMap'
import { LossReasonsPanel, buildLossReasonsFromLeads } from '@/components/dashboard-bi/LossReasonsPanel'
import { PublicKpiGrid } from '@/components/dashboard-bi/PublicKpiGrid'
import { KPICard } from '@/components/dashboard-bi/KPICard'
import { DashboardFilterBar } from '@/components/dashboard'
import { buildExtensaoKpis } from '@/lib/dashboard/public-kpis'
import { getOfficialRevenueValue } from '@/lib/dashboard/revenue'
import { allOptionIds, countRowsWithoutDate, filterByDateRange as filterRowsByDateRange, hasActiveDateRange, leadCourseValues, leadDate, leadMatchesSelectedCourses } from '@/lib/dashboard/filters'
import { uniqueOwnerNames } from '@/lib/owners'

// ─── Helpers ──────────────────────────────────────────────────────────────────

const normalize = (value: unknown) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[°º┬░]/g, '')  // Remove grau symbols (including broken encoding)
    .replace(/[/\\]/g, ' ')  // Replace slashes with space
    .toUpperCase()
    .trim()
    .replace(/\s+/g, ' ')

const isYes = (v: unknown) => ['sim', 'true', '1', 'yes'].includes(String(v || '').trim().toLowerCase())

const parseDate = (raw: unknown): Date | null => {
  if (!raw) return null
  const text = String(raw).trim()
  if (!text) return null
  const direct = new Date(text)
  if (!Number.isNaN(direct.getTime())) return direct
  const m = text.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?$/)
  if (!m) return null
  const y = Number(m[3].length === 2 ? `20${m[3]}` : m[3])
  return new Date(y, Number(m[2]) - 1, Number(m[1]), Number(m[4] || 0), Number(m[5] || 0))
}

// Phase pipeline order (ascending). Anyone at or beyond a phase counts for that funnel stage.
// Keep display names with accents
const PHASE_ORDER_DISPLAY = [
  'NOVAS OPORTUNIDADES',
  '1° CONTATO',
  '2° CONTATO',
  '3° CONTATO / DEMISSÃO',
  'CONTATO EFETIVADO',
  'REUNIAO AGENDADA',
  'NOSHOW',
  'REUNIAO REALIZADA',
  'EM ATENÇÃO',
  'EM NEGOCIAÇÃO',
  'CONFIRMOU PARTICIPAÇÃO',
  'INSCRIÇÃO REALIZADA',
  'CONTRATO ASSINADO',
  'BOLETO/LINK ENVIADO',
  'FINANCEIRO REALIZADO',
  'GANHO',
]

// Normalized for internal comparisons (without accents/special chars)
const PHASE_ORDER = PHASE_ORDER_DISPLAY.map(p => normalize(p))

// Display-friendly labels — maps normalized phase names (from PHASE_ORDER) to readable labels
const PHASE_LABELS: Record<string, string> = {
  'NOVAS OPORTUNIDADES': 'Novas oportunidades',
  '1 CONTATO': '1º contato',
  '2 CONTATO': '2º contato',
  '3 CONTATO  DEMISSAO': '3º contato',
  'CONTATO EFETIVADO': 'Contato efetivado',
  'REUNIAO AGENDADA': 'Reunião agendada',
  'NOSHOW': 'No-show',
  'REUNIAO REALIZADA': 'Reunião realizada',
  'EM ATENCAO': 'Em atenção',
  'EM NEGOCIACAO': 'Em negociação',
  'CONFIRMOU PARTICIPACAO': 'Confirmou participação',
  'INSCRICAO REALIZADA': 'Inscrição realizada',
  'CONTRATO ASSINADO': 'Contrato assinado',
  'BOLETO LINK ENVIADO': 'Boleto/link enviado',
  'FINANCEIRO REALIZADO': 'Financeiro realizado',
  'GANHO': 'Ganho',
}

const canonical = (v: unknown) => normalize(v).replace(/[^A-Z0-9]+/g, ' ').trim()
const phaseOf = (l: any) => canonical(l.etapa_atual || l.fase)
const cityOf = (l: any) => String(l.cidade || '').trim()
const originOf = (l: any) => String(l.origem_lead || l.campanha_de_origem || '').trim() || 'Não informado'
const courseValuesOf = (l: any) => leadCourseValues(l)

const isLost = (l: any) => phaseOf(l).includes('PERDIDO')
const isWon = (l: any) => {
  const p = phaseOf(l)
  if (p.includes('PERDIDO')) return false
  return (
    p.includes('GANHO') ||
    p.includes('FINANCEIRO REALIZADO') ||
    p.includes('INSCRICAO REALIZADA') ||
    p.includes('CONFIRMOU PARTICIPACAO') ||
    p.includes('CONTRATO ASSINADO') ||
    p.includes('BOLETO LINK ENVIADO') ||
    isYes(l.venda_confirmada)
  )
}

const phaseIndex = (l: any) => {
  const p = phaseOf(l)
  if (isLost(l)) return -1
  for (let i = PHASE_ORDER.length - 1; i >= 0; i--) {
    if (p.includes(PHASE_ORDER[i])) return i
  }
  return 0
}

const didStage = (l: any, minIdx: number, flagKey?: string) => {
  if (isLost(l)) {
    // lost leads can still have passed by an earlier stage
    if (flagKey && isYes(l[flagKey])) return true
    return false
  }
  if (flagKey && isYes(l[flagKey])) return true
  return phaseIndex(l) >= minIdx
}

const historyPhases = (lead: any): string[] => {
  const raw = lead.phases_history_json
  if (!raw) return []
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (!Array.isArray(parsed)) return []
    return parsed
      .map((entry) => canonical(entry?.phase?.name || entry?.phase || entry?.name || ''))
      .filter(Boolean)
  } catch (e) {
    console.warn('Error parsing phases_history_json for lead:', lead.nome_lead, e)
    return []
  }
}

const parseHistoryWithDuration = (lead: any): Array<{ phase: string; durationDays: number }> => {
  const raw = lead.phases_history_json
  if (!raw) return []
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (!Array.isArray(parsed)) return []
    return parsed
      .map((entry) => ({
        phase: canonical(entry?.phase?.name || entry?.phase || entry?.name || ''),
        durationDays: Number(entry?.duration || entry?.time_in_phase || 0) / 86400,
      }))
      .filter((e) => e.phase && e.durationDays > 0)
  } catch {
    return []
  }
}

const buildPhaseTimings = (leads: any[]) => {
  const phaseMap: Record<string, number[]> = {}
  leads.forEach((lead) => {
    parseHistoryWithDuration(lead).forEach(({ phase, durationDays }) => {
      if (!phaseMap[phase]) phaseMap[phase] = []
      phaseMap[phase].push(durationDays)
    })
  })
  const avg = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length
  return Object.entries(phaseMap)
    .map(([phase, days]) => ({
      phase: PHASE_LABELS[phase] || phase,
      avgDays: avg(days),
      count: days.length,
    }))
    .filter((e) => e.count >= 3)
    .sort((a, b) => b.avgDays - a.avgDays)
    .slice(0, 8)
}

// Parse phases_history_json and check if a lead passed through a specific phase name (normalized)
const passedThroughPhase = (l: any, phaseKey: string): boolean => {
  const matcher = canonical(phaseKey)
  if (!matcher) return false
  const currentPhase = phaseOf(l)
  if (currentPhase.includes(matcher)) return true
  return historyPhases(l).some((item) => item.includes(matcher) || matcher.includes(item))
}

// Count how many leads have passed through a given phase (at any point in history)
const countPassedThroughPhase = (leads: any[], phaseName: string): number => {
  const count = leads.filter((l) => passedThroughPhase(l, phaseName)).length
  return count
}

const fmtBRL = (n: number, compact = false): string => {
  if (compact && n >= 1_000_000) return `R$ ${(n / 1_000_000).toFixed(2).replace('.', ',')} mi`
  if (compact && n >= 1_000) return `R$ ${Math.round(n / 1_000)}k`
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(n)
}

const fmtCount = (n: number): string =>
  new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(n)

// ─── Main ────────────────────────────────────────────────────────────────────

const toIsoDate = (d: Date) => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const currentSemesterStart = () => {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth() < 6 ? 0 : 6, 1)
}

const formatRangeLabel = (from: string, to: string) => {
  if (!from && !to) return 'tudo'
  const fmt = (s: string) => {
    const [y, m, d] = s.split('-')
    return `${d}/${m}/${y.slice(2)}`
  }
  if (from && to) return `${fmt(from)} — ${fmt(to)}`
  if (from) return `desde ${fmt(from)}`
  return `até ${fmt(to)}`
}

const mergeMissingOptions = (
  options: Array<{ id: string; label: string; count: number }>,
  universe: Array<{ id: string; label: string; count: number }>
) => {
  const existing = new Set(options.map((option) => String(option.id)))
  const missing = universe
    .filter((option) => !existing.has(String(option.id)))
    .map((option) => ({ ...option, count: 0 }))

  if (missing.length === 0) return options
  return [...options, ...missing]
}

// ─── Tendência de Leads (por origem) ──────────────────────────────────────────

const buildLeadTrend = (leads: any[], fromDate: string, toDate: string) => {
  // Parse date range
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
  
  // Sort by date (ascending)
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

// ─── Origens (top 5) ──────────────────────────────────────────

const buildTopOrigins = (leads: any[]) => {
  const grouped: Record<string, { leads: number; conversions: number }> = {}
  
  leads.forEach(l => {
    const origin = originOf(l) || 'Outro'
    if (!grouped[origin]) grouped[origin] = { leads: 0, conversions: 0 }
    grouped[origin].leads++
    if (isWon(l)) grouped[origin].conversions++
  })
  
  return Object.entries(grouped)
    .map(([origin, { leads: total, conversions }]) => ({
      origin,
      leads: total,
      conversions,
      conversionRate: total > 0 ? (conversions / total) * 100 : 0
    }))
    .sort((a, b) => b.leads - a.leads)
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

const buildSegmentRevenueBreakdown = (leads: any[], limit = 6) => {
  const grouped = leads.reduce<Record<string, { value: number; revenue: number }>>((acc, lead) => {
    const key = String(lead.segmento || '').trim() || 'Não informado'
    if (!acc[key]) acc[key] = { value: 0, revenue: 0 }
    acc[key].value += 1
    if (isWon(lead)) acc[key].revenue += getOfficialRevenueValue(lead)
    return acc
  }, {})

  return Object.entries(grouped)
    .map(([name, data]) => ({ name, ...data }))
    .filter((item) => item.name !== 'Não informado')
    .sort((a, b) => b.value - a.value || b.revenue - a.revenue)
    .slice(0, limit)
}

const isOpenPipelineLead = (lead: any) => {
  if (isLost(lead) || isWon(lead)) return false
  const phase = phaseOf(lead)
  return (
    phase.includes('ATENCAO') ||
    phase.includes('NEGOCIACAO') ||
    phase.includes('REUNIAO REALIZADA') ||
    phase.includes('REUNIAO AGENDADA') ||
    phase.includes('CONTATO EFETIVADO') ||
    phase.includes('NOSHOW')
  )
}

const daysSinceLeadUpdate = (lead: any) => {
  const date = parseDate(lead.data_atualizacao) || parseDate(lead.data_criacao)
  if (!date) return null
  return Math.max(0, Math.floor((Date.now() - date.getTime()) / 86400_000))
}

const buildPipelineStats = (leads: any[]) => {
  const open = leads.filter(isOpenPipelineLead)
  const value = open.reduce((acc, lead) => acc + getOfficialRevenueValue(lead), 0)
  const stale14 = open.filter((lead) => (daysSinceLeadUpdate(lead) ?? 0) >= 14).length
  return { count: open.length, value, stale14 }
}

const buildSdrEfficiency = (leads: any[]) => {
  const attempts = (lead: any) => parseInt(String(lead.qtd_tentativas || '0'), 10) || 0
  const won = leads.filter(isWon)
  const open = leads.filter((lead) => !isWon(lead) && !isLost(lead))
  return {
    avgAttemptsWon: won.length > 0 ? won.reduce((acc, lead) => acc + attempts(lead), 0) / won.length : 0,
    highAttemptOpen: open.filter((lead) => attempts(lead) >= 3).length,
  }
}

const buildPhaseAging = (leads: any[], limit = 6) => {
  const grouped = leads.filter(isOpenPipelineLead).reduce<Record<string, { leads: number; stale14: number; value: number }>>((acc, lead) => {
    const phase = PHASE_LABELS[phaseOf(lead)] || String(lead.etapa_atual || lead.fase || 'Sem fase')
    if (!acc[phase]) acc[phase] = { leads: 0, stale14: 0, value: 0 }
    acc[phase].leads += 1
    acc[phase].value += getOfficialRevenueValue(lead)
    if ((daysSinceLeadUpdate(lead) ?? 0) >= 14) acc[phase].stale14 += 1
    return acc
  }, {})

  return Object.entries(grouped)
    .map(([phase, data]) => ({ phase, ...data }))
    .sort((a, b) => b.value - a.value || b.stale14 - a.stale14 || b.leads - a.leads)
    .slice(0, limit)
}

export const ExtensaoDashboard: React.FC = () => {
  const { leads, isLoading } = useData()
  const [fromDate, setFromDate] = useState<string>(toIsoDate(currentSemesterStart()))
  const [toDate, setToDate] = useState<string>('')
  const [rankScope, setRankScope] = useState<'sdr' | 'closer'>('sdr')
  const [cursoFilter, setCursoFilter] = useState<string | null>(null)
  const [origemFilter, setOrigemFilter] = useState<string | null>(null)
  const [selectedCursos, setSelectedCursos] = useState<Set<string>>(new Set())
  const [selectedOrigens, setSelectedOrigens] = useState<Set<string>>(new Set())
  const [openFilter, setOpenFilter] = useState<string | null>(null)
  const hasDateFilter = hasActiveDateRange(fromDate, toDate)

  const scope = useMemo(
    () => filterRowsByDateRange(leads, fromDate, toDate, leadDate),
    [leads, fromDate, toDate]
  )
  const excludedUndatedCount = useMemo(
    () => hasDateFilter ? countRowsWithoutDate(leads, leadDate) : 0,
    [hasDateFilter, leads]
  )

  // Scope principal com filtro de cursos e origens selecionados
  const scopeWithCursoFilter = useMemo(() => {
    let filtered = scope
    if (selectedCursos.size > 0) filtered = filtered.filter((l) => leadMatchesSelectedCourses(l, selectedCursos))
    if (selectedOrigens.size > 0) filtered = filtered.filter((l) => selectedOrigens.has(originOf(l)))
    return filtered
  }, [scope, selectedCursos, selectedOrigens])

  // Base final exibida na tela: data + filtros selecionados + filtros clicados nos gráficos.
  const filteredScope = useMemo(() => {
    return scopeWithCursoFilter.filter((l) => {
      if (cursoFilter && !courseValuesOf(l).includes(cursoFilter)) return false
      if (origemFilter && originOf(l) !== origemFilter) return false
      return true
    })
  }, [scopeWithCursoFilter, cursoFilter, origemFilter])

  const stats = useMemo(() => {
    const total = filteredScope.length
    const agendadas = filteredScope.filter((l) => didStage(l, PHASE_ORDER.indexOf('REUNIAO AGENDADA'), 'passou_por_agendada')).length
    const realizadas = filteredScope.filter((l) => didStage(l, PHASE_ORDER.indexOf('REUNIAO REALIZADA'), 'passou_por_realizada')).length
    const ganho = filteredScope.filter(isWon).length
    const convCloser = realizadas > 0 ? (ganho / realizadas) * 100 : 0
    const faturamento = filteredScope.filter(isWon).reduce((acc, l) => acc + getOfficialRevenueValue(l), 0)
    const convAgendamento = total > 0 ? (agendadas / total) * 100 : 0
    const ticketMedio = ganho > 0 ? faturamento / ganho : 0
    const noShow = filteredScope.filter((l) => phaseOf(l).includes('NOSHOW')).length
    const emNegociacao = filteredScope.filter((l) => {
      const phase = phaseOf(l)
      return phase.includes('NEGOCIACAO') || phase.includes('ATENCAO')
    }).length
    return { total, agendadas, realizadas, ganho, convCloser, convAgendamento, faturamento, ticketMedio, noShow, emNegociacao }
  }, [filteredScope])

  const funnel = useMemo(() => {
    // Use TOTAL scope for funnel with phase history
    const totalSrc = filteredScope
    
    // Calculate based on phase history for conversion, but show CURRENT count
    const steps = PHASE_ORDER.map((phase, idx) => {
      // Count leads CURRENTLY AT this phase (normalize etapa_atual and compare directly)
      const countCurrentlyAt = totalSrc.filter((l) => {
        const currentPhase = normalize(phaseOf(l))
        return currentPhase === phase
      }).length
      
      // Count leads who have PASSED THROUGH this phase (for conversion calculation)
      const countPassedThrough = countPassedThroughPhase(totalSrc, phase)
      
      // For next phase: count leads who passed through NEXT phase (for conversion)
      const nextPhase = idx + 1 < PHASE_ORDER.length ? PHASE_ORDER[idx + 1] : null
      const countPassedThroughNext = nextPhase ? countPassedThroughPhase(totalSrc, nextPhase) : 0
      
      // Conversion rate: who went from this phase to next (based on TOTAL historical)
      const conversionToNext = countPassedThrough > 0 ? (countPassedThroughNext / countPassedThrough) * 100 : 0
      
      return {
        label: PHASE_LABELS[phase] || phase,
        countAtPhase: countCurrentlyAt, // Show: how many are HERE NOW
        countPassedThroughHistorical: countPassedThrough, // Use for conversion calc
        countPassedThroughNext: countPassedThroughNext, // Show in arrow
        conversionToNext,
      }
    }).filter((s) => s.countPassedThroughHistorical > 0) // Only show if has HISTORICAL data
    
    // Add a "Perdidos" row if there are any
    const lostCount = totalSrc.filter(isLost).length
    if (lostCount > 0) {
      steps.push({
        label: 'PERDIDOS',
        countAtPhase: lostCount,
        countPassedThroughHistorical: lostCount,
        countPassedThroughNext: 0,
        conversionToNext: 0,
      })
    }
    
    // Add a "Ganho" (Won) row at the end
    const wonCount = totalSrc.filter(isWon).length
    if (wonCount > 0) {
      const firstPhaseHistorical = steps[0]?.countPassedThroughHistorical || 1
      steps.push({
        label: 'GANHO',
        countAtPhase: wonCount,
        countPassedThroughHistorical: wonCount,
        countPassedThroughNext: 0,
        conversionToNext: (wonCount / firstPhaseHistorical) * 100,
      })
    }
    
    return steps
  }, [filteredScope])

  const publicKpis = useMemo(() => buildExtensaoKpis(filteredScope), [filteredScope])

  const cidades = useMemo(() => {
    const grouped = filteredScope.reduce<Record<string, { leads: number; sales: number }>>((acc, l) => {
      const c = cityOf(l)
      if (!c) return acc
      if (!acc[c]) acc[c] = { leads: 0, sales: 0 }
      acc[c].leads += 1
      if (isWon(l)) acc[c].sales += 1
      return acc
    }, {})
    return Object.entries(grouped)
      .map(([city, v]) => ({ city, leads: v.leads, sales: v.sales, conversion: v.leads > 0 ? (v.sales / v.leads) * 100 : 0 }))
      .sort((a, b) => b.leads - a.leads)
  }, [filteredScope])

  const ranking = useMemo(() => {
    const isCloserPipe = (l: any) => normalize(l.pipe).includes('CLOSER')

    const getResponsaveis = (l: any): string[] => {
      if (rankScope === 'sdr') {
        // SDR real: só pipe SDR — a pipe CLOSER usa a coluna responsavel_sdr p/ guardar o closer.
        if (isCloserPipe(l)) return []
        return uniqueOwnerNames([l.responsavel_sdr])
      }
      // Closer: preferir responsavel_closer; senão, se é pipe CLOSER, usar responsavel_sdr como fallback.
      const direct = uniqueOwnerNames([l.responsavel_closer])
      if (direct.length > 0) return direct
      if (isCloserPipe(l)) {
        return uniqueOwnerNames([l.responsavel_sdr])
      }
      return []
    }

    const grouped = filteredScope.reduce<Record<string, {
      tratados: number
      tentativas: number
      agendadas: number
      realizadas: number
      ganho: number
      faturamento: number
      ganhoViaRealizada: number
      ganhoAgendada: number
    }>>((acc, l) => {
      const responsaveis = getResponsaveis(l)
      if (responsaveis.length === 0) return acc
      const weight = 1 / responsaveis.length
      const isAgendada = didStage(l, PHASE_ORDER.indexOf('REUNIAO AGENDADA'), 'passou_por_agendada')
      const isRealizada = didStage(l, PHASE_ORDER.indexOf('REUNIAO REALIZADA'), 'passou_por_realizada')
      const won = isWon(l)

      responsaveis.forEach((resp) => {
        if (!acc[resp]) {
          acc[resp] = {
            tratados: 0,
            tentativas: 0,
            agendadas: 0,
            realizadas: 0,
            ganho: 0,
            faturamento: 0,
            ganhoViaRealizada: 0,
            ganhoAgendada: 0,
          }
        }
        acc[resp].tratados += weight
        acc[resp].tentativas += (parseInt(l.qtd_tentativas, 10) || 0) * weight
        if (isAgendada) acc[resp].agendadas += weight
        if (isRealizada) acc[resp].realizadas += weight
        if (won) {
          acc[resp].ganho += weight
          acc[resp].faturamento += getOfficialRevenueValue(l) * weight
          if (isRealizada) acc[resp].ganhoViaRealizada += weight
          if (isAgendada) acc[resp].ganhoAgendada += weight
        }
      })
      return acc
    }, {})
    return Object.entries(grouped)
      .map(([resp, stats]) => {
        // SDR: % de leads tratados que foram a realizada E viraram ganho.
        // Closer: % dos leads que chegaram a agendada (entraram pra ele) e viraram ganho.
        let conv = 0
        if (rankScope === 'sdr') {
          conv = stats.tratados > 0 ? (stats.ganhoViaRealizada / stats.tratados) * 100 : 0
        } else {
          conv = stats.agendadas > 0 ? (stats.ganhoAgendada / stats.agendadas) * 100 : 0
        }
        return { resp, ...stats, conv }
      })
      .sort((a, b) => {
        if (rankScope === 'closer') {
          // Ordena por vendas → faturamento → conversão (top performers primeiro).
          if (b.ganho !== a.ganho) return b.ganho - a.ganho
          if (b.faturamento !== a.faturamento) return b.faturamento - a.faturamento
          return b.conv - a.conv
        }
        // SDR: leads tratados → vendas geradas → conversão.
        if (b.tratados !== a.tratados) return b.tratados - a.tratados
        if (b.ganho !== a.ganho) return b.ganho - a.ganho
        return b.conv - a.conv
      })
      .slice(0, 10)
  }, [filteredScope, rankScope])

  const cursos = useMemo(() => {
    const grouped = scope.reduce<Record<string, number>>((acc, l) => {
      for (const k of courseValuesOf(l)) {
        acc[k] = (acc[k] || 0) + 1
      }
      return acc
    }, {})
    const total = scope.length || 1
    return Object.entries(grouped)
      .map(([name, value]) => ({ name, value, pct: (value / total) * 100 }))
      .sort((a, b) => b.value - a.value)
  }, [scope])
  const cursoUniverseOptions = useMemo(() => {
    const grouped = leads.reduce<Record<string, number>>((acc, l) => {
      for (const k of courseValuesOf(l)) {
        acc[k] = (acc[k] || 0) + 1
      }
      return acc
    }, {})
    return Object.entries(grouped)
      .map(([name, value]) => ({ id: name, label: name, count: value }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR'))
  }, [leads])

  const cursoOptions = useMemo(
    () => mergeMissingOptions(
      cursos.map((curso) => ({ id: curso.name, label: curso.name, count: curso.value })),
      cursoUniverseOptions
    ),
    [cursoUniverseOptions, cursos]
  )
  useEffect(() => {
    if (selectedCursos.size === 0 && cursoOptions.length > 0) setSelectedCursos(allOptionIds(cursoOptions))
  }, [cursoOptions, selectedCursos.size])

  const origens = useMemo(() => {
    const grouped = scope.reduce<Record<string, number>>((acc, l) => {
      const k = originOf(l)
      acc[k] = (acc[k] || 0) + 1
      return acc
    }, {})
    const total = scope.length || 1
    return Object.entries(grouped)
      .map(([name, value]) => ({ name, value, pct: (value / total) * 100 }))
      .sort((a, b) => b.value - a.value)
  }, [scope])
  const origemUniverseOptions = useMemo(() => {
    const grouped = leads.reduce<Record<string, number>>((acc, l) => {
      const k = originOf(l)
      acc[k] = (acc[k] || 0) + 1
      return acc
    }, {})
    return Object.entries(grouped)
      .map(([name, value]) => ({ id: name, label: name, count: value }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR'))
  }, [leads])

  const origemOptions = useMemo(
    () => mergeMissingOptions(
      origens.map((origem) => ({ id: origem.name, label: origem.name, count: origem.value })),
      origemUniverseOptions
    ),
    [origemUniverseOptions, origens]
  )
  useEffect(() => {
    if (selectedOrigens.size === 0 && origemOptions.length > 0) setSelectedOrigens(allOptionIds(origemOptions))
  }, [origemOptions, selectedOrigens.size])

  const rangeLabel = formatRangeLabel(fromDate, toDate)

  // Calcular tendência e origens
  const trendData = useMemo(() => buildLeadTrend(filteredScope, fromDate, toDate), [filteredScope, fromDate, toDate])
  const topOriginsData = useMemo(() => buildTopOrigins(filteredScope), [filteredScope])
  const lossReasons = useMemo(() => buildLossReasonsFromLeads(filteredScope), [filteredScope])
  const paymentData = useMemo(() => buildCategoryBreakdown(filteredScope, (lead) => String(lead.forma_pagamento || '')), [filteredScope])
  const segmentData = useMemo(() => buildSegmentRevenueBreakdown(filteredScope), [filteredScope])
  const pipelineStats = useMemo(() => buildPipelineStats(filteredScope), [filteredScope])
  const sdrEfficiency = useMemo(() => buildSdrEfficiency(filteredScope), [filteredScope])
  const phaseAging = useMemo(() => buildPhaseAging(filteredScope), [filteredScope])
  const phaseTimingsData = useMemo(() => buildPhaseTimings(filteredScope), [filteredScope])
  const installmentData = useMemo(
    () => buildCategoryBreakdown(filteredScope.filter(isWon), (l) => String(l.condicao_parcelamento || '')),
    [filteredScope]
  )
  const tentativaData = useMemo(
    () => buildCategoryBreakdown(filteredScope, (l) => {
      const raw = String(l.tipos_tentativas || '').trim()
      if (!raw) return 'Não informado'
      return raw.split(',')[0].trim()
    }),
    [filteredScope]
  )

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center" style={{ background: 'var(--bg-0)' }}>
        <div className="animate-spin rounded-full h-8 w-8" style={{ border: '2px solid var(--line-2)', borderBottomColor: 'var(--brand)' }} />
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-auto px-6 py-6" style={{ background: 'var(--bg-0)' }}>
      {/* HEADER */}
      <div className="flex items-start justify-between mb-6 gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] mb-1" style={{ color: 'var(--ink-3)' }}>
            SETORES / EXTENSÃO
          </p>
          <h1 className="text-xl font-bold" style={{ color: 'var(--ink-0)' }}>
            Funil SDR/Closer · {rangeLabel}
          </h1>
        </div>
        <div className="flex flex-col items-end gap-2">
          <DashboardFilterBar
            fromDate={fromDate}
            toDate={toDate}
            onDateChange={(from, to) => { setFromDate(from); setToDate(to) }}
            onSemester={() => { setFromDate(toIsoDate(currentSemesterStart())); setToDate('') }}
            onAllDates={() => { setFromDate(''); setToDate('') }}
            groups={[
              { key: 'curso', label: 'Cursos', options: cursoOptions, selectedIds: selectedCursos, onChange: setSelectedCursos, onSelectAll: () => setSelectedCursos(allOptionIds(cursoOptions)), isOpen: openFilter === 'curso', onToggle: () => setOpenFilter(openFilter === 'curso' ? null : 'curso') },
              { key: 'origem', label: 'Origem', options: origemOptions, selectedIds: selectedOrigens, onChange: setSelectedOrigens, onSelectAll: () => setSelectedOrigens(allOptionIds(origemOptions)), isOpen: openFilter === 'origem', onToggle: () => setOpenFilter(openFilter === 'origem' ? null : 'origem') },
            ]}
          />
          <p className="text-right text-[11px]" style={{ color: 'var(--ink-3)' }}>
            {fmtCount(filteredScope.length)} leads · {rangeLabel}
          </p>
          {excludedUndatedCount > 0 ? (
            <p className="text-right text-[11px]" style={{ color: 'var(--warn)' }}>
              {fmtCount(excludedUndatedCount)} lead(s) sem data ficaram fora do período
            </p>
          ) : null}
        </div>
      </div>

      {/* KPIs */}
      <PublicKpiGrid kpis={publicKpis} setor="extensao" />

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <KPICard title="Taxa SDR → Agenda" value={`${stats.convAgendamento.toFixed(1)}%`} subtitle={`${stats.agendadas.toLocaleString('pt-BR')} de ${stats.total.toLocaleString('pt-BR')} leads`} />
        <KPICard title="Conversão Real" value={`${stats.convCloser.toFixed(1)}%`} subtitle={`${stats.ganho.toLocaleString('pt-BR')} vendas / ${stats.realizadas.toLocaleString('pt-BR')} reuniões`} isAccent />
        <KPICard title="Ticket Médio" value={stats.ticketMedio > 0 ? fmtBRL(stats.ticketMedio, true) : '—'} subtitle="Valor negociado dos ganhos" />
        <KPICard title="No-show / Negociação" value={`${stats.noShow.toLocaleString('pt-BR')} / ${stats.emNegociacao.toLocaleString('pt-BR')}`} subtitle="Risco e pipeline aberto" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <KPICard title="Pipeline aberto · Extensão" value={pipelineStats.value > 0 ? fmtBRL(pipelineStats.value, true) : '—'} subtitle={`${pipelineStats.count.toLocaleString('pt-BR')} leads em tratativa`} isAccent />
        <KPICard title="Tentativas até venda · Extensão" value={sdrEfficiency.avgAttemptsWon > 0 ? sdrEfficiency.avgAttemptsWon.toFixed(1) : '—'} subtitle={`${sdrEfficiency.highAttemptOpen.toLocaleString('pt-BR')} leads abertos com 3+ tentativas`} />
        <KPICard title="Parados 14+ dias · Extensão" value={pipelineStats.stale14.toLocaleString('pt-BR')} subtitle="leads abertos sem atualização recente" />
      </div>

      {/* FUNIL */}
      <div className="grid grid-cols-1 gap-4 mb-6">
        <div className="rounded-xl p-5" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
          <div className="flex items-center justify-between mb-4 gap-2">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-0)' }}>
              Funil por etapa · Extensão
            </h2>
            <div className="flex items-center gap-1.5">
              {(cursoFilter || origemFilter) && (
                <>
                  {cursoFilter && (
                    <FilterChip label={`curso: ${cursoFilter}`} onClear={() => setCursoFilter(null)} />
                  )}
                  {origemFilter && (
                    <FilterChip label={`origem: ${origemFilter}`} onClear={() => setOrigemFilter(null)} />
                  )}
                </>
              )}
              <span
                className="px-2 py-0.5 rounded-md text-[10px] font-semibold"
                style={{ background: 'var(--bg-3)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}
              >
                SDR → Closer
              </span>
            </div>
          </div>

          <div className="space-y-0">
            {funnel.map((f, i) => {
              const isLast = i === funnel.length - 1
              const base = funnel[0]?.countAtPhase || 1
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
                          width: `${Math.max(1, barPct)}%`,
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
      </div>

      {phaseAging.length > 0 && (
        <div className="rounded-xl mb-6" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
          <div className="flex items-center justify-between px-5 py-3 border-b" style={{ borderColor: 'var(--line)' }}>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-0)' }}>
              Gargalos de pipeline · Extensão
            </h2>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold" style={{ background: 'var(--bg-3)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}>
              valor aberto por etapa
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--ink-3)', borderBottom: '1px solid var(--line)' }}>
                  <th className="px-5 py-2.5 font-semibold">Etapa</th>
                  <th className="px-3 py-2.5 font-semibold text-center">Leads abertos</th>
                  <th className="px-3 py-2.5 font-semibold text-center">14+ dias</th>
                  <th className="px-5 py-2.5 font-semibold text-right">Valor em pipeline</th>
                </tr>
              </thead>
              <tbody className="text-xs">
                {phaseAging.map((row, index) => (
                  <tr key={row.phase} style={{ borderBottom: index === phaseAging.length - 1 ? 'none' : '1px solid var(--line)' }}>
                    <td className="px-5 py-3 font-semibold" style={{ color: 'var(--ink-0)' }}>{row.phase}</td>
                    <td className="px-3 py-3 tabular-nums text-center" style={{ color: 'var(--ink-1)' }}>{row.leads.toLocaleString('pt-BR')}</td>
                    <td className="px-3 py-3 tabular-nums text-center" style={{ color: row.stale14 > 0 ? 'var(--warn)' : 'var(--ink-2)' }}>{row.stale14.toLocaleString('pt-BR')}</td>
                    <td className="px-5 py-3 tabular-nums text-right font-semibold" style={{ color: row.value > 0 ? 'var(--pos)' : 'var(--ink-3)' }}>{row.value > 0 ? fmtBRL(row.value, true) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MAPA FULL WIDTH */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="col-span-2 rounded-xl p-5" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-0)' }}>
              Mapa de calor · Rio Grande do Sul
            </h2>
            <span
              className="px-2 py-0.5 rounded-md text-[10px] font-semibold"
              style={{ background: 'var(--bg-3)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}
            >
              densidade de leads
            </span>
          </div>
          <div style={{ borderRadius: 10, overflow: 'hidden', border: '1px solid var(--line)', minHeight: '420px' }}>
            <RSCitiesHeatMap cities={cidades} heightClass="h-[420px]" />
          </div>
        </div>
      </div>

      {/* TENDÊNCIA DE LEADS + ORIGENS - Mini cards minimalistas */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        {/* Tendência de Leads - Gráfico de linha */}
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

        {/* Origens - Mini card */}
        <div className="rounded-xl p-5" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
          <div className="mb-3">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-0)' }}>Origens (top 5)</h2>
            <p className="text-[10px] mt-1" style={{ color: 'var(--ink-3)' }}>Leads e conversão por origem do lead.</p>
          </div>
          <div className="space-y-2">
            {topOriginsData && topOriginsData.length > 0 ? topOriginsData.slice(0, 5).map((c, i) => {
              const pct = Math.round((c.conversions / (c.leads || 1)) * 100)
              return (
                <div key={i} className="space-y-0.5">
                  <div className="flex justify-between text-[10px]">
                    <span style={{ color: 'var(--ink-2)' }} className="truncate flex-1 pr-2">{c.origin}</span>
                    <span style={{ color: 'var(--brand)', fontWeight: 600 }}>{pct}%</span>
                  </div>
                  <div className="w-full h-1 rounded-full overflow-hidden" style={{ background: 'var(--line-2)' }}>
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--brand)' }} />
                  </div>
                </div>
              )
            }) : <p className="text-xs italic" style={{ color: 'var(--ink-3)' }}>Sem dados</p>}
          </div>
        </div>
      </div>

      {/* MOTIVOS DE PERDA */}
      {(paymentData.length > 0 || segmentData.length > 0) && (
        <div className="grid grid-cols-2 gap-4 mb-6">
          <CategoryDonut title="Forma de pagamento" items={paymentData} />
          <CategoryDonut title="Segmentos" items={segmentData} />
        </div>
      )}

      {/* MOTIVOS DE PERDA */}
      {lossReasons.length > 0 && (
        <div className="rounded-xl p-5 mb-6" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
          <LossReasonsPanel items={lossReasons} title="Motivos de Perda — Extensão" />
        </div>
      )}

      {/* TEMPO MÉDIO POR FASE */}
      {phaseTimingsData.length > 0 && (
        <div className="rounded-xl mb-6" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
          <div className="flex items-center justify-between px-5 py-3 border-b" style={{ borderColor: 'var(--line)' }}>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-0)' }}>Tempo médio por fase · Extensão</h2>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold" style={{ background: 'var(--bg-3)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}>
              gargalo de ciclo
            </span>
          </div>
          <div className="p-5 space-y-2">
            {phaseTimingsData.map((row) => {
              const maxDays = Math.max(...phaseTimingsData.map((r) => r.avgDays), 1)
              return (
                <div key={row.phase}>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span style={{ color: 'var(--ink-1)' }}>{row.phase}</span>
                    <span className="tabular-nums font-semibold" style={{ color: row.avgDays > 7 ? 'var(--warn)' : 'var(--ink-0)' }}>
                      {row.avgDays.toFixed(1)}d · {row.count} leads
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-3)' }}>
                    <div className="h-full rounded-full" style={{ width: `${(row.avgDays / maxDays) * 100}%`, background: row.avgDays > 7 ? 'var(--warn)' : 'var(--brand)' }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* CONDIÇÃO PARCELAMENTO + TIPOS TENTATIVA */}
      {(installmentData.length > 0 || tentativaData.length > 0) && (
        <div className="grid grid-cols-2 gap-4 mb-6">
          {installmentData.length > 0 && <CategoryDonut title="Condição de parcelamento · vendas" items={installmentData} />}
          {tentativaData.length > 0 && <CategoryDonut title="Canal de primeiro contato" items={tentativaData} />}
        </div>
      )}

      {/* RANKING SDR / CLOSER */}
      <div className="rounded-xl" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
        <div className="flex items-center justify-between px-5 py-3 border-b" style={{ borderColor: 'var(--line)' }}>
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-0)' }}>
              Ranking · Extensão
            </h2>
            <span
              className="px-2 py-0.5 rounded-md text-[10px] font-semibold"
              style={{ background: 'var(--bg-3)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}
            >
              {rangeLabel}
            </span>
          </div>
          <div className="inline-flex p-0.5 rounded-lg" style={{ background: 'var(--bg-3)', border: '1px solid var(--line)' }}>
            {(['sdr', 'closer'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setRankScope(s)}
                className="px-2.5 py-1 text-[11px] rounded-md font-semibold transition-all"
                style={
                  rankScope === s
                    ? { background: 'var(--brand)', color: 'var(--brand-ink)' }
                    : { color: 'var(--ink-3)' }
                }
              >
                {s === 'sdr' ? 'SDR' : 'Closer'}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--ink-3)', borderBottom: '1px solid var(--line)' }}>
                <th className="px-5 py-2.5 font-semibold">#</th>
                <th className="px-3 py-2.5 font-semibold">{rankScope === 'sdr' ? 'SDR' : 'CLOSER'}</th>
                <th className="px-3 py-2.5 font-semibold text-center">LEADS TRATADOS</th>
                <th className="px-3 py-2.5 font-semibold text-center">TENTATIVAS</th>
                <th className="px-3 py-2.5 font-semibold text-center">REUNIÕES AGENDADAS</th>
                <th className="px-3 py-2.5 font-semibold text-center">REALIZADAS</th>
                <th className="px-3 py-2.5 font-semibold text-center">VENDAS</th>
                <th className="px-3 py-2.5 font-semibold text-center">VALOR VENDIDO</th>
                <th className="px-5 py-2.5 font-semibold text-center">CONV.</th>
              </tr>
            </thead>
            <tbody className="text-xs">
              {ranking.length > 0 ? (
                ranking.map((r, i) => (
                  <tr key={r.resp} style={{ borderBottom: i === ranking.length - 1 ? 'none' : '1px solid var(--line)' }}>
                    <td className="px-5 py-3 tabular-nums" style={{ color: 'var(--ink-3)' }}>
                      {String(i + 1).padStart(2, '0')}
                    </td>
                    <td className="px-3 py-3 font-semibold" style={{ color: 'var(--ink-0)' }}>{r.resp}</td>
                    <td className="px-3 py-3 tabular-nums text-center" style={{ color: 'var(--ink-1)' }}>{fmtCount(r.tratados)}</td>
                    <td className="px-3 py-3 tabular-nums text-center" style={{ color: 'var(--ink-1)' }}>{fmtCount(r.tentativas)}</td>
                    <td className="px-3 py-3 tabular-nums text-center" style={{ color: 'var(--ink-1)' }}>{fmtCount(r.agendadas)}</td>
                    <td className="px-3 py-3 tabular-nums text-center" style={{ color: 'var(--ink-1)' }}>{fmtCount(r.realizadas)}</td>
                    <td className="px-3 py-3 tabular-nums text-center" style={{ color: 'var(--ink-1)' }}>{fmtCount(r.ganho)}</td>
                    <td className="px-3 py-3 tabular-nums text-center" style={{ color: 'var(--ink-1)' }}>
                      {r.faturamento > 0 ? fmtBRL(r.faturamento) : '—'}
                    </td>
                    <td className="px-5 py-3 text-center">
                      <span
                        className="px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums"
                        style={{
                          background: r.conv >= 20 ? 'rgba(46,184,114,0.1)' : 'var(--bg-3)',
                          color: r.conv >= 20 ? 'var(--pos)' : 'var(--ink-2)',
                          border: `1px solid ${r.conv >= 20 ? 'rgba(46,184,114,0.3)' : 'var(--line)'}`,
                        }}
                      >
                        {r.conv.toFixed(1)}%
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9} className="px-5 py-6 text-center text-xs italic" style={{ color: 'var(--ink-3)' }}>
                    Sem dados no período.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

const FilterChip: React.FC<{ label: string; onClear: () => void }> = ({ label, onClear }) => (
  <button
    type="button"
    onClick={onClear}
    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors"
    style={{
      background: 'rgba(87,156,255,0.1)',
      color: 'var(--brand)',
      border: '1px solid var(--brand)',
    }}
    title="Limpar filtro"
  >
    <span className="truncate max-w-[140px]">{label}</span>
    <span style={{ opacity: 0.7 }}>×</span>
  </button>
)

const DONUT_COLORS = ['#60a5fa', '#34d399', '#fbbf24', '#f472b6', '#a78bfa', '#fb7185']

const CategoryDonut: React.FC<{ title: string; items: { name: string; value: number; revenue?: number }[] }> = ({ title, items }) => (
  <div className="rounded-xl p-5" style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}>
    <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--ink-0)' }}>{title}</h2>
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
              {typeof item.revenue === 'number' && (
                <span className="tabular-nums text-[10px] font-semibold whitespace-nowrap" style={{ color: 'var(--pos)' }}>
                  {fmtBRL(item.revenue, true)}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    ) : (
      <p className="text-xs italic" style={{ color: 'var(--ink-3)' }}>Sem cobertura suficiente no período.</p>
    )}
  </div>
)
