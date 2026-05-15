'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useData } from '@/contexts/DataContext'
import { KPICard } from '@/components/dashboard-bi/KPICard'
import { CardModal } from '@/components/dashboard-bi/CardModal'
import { GoToActivity, GoToSummary } from '@/components/dashboard-bi/GoToActivity'
import { DashboardHeader } from '@/components/dashboard-bi/DashboardHeader'
import { DashboardFilterBar } from '@/components/dashboard'
import { allOptionIds, buildFilterOptions, currentSemesterStart, filterByDateRange as filterRowsByDateRange, leadAdset, toIsoDate } from '@/lib/dashboard/filters'
import { getOfficialRevenueValue } from '@/lib/dashboard/revenue'
import { RSCitiesHeatMap } from '@/components/dashboard-bi/RSCitiesHeatMap'

type DashboardTab = 'geral' | 'extensao' | 'vestibular'
type FunnelScope = 'ext' | 'vest'
type FunnelBreakdownMode = 'course' | 'origin'

interface AndreDashboardProps {
  headerTitle?: string
  headerSubtitle?: string
  initialTab?: DashboardTab
  lockedTab?: DashboardTab
  hideTabSelector?: boolean
}

type FunnelStep = {
  key: string
  label: string
  match: (lead: any) => boolean
}

const isYes = (value: unknown) => ['sim', 'true', '1', 'yes'].includes(String(value || '').trim().toLowerCase())

const normalize = (value: unknown) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim()

const canonicalPhase = (value: unknown) => normalize(value).replace(/[^A-Z0-9]+/g, ' ').trim()

const toInt = (value: unknown) => {
  const n = parseInt(String(value || '0'), 10)
  return Number.isFinite(n) ? n : 0
}

const parseDate = (value: unknown): Date | null => {
  if (!value) return null
  const text = String(value).trim()
  if (!text) return null

  const direct = new Date(text)
  if (!Number.isNaN(direct.getTime())) return direct

  const match = text.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?$/)
  if (!match) return null

  const day = Number(match[1])
  const month = Number(match[2]) - 1
  const year = Number(match[3].length === 2 ? `20${match[3]}` : match[3])
  const hour = Number(match[4] || 0)
  const minute = Number(match[5] || 0)
  const date = new Date(year, month, day, hour, minute)
  return Number.isNaN(date.getTime()) ? null : date
}

const getPhase = (lead: any) => normalize(lead.etapa_atual || lead.fase)
const phaseIs = (lead: any, ...labels: string[]) => {
  const phase = canonicalPhase(lead.etapa_atual || lead.fase)
  return labels.some((label) => canonicalPhase(label) === phase)
}
const getOwner = (lead: any) =>
  String(
    lead.responsavel_closer || lead.responsavel_sdr || lead.vendedor || lead.responsavel || lead.consultor || 'Sem responsável'
  )
const getName = (lead: any) => String(lead.nome_lead || lead.nome || 'Lead sem nome')
const cleanCourseLabel = (value: string) =>
  value
    .replace(/^\s*(curso|etiqueta)\s*[:\-]\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()

const splitLabelList = (value: unknown) =>
  String(value || '')
    .split(/[|,;]+/)
    .map((item) => cleanCourseLabel(item))
    .filter(Boolean)

const normalizeCourseKey = (value: unknown) => canonicalPhase(value)

const FUNNEL_ALLOWED_COURSES = [
  'ESCOLA DE NEGÓCIOS AFE',
  'MBA BUSINESS INTUITION',
  'ESP. ONTOPSICOLOGIA',
  'ESP. CDIA',
  'ESP. PEDAGOGIA OPL',
  'ESP. BUSINESS LAW'
]

const allowedFunnelCourseMap = FUNNEL_ALLOWED_COURSES.reduce<Map<string, string>>((acc, label) => {
  acc.set(normalizeCourseKey(label), label)
  return acc
}, new Map<string, string>())

const getCourse = (lead: any) => {
  const etiquetaParts = splitLabelList(lead.etiqueta || lead.etiquetas || lead.curso_etiqueta)
  if (etiquetaParts.length > 0) return etiquetaParts[0]
  return cleanCourseLabel(String(lead.curso_final || lead.curso_interesse || lead.curso || 'Não informado'))
}
const getVestCourse = (lead: any) =>
  cleanCourseLabel(String(lead.curso_interesse || lead.curso_final || lead.curso || 'Não informado'))
const getAllowedFunnelCourse = (lead: any) => {
  const courseTokens = [
    ...splitLabelList(lead.etiqueta || lead.etiquetas || lead.curso_etiqueta),
    cleanCourseLabel(String(lead.curso_final || '')),
    cleanCourseLabel(String(lead.curso_interesse || '')),
    cleanCourseLabel(String(lead.curso || ''))
  ]
    .map((token) => normalizeCourseKey(token))
    .filter(Boolean)

  const rawLabelText = normalizeCourseKey(lead.etiqueta || lead.etiquetas || lead.curso_etiqueta || '')
  for (const [allowedKey, label] of allowedFunnelCourseMap.entries()) {
    if (courseTokens.some((token) => token === allowedKey || token.includes(allowedKey))) {
      return label
    }
    if (rawLabelText.includes(allowedKey)) {
      return label
    }
  }

  return null
}
const getOrigin = (lead: any) => String(lead.origem_lead || lead.campanha_de_origem || lead.origem || 'Não informado')
const getCampaign = (lead: any) => String(lead.campanha_de_origem || 'Não informado')
const getSegment = (lead: any) => String(lead.segmento || lead.curso_final || lead.curso_etiqueta || 'Não informado')
const getCity = (lead: any) => String(lead.cidade || 'Não informado')
const isUnassignedOwner = (owner: string) => normalize(owner).includes('SEM RESPONSAVEL')
const getValue = (lead: any) => getOfficialRevenueValue(lead)
const getRevenueValue = (lead: any) => getOfficialRevenueValue(lead)
const getUpdated = (lead: any) =>
  parseDate(lead.data_atualizacao || lead.data_criacao || lead.data_reuniao_visita || lead.data_matricula)
const formatCurrencyRounded = (value: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(Math.round(value || 0))

const isScheduled = (lead: any) => isYes(lead.passou_por_agendada) || getPhase(lead).includes('AGEND')
const isMeetingHeld = (lead: any) =>
  isYes(lead.reuniao_realizada) || isYes(lead.passou_por_realizada) || getPhase(lead).includes('REALIZ')
const isLostPhase = (phase: string) => phase.includes('PERDIDO')
const extWonMarkers = [
  'CONFIRMOU PARTICIPACAO',
  'INSCRICAO REALIZADA',
  'CONTRATO ASSINADO',
  'FINANCEIRO REALIZADO',
  'BOLETO LINK ENVIADO',
  'GANHO',
  'MATRICULA REALIZADA'
]
const isSaleExt = (lead: any) => {
  const phase = canonicalPhase(lead.etapa_atual || lead.fase)
  if (!phase || isLostPhase(phase)) return false
  return extWonMarkers.some((marker) => phase.includes(marker))
}
const isSaleVest = (lead: any) => {
  const phase = canonicalPhase(lead.etapa_atual || lead.fase)
  if (!phase || isLostPhase(phase)) return false
  return phase.includes('MATRICULA')
}
const isNegotiation = (lead: any) => {
  const phase = getPhase(lead)
  return phase.includes('NEGOCI') || phase.includes('FECHAMENTO')
}
const isInContactVest = (lead: any) => getPhase(lead).includes('CONTATO')
const isAdvancedNegotiationVest = (lead: any) => getPhase(lead).includes('NEGOCI')

const extFunnel: FunnelStep[] = [
  { key: 'novas-oportunidades', label: 'Novas Oportunidades', match: (lead) => phaseIs(lead, 'Novas Oportunidades') },
  { key: 'contato-1', label: '1° Contato', match: (lead) => phaseIs(lead, '1° Contato', '1 Contato') },
  { key: 'contato-2', label: '2° Contato', match: (lead) => phaseIs(lead, '2° Contato', '2 Contato') },
  { key: 'contato-3', label: '3° Contato', match: (lead) => phaseIs(lead, '3° Contato', '3 Contato') },
  { key: 'contato-efetivado', label: 'Contato Efetivado', match: (lead) => phaseIs(lead, 'Contato Efetivado') },
  { key: 'noshow', label: 'Noshow', match: (lead) => phaseIs(lead, 'Noshow', 'No Show') },
  { key: 'reuniao-agendada', label: 'Reunião Agendada', match: (lead) => phaseIs(lead, 'Reunião Agendada', 'Agendado') },
  { key: 'reuniao-realizada', label: 'Reunião Realizada', match: (lead) => phaseIs(lead, 'Reunião Realizada', 'Realizado') },
  { key: 'em-atencao', label: 'Em Atenção', match: (lead) => phaseIs(lead, 'Em Atenção', 'Em Atencao') },
  { key: 'em-negociacao', label: 'Em Negociação', match: (lead) => phaseIs(lead, 'Em Negociação', 'Negociação') },
  {
    key: 'confirmou-participacao',
    label: 'Confirmou Participação',
    match: (lead) => phaseIs(lead, 'Confirmou Participação', 'Confirmou Participacao')
  },
  {
    key: 'inscricao-realizada',
    label: 'Inscrição Realizada',
    match: (lead) => phaseIs(lead, 'Inscrição Realizada', 'Inscricao Realizada')
  },
  { key: 'contrato-assinado', label: 'Contrato Assinado', match: (lead) => phaseIs(lead, 'Contrato Assinado') },
  { key: 'financeiro-realizado', label: 'Financeiro Realizado', match: (lead) => phaseIs(lead, 'Financeiro Realizado') },
  {
    key: 'boleto-link-enviado',
    label: 'Boleto/Link Enviado',
    match: (lead) => phaseIs(lead, 'Boleto/Link Enviado', 'Boleto Link Enviado')
  },
  { key: 'ganho', label: 'Ganho', match: (lead) => phaseIs(lead, 'Ganho') },
  { key: 'perdido', label: 'Perdido', match: (lead) => phaseIs(lead, 'Perdido') }
]

const vestFunnel: FunnelStep[] = [
  { key: 'leads', label: 'Leads', match: () => true },
  { key: 'contato', label: 'Em contato', match: isInContactVest },
  { key: 'negociacao', label: 'Negociação', match: isAdvancedNegotiationVest },
  { key: 'agendado', label: 'Agendado', match: isScheduled },
  { key: 'matricula', label: 'Matrícula', match: isSaleVest }
]

const FUNNEL_CATEGORY_COLORS = [
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#06B6D4',
  '#84CC16',
  '#F97316',
  '#EC4899',
  '#14B8A6'
]
const FUNNEL_OTHERS_COLOR = '#94A3B8'

const groupSum = (items: any[], groupBy: (item: any) => string, valueBy: (item: any) => number) => {
  const grouped = items.reduce<Record<string, number>>((acc, item) => {
    const key = groupBy(item)
    acc[key] = (acc[key] || 0) + valueBy(item)
    return acc
  }, {})

  return Object.entries(grouped)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
}

const downloadCsv = (filename: string, rows: Record<string, any>[]) => {
  if (!rows.length) return
  const headers = Object.keys(rows[0])
  const body = rows.map((row) =>
    headers
      .map((h) => {
        const cell = String(row[h] ?? '').replace(/"/g, '""')
        return `"${cell}"`
      })
      .join(',')
  )
  const csv = [headers.join(','), ...body].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export const AndreDashboard: React.FC<AndreDashboardProps> = ({
  headerTitle = 'Comercial — André',
  headerSubtitle = 'Visão Geral, Extensão e Vestibular',
  initialTab = 'geral',
  lockedTab,
  hideTabSelector = false
}) => {
  const { leads, leadsVestibular, isLoading, refreshData } = useData()

  const [activeTab, setActiveTab] = useState<DashboardTab>(initialTab)
  const [fromDate, setFromDate] = useState<string>(toIsoDate(currentSemesterStart()))
  const [toDate, setToDate] = useState<string>('')
  const [selectedOrigens, setSelectedOrigens] = useState<Set<string>>(new Set())
  const [selectedCampanhas, setSelectedCampanhas] = useState<Set<string>>(new Set())
  const [selectedConjuntos, setSelectedConjuntos] = useState<Set<string>>(new Set())
  const [openGlobalFilter, setOpenGlobalFilter] = useState<string | null>(null)
  const [selectedExtCourse, setSelectedExtCourse] = useState('all')
  const [selectedVestCourse, setSelectedVestCourse] = useState('all')
  const [extFunnelBreakdown, setExtFunnelBreakdown] = useState<FunnelBreakdownMode>('course')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null)
  const [selectedFunnel, setSelectedFunnel] = useState<{ scope: FunnelScope; key: string } | null>(null)
  const [gotoSummary, setGotoSummary] = useState<GoToSummary | null>(null)
  const [showHeatMap, setShowHeatMap] = useState(false)

  useEffect(() => {
    if (lockedTab) {
      setActiveTab(lockedTab)
    }
  }, [lockedTab])

  const extCourseOptions = useMemo(() => {
    const availableKeys = leads.reduce<Set<string>>((acc, lead) => {
      const label = getAllowedFunnelCourse(lead)
      if (label) {
        acc.add(normalizeCourseKey(label))
      }
      return acc
    }, new Set<string>())

    return FUNNEL_ALLOWED_COURSES.filter((label) => availableKeys.has(normalizeCourseKey(label))).map((label) => ({
      value: normalizeCourseKey(label),
      label
    }))
  }, [leads])

  useEffect(() => {
    if (selectedExtCourse === 'all') return
    if (!extCourseOptions.some((option) => option.value === selectedExtCourse)) {
      setSelectedExtCourse('all')
    }
  }, [extCourseOptions, selectedExtCourse])

  const vestCourseOptions = useMemo(() => {
    const scoped = filterRowsByDateRange(leadsVestibular, fromDate, toDate, getUpdated)
    const grouped = scoped.reduce<Record<string, string>>((acc, lead) => {
      const label = getVestCourse(lead)
      const key = normalizeCourseKey(label)
      if (key && !acc[key]) acc[key] = label
      return acc
    }, {})

    return Object.entries(grouped)
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))
  }, [leadsVestibular, fromDate, toDate])

  useEffect(() => {
    if (selectedVestCourse === 'all') return
    if (!vestCourseOptions.some((option) => option.value === selectedVestCourse)) {
      setSelectedVestCourse('all')
    }
  }, [vestCourseOptions, selectedVestCourse])

  const dateExtSource = useMemo(() => filterRowsByDateRange(leads, fromDate, toDate, getUpdated), [leads, fromDate, toDate])
  const dateVestSource = useMemo(() => filterRowsByDateRange(leadsVestibular, fromDate, toDate, getUpdated), [leadsVestibular, fromDate, toDate])
  const globalFilterBase = useMemo(() => [...dateExtSource, ...dateVestSource], [dateExtSource, dateVestSource])
  const origemOptions = useMemo(() => buildFilterOptions(globalFilterBase, getOrigin), [globalFilterBase])
  const campanhaOptions = useMemo(() => buildFilterOptions(globalFilterBase, getCampaign), [globalFilterBase])
  const conjuntoOptions = useMemo(() => buildFilterOptions(globalFilterBase, leadAdset), [globalFilterBase])

  useEffect(() => { if (selectedOrigens.size === 0 && origemOptions.length > 0) setSelectedOrigens(allOptionIds(origemOptions)) }, [origemOptions, selectedOrigens.size])
  useEffect(() => { if (selectedCampanhas.size === 0 && campanhaOptions.length > 0) setSelectedCampanhas(allOptionIds(campanhaOptions)) }, [campanhaOptions, selectedCampanhas.size])
  useEffect(() => { if (selectedConjuntos.size === 0 && conjuntoOptions.length > 0) setSelectedConjuntos(allOptionIds(conjuntoOptions)) }, [conjuntoOptions, selectedConjuntos.size])

  const applyGlobalLeadFilters = useCallback(
    (items: any[]) => {
      if (selectedOrigens.size === 0 || selectedCampanhas.size === 0 || selectedConjuntos.size === 0) return []
      return items.filter((lead) => selectedOrigens.has(getOrigin(lead)) && selectedCampanhas.has(getCampaign(lead)) && selectedConjuntos.has(leadAdset(lead)))
    },
    [selectedOrigens, selectedCampanhas, selectedConjuntos]
  )

  const extSource = useMemo(() => {
    const scoped = applyGlobalLeadFilters(dateExtSource)
    if (selectedExtCourse === 'all') return scoped
    return scoped.filter((lead) => normalizeCourseKey(getAllowedFunnelCourse(lead)) === selectedExtCourse)
  }, [dateExtSource, selectedExtCourse, applyGlobalLeadFilters])

  const extFunnelSource = useMemo(
    () => extSource.filter((lead) => Boolean(getAllowedFunnelCourse(lead))),
    [extSource]
  )

  const vestSource = useMemo(() => {
    const scoped = applyGlobalLeadFilters(dateVestSource)
    if (selectedVestCourse === 'all') return scoped
    return scoped.filter((lead) => normalizeCourseKey(getVestCourse(lead)) === selectedVestCourse)
  }, [dateVestSource, selectedVestCourse, applyGlobalLeadFilters])

  const allLeads = useMemo(() => [...extSource, ...vestSource], [extSource, vestSource])

  const extStats = useMemo(() => {
    const totalLeads = extSource.length
    const scheduled = extSource.filter(isScheduled).length
    const meetings = extSource.filter(isMeetingHeld).length
    const sales = extSource.filter(isSaleExt).length
    const inNegotiation = extSource.filter(isNegotiation).length
    const conversion = totalLeads > 0 ? (sales / totalLeads) * 100 : 0
    const realConversion = meetings > 0 ? (sales / meetings) * 100 : 0
    const closedRevenue = extSource.filter(isSaleExt).reduce((acc, lead) => acc + getRevenueValue(lead), 0)
    const openPipelineRevenue = extSource
      .filter((lead) => !isSaleExt(lead) && !isLostPhase(canonicalPhase(lead.etapa_atual || lead.fase)))
      .reduce((acc, lead) => acc + getRevenueValue(lead), 0)
    return {
      totalLeads,
      scheduled,
      meetings,
      sales,
      inNegotiation,
      conversion,
      realConversion,
      revenue: closedRevenue,
      closedRevenue,
      openPipelineRevenue,
    }
  }, [extSource])

  const vestStats = useMemo(() => {
    const totalLeads = vestSource.length
    const inContact = vestSource.filter(isInContactVest).length
    const inNegotiation = vestSource.filter(isAdvancedNegotiationVest).length
    const scheduled = vestSource.filter(isScheduled).length
    const sales = vestSource.filter(isSaleVest).length
    const conversion = totalLeads > 0 ? (sales / totalLeads) * 100 : 0
    const revenue = vestSource.filter(isSaleVest).reduce((acc, lead) => acc + getRevenueValue(lead), 0)
    return { totalLeads, inContact, inNegotiation, scheduled, sales, conversion, revenue }
  }, [vestSource])

  const geralStats = useMemo(() => {
    const total = allLeads.length
    const extSales = extSource.filter(isSaleExt).length
    const vestSales = vestSource.filter(isSaleVest).length
    const sales = extSales + vestSales
    const conversion = total > 0 ? (sales / total) * 100 : 0
    const extClosedRevenue = extSource.filter(isSaleExt).reduce((acc, lead) => acc + getRevenueValue(lead), 0)
    const revenue = extClosedRevenue
    const estimatedProfit = extClosedRevenue
    return { total, sales, conversion, revenue, estimatedProfit }
  }, [allLeads, extSource, vestSource])

  const extRanking = useMemo(() => {
    const grouped = extSource.reduce<
      Record<string, { leads: number; attempts: number; scheduled: number; meetings: number; sales: number }>
    >((acc, lead) => {
      const owner = getOwner(lead)
      if (!acc[owner]) acc[owner] = { leads: 0, attempts: 0, scheduled: 0, meetings: 0, sales: 0 }
      acc[owner].leads += 1
      acc[owner].attempts += toInt(lead.qtd_tentativas)
      if (isScheduled(lead)) acc[owner].scheduled += 1
      if (isMeetingHeld(lead)) acc[owner].meetings += 1
      if (isSaleExt(lead)) acc[owner].sales += 1
      return acc
    }, {})

    const rows = Object.entries(grouped)
      .map(([name, data]) => ({
        name,
        ...data,
        conversion: (data.sales / (data.leads || 1)) * 100
      }))
      .sort((a, b) => {
        const aUnassigned = isUnassignedOwner(a.name)
        const bUnassigned = isUnassignedOwner(b.name)
        if (aUnassigned && !bUnassigned) return 1
        if (!aUnassigned && bUnassigned) return -1

        if (b.sales !== a.sales) return b.sales - a.sales
        if (b.meetings !== a.meetings) return b.meetings - a.meetings
        if (b.scheduled !== a.scheduled) return b.scheduled - a.scheduled
        if (b.conversion !== a.conversion) return b.conversion - a.conversion
        return b.leads - a.leads
      })

    return rows.map((row, idx) => ({ ...row, position: idx + 1 }))
  }, [extSource])

  const vestRanking = useMemo(() => {
    const grouped = vestSource.reduce<Record<string, { leads: number; scheduled: number; sales: number }>>((acc, lead) => {
      const owner = getOwner(lead)
      if (!acc[owner]) acc[owner] = { leads: 0, scheduled: 0, sales: 0 }
      acc[owner].leads += 1
      if (isScheduled(lead)) acc[owner].scheduled += 1
      if (isSaleVest(lead)) acc[owner].sales += 1
      return acc
    }, {})

    return Object.entries(grouped)
      .map(([name, data]) => ({
        name,
        ...data,
        conversion: (data.sales / (data.leads || 1)) * 100
      }))
      .sort((a, b) => b.sales - a.sales)
  }, [vestSource])

  const extCampaignTable = useMemo(() => {
    const grouped = extSource.reduce<Record<string, { leads: number; meetings: number; sales: number }>>((acc, lead) => {
      const campaign = getCampaign(lead)
      if (!acc[campaign]) acc[campaign] = { leads: 0, meetings: 0, sales: 0 }
      acc[campaign].leads += 1
      if (isMeetingHeld(lead)) acc[campaign].meetings += 1
      if (isSaleExt(lead)) acc[campaign].sales += 1
      return acc
    }, {})

    return Object.entries(grouped)
      .map(([name, data]) => ({
        name,
        ...data,
        conversion: (data.sales / (data.leads || 1)) * 100
      }))
      .sort((a, b) => b.leads - a.leads)
      .slice(0, 12)
  }, [extSource])

  const extOriginBars = useMemo(() => groupSum(extSource, getOrigin, () => 1).slice(0, 8), [extSource])

  const extFunnelCategories = useMemo(() => {
    if (extFunnelBreakdown === 'course') {
      const grouped = extFunnelSource.reduce<Record<string, number>>((acc, lead) => {
        const label = getAllowedFunnelCourse(lead)
        if (!label) return acc
        const key = normalizeCourseKey(label)
        acc[key] = (acc[key] || 0) + 1
        return acc
      }, {})

      return FUNNEL_ALLOWED_COURSES.map((label) => ({
        key: normalizeCourseKey(label),
        label,
        value: grouped[normalizeCourseKey(label)] || 0
      }))
        .filter((item) => item.value > 0)
        .map((item, index) => ({
          key: item.key,
          label: item.label,
          color: FUNNEL_CATEGORY_COLORS[index % FUNNEL_CATEGORY_COLORS.length]
        }))
    }

    const grouped = extFunnelSource.reduce<Record<string, { label: string; value: number }>>((acc, lead) => {
      const label = getOrigin(lead)
      const key = normalize(label)
      if (!key) return acc
      if (!acc[key]) acc[key] = { label, value: 0 }
      acc[key].value += 1
      return acc
    }, {})

    return Object.entries(grouped)
      .sort(([, a], [, b]) => b.value - a.value)
      .map(([key, item], index) => ({
        key,
        label: item.label,
        color: FUNNEL_CATEGORY_COLORS[index % FUNNEL_CATEGORY_COLORS.length]
      }))
  }, [extFunnelSource, extFunnelBreakdown])

  const heatMapCities = useMemo(() => {
    const grouped = extSource.reduce<Record<string, { leads: number; sales: number }>>((acc, lead) => {
      const city = getCity(lead)
      if (!acc[city]) acc[city] = { leads: 0, sales: 0 }
      acc[city].leads += 1
      if (isSaleExt(lead)) acc[city].sales += 1
      return acc
    }, {})

    return Object.entries(grouped)
      .map(([city, data]) => ({
        city,
        leads: data.leads,
        sales: data.sales,
        conversion: (data.sales / (data.leads || 1)) * 100
      }))
      .sort((a, b) => b.leads - a.leads)
      .slice(0, 12)
  }, [extSource])

  const soldExtLeads = useMemo(() => extSource.filter(isSaleExt), [extSource])
  const soldVestLeads = useMemo(() => vestSource.filter(isSaleVest), [vestSource])
  const soldLeads = useMemo(() => [...soldExtLeads, ...soldVestLeads], [soldExtLeads, soldVestLeads])
  const lucroPorSegmento = useMemo(() => groupSum(soldLeads, getSegment, getRevenueValue).slice(0, 8), [soldLeads])
  const lucroPorCurso = useMemo(() => groupSum(soldLeads, getCourse, getRevenueValue).slice(0, 8), [soldLeads])
  const lucroPorOrigem = useMemo(() => groupSum(soldLeads, getOrigin, getRevenueValue).slice(0, 8), [soldLeads])
  const vestCourseBars = useMemo(() => groupSum(vestSource, getVestCourse, () => 1).slice(0, 8), [vestSource])
  const vestOriginBars = useMemo(() => groupSum(vestSource, getOrigin, () => 1).slice(0, 8), [vestSource])

  const selectedFunnelRows = useMemo(() => {
    if (!selectedFunnel) return []
    const source = selectedFunnel.scope === 'ext' ? extFunnelSource : vestSource
    const steps = selectedFunnel.scope === 'ext' ? extFunnel : vestFunnel
    const step = steps.find((s) => s.key === selectedFunnel.key)
    if (!step) return []
    return source.filter(step.match).slice(0, 25)
  }, [selectedFunnel, extFunnelSource, vestSource])

  const topCallerName = gotoSummary?.ranking?.[0]?.name || '—'
  const topSellerName = extRanking[0]?.name || '—'

  const vestibularAgenda = useMemo(
    () =>
      vestSource
        .filter(isScheduled)
        .map((lead) => ({
          ...lead,
          parsedDate: parseDate(lead.data_reuniao_visita || lead.data_reuniao || lead.data_visita)
        }))
        .sort((a, b) => (a.parsedDate?.getTime() || 0) - (b.parsedDate?.getTime() || 0))
        .slice(0, 8),
    [vestSource]
  )

  const handleRefresh = async () => {
    setIsRefreshing(true)
    try {
      await refreshData()
    } finally {
      setIsRefreshing(false)
    }
  }

  const exportCurrent = () => {
    const nowTag = new Date().toISOString().slice(0, 10)

    if (activeTab === 'geral') {
      const rows = [
        ...extSource.map((lead) => ({ setor: 'extensao', nome: getName(lead), fase: getPhase(lead), curso: getCourse(lead), origem: getOrigin(lead), campanha: getCampaign(lead), responsavel: getOwner(lead), valor: getValue(lead), atualizado_em: getUpdated(lead)?.toLocaleString('pt-BR') || '' })),
        ...vestSource.map((lead) => ({ setor: 'vestibular', nome: getName(lead), fase: getPhase(lead), curso: getVestCourse(lead), origem: getOrigin(lead), campanha: getCampaign(lead), responsavel: getOwner(lead), valor: getValue(lead), atualizado_em: getUpdated(lead)?.toLocaleString('pt-BR') || '' }))
      ]
      downloadCsv(`relatorio-geral-${nowTag}.csv`, rows)
      return
    }

    if (activeTab === 'extensao') {
      const rows = extSource.map((lead) => ({
        nome: getName(lead),
        fase: getPhase(lead),
        curso: getCourse(lead),
        origem: getOrigin(lead),
        campanha: getCampaign(lead),
        responsavel: getOwner(lead),
        tentativas: toInt(lead.qtd_tentativas),
        valor: getValue(lead),
        atualizado_em: getUpdated(lead)?.toLocaleString('pt-BR') || ''
      }))
      downloadCsv(`relatorio-extensao-${nowTag}.csv`, rows)
      return
    }

    const rows = vestSource.map((lead) => ({
      nome: getName(lead),
      fase: getPhase(lead),
      curso: getVestCourse(lead),
      origem: getOrigin(lead),
      campanha: getCampaign(lead),
      responsavel: getOwner(lead),
      valor: getValue(lead),
      atualizado_em: getUpdated(lead)?.toLocaleString('pt-BR') || ''
    }))
    downloadCsv(`relatorio-vestibular-${nowTag}.csv`, rows)
  }

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center" style={{ background: 'var(--bg-0)' }}>
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-10 w-10" style={{ border: '2px solid var(--line-2)', borderBottomColor: 'var(--brand)' }}></div>
          <p className="text-sm font-light tracking-wider animate-pulse" style={{ color: 'var(--ink-3)' }}>Carregando painel comercial…</p>
        </div>
      </div>
    )
  }

  const isVestibularTab = activeTab === 'vestibular'
  const courseOptions = isVestibularTab ? vestCourseOptions : extCourseOptions
  const selectedCourseValue = isVestibularTab ? selectedVestCourse : selectedExtCourse
  const courseSelectLabel = isVestibularTab ? 'Todos os cursos (Curso de interesse)' : 'Todos os cursos (Etiqueta)'

  const headerActions = (
    <>
      <select
        value={selectedCourseValue}
        onChange={(e) =>
          isVestibularTab ? setSelectedVestCourse(e.target.value) : setSelectedExtCourse(e.target.value)
        }
        className="rounded-xl text-xs font-semibold uppercase tracking-wider px-4 py-2.5 outline-none transition-all cursor-pointer min-w-[220px]"
        style={{ background: 'var(--bg-3)', border: '1px solid var(--line)', color: 'var(--ink-1)' }}
      >
        <option value="all">{courseSelectLabel}</option>
        {courseOptions.map((course) => (
          <option key={course.value} value={course.value}>
            {course.label}
          </option>
        ))}
      </select>
      <button onClick={exportCurrent} className="btn-ghost px-4 py-2.5 text-xs font-semibold uppercase tracking-wider">
        Exportar relatório
      </button>
      <DashboardFilterBar
        fromDate={fromDate}
        toDate={toDate}
        onDateChange={(from, to) => { setFromDate(from); setToDate(to) }}
        onSemester={() => { setFromDate(toIsoDate(currentSemesterStart())); setToDate('') }}
        onAllDates={() => { setFromDate(''); setToDate('') }}
        groups={[
          { key: 'origem', label: 'Origem', options: origemOptions, selectedIds: selectedOrigens, onChange: setSelectedOrigens, onSelectAll: () => setSelectedOrigens(allOptionIds(origemOptions)), isOpen: openGlobalFilter === 'origem', onToggle: () => setOpenGlobalFilter(openGlobalFilter === 'origem' ? null : 'origem') },
          { key: 'campanha', label: 'Campanha', options: campanhaOptions, selectedIds: selectedCampanhas, onChange: setSelectedCampanhas, onSelectAll: () => setSelectedCampanhas(allOptionIds(campanhaOptions)), isOpen: openGlobalFilter === 'campanha', onToggle: () => setOpenGlobalFilter(openGlobalFilter === 'campanha' ? null : 'campanha') },
          { key: 'conjunto', label: 'Conjunto', options: conjuntoOptions, selectedIds: selectedConjuntos, onChange: setSelectedConjuntos, onSelectAll: () => setSelectedConjuntos(allOptionIds(conjuntoOptions)), isOpen: openGlobalFilter === 'conjunto', onToggle: () => setOpenGlobalFilter(openGlobalFilter === 'conjunto' ? null : 'conjunto') },
        ]}
      />
    </>
  )

  return (
    <div className="flex-1 overflow-auto px-6 pb-10 animate-in" style={{ background: 'var(--bg-0)' }}>
      <DashboardHeader
        title={headerTitle}
        subtitle={headerSubtitle}
        breadcrumb="OPERAÇÃO / EXTENSÃO & VESTIBULAR"
        onRefresh={handleRefresh}
        isRefreshing={isRefreshing}
        actions={headerActions}
      />

      <div className="mt-8 space-y-8">
        {!hideTabSelector && (
          <div className="inline-flex p-1 rounded-2xl" style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
            {[
              { key: 'geral', label: 'Consolidado' },
              { key: 'extensao', label: 'Extensão' },
              { key: 'vestibular', label: 'Vestibular' }
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as DashboardTab)}
                className="px-6 py-2 rounded-xl text-xs font-bold uppercase tracking-[0.15em] transition-all"
                style={activeTab === tab.key
                  ? { background: 'var(--brand)', color: 'var(--brand-ink)' }
                  : { color: 'var(--ink-3)' }
                }
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {activeTab === 'geral' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
              <KPICard title="Leads Totais" value={geralStats.total} accent="blue" />
              <KPICard title="Vendas Totais" value={geralStats.sales} accent="emerald" />
              <KPICard title="Conversão Geral" value={`${geralStats.conversion.toFixed(1)}%`} />
              <KPICard
                title="Faturamento Total"
                value={formatCurrencyRounded(geralStats.revenue)}
                subtitle="Oficial · Extensão fechada"
                accent="emerald"
              />
              <KPICard
                title="Lucro Estimado"
                value={new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(geralStats.estimatedProfit)}
                subtitle="Sem custo vinculado · espelha faturamento oficial"
              />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              <MetricBars title="Lucro por Segmento" items={lucroPorSegmento} formatCurrency />
              <MetricBars title="Lucro por Curso" items={lucroPorCurso} formatCurrency />
              <MetricBars title="Lucro por Origem" items={lucroPorOrigem} formatCurrency />
            </div>
          </div>
        )}

        {activeTab === 'extensao' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <KPICard title="Leads SDR" value={extStats.totalLeads} accent="blue" />
              <KPICard title="Reuniões Agendadas" value={extStats.scheduled} accent="blue" />
              <KPICard title="Reuniões Realizadas" value={extStats.meetings} accent="emerald" />
              <KPICard title="Vendas Fechadas" value={extStats.sales} accent="emerald" />
              <KPICard title="Conversão Geral" value={`${extStats.conversion.toFixed(1)}%`} subtitle="Lead → Venda" />
              <KPICard title="Conversão Real" value={`${extStats.realConversion.toFixed(1)}%`} subtitle="Reunião → Venda" />
              <KPICard title="Leads em Negociação" value={extStats.inNegotiation} />
              <KPICard
                title="Faturamento"
                value={formatCurrencyRounded(extStats.revenue)}
                subtitle={`Pipeline aberto: ${formatCurrencyRounded(extStats.openPipelineRevenue)}`}
                accent="emerald"
              />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              <div className="xl:col-span-2 space-y-6">
                <FunnelPanel
                  title="Funil SDR → Closer"
                  steps={extFunnel}
                  leads={extFunnelSource}
                  selected={selectedFunnel?.scope === 'ext' ? selectedFunnel.key : null}
                  breakdownLabel={extFunnelBreakdown === 'course' ? 'Curso (Etiqueta)' : 'Origem'}
                  categories={extFunnelCategories}
                  maxSegments={extFunnelBreakdown === 'course' ? FUNNEL_ALLOWED_COURSES.length : 4}
                  getBreakdownKey={(lead) =>
                    extFunnelBreakdown === 'course'
                      ? normalizeCourseKey(getAllowedFunnelCourse(lead))
                      : normalize(getOrigin(lead))
                  }
                  headerActions={
                    <div className="inline-flex p-1 rounded-xl" style={{ background: 'var(--bg-3)', border: '1px solid var(--line)' }}>
                      <button
                        type="button"
                        onClick={() => setExtFunnelBreakdown('course')}
                        className="px-3 py-1.5 text-[10px] uppercase tracking-widest rounded-lg transition-all font-bold"
                        style={extFunnelBreakdown === 'course'
                          ? { background: 'var(--brand)', color: 'var(--brand-ink)' }
                          : { color: 'var(--ink-2)' }
                        }
                      >
                        Curso
                      </button>
                      <button
                        type="button"
                        onClick={() => setExtFunnelBreakdown('origin')}
                        className="px-3 py-1.5 text-[10px] uppercase tracking-widest rounded-lg transition-all font-bold"
                        style={extFunnelBreakdown === 'origin'
                          ? { background: 'var(--brand)', color: 'var(--brand-ink)' }
                          : { color: 'var(--ink-2)' }
                        }
                      >
                        Origem
                      </button>
                    </div>
                  }
                  onSelect={(key) =>
                    setSelectedFunnel((prev) =>
                      prev?.scope === 'ext' && prev.key === key ? null : { scope: 'ext', key }
                    )
                  }
                />

                <section className="panel p-6">
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="heading-serif text-2xl" style={{ color: 'var(--ink-0)' }}>Ranking de Vendedores</h2>
                    <span className="chip-label">Por vendas</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="text-[10px] uppercase tracking-widest" style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)' }}>
                          <th className="pb-3 pl-2">Coloc.</th>
                          <th className="pb-3 pl-2">Vendedor</th>
                          <th className="pb-3 text-center">Leads</th>
                          <th className="pb-3 text-center">Tentativas</th>
                          <th className="pb-3 text-center">Agendadas</th>
                          <th className="pb-3 text-center">Realizadas</th>
                          <th className="pb-3 text-center">Vendas</th>
                          <th className="pb-3 text-center">Conv.</th>
                        </tr>
                      </thead>
                      <tbody className="text-sm">
                        {extRanking.map((row) => (
                          <tr key={row.name} className="transition-colors" style={{ borderBottom: '1px solid var(--line)' }}>
                            <td className="py-4 pl-2 font-bold" style={{ color: 'var(--brand)' }}>{row.position}°</td>
                            <td className="py-4 pl-2 font-medium" style={{ color: 'var(--ink-0)' }}>{row.name}</td>
                            <td className="py-4 text-center" style={{ color: 'var(--ink-2)' }}>{row.leads}</td>
                            <td className="py-4 text-center" style={{ color: 'var(--ink-2)' }}>{row.attempts}</td>
                            <td className="py-4 text-center" style={{ color: 'var(--ink-2)' }}>{row.scheduled}</td>
                            <td className="py-4 text-center" style={{ color: 'var(--ink-2)' }}>{row.meetings}</td>
                            <td className="py-4 text-center font-bold" style={{ color: 'var(--ink-0)' }}>{row.sales}</td>
                            <td className="py-4 text-center font-bold" style={{ color: 'var(--ink-1)' }}>{row.conversion.toFixed(1)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="panel p-6">
                  <h2 className="heading-serif text-xl mb-4" style={{ color: 'var(--ink-0)' }}>Campanhas (Extensão)</h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="text-[10px] uppercase tracking-widest" style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)' }}>
                          <th className="pb-3">Campanha</th>
                          <th className="pb-3 text-center">Leads</th>
                          <th className="pb-3 text-center">Reuniões</th>
                          <th className="pb-3 text-center">Vendas</th>
                          <th className="pb-3 text-right">Conversão</th>
                        </tr>
                      </thead>
                      <tbody className="text-sm">
                        {extCampaignTable.map((row) => (
                          <tr key={row.name} style={{ borderBottom: '1px solid var(--line)' }}>
                            <td className="py-3" style={{ color: 'var(--ink-1)' }}>{row.name}</td>
                            <td className="py-3 text-center" style={{ color: 'var(--ink-0)' }}>{row.leads}</td>
                            <td className="py-3 text-center" style={{ color: 'var(--ink-0)' }}>{row.meetings}</td>
                            <td className="py-3 text-center" style={{ color: 'var(--ink-0)' }}>{row.sales}</td>
                            <td className="py-3 text-right font-bold" style={{ color: 'var(--brand)' }}>{row.conversion.toFixed(1)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="panel p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="heading-serif text-xl" style={{ color: 'var(--ink-0)' }}>Mapa de Calor — Cidades RS</h2>
                    <button
                      type="button"
                      onClick={() => setShowHeatMap((current) => !current)}
                      className="px-3 py-2 text-[10px] uppercase tracking-wider rounded-xl transition-colors"
                      style={{ border: '1px solid var(--line-2)', color: 'var(--ink-2)' }}
                    >
                      {showHeatMap ? 'Ocultar mapa' : 'Mostrar mapa'}
                    </button>
                  </div>
                  {showHeatMap ? (
                    <RSCitiesHeatMap cities={heatMapCities} heightClass="h-[460px]" />
                  ) : (
                    <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Mapa oculto para reduzir poluição visual.</p>
                  )}
                </section>
              </div>

              <div className="space-y-6">
                <GoToActivity sectorLabel="Extensão" onSummary={setGotoSummary} />

                <section className="panel p-6">
                  <h2 className="heading-serif text-xl mb-4" style={{ color: 'var(--ink-0)' }}>Cruzamento GoTo × Vendas</h2>
                  <div className="space-y-3 text-sm">
                    <div className="rounded-xl p-3" style={{ border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
                      <p className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--ink-3)' }}>Mais ligações (GoTo)</p>
                      <p className="font-bold mt-1" style={{ color: 'var(--ink-0)' }}>{topCallerName}</p>
                    </div>
                    <div className="rounded-xl p-3" style={{ border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
                      <p className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--ink-3)' }}>Mais vendas (Pipefy/Supabase)</p>
                      <p className="font-bold mt-1" style={{ color: 'var(--ink-0)' }}>{topSellerName}</p>
                    </div>
                  </div>
                </section>

                <MetricBars title="Origem de Leads" items={extOriginBars} />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'vestibular' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <KPICard title="Leads Vestibular" value={vestStats.totalLeads} accent="blue" />
              <KPICard title="Em Contato" value={vestStats.inContact} />
              <KPICard title="Em Negociação" value={vestStats.inNegotiation} />
              <KPICard title="Agendados" value={vestStats.scheduled} accent="blue" />
              <KPICard title="Matrículas" value={vestStats.sales} accent="emerald" />
              <KPICard title="Conversão" value={`${vestStats.conversion.toFixed(1)}%`} />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              <div className="xl:col-span-2 space-y-6">
                <FunnelPanel
                  title="Funil Vestibular"
                  steps={vestFunnel}
                  leads={vestSource}
                  selected={selectedFunnel?.scope === 'vest' ? selectedFunnel.key : null}
                  onSelect={(key) =>
                    setSelectedFunnel((prev) =>
                      prev?.scope === 'vest' && prev.key === key ? null : { scope: 'vest', key }
                    )
                  }
                />

                <section className="panel p-6">
                  <h2 className="heading-serif text-2xl mb-4" style={{ color: 'var(--ink-0)' }}>Ranking de Consultores (Vestibular)</h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="text-[10px] uppercase tracking-widest" style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)' }}>
                          <th className="pb-3">Consultor</th>
                          <th className="pb-3 text-center">Leads</th>
                          <th className="pb-3 text-center">Agendamentos</th>
                          <th className="pb-3 text-center">Matrículas</th>
                          <th className="pb-3 text-right">Conversão</th>
                        </tr>
                      </thead>
                      <tbody className="text-sm">
                        {vestRanking.map((row) => (
                          <tr key={row.name} style={{ borderBottom: '1px solid var(--line)' }}>
                            <td className="py-3" style={{ color: 'var(--ink-0)' }}>{row.name}</td>
                            <td className="py-3 text-center" style={{ color: 'var(--ink-1)' }}>{row.leads}</td>
                            <td className="py-3 text-center" style={{ color: 'var(--ink-1)' }}>{row.scheduled}</td>
                            <td className="py-3 text-center font-bold" style={{ color: 'var(--ink-0)' }}>{row.sales}</td>
                            <td className="py-3 text-right font-bold" style={{ color: 'var(--brand)' }}>{row.conversion.toFixed(1)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="panel p-6">
                  <h2 className="heading-serif text-2xl mb-4" style={{ color: 'var(--ink-0)' }}>Agenda de Visitas (Agendado)</h2>
                  <div className="space-y-3">
                    {vestibularAgenda.length > 0 ? (
                      vestibularAgenda.map((lead, index) => (
                        <div key={`${getName(lead)}-${index}`} className="p-3 rounded-xl" style={{ border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
                          <p className="text-sm font-bold" style={{ color: 'var(--ink-0)' }}>{getName(lead)}</p>
                          <p className="text-[11px] mt-1" style={{ color: 'var(--ink-2)' }}>
                            {getVestCourse(lead)} • {getOwner(lead)} • {lead.tipo_visita || 'VISITA'}
                          </p>
                          <p className="text-[10px] mt-1" style={{ color: 'var(--brand)' }}>
                            {lead.parsedDate ? lead.parsedDate.toLocaleString('pt-BR') : 'Sem data/hora'}
                          </p>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Nenhuma visita agendada.</p>
                    )}
                  </div>
                </section>
              </div>

              <div className="space-y-6">
                <MetricBars title="Cursos de Interesse (Vestibular)" items={vestCourseBars} />
                <MetricBars title="Origem de Leads (Vestibular)" items={vestOriginBars} />
                <GoToActivity sectorLabel="Vestibular" />
              </div>
            </div>
          </div>
        )}

        {selectedFunnel && selectedFunnelRows.length > 0 && (
          <section className="panel p-6">
            <h2 className="heading-serif text-xl mb-4" style={{ color: 'var(--ink-0)' }}>
              Cards da fase selecionada ({selectedFunnel.scope === 'ext' ? 'Extensão' : 'Vestibular'})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {selectedFunnelRows.map((lead, index) => {
                const cardId = String(lead.card_id || '').trim()
                const canOpen = cardId.length > 0
                return (
                  <button
                    key={`${getName(lead)}-${index}`}
                    type="button"
                    disabled={!canOpen}
                    onClick={() => canOpen && setSelectedCardId(cardId)}
                    className="text-left p-3 rounded-lg transition-all disabled:opacity-80 disabled:cursor-default"
                    style={{ border: '1px solid var(--line)', background: 'var(--bg-3)' }}
                  >
                    <p className="text-sm font-bold truncate" style={{ color: 'var(--ink-0)' }}>{getName(lead)}</p>
                    <p className="text-[10px] uppercase tracking-wider mt-1 truncate" style={{ color: 'var(--ink-2)' }}>
                      {(selectedFunnel?.scope === 'vest' ? getVestCourse(lead) : getCourse(lead))} • {getOrigin(lead)}
                    </p>
                    <p className="text-[10px] mt-1 truncate" style={{ color: 'var(--ink-3)' }}>
                      {getCampaign(lead)} • {getOwner(lead)}
                    </p>
                    <p className="text-[10px] mt-1" style={{ color: 'var(--brand)' }}>
                      {getUpdated(lead)?.toLocaleString('pt-BR') || 'Sem atualização'}
                    </p>
                  </button>
                )
              })}
            </div>
          </section>
        )}
      </div>

      {selectedCardId && <CardModal cardId={selectedCardId} onClose={() => setSelectedCardId(null)} />}
    </div>
  )
}

const FunnelPanel: React.FC<{
  title: string
  steps: FunnelStep[]
  leads: any[]
  selected: string | null
  onSelect: (key: string) => void
  breakdownLabel?: string
  categories?: { key: string; label: string; color: string }[]
  maxSegments?: number
  getBreakdownKey?: (lead: any) => string
  headerActions?: React.ReactNode
}> = ({ title, steps, leads, selected, onSelect, breakdownLabel, categories = [], maxSegments = 4, getBreakdownKey, headerActions }) => {
  const categorySet = new Set(categories.map((category) => category.key))
  const values = steps
    .map((step) => {
      const stageLeads = leads.filter(step.match)
      const breakdown = stageLeads.reduce<Record<string, number>>((acc, lead) => {
        if (!getBreakdownKey || categories.length === 0) return acc
        const key = getBreakdownKey(lead)
        const bucket = categorySet.has(key) ? key : '__outros'
        acc[bucket] = (acc[bucket] || 0) + 1
        return acc
      }, {})

      let segments = categories
        .map((category) => ({
          key: category.key,
          label: category.label,
          color: category.color,
          value: breakdown[category.key] || 0
        }))
        .filter((segment) => segment.value > 0)

      if (breakdown.__outros) {
        segments.push({ key: '__outros', label: 'Outros', color: FUNNEL_OTHERS_COLOR, value: breakdown.__outros })
      }

      if (segments.length === 0) {
        segments.push({ key: 'total', label: 'Total', color: '#E8BC3F', value: stageLeads.length })
      }

      if (segments.length > maxSegments) {
        const ordered = [...segments].sort((a, b) => b.value - a.value)
        const visible = ordered.slice(0, maxSegments)
        const hiddenValue = ordered.slice(maxSegments).reduce((acc, segment) => acc + segment.value, 0)
        if (hiddenValue > 0) {
          const otherIndex = visible.findIndex((segment) => segment.key === '__outros')
          if (otherIndex >= 0) {
            visible[otherIndex] = { ...visible[otherIndex], value: visible[otherIndex].value + hiddenValue }
          } else {
            visible.push({ key: '__outros', label: 'Outros', color: FUNNEL_OTHERS_COLOR, value: hiddenValue })
          }
        }
        segments = visible
      }

      return { ...step, value: stageLeads.length, breakdown, segments }
    })
    .filter((step) => step.value > 0)
  const max = Math.max(...values.map((step) => step.value), 1)
  const hasOthers = values.some((step) => step.segments.some((segment) => segment.key === '__outros'))

  return (
    <section className="panel p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h2 className="heading-serif text-2xl" style={{ color: 'var(--ink-0)' }}>{title}</h2>
        <div className="flex items-center gap-3">
          {headerActions}
          <span className="chip-label">Clique na etapa</span>
        </div>
      </div>

      {categories.length > 0 && (
        <div className="mb-5 rounded-xl p-3" style={{ border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
          <p className="funnel-legend-title text-[10px] uppercase tracking-widest">
            Legenda por {breakdownLabel || 'categoria'}
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            {categories.map((category) => (
              <span
                key={category.key}
                className="funnel-legend-chip inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[10px]"
                style={{ border: '1px solid var(--line)', background: 'var(--bg-2)' }}
              >
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: category.color }} />
                {category.label}
              </span>
            ))}
            {hasOthers && (
              <span className="funnel-legend-chip inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[10px]"
                style={{ border: '1px solid var(--line)', background: 'var(--bg-2)' }}
              >
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: FUNNEL_OTHERS_COLOR }} />
                Outros
              </span>
            )}
          </div>
        </div>
      )}

      <div className="flex items-end justify-around h-[460px] gap-4 overflow-x-auto pb-2">
        {values.length > 0 ? (
          values.map((step) => {
            const heightPct = Math.max(12, (step.value / max) * 100)
            const active = selected === step.key
            return (
                <button
                  key={step.key}
                  type="button"
                  onClick={() => onSelect(step.key)}
                  className="h-full min-w-[120px] max-w-[160px] flex-1 flex flex-col items-center"
                >
                <div className="h-[330px] w-full flex items-end">
                  <div
                    className="relative w-full rounded-t-lg border transition-all overflow-hidden"
                    style={{
                      height: `${heightPct}%`,
                      minHeight: '56px',
                      borderColor: active ? 'var(--brand)' : 'var(--line-2)'
                    }}
                  >
                    <div className="h-full flex flex-col-reverse gap-[2px] p-[3px]" style={{ background: 'var(--bg-3)' }}>
                      {step.segments.map((segment) => {
                        const ratio = segment.value / step.value
                        return (
                          <div
                            key={`${step.key}-${segment.key}`}
                            title={`${segment.label}: ${segment.value}`}
                            className="flex items-center justify-center text-[10px] font-black leading-none overflow-hidden rounded-[3px]"
                            style={{
                              flex: segment.value,
                              backgroundColor: segment.color,
                              color: 'rgba(255,255,255,0.9)',
                              border: '1px solid rgba(0,0,0,0.3)'
                            }}
                          >
                            {ratio >= 0.08 ? segment.value : ''}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
                <div className="mt-2 text-[12px] font-black text-center min-h-[18px]" style={{ color: 'var(--ink-0)' }}>{step.value}</div>
                <span
                  className="mt-2 h-12 flex items-center justify-center text-[10px] font-bold uppercase tracking-widest text-center leading-tight"
                  style={{ color: active ? 'var(--brand)' : 'var(--ink-3)' }}
                >
                  {step.label}
                </span>
              </button>
            )
          })
        ) : (
          <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem etapas com leads no período selecionado.</p>
        )}
      </div>

    </section>
  )
}

const MetricBars: React.FC<{ title: string; items: { name: string; value: number }[]; formatCurrency?: boolean }> = ({
  title,
  items,
  formatCurrency
}) => (
  <section className="panel p-6">
    <h2 className="heading-serif text-xl mb-4" style={{ color: 'var(--ink-0)' }}>{title}</h2>
    <div className="space-y-2">
      {items.length > 0 ? (
        items.map((item) => {
          const max = items[0]?.value || 1
          const pct = Math.round((item.value / max) * 100)
          return (
            <div key={item.name} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="truncate pr-2" style={{ color: 'var(--ink-2)' }}>{item.name}</span>
                <span className="font-bold" style={{ color: 'var(--brand)' }}>
                  {formatCurrency
                    ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(item.value)
                    : item.value}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--line-2)' }}>
                <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--brand)' }} />
              </div>
            </div>
          )
        })
      ) : (
        <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem dados.</p>
      )}
    </div>
  </section>
)
