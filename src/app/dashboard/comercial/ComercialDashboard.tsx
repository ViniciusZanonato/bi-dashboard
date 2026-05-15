'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useData } from '@/contexts/DataContext'
import { KPICard } from '@/components/dashboard-bi/KPICard'
import { DashboardHeader } from '@/components/dashboard-bi/DashboardHeader'
import { AlertsPanel } from '@/components/dashboard-bi/AlertsPanel'
import { GoToActivity, type GoToSummary } from '@/components/dashboard-bi/GoToActivity'
import { DashboardFilterBar } from '@/components/dashboard'
import { GoToProvider } from '@/contexts/GoToContext'
import { allOptionIds, buildFilterOptions, buildMultiValueFilterOptions, countRowsWithoutDate, currentSemesterStart, filterByDateRange, formatRangeLabel, hasActiveDateRange, leadAdset, leadCampaign, leadCourse, leadCourseValues, leadDate, leadMatchesSelectedCourses, leadOrigin, toIsoDate } from '@/lib/dashboard/filters'
import { canonicalKpiPhase, isSaleRow, isYes, parseMetricMoney } from '@/lib/dashboard/kpi-source'
import { resolveVestibularMeta } from '@/lib/dashboard/vestibular-meta'
import { getOfficialRevenueValue } from '@/lib/dashboard/revenue'
import { normalizeOwnerKey, uniqueOwnerNames } from '@/lib/owners'
import type { AlertRule } from '@/types/dashboard'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

const isSale = (lead: any) => {
  const setor = lead.__setor === 'Vestibular' ? 'vestibular' : 'extensao'
  return isSaleRow(lead, setor)
}

const fmtCur = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

const fmtNum = (v: number) =>
  new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(v)

const fmtCount = (v: number) =>
  new Intl.NumberFormat('pt-BR', { maximumFractionDigits: Number.isInteger(v) ? 0 : 1 }).format(v)

const fmtPct = (v: number) => `${v.toFixed(0)}%`

const compactNumber = (v: number) =>
  new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }).format(v)

const CHART_COLORS = {
  brand: '#38bdf8',
  positive: '#22c55e',
  warning: '#f59e0b',
  negative: '#ef4444',
  muted: '#64748b',
}

const chartTooltipStyle = {
  background: 'var(--bg-2)',
  border: '1px solid var(--line)',
  borderRadius: 8,
  color: 'var(--ink-0)',
}

const statusColor = (status: MarketingCampaignRow['status']) => {
  if (status === 'Cruzado') return CHART_COLORS.positive
  if (status === 'Sem lead Pipefy') return CHART_COLORS.warning
  return CHART_COLORS.muted
}

const toneColor = (tone: ExecutiveMetric['tone'] = 'neutral') => {
  if (tone === 'success') return 'var(--pos)'
  if (tone === 'warning') return 'var(--warn)'
  if (tone === 'danger') return 'var(--neg)'
  return 'var(--ink-0)'
}

const toneBorder = (tone: ExecutiveMetric['tone'] = 'neutral') => {
  if (tone === 'success') return 'rgba(34,197,94,0.26)'
  if (tone === 'warning') return 'rgba(245,158,11,0.30)'
  if (tone === 'danger') return 'rgba(239,68,68,0.26)'
  return 'var(--line)'
}

const isOpenPipeline = (lead: any) => {
  if (isSale(lead)) return false
  const phase = canonicalKpiPhase(lead.fase || lead.etapa_atual)
  if (phase.includes('PERDIDO')) return false
  return phase.includes('NEGOCI') || phase.includes('ATENCAO') || phase.includes('REALIZ') || phase.includes('AGEND') || phase.includes('CONTATO')
}

const segmentOfExt = (lead: any) => String(lead.segmento || '').trim() || 'Não informado'
const fallbackOwner = 'Não atribuído'
const ownersOrFallback = (values: unknown[]) => {
  const owners = uniqueOwnerNames(values)
  return owners.length > 0 ? owners : [fallbackOwner]
}
const isExtCloserPipe = (lead: any) => canonicalKpiPhase(lead.pipe).includes('CLOSER')
const extSdrOwners = (lead: any) => (isExtCloserPipe(lead) ? [] : uniqueOwnerNames([lead.responsavel_sdr]))
const extCloserOwners = (lead: any) => {
  const direct = uniqueOwnerNames([lead.responsavel_closer])
  if (direct.length > 0) return direct
  return isExtCloserPipe(lead) ? uniqueOwnerNames([lead.responsavel_sdr]) : []
}
const ownerOfExt = (lead: any) => ownersOrFallback([lead.responsavel_closer, lead.responsavel_sdr, lead.vendedor, lead.responsavel]).join(', ')
const pipefyCampaignOf = (lead: any) => String(lead.campanha_de_origem || lead.utm_campaign || lead.campaign_name || lead.campanha || '').trim()

type ProductivityRow = {
  owner: string
  leads: number
  scheduled: number
  meetings: number
  sales: number
  conversion: number
  revenue?: number
  calls: number
}

const historyPhases = (lead: any): string[] => {
  const raw = lead.phases_history_json
  if (!raw) return []
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (!Array.isArray(parsed)) return []
    return parsed.map((entry) => canonicalKpiPhase(entry?.phase?.name || entry?.phase || entry?.name || '')).filter(Boolean)
  } catch {
    return []
  }
}

const reachedPhase = (lead: any, marker: string) => {
  const phase = canonicalKpiPhase(lead.etapa_atual || lead.current_phase?.name || lead.fase)
  if (phase.includes(marker)) return true
  return historyPhases(lead).some((item) => item.includes(marker))
}

const isExtScheduled = (lead: any) => isYes(lead.passou_por_agendada) || reachedPhase(lead, 'AGEND')
const isExtMeetingDone = (lead: any) => isYes(lead.passou_por_realizada) || reachedPhase(lead, 'REALIZ')
const isVestScheduledLead = (lead: any) => isYes(lead.passou_por_agendada) || reachedPhase(lead, 'AGEND')
const isVestMeetingDone = (lead: any) => isYes(lead.lead_atendeu) || isYes(lead.passou_por_realizada) || reachedPhase(lead, 'PROVA') || reachedPhase(lead, 'REALIZ')

const addWeightedMetric = (
  grouped: Record<string, ProductivityRow>,
  owners: string[],
  apply: (row: ProductivityRow, weight: number) => void
) => {
  const resolvedOwners = owners.length > 0 ? owners : [fallbackOwner]
  const weight = 1 / resolvedOwners.length
  resolvedOwners.forEach((owner) => {
    if (!grouped[owner]) grouped[owner] = { owner, leads: 0, scheduled: 0, meetings: 0, sales: 0, conversion: 0, revenue: 0, calls: 0 }
    apply(grouped[owner], weight)
  })
}

const mergeCallsIntoProductivity = (rows: ProductivityRow[], callsByName: Map<string, number>) =>
  rows.map((row) => ({ ...row, calls: callsByName.get(normalizeOwnerKey(row.owner)) || 0 }))

const buildCourseBaseValues = (leads: any[]) => {
  const grouped = new Map<string, number[]>()
  leads.forEach((lead) => {
    const courseId = String(lead.curso_final || '').trim()
    const net = getOfficialRevenueValue(lead)
    const discount = parseMetricMoney(lead.desconto_percentual)
    if (!courseId || net <= 0 || discount < 0 || discount >= 100) return
    const base = discount > 0 ? net / (1 - discount / 100) : net
    if (!Number.isFinite(base) || base <= 0) return
    grouped.set(courseId, [...(grouped.get(courseId) || []), base])
  })
  const result = new Map<string, number>()
  grouped.forEach((values, courseId) => {
    const sorted = [...values].sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    result.set(courseId, sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid])
  })
  return result
}

const discountValueFromLead = (lead: any, courseBaseValues: Map<string, number>) => {
  const discount = parseMetricMoney(lead.desconto_percentual)
  if (!Number.isFinite(discount) || discount <= 0) return 0
  const net = getOfficialRevenueValue(lead)
  const courseId = String(lead.curso_final || '').trim()
  const baseFromCourse = courseId ? courseBaseValues.get(courseId) || 0 : 0
  if (discount < 100 && net > 0) return (net / (1 - discount / 100)) * discount / 100
  if (baseFromCourse > 0) return baseFromCourse * Math.min(discount, 100) / 100
  return 0
}

type DirectorMetaRow = {
  dateMs: number
  campaign: string
  spend: number
  impressions: number
  clicks: number
  linkClicks: number
  leads: number
  purchases: number
  purchaseValue: number
}

type MarketingCampaignRow = {
  campaign: string
  spend: number
  impressions: number
  clicks: number
  metaLeads: number
  pipefyLeads: number
  extLeads: number
  vestLeads: number
  sales: number
  extSales: number
  vestSales: number
  revenue: number
  status: 'Cruzado' | 'Sem lead Pipefy' | 'Sem Meta'
}

type DirectorTab = 'resumo' | 'funil' | 'marketing' | 'atendimento' | 'extensao' | 'vestibular' | 'dados'
type ReliabilityStatus = 'trusted' | 'partial' | 'blocked'

type MarketingAlert = {
  title: string
  description: string
  tone: 'danger' | 'warning' | 'success'
}

type MarketingTrendRow = {
  week: string
  label: string
  spend: number
  crossedSpend: number
  leads: number
  extLeads: number
  vestLeads: number
  sales: number
  extSales: number
  vestSales: number
  revenue: number
}

type CampaignMatchSuggestion = {
  metaCampaign: string
  pipefyCampaign: string
  score: number
  spend: number
  leads: number
}

type MarketingOriginAssistRow = {
  origin: string
  leads: number
  extLeads: number
  vestLeads: number
  sales: number
  extSales: number
  vestSales: number
  revenue: number
  withCampaign: number
}

type MarketingStatusDistributionRow = {
  name: MarketingCampaignRow['status']
  value: number
  spend: number
}

type MarketingSectorSummaryRow = {
  sector: 'Extensão' | 'Vestibular'
  spend: number
  leads: number
  sales: number
  cpl: number
  cpa: number
  revenue?: number
  roas?: number
}

type ExecutiveMetric = {
  title: string
  value: string
  subtitle: string
  tone?: 'neutral' | 'success' | 'warning' | 'danger'
}

type DataQualityMetric = {
  label: string
  filled: number
  missing: number
  total: number
  description: string
}

type RankedInsightRow = {
  name: string
  primary: string
  secondary: string
  tone?: 'neutral' | 'success' | 'warning' | 'danger'
}

type MarketingSector = 'extensao' | 'vestibular'

const DIRECTOR_TABS: { key: DirectorTab; label: string }[] = [
  { key: 'resumo', label: 'Resumo' },
  { key: 'funil', label: 'Funil' },
  { key: 'marketing', label: 'Marketing' },
  { key: 'atendimento', label: 'Atendimento' },
  { key: 'extensao', label: 'Extensão' },
  { key: 'vestibular', label: 'Vestibular' },
  { key: 'dados', label: 'Dados' },
]

const normalizeMarketingText = (value: unknown) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')

const normalizeCampaignKey = (value: unknown) =>
  normalizeMarketingText(value)
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const isTrackedCampaign = (value: unknown) => {
  const normalized = normalizeCampaignKey(value)
  return Boolean(normalized && normalized !== 'nao informado' && normalized !== 'sem campanha' && normalized !== 'organic')
}

const parseMarketingDateMs = (value: unknown) => {
  if (!value) return 0
  const text = String(value).trim()
  const date = new Date(text)
  if (!Number.isNaN(date.getTime())) return date.getTime()
  const match = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!match) return 0
  return new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1])).getTime()
}

const normalizeMetaFieldKey = (value: unknown) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()

const valueFromMetaRow = (row: any, keys: string[]) => {
  for (const key of keys) {
    const value = row?.[key]
    if (value !== undefined && value !== null && String(value).trim() !== '') return value
  }
  const wanted = keys.map(normalizeMetaFieldKey)
  for (const [rawKey, value] of Object.entries(row ?? {})) {
    if (value === undefined || value === null || String(value).trim() === '') continue
    const normalizedKey = normalizeMetaFieldKey(rawKey)
    if (wanted.some((key) => normalizedKey === key)) return value
  }
  for (const [rawKey, value] of Object.entries(row ?? {})) {
    if (value === undefined || value === null || String(value).trim() === '') continue
    const normalizedKey = normalizeMetaFieldKey(rawKey)
    if (wanted.some((key) => key.length >= 4 && normalizedKey.includes(key))) return value
  }
  return undefined
}

const numberFromMetaRow = (row: any, keys: string[]) => parseMetricMoney(valueFromMetaRow(row, keys))

const textFromMetaRow = (row: any, keys: string[]) => {
  const value = valueFromMetaRow(row, keys)
  return value === undefined || value === null ? '' : String(value).trim()
}

const parseMetaActions = (value: unknown): any[] => {
  if (!value) return []
  if (Array.isArray(value)) return value
  if (typeof value !== 'string') return []
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

const metricFromMetaActions = (actions: any[], names: string[]) => {
  const targets = names.map(normalizeMarketingText)
  return actions.reduce((sum, action) => {
    const type = normalizeMarketingText(action?.action_type || action?.type || action?.name)
    if (!targets.some((target) => type === target || type.includes(target))) return sum
    return sum + parseMetricMoney(action?.value)
  }, 0)
}

const normalizeDirectorMetaRow = (row: any): DirectorMetaRow => {
  const actions = parseMetaActions(valueFromMetaRow(row, ['actions', 'Actions', 'acoes_json', 'acoes']))
  const conversionValues = parseMetaActions(valueFromMetaRow(row, ['action_values', 'Action values', 'actionValues', 'valores_acoes_json']))
  const leads = numberFromMetaRow(row, ['leads_meta', 'leads', 'Lead', 'Leads', 'resultado_lead', 'result_lead']) || metricFromMetaActions(actions, ['lead', 'onsite_conversion.lead_grouped'])
  const purchases =
    numberFromMetaRow(row, ['purchases', 'Purchases', 'purchase', 'compras']) ||
    metricFromMetaActions(actions, ['purchase', 'omni_purchase', 'offsite_conversion.fb_pixel_purchase'])
  const purchaseValue =
    numberFromMetaRow(row, ['purchase_value', 'Purchase value', 'purchaseValue', 'valor_compra', 'revenue']) ||
    metricFromMetaActions(conversionValues, ['purchase', 'omni_purchase', 'offsite_conversion.fb_pixel_purchase'])

  return {
    dateMs: parseMarketingDateMs(textFromMetaRow(row, ['date_start', 'Date starts', 'date', 'Data', 'data_inicio', 'data_fim'])),
    campaign: textFromMetaRow(row, ['campaign_name', 'Campaign name', 'campanha_nome', 'Campanha', 'campanha', 'campaign']) || 'Não informado',
    spend: numberFromMetaRow(row, ['spend', 'Amount spent (BRL)', 'valor_usado', 'Investimento', 'investimento', 'gasto', 'invest']),
    impressions: numberFromMetaRow(row, ['impressions', 'Impressions', 'impressoes']),
    clicks: numberFromMetaRow(row, ['clicks', 'Clicks', 'cliques']),
    linkClicks:
      numberFromMetaRow(row, ['inline_link_clicks', 'Link clicks', 'link_clicks', 'Cliques no link', 'cliques_link']) ||
      metricFromMetaActions(actions, ['link_click']),
    leads,
    purchases,
    purchaseValue,
  }
}

const campaignJoinKey = (value: unknown) => normalizeCampaignKey(value)

const sectorSpend = (row: MarketingCampaignRow, sector: MarketingSector) => {
  if (row.pipefyLeads <= 0) return 0
  return row.spend * ((sector === 'extensao' ? row.extLeads : row.vestLeads) / row.pipefyLeads)
}

const weekKeyFromDate = (date: Date | null) => {
  if (!date || Number.isNaN(date.getTime())) return ''
  const normalized = new Date(date)
  normalized.setHours(0, 0, 0, 0)
  const day = normalized.getDay()
  const diff = day === 0 ? -6 : 1 - day
  normalized.setDate(normalized.getDate() + diff)
  return normalized.toISOString().slice(0, 10)
}

const formatWeekLabel = (key: string) => {
  if (!key) return 'Sem data'
  const date = new Date(`${key}T00:00:00`)
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

const formatDateLabel = (dateMs: number) =>
  new Date(dateMs).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })

const formatDuration = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(total / 3600)
  const mins = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

const campaignSimilarity = (a: string, b: string) => {
  const aNorm = campaignJoinKey(a)
  const bNorm = campaignJoinKey(b)
  if (!aNorm || !bNorm) return 0
  if (aNorm === bNorm) return 1
  if (aNorm.includes(bNorm) || bNorm.includes(aNorm)) return 0.82
  const aTokens = new Set(aNorm.split(/[^a-z0-9]+/).filter((token) => token.length > 2))
  const bTokens = new Set(bNorm.split(/[^a-z0-9]+/).filter((token) => token.length > 2))
  if (aTokens.size === 0 || bTokens.size === 0) return 0
  const intersection = Array.from(aTokens).filter((token) => bTokens.has(token)).length
  const union = new Set([...Array.from(aTokens), ...Array.from(bTokens)]).size
  return union > 0 ? intersection / union : 0
}

function ProductivityTable({
  title,
  rows,
  revenue = false,
}: {
  title: string
  rows: ProductivityRow[]
  revenue?: boolean
}) {
  return (
    <section className="panel p-6">
      <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-0)', marginBottom: 16 }}>{title}</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="text-[10px] uppercase tracking-widest" style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)' }}>
              <th className="pb-3">Pessoa</th>
              <th className="pb-3 text-center">Chamadas</th>
              <th className="pb-3 text-center">Leads</th>
              <th className="pb-3 text-center">Agend.</th>
              <th className="pb-3 text-center">Reuniões</th>
              <th className="pb-3 text-center">{revenue ? 'Vendas' : 'Matrículas'}</th>
              <th className="pb-3 text-right">Conv.</th>
              {revenue && <th className="pb-3 text-right">Faturamento</th>}
            </tr>
          </thead>
          <tbody className="text-sm">
            {rows.length > 0 ? rows.map((row) => (
              <tr key={row.owner} style={{ borderBottom: '1px solid var(--line)' }}>
                <td className="py-3 font-medium" style={{ color: 'var(--ink-0)' }}>{row.owner}</td>
                <td className="py-3 text-center" style={{ color: row.calls > 0 ? 'var(--ink-1)' : 'var(--ink-3)' }}>{fmtCount(row.calls)}</td>
                <td className="py-3 text-center" style={{ color: 'var(--ink-1)' }}>{fmtCount(row.leads)}</td>
                <td className="py-3 text-center" style={{ color: row.scheduled > 0 ? 'var(--brand)' : 'var(--ink-3)' }}>{fmtCount(row.scheduled)}</td>
                <td className="py-3 text-center" style={{ color: row.meetings > 0 ? 'var(--ink-0)' : 'var(--ink-3)' }}>{fmtCount(row.meetings)}</td>
                <td className="py-3 text-center font-semibold" style={{ color: 'var(--ink-0)' }}>{fmtCount(row.sales)}</td>
                <td className="py-3 text-right font-bold" style={{ color: 'var(--brand)' }}>{row.conversion.toFixed(1)}%</td>
                {revenue && <td className="py-3 text-right font-semibold" style={{ color: (row.revenue || 0) > 0 ? 'var(--pos)' : 'var(--ink-3)' }}>{row.revenue ? fmtCur(row.revenue) : '—'}</td>}
              </tr>
            )) : (
              <tr>
                <td colSpan={revenue ? 8 : 7} className="py-4 text-center text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem dados no período.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function MarketingCampaignTable({
  title,
  rows,
}: {
  title: string
  rows: MarketingCampaignRow[]
}) {
  return (
    <section className="panel p-6">
      <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-0)', marginBottom: 16 }}>{title}</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="text-[10px] uppercase tracking-widest" style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)' }}>
              <th className="pb-3">Campanha</th>
              <th className="pb-3 text-right">Invest. Meta</th>
              <th className="pb-3 text-center">Cliques Meta</th>
              <th className="pb-3 text-center">Leads Meta</th>
              <th className="pb-3 text-center">Leads Ext.</th>
              <th className="pb-3 text-center">Vendas Ext.</th>
              <th className="pb-3 text-center">Leads Vest.</th>
              <th className="pb-3 text-center">Mat. Vest.</th>
              <th className="pb-3 text-right">CPA Ext.</th>
              <th className="pb-3 text-right">CPA Vest.</th>
              <th className="pb-3 text-right">ROAS Ext.</th>
              <th className="pb-3 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="text-sm">
            {rows.length > 0 ? rows.map((row) => {
              const extSpend = sectorSpend(row, 'extensao')
              const vestSpend = sectorSpend(row, 'vestibular')
              const cpaExt = extSpend > 0 && row.extSales > 0 ? extSpend / row.extSales : 0
              const cpaVest = vestSpend > 0 && row.vestSales > 0 ? vestSpend / row.vestSales : 0
              const roasExt = extSpend > 0 && row.revenue > 0 ? row.revenue / extSpend : 0
              return (
                <tr key={`${row.campaign}-${row.status}`} style={{ borderBottom: '1px solid var(--line)' }}>
                  <td className="py-3 font-medium" style={{ color: 'var(--ink-0)', maxWidth: 280 }}>{row.campaign}</td>
                  <td className="py-3 text-right font-semibold" style={{ color: row.spend > 0 ? 'var(--ink-0)' : 'var(--ink-3)' }}>{row.spend ? fmtCur(row.spend) : '—'}</td>
                  <td className="py-3 text-center" style={{ color: 'var(--ink-1)' }}>{fmtNum(row.clicks)}</td>
                  <td className="py-3 text-center" style={{ color: 'var(--ink-1)' }}>{fmtNum(row.metaLeads)}</td>
                  <td className="py-3 text-center font-semibold" style={{ color: row.extLeads > 0 ? 'var(--brand)' : 'var(--ink-3)' }}>{fmtNum(row.extLeads)}</td>
                  <td className="py-3 text-center font-semibold" style={{ color: row.extSales > 0 ? 'var(--pos)' : 'var(--ink-3)' }}>{fmtNum(row.extSales)}</td>
                  <td className="py-3 text-center font-semibold" style={{ color: row.vestLeads > 0 ? 'var(--brand)' : 'var(--ink-3)' }}>{fmtNum(row.vestLeads)}</td>
                  <td className="py-3 text-center font-semibold" style={{ color: row.vestSales > 0 ? 'var(--pos)' : 'var(--ink-3)' }}>{fmtNum(row.vestSales)}</td>
                  <td className="py-3 text-right" style={{ color: cpaExt > 0 ? 'var(--ink-0)' : 'var(--ink-3)' }}>{cpaExt ? fmtCur(cpaExt) : '—'}</td>
                  <td className="py-3 text-right" style={{ color: cpaVest > 0 ? 'var(--ink-0)' : 'var(--ink-3)' }}>{cpaVest ? fmtCur(cpaVest) : '—'}</td>
                  <td className="py-3 text-right font-semibold" style={{ color: roasExt > 0 ? 'var(--pos)' : 'var(--ink-3)' }}>{roasExt ? `${roasExt.toFixed(2)}x` : '—'}</td>
                  <td className="py-3 text-center">
                    <span
                      className="rounded px-2 py-1 text-[10px] font-bold uppercase tracking-widest"
                      style={{
                        background: row.status === 'Cruzado' ? 'rgba(34,197,94,0.10)' : 'rgba(245,158,11,0.12)',
                        color: row.status === 'Cruzado' ? 'var(--pos)' : 'var(--warn)',
                      }}
                    >
                      {row.status}
                    </span>
                  </td>
                </tr>
              )
            }) : (
              <tr>
                <td colSpan={11} className="py-4 text-center text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem campanhas cruzáveis no período.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function SectionHeader({
  eyebrow,
  title,
  description,
  tag,
}: {
  eyebrow?: string
  title: string
  description?: string
  tag?: string
}) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
      <div>
        {eyebrow && (
          <p className="text-[10px] font-bold uppercase tracking-[0.18em]" style={{ color: 'var(--brand)' }}>{eyebrow}</p>
        )}
        <h2 className="mt-1" style={{ fontSize: 18, fontWeight: 700, color: 'var(--ink-0)' }}>{title}</h2>
        {description && <p className="mt-1 text-sm" style={{ color: 'var(--ink-2)' }}>{description}</p>}
      </div>
      {tag && (
        <span className="w-fit rounded-lg px-2 py-1 text-[10px] font-bold uppercase tracking-widest" style={{ background: 'var(--bg-3)', border: '1px solid var(--line)', color: 'var(--ink-3)' }}>
          {tag}
        </span>
      )}
    </div>
  )
}

function ReliabilityBadge({ status }: { status: ReliabilityStatus }) {
  const styles: Record<ReliabilityStatus, { label: string; bg: string; color: string; border: string }> = {
    trusted: { label: 'Confiável', bg: 'rgba(34,197,94,0.10)', color: 'var(--pos)', border: 'rgba(34,197,94,0.26)' },
    partial: { label: 'Parcial', bg: 'rgba(245,158,11,0.12)', color: 'var(--warn)', border: 'rgba(245,158,11,0.30)' },
    blocked: { label: 'Não usar', bg: 'rgba(239,68,68,0.10)', color: 'var(--neg)', border: 'rgba(239,68,68,0.26)' },
  }
  const style = styles[status]
  return (
    <span
      className="inline-flex items-center rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-[0.12em]"
      style={{ background: style.bg, color: style.color, border: `1px solid ${style.border}` }}
    >
      {style.label}
    </span>
  )
}

function ReliabilityCard({
  title,
  description,
  status,
}: {
  title: string
  description: string
  status: ReliabilityStatus
}) {
  return (
    <div className="rounded-lg p-4" style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold" style={{ color: 'var(--ink-0)' }}>{title}</p>
        <ReliabilityBadge status={status} />
      </div>
      <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--ink-2)' }}>{description}</p>
    </div>
  )
}

function ExecutiveReliabilityStrip() {
  return (
    <section className="panel p-5">
      <SectionHeader
        title="Semáforo de decisão"
        description="A primeira dobra mostra só leitura macro. Métricas parciais aparecem com contexto para evitar decisão comercial em cima do número errado."
        tag="Diretoria"
      />
      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        <ReliabilityCard title="Receita Extensão" status="partial" description="Boa para tendência executiva; fechamento financeiro fino ainda pede regra central validada." />
        <ReliabilityCard title="Matrículas Vestibular" status="partial" description="Usar para acompanhamento de meta, sem misturar com faturamento." />
        <ReliabilityCard title="Mídia Meta topo" status="trusted" description="Investimento, cliques e alcance são confiáveis para pressão de aquisição." />
        <ReliabilityCard title="CPA/ROAS final" status="blocked" description="Não usar como KPI principal enquanto attribution Meta x Pipefy estiver incompleta." />
      </div>
    </section>
  )
}

function DirectorTabBar({
  activeTab,
  onChange,
}: {
  activeTab: DirectorTab
  onChange: (tab: DirectorTab) => void
}) {
  return (
    <div className="overflow-x-auto">
      <div className="inline-flex min-w-max p-1 rounded-2xl" style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
        {DIRECTOR_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => onChange(tab.key)}
            className="min-h-11 px-5 py-2 rounded-xl text-xs font-bold uppercase tracking-[0.14em] transition-all"
            style={activeTab === tab.key
              ? { background: 'var(--brand)', color: 'var(--brand-ink)' }
              : { color: 'var(--ink-3)' }
            }
          >
            {tab.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function FunnelStageRail({
  title,
  description,
  stages,
}: {
  title: string
  description: string
  stages: { label: string; value: number; status?: ReliabilityStatus }[]
}) {
  const max = stages.reduce((acc, stage) => Math.max(acc, stage.value), 1)
  const bottleneck = [...stages].sort((a, b) => b.value - a.value)[0]

  return (
    <section className="panel p-6">
      <SectionHeader title={title} description={description} tag={bottleneck ? `Maior volume: ${bottleneck.label}` : undefined} />
      <div className="mt-5 space-y-4">
        {stages.map((stage) => (
          <div key={stage.label} className="grid grid-cols-1 md:grid-cols-[170px_1fr_90px] gap-3 items-center">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold" style={{ color: 'var(--ink-1)' }}>{stage.label}</span>
              {stage.status && <ReliabilityBadge status={stage.status} />}
            </div>
            <div style={{ height: 10, borderRadius: 999, background: 'var(--bg-3)', overflow: 'hidden', border: '1px solid var(--line)' }}>
              <div
                style={{
                  height: '100%',
                  width: `${Math.max(3, Math.round((stage.value / max) * 100))}%`,
                  background: 'var(--brand)',
                  borderRadius: 999,
                }}
              />
            </div>
            <span className="text-right text-sm font-bold tabular-nums" style={{ color: 'var(--ink-0)' }}>{fmtNum(stage.value)}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

function CommercialDecisionPanel({
  stats,
  executiveStats,
  marketingStats,
}: {
  stats: { revenue: number; extSales: number; vestSales: number }
  executiveStats: { extOpen: number; extOpenValue: number; vestGap: number; vestProgress: number }
  marketingStats: { spendWithoutLead: number; investmentMatchCoverage: number }
}) {
  const items = [
    {
      title: 'Acelerar fechamento Extensão',
      description: `${fmtCur(executiveStats.extOpenValue)} em pipeline aberto distribuído em ${fmtNum(executiveStats.extOpen)} lead(s).`,
      tone: executiveStats.extOpenValue > 0 ? 'warning' : 'success',
    },
    {
      title: 'Fechar gap Vestibular',
      description: `${fmtNum(executiveStats.vestGap)} matrícula(s) faltantes · ${executiveStats.vestProgress.toFixed(0)}% da meta.`,
      tone: executiveStats.vestGap > 0 ? 'warning' : 'success',
    },
    {
      title: 'Corrigir attribution',
      description: `${fmtCur(marketingStats.spendWithoutLead)} em mídia sem lead Pipefy cruzado · match ${marketingStats.investmentMatchCoverage.toFixed(0)}%.`,
      tone: marketingStats.spendWithoutLead > 0 ? 'danger' : 'success',
    },
    {
      title: 'Resultado do período',
      description: `${fmtNum(stats.extSales)} venda(s) Extensão · ${fmtNum(stats.vestSales)} matrícula(s) Vestibular · ${fmtCur(stats.revenue)} em receita Extensão.`,
      tone: stats.extSales + stats.vestSales > 0 ? 'success' : 'warning',
    },
  ] as const

  const toneStyle = {
    danger: { color: 'var(--neg)', bg: 'rgba(239,68,68,0.10)', border: 'rgba(239,68,68,0.24)' },
    warning: { color: 'var(--warn)', bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.28)' },
    success: { color: 'var(--pos)', bg: 'rgba(34,197,94,0.10)', border: 'rgba(34,197,94,0.22)' },
  }

  return (
    <section className="panel p-6">
      <SectionHeader title="Decisões sugeridas" description="Fila executiva derivada dos números macro do período." tag="Ação" />
      <div className="mt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {items.map((item) => {
          const style = toneStyle[item.tone]
          return (
            <div key={item.title} className="rounded-lg p-4" style={{ background: style.bg, border: `1px solid ${style.border}` }}>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: style.color }}>{item.title}</p>
              <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--ink-1)' }}>{item.description}</p>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function ExecutiveMetricBand({ metrics }: { metrics: ExecutiveMetric[] }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
      {metrics.map((metric) => (
        <div
          key={metric.title}
          className="panel p-5"
          style={{ border: `1px solid ${toneBorder(metric.tone)}` }}
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: 'var(--ink-3)' }}>{metric.title}</p>
          <p className="mt-2 tabular-nums" style={{ fontSize: 28, fontWeight: 800, color: toneColor(metric.tone), lineHeight: 1 }}>{metric.value}</p>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--ink-2)' }}>{metric.subtitle}</p>
        </div>
      ))}
    </div>
  )
}

function DirectorComparisonChart({
  data,
  title,
  description,
}: {
  data: { setor: string; leads: number; conversoes: number; receita?: number }[]
  title: string
  description: string
}) {
  return (
    <section className="panel p-6">
      <SectionHeader title={title} description={description} />
      <div className="mt-5" style={{ height: 280 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="setor" tick={{ fill: 'var(--ink-3)', fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis tickFormatter={compactNumber} tick={{ fill: 'var(--ink-3)', fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
            <Tooltip contentStyle={chartTooltipStyle} />
            <Bar dataKey="leads" name="Leads" fill={CHART_COLORS.brand} radius={[5, 5, 0, 0]} />
            <Bar dataKey="conversoes" name="Vendas/Matrículas" fill={CHART_COLORS.positive} radius={[5, 5, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}

function DataQualityGrid({ metrics }: { metrics: DataQualityMetric[] }) {
  return (
    <section className="panel p-6">
      <SectionHeader title="Saúde da base" description="Percentual de preenchimento dos campos que sustentam gestão, attribution e operação." />
      <div className="mt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {metrics.map((metric) => {
          const pct = metric.total > 0 ? (metric.filled / metric.total) * 100 : 0
          const tone: ExecutiveMetric['tone'] = pct >= 85 ? 'success' : pct >= 50 ? 'warning' : 'danger'
          return (
            <div key={metric.label} className="rounded-lg p-4" style={{ background: 'var(--bg-2)', border: `1px solid ${toneBorder(tone)}` }}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold" style={{ color: 'var(--ink-0)' }}>{metric.label}</p>
                  <p className="mt-1 text-xs" style={{ color: 'var(--ink-3)' }}>{metric.description}</p>
                </div>
                <span className="text-lg font-bold tabular-nums" style={{ color: toneColor(tone) }}>{pct.toFixed(0)}%</span>
              </div>
              <div className="mt-4 h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-3)' }}>
                <div className="h-full rounded-full" style={{ width: `${Math.max(3, pct)}%`, background: toneColor(tone) }} />
              </div>
              <p className="mt-2 text-xs" style={{ color: 'var(--ink-2)' }}>
                {fmtNum(metric.filled)} preenchidos · {fmtNum(metric.missing)} faltando
              </p>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function RankedInsightTable({
  title,
  description,
  rows,
}: {
  title: string
  description: string
  rows: RankedInsightRow[]
}) {
  return (
    <section className="panel p-6">
      <SectionHeader title={title} description={description} />
      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="text-[10px] uppercase tracking-widest" style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)' }}>
              <th className="pb-3">Item</th>
              <th className="pb-3 text-right">Principal</th>
              <th className="pb-3 text-right">Contexto</th>
            </tr>
          </thead>
          <tbody className="text-sm">
            {rows.length > 0 ? rows.map((row) => (
              <tr key={`${title}-${row.name}`} style={{ borderBottom: '1px solid var(--line)' }}>
                <td className="py-3 font-semibold" style={{ color: 'var(--ink-0)' }}>{row.name}</td>
                <td className="py-3 text-right font-bold" style={{ color: toneColor(row.tone) }}>{row.primary}</td>
                <td className="py-3 text-right" style={{ color: 'var(--ink-2)' }}>{row.secondary}</td>
              </tr>
            )) : (
              <tr>
                <td colSpan={3} className="py-4 text-center text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem dados suficientes no período.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function RankedBarList({
  title,
  description,
  rows,
  valueFormatter = fmtNum,
}: {
  title: string
  description: string
  rows: { label: string; value: number; sub?: string }[]
  valueFormatter?: (value: number) => string
}) {
  const max = rows.reduce((acc, row) => Math.max(acc, row.value), 1)
  return (
    <section className="panel p-6">
      <SectionHeader title={title} description={description} />
      <div className="mt-5 space-y-3">
        {rows.length > 0 ? rows.map((row) => (
          <div key={`${title}-${row.label}`} className="space-y-1">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="truncate font-semibold" style={{ color: 'var(--ink-0)' }}>{row.label}</span>
              <span className="shrink-0 font-bold tabular-nums" style={{ color: 'var(--brand)' }}>{valueFormatter(row.value)}</span>
            </div>
            {row.sub && <p className="text-xs" style={{ color: 'var(--ink-3)' }}>{row.sub}</p>}
            <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-3)' }}>
              <div className="h-full rounded-full" style={{ width: `${Math.max(3, (row.value / max) * 100)}%`, background: 'var(--brand)' }} />
            </div>
          </div>
        )) : (
          <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem dados suficientes no período.</p>
        )}
      </div>
    </section>
  )
}

function FunnelLossPanel({
  extDrops,
  vestDrops,
}: {
  extDrops: RankedInsightRow[]
  vestDrops: RankedInsightRow[]
}) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      <RankedInsightTable title="Maiores concentrações · Extensão" description="Etapas com mais leads parados no momento." rows={extDrops} />
      <RankedInsightTable title="Maiores concentrações · Vestibular" description="Etapas com mais leads parados no momento." rows={vestDrops} />
    </div>
  )
}

function AttributionGapPanel({ rows }: { rows: MarketingCampaignRow[] }) {
  return (
    <section className="panel p-6">
      <SectionHeader
        title="Gargalos de atribuição"
        description="Campanhas que aparecem só no Meta ou só no Pipefy. Use isto para corrigir naming e rastreamento."
        tag={`${rows.length} itens`}
      />
      <div className="mt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {rows.length > 0 ? rows.map((row) => (
          <div key={`${row.campaign}-${row.status}`} className="rounded-lg p-4" style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-sm font-semibold" style={{ color: 'var(--ink-0)' }}>{row.campaign}</h3>
              <span className="shrink-0 rounded px-2 py-1 text-[10px] font-bold uppercase tracking-wider" style={{ background: 'rgba(245,158,11,0.12)', color: 'var(--warn)' }}>
                {row.status}
              </span>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
              <div>
                <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink-3)' }}>Invest.</p>
                <p className="font-bold" style={{ color: row.spend > 0 ? 'var(--ink-0)' : 'var(--ink-3)' }}>{row.spend ? fmtCur(row.spend) : '—'}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink-3)' }}>Leads</p>
                <p className="font-bold" style={{ color: row.pipefyLeads > 0 ? 'var(--brand)' : 'var(--ink-3)' }}>{fmtNum(row.pipefyLeads)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink-3)' }}>Vendas</p>
                <p className="font-bold" style={{ color: row.sales > 0 ? 'var(--pos)' : 'var(--ink-3)' }}>{fmtNum(row.sales)}</p>
              </div>
            </div>
          </div>
        )) : (
          <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem gargalos de atribuição no período.</p>
        )}
      </div>
    </section>
  )
}

function MarketingFormulaPanel() {
  const items = [
    {
      title: 'Investimento Meta',
      source: 'Supabase · dados de mídia do Meta',
      formula: 'Soma do spend das campanhas Meta no período.',
    },
    {
      title: 'CPL Comercial',
      source: 'Meta + Pipefy/Supabase',
      formula: 'Investimento cruzado / leads Pipefy com campanha encontrada no Meta.',
    },
    {
      title: 'CPA Comercial',
      source: 'Meta + Pipefy/Supabase',
      formula: 'Investimento cruzado / vendas ou matrículas cruzadas.',
    },
    {
      title: 'ROAS Extensão',
      source: 'Meta + Pipefy Extensão',
      formula: 'Faturamento Extensão cruzado / investimento das campanhas com leads Extensão.',
    },
  ]

  return (
    <details className="panel p-5">
      <summary className="cursor-pointer text-sm font-bold" style={{ color: 'var(--ink-0)' }}>
        Fonte e fórmula dos KPIs
      </summary>
      <p className="mt-2 text-sm" style={{ color: 'var(--ink-2)' }}>
        Todos os dados vêm do Supabase; o que muda é se o KPI usa só Meta, só Pipefy ou o cruzamento dos dois por campanha.
      </p>
      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {items.map((item) => (
          <div key={item.title} className="rounded-lg p-4" style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: 'var(--brand)' }}>{item.title}</p>
            <p className="mt-2 text-xs font-semibold" style={{ color: 'var(--ink-1)' }}>{item.source}</p>
            <p className="mt-2 text-sm" style={{ color: 'var(--ink-2)', lineHeight: 1.45 }}>{item.formula}</p>
          </div>
        ))}
      </div>
    </details>
  )
}

function MarketingAlertPanel({ alerts }: { alerts: MarketingAlert[] }) {
  const toneStyle = {
    danger: { background: 'rgba(239,68,68,0.10)', color: 'var(--neg)', border: 'rgba(239,68,68,0.22)' },
    warning: { background: 'rgba(245,158,11,0.12)', color: 'var(--warn)', border: 'rgba(245,158,11,0.28)' },
    success: { background: 'rgba(34,197,94,0.10)', color: 'var(--pos)', border: 'rgba(34,197,94,0.22)' },
  } as const

  return (
    <section className="panel p-6">
      <SectionHeader title="Score e alertas de mídia" description="Leitura rápida de confiabilidade, desperdício e eficiência do cruzamento Meta x Pipefy." />
      <div className="mt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {alerts.map((alert) => {
          const style = toneStyle[alert.tone]
          return (
            <div key={alert.title} className="rounded-lg p-4" style={{ background: style.background, border: `1px solid ${style.border}` }}>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: style.color }}>{alert.title}</p>
              <p className="mt-2 text-sm" style={{ color: 'var(--ink-1)', lineHeight: 1.45 }}>{alert.description}</p>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function AttendanceExecutivePanel({ summary }: { summary: GoToSummary | null }) {
  const selected = summary?.sectorStats.find((row) => row.group === summary.selectedGroup) || summary?.sectorStats[0]
  const metrics: ExecutiveMetric[] = [
    {
      title: 'Chamadas no período',
      value: selected ? fmtNum(selected.calls) : '—',
      subtitle: selected ? `${fmtNum(selected.answered)} atendidas · ${selected.label}` : 'Aguardando dados do GoTo',
      tone: selected && selected.calls > 0 ? 'success' : 'warning',
    },
    {
      title: 'Taxa atendida',
      value: selected ? `${selected.attendanceRate}%` : '—',
      subtitle: 'Percentual de chamadas atendidas no grupo selecionado',
      tone: selected && selected.attendanceRate >= 70 ? 'success' : selected && selected.attendanceRate >= 40 ? 'warning' : 'danger',
    },
    {
      title: 'Duração média',
      value: selected ? formatDuration(selected.avgDuration) : '—',
      subtitle: selected ? `${formatDuration(selected.totalDuration)} de duração total` : 'Sem chamadas carregadas',
      tone: 'neutral',
    },
    {
      title: 'Operadores ativos',
      value: selected ? fmtNum(selected.operators) : '—',
      subtitle: 'Pessoas com chamadas no período filtrado',
      tone: selected && selected.operators > 0 ? 'success' : 'warning',
    },
  ]

  return (
    <section className="space-y-4">
      <ExecutiveMetricBand metrics={metrics} />
      {summary && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
          {summary.sectorStats.map((row) => (
            <div key={row.group} className="rounded-lg p-4" style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold" style={{ color: 'var(--ink-0)' }}>{row.label}</p>
                <span className="text-xs font-bold" style={{ color: row.attendanceRate >= 70 ? 'var(--pos)' : 'var(--warn)' }}>{row.attendanceRate}%</span>
              </div>
              <p className="mt-2 text-xs" style={{ color: 'var(--ink-2)' }}>
                {fmtNum(row.calls)} chamadas · {fmtNum(row.answered)} atendidas · {formatDuration(row.avgDuration)} média
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function MarketingQualityPanel({
  campaignCoverage,
  matchCoverage,
  investmentMatchCoverage,
  filteredLeads,
  leadsWithCampaign,
  spendWithoutLead,
  metaWindowLabel,
}: {
  campaignCoverage: number
  matchCoverage: number
  investmentMatchCoverage: number
  filteredLeads: number
  leadsWithCampaign: number
  spendWithoutLead: number
  metaWindowLabel: string
}) {
  const campaignStatus: ReliabilityStatus = campaignCoverage >= 60 ? 'partial' : 'blocked'
  const matchStatus: ReliabilityStatus = investmentMatchCoverage >= 70 ? 'trusted' : investmentMatchCoverage >= 40 ? 'partial' : 'blocked'

  return (
    <section className="panel p-6" style={{ border: '1px solid color-mix(in oklab, var(--warn) 24%, var(--line))' }}>
      <SectionHeader
        title="Confiabilidade da attribution"
        description="Use mídia Meta para pressão de aquisição. Use CPL, CPA e ROAS comercial apenas como leitura parcial enquanto campanha/conjunto não estiverem bem preenchidos no Pipefy."
        tag={metaWindowLabel}
      />
      <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-3">
        <ReliabilityCard
          title="Base Pipefy com campanha"
          status={campaignStatus}
          description={`${fmtPct(campaignCoverage)} dos ${fmtNum(filteredLeads)} leads filtrados têm campanha preenchida (${fmtNum(leadsWithCampaign)} leads).`}
        />
        <ReliabilityCard
          title="Match Meta x Pipefy"
          status={matchStatus}
          description={`${fmtPct(investmentMatchCoverage)} do investimento Meta está em campanhas com lead Pipefy cruzado. Match por leads: ${fmtPct(matchCoverage)}.`}
        />
        <ReliabilityCard
          title="Investimento sem lead cruzado"
          status={spendWithoutLead > 0 ? 'partial' : 'trusted'}
          description={`${spendWithoutLead > 0 ? fmtCur(spendWithoutLead) : 'Sem gasto'} em campanhas Meta que ainda não encontraram lead Pipefy pelo nome de campanha.`}
        />
      </div>
    </section>
  )
}

function MarketingSectorComparison({ rows }: { rows: MarketingSectorSummaryRow[] }) {
  return (
    <section className="panel p-6">
      <SectionHeader title="Comparativo por setor" description="CPL, CPA e ROAS usam só campanhas cruzadas entre Meta e Pipefy." tag="Parcial" />
      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="text-[10px] uppercase tracking-widest" style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)' }}>
              <th className="pb-3">Setor</th>
              <th className="pb-3 text-right">Invest. cruzado</th>
              <th className="pb-3 text-center">Leads</th>
              <th className="pb-3 text-center">Vendas/Mat.</th>
              <th className="pb-3 text-right">CPL</th>
              <th className="pb-3 text-right">CPA</th>
              <th className="pb-3 text-right">ROAS/Receita</th>
            </tr>
          </thead>
          <tbody className="text-sm">
            {rows.map((row) => (
              <tr key={row.sector} style={{ borderBottom: '1px solid var(--line)' }}>
                <td className="py-3 font-semibold" style={{ color: 'var(--ink-0)' }}>{row.sector}</td>
                <td className="py-3 text-right font-semibold" style={{ color: row.spend > 0 ? 'var(--ink-0)' : 'var(--ink-3)' }}>{row.spend > 0 ? fmtCur(row.spend) : '—'}</td>
                <td className="py-3 text-center" style={{ color: row.leads > 0 ? 'var(--brand)' : 'var(--ink-3)', fontWeight: 700 }}>{fmtNum(row.leads)}</td>
                <td className="py-3 text-center" style={{ color: row.sales > 0 ? 'var(--pos)' : 'var(--ink-3)', fontWeight: 700 }}>{fmtNum(row.sales)}</td>
                <td className="py-3 text-right" style={{ color: row.cpl > 0 ? 'var(--ink-0)' : 'var(--ink-3)' }}>{row.cpl > 0 ? fmtCur(row.cpl) : '—'}</td>
                <td className="py-3 text-right" style={{ color: row.cpa > 0 ? 'var(--ink-0)' : 'var(--ink-3)' }}>{row.cpa > 0 ? fmtCur(row.cpa) : '—'}</td>
                <td className="py-3 text-right font-semibold" style={{ color: (row.roas || 0) > 0 ? 'var(--pos)' : 'var(--ink-3)' }}>
                  {row.sector === 'Extensão'
                    ? `${row.roas && row.roas > 0 ? `${row.roas.toFixed(2)}x` : '—'} · ${row.revenue && row.revenue > 0 ? fmtCur(row.revenue) : '—'}`
                    : 'Não aplicável'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function MarketingStatusDonut({ rows }: { rows: MarketingStatusDistributionRow[] }) {
  const totalSpend = rows.reduce((sum, row) => sum + row.spend, 0)

  return (
    <section className="panel p-6">
      <SectionHeader title="Distribuição do investimento" description="Quanto da mídia está cruzada com Pipefy ou sem attribution." tag={totalSpend > 0 ? fmtCur(totalSpend) : 'Sem gasto'} />
      <div className="mt-5 grid grid-cols-1 md:grid-cols-[220px_1fr] gap-5 items-center">
        <div style={{ height: 220 }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={rows} dataKey="spend" nameKey="name" innerRadius={58} outerRadius={92} paddingAngle={3}>
                {rows.map((row) => <Cell key={row.name} fill={statusColor(row.name)} />)}
              </Pie>
              <Tooltip formatter={(value) => fmtCur(Number(value))} contentStyle={chartTooltipStyle} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="space-y-3">
          {rows.map((row) => {
            const pct = totalSpend > 0 ? (row.spend / totalSpend) * 100 : 0
            return (
              <div key={row.name} className="flex items-center justify-between gap-4 rounded-lg px-3 py-2" style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: statusColor(row.name) }} />
                  <span className="text-sm font-semibold" style={{ color: 'var(--ink-0)' }}>{row.name}</span>
                </div>
                <span className="text-sm font-bold tabular-nums" style={{ color: 'var(--ink-1)' }}>{fmtCur(row.spend)} · {pct.toFixed(0)}%</span>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function MarketingWeeklyTrend({ rows }: { rows: MarketingTrendRow[] }) {
  return (
    <section className="panel p-6">
      <SectionHeader title="Tendência semanal cruzada" description="Investimento Meta e investimento que encontrou campanha no Pipefy por semana." />
      <div className="mt-5" style={{ height: 280 }}>
        {rows.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: 'var(--ink-3)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={compactNumber} tick={{ fill: 'var(--ink-3)', fontSize: 11 }} axisLine={false} tickLine={false} width={48} />
              <Tooltip
                formatter={(value, name) => [fmtCur(Number(value)), name === 'spend' ? 'Investimento Meta' : 'Investimento cruzado']}
                labelStyle={{ color: 'var(--ink-0)' }}
                contentStyle={chartTooltipStyle}
              />
              <Line type="monotone" dataKey="spend" stroke={CHART_COLORS.muted} strokeWidth={2} dot={false} name="Investimento Meta" />
              <Line type="monotone" dataKey="crossedSpend" stroke={CHART_COLORS.brand} strokeWidth={3} dot={{ r: 3 }} name="Investimento cruzado" />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem tendência cruzada no período.</p>
        )}
      </div>
    </section>
  )
}

function MarketingSectorBarChart({ rows }: { rows: MarketingSectorSummaryRow[] }) {
  return (
    <section className="panel p-6">
      <SectionHeader title="Leads e conversões cruzadas" description="Comparação rápida entre Extensão e Vestibular com campanhas encontradas no Meta." />
      <div className="mt-5" style={{ height: 280 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="sector" tick={{ fill: 'var(--ink-3)', fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis tickFormatter={compactNumber} tick={{ fill: 'var(--ink-3)', fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
            <Tooltip contentStyle={chartTooltipStyle} />
            <Bar dataKey="leads" name="Leads cruzados" fill={CHART_COLORS.brand} radius={[5, 5, 0, 0]} />
            <Bar dataKey="sales" name="Vendas/Matrículas" fill={CHART_COLORS.positive} radius={[5, 5, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}

function MarketingRankingTable({
  title,
  rows,
  metric,
  sector,
}: {
  title: string
  rows: MarketingCampaignRow[]
  metric: 'cpa' | 'revenue' | 'waste'
  sector?: MarketingSector
}) {
  const isVest = sector === 'vestibular'
  const label = metric === 'cpa' ? (isVest ? 'CPA Vest.' : 'CPA Ext.') : metric === 'revenue' ? 'Receita Ext.' : 'Invest. sem venda'
  const leadLabel = sector ? (isVest ? 'Leads Vest.' : 'Leads Ext.') : 'Leads'
  const salesLabel = sector ? (isVest ? 'Matrículas' : 'Vendas Ext.') : 'Vendas/Mat.'

  return (
    <section className="panel p-6">
      <SectionHeader title={title} tag={label} />
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="text-[10px] uppercase tracking-widest" style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)' }}>
              <th className="pb-3">Campanha</th>
              <th className="pb-3 text-right">Invest.</th>
              <th className="pb-3 text-center">{leadLabel}</th>
              <th className="pb-3 text-center">{salesLabel}</th>
              <th className="pb-3 text-right">{label}</th>
            </tr>
          </thead>
          <tbody className="text-sm">
            {rows.length > 0 ? rows.map((row) => {
              const spend = sector ? sectorSpend(row, sector) : row.spend
              const leads = sector === 'extensao' ? row.extLeads : sector === 'vestibular' ? row.vestLeads : row.pipefyLeads
              const sales = sector === 'extensao' ? row.extSales : sector === 'vestibular' ? row.vestSales : row.sales
              const cpa = spend > 0 && sales > 0 ? spend / sales : 0
              const metricValue = metric === 'cpa' ? (cpa ? fmtCur(cpa) : '—') : metric === 'revenue' ? (row.revenue ? fmtCur(row.revenue) : '—') : fmtCur(row.spend)
              return (
                <tr key={`${title}-${row.campaign}`} style={{ borderBottom: '1px solid var(--line)' }}>
                  <td className="py-3 font-medium" style={{ color: 'var(--ink-0)', maxWidth: 260 }}>{row.campaign}</td>
                  <td className="py-3 text-right" style={{ color: 'var(--ink-1)' }}>{spend ? fmtCur(spend) : '—'}</td>
                  <td className="py-3 text-center" style={{ color: leads > 0 ? 'var(--brand)' : 'var(--ink-3)', fontWeight: 700 }}>{fmtNum(leads)}</td>
                  <td className="py-3 text-center" style={{ color: sales > 0 ? 'var(--pos)' : 'var(--ink-3)', fontWeight: 700 }}>{fmtNum(sales)}</td>
                  <td className="py-3 text-right font-semibold" style={{ color: metric === 'waste' ? 'var(--warn)' : 'var(--ink-0)' }}>{metricValue}</td>
                </tr>
              )
            }) : (
              <tr>
                <td colSpan={5} className="py-4 text-center text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem dados suficientes no período.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function MarketingOriginAssistPanel({ rows }: { rows: MarketingOriginAssistRow[] }) {
  return (
    <section className="panel p-6">
      <SectionHeader
        title="Origem Pipefy como apoio"
        description="Origem ajuda a entender intenção e rota do lead, como Landing Page ou MBA, mas não entra como campanha no cruzamento Meta x Pipefy."
      />
      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="text-[10px] uppercase tracking-widest" style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)' }}>
              <th className="pb-3">Origem</th>
              <th className="pb-3 text-center">Leads Ext.</th>
              <th className="pb-3 text-center">Leads Vest.</th>
              <th className="pb-3 text-center">Vendas Ext.</th>
              <th className="pb-3 text-center">Mat. Vest.</th>
              <th className="pb-3 text-right">Faturamento Ext.</th>
              <th className="pb-3 text-right">Com campanha preenchida</th>
            </tr>
          </thead>
          <tbody className="text-sm">
            {rows.length > 0 ? rows.map((row) => (
              <tr key={row.origin} style={{ borderBottom: '1px solid var(--line)' }}>
                <td className="py-3 font-medium" style={{ color: 'var(--ink-0)', maxWidth: 300 }}>{row.origin}</td>
                <td className="py-3 text-center" style={{ color: row.extLeads > 0 ? 'var(--brand)' : 'var(--ink-3)', fontWeight: 700 }}>{fmtNum(row.extLeads)}</td>
                <td className="py-3 text-center" style={{ color: row.vestLeads > 0 ? 'var(--brand)' : 'var(--ink-3)', fontWeight: 700 }}>{fmtNum(row.vestLeads)}</td>
                <td className="py-3 text-center" style={{ color: row.extSales > 0 ? 'var(--pos)' : 'var(--ink-3)', fontWeight: 700 }}>{fmtNum(row.extSales)}</td>
                <td className="py-3 text-center" style={{ color: row.vestSales > 0 ? 'var(--pos)' : 'var(--ink-3)', fontWeight: 700 }}>{fmtNum(row.vestSales)}</td>
                <td className="py-3 text-right font-semibold" style={{ color: row.revenue > 0 ? 'var(--pos)' : 'var(--ink-3)' }}>{row.revenue ? fmtCur(row.revenue) : '—'}</td>
                <td className="py-3 text-right" style={{ color: row.withCampaign > 0 ? 'var(--ink-0)' : 'var(--ink-3)' }}>
                  {fmtNum(row.withCampaign)} de {fmtNum(row.leads)} · {row.leads > 0 ? `${((row.withCampaign / row.leads) * 100).toFixed(0)}%` : '0%'}
                </td>
              </tr>
            )) : (
              <tr>
                <td colSpan={7} className="py-4 text-center text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem origem Pipefy no período.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function CampaignMatchSuggestions({ rows }: { rows: CampaignMatchSuggestion[] }) {
  return (
    <section className="panel p-6">
      <SectionHeader title="Possíveis matches por nome parecido" description="Sugestões para corrigir campanhas que não bateram exatamente entre Meta e Pipefy." tag={`${rows.length} sugestões`} />
      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="text-[10px] uppercase tracking-widest" style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)' }}>
              <th className="pb-3">Campanha Meta</th>
              <th className="pb-3">Campanha Pipefy</th>
              <th className="pb-3 text-center">Similaridade</th>
              <th className="pb-3 text-right">Invest.</th>
              <th className="pb-3 text-center">Leads</th>
            </tr>
          </thead>
          <tbody className="text-sm">
            {rows.length > 0 ? rows.map((row) => (
              <tr key={`${row.metaCampaign}-${row.pipefyCampaign}`} style={{ borderBottom: '1px solid var(--line)' }}>
                <td className="py-3 font-medium" style={{ color: 'var(--ink-0)' }}>{row.metaCampaign}</td>
                <td className="py-3" style={{ color: 'var(--ink-1)' }}>{row.pipefyCampaign}</td>
                <td className="py-3 text-center font-semibold" style={{ color: 'var(--brand)' }}>{Math.round(row.score * 100)}%</td>
                <td className="py-3 text-right" style={{ color: 'var(--ink-1)' }}>{row.spend ? fmtCur(row.spend) : '—'}</td>
                <td className="py-3 text-center" style={{ color: 'var(--ink-1)' }}>{fmtNum(row.leads)}</td>
              </tr>
            )) : (
              <tr>
                <td colSpan={5} className="py-4 text-center text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem sugestões relevantes no período.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export const ComercialDashboard: React.FC = () => {
  const { leads, leadsVestibular, metaAds, config, isLoading, refreshData } = useData()
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [fromDate, setFromDate] = useState<string>(toIsoDate(currentSemesterStart()))
  const [toDate, setToDate] = useState<string>('')
  const [selectedSetores, setSelectedSetores] = useState<Set<string>>(new Set())
  const [selectedCursos, setSelectedCursos] = useState<Set<string>>(new Set())
  const [selectedOrigens, setSelectedOrigens] = useState<Set<string>>(new Set())
  const [selectedCampanhas, setSelectedCampanhas] = useState<Set<string>>(new Set())
  const [selectedConjuntos, setSelectedConjuntos] = useState<Set<string>>(new Set())
  const [openFilter, setOpenFilter] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<DirectorTab>('resumo')
  const [goToSummary, setGoToSummary] = useState<GoToSummary | null>(null)
  const [goToActivityRows, setGoToActivityRows] = useState<any[]>([])
  const lastMetaRefreshRangeRef = useRef<string>('')
  const hasDateFilter = hasActiveDateRange(fromDate, toDate)
  const metaRefreshOptions = useMemo(
    () => (hasActiveDateRange(fromDate, toDate) ? { fromDate, toDate } : { allDates: true }),
    [fromDate, toDate]
  )

  useEffect(() => {
    if (isLoading) return
    const key = `${fromDate || 'all'}|${toDate || 'open'}`
    if (lastMetaRefreshRangeRef.current === key) return
    lastMetaRefreshRangeRef.current = key
    void refreshData(metaRefreshOptions)
  }, [fromDate, isLoading, metaRefreshOptions, refreshData, toDate])

  useEffect(() => {
    let cancelled = false
    const params = new URLSearchParams()
    if (fromDate) params.set('startDate', fromDate)
    if (toDate) params.set('endDate', toDate)
    params.set('sector', 'all')

    fetch(`/api/goto/calls?${params.toString()}`, { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (cancelled) return
        setGoToActivityRows(Array.isArray(payload?.userActivity?.items) ? payload.userActivity.items : [])
      })
      .catch(() => {
        if (!cancelled) setGoToActivityRows([])
      })

    return () => {
      cancelled = true
    }
  }, [fromDate, toDate])

  const dateFilteredLeads = useMemo(() => {
    const extensao = filterByDateRange(leads ?? [], fromDate, toDate, leadDate).map((lead) => ({ ...lead, __setor: 'Extensão' }))
    const vestibular = filterByDateRange(leadsVestibular ?? [], fromDate, toDate, leadDate).map((lead) => ({ ...lead, __setor: 'Vestibular' }))
    return [...extensao, ...vestibular]
  }, [leads, leadsVestibular, fromDate, toDate])

  const excludedUndatedLeads = useMemo(() => {
    if (!hasDateFilter) return 0
    return countRowsWithoutDate([...(leads ?? []), ...(leadsVestibular ?? [])], leadDate)
  }, [hasDateFilter, leads, leadsVestibular])

  const setorOptions = useMemo(() => buildFilterOptions(dateFilteredLeads, (lead) => String(lead.__setor)), [dateFilteredLeads])
  const cursoOptions = useMemo(() => buildMultiValueFilterOptions(dateFilteredLeads, leadCourseValues), [dateFilteredLeads])
  const origemOptions = useMemo(() => buildFilterOptions(dateFilteredLeads, leadOrigin), [dateFilteredLeads])
  const campanhaOptions = useMemo(() => buildFilterOptions(dateFilteredLeads, leadCampaign), [dateFilteredLeads])
  const conjuntoOptions = useMemo(() => buildFilterOptions(dateFilteredLeads, leadAdset), [dateFilteredLeads])

  useEffect(() => { if (selectedSetores.size === 0 && setorOptions.length > 0) setSelectedSetores(allOptionIds(setorOptions)) }, [setorOptions, selectedSetores.size])
  useEffect(() => { if (selectedCursos.size === 0 && cursoOptions.length > 0) setSelectedCursos(allOptionIds(cursoOptions)) }, [cursoOptions, selectedCursos.size])
  useEffect(() => { if (selectedOrigens.size === 0 && origemOptions.length > 0) setSelectedOrigens(allOptionIds(origemOptions)) }, [origemOptions, selectedOrigens.size])
  useEffect(() => { if (selectedCampanhas.size === 0 && campanhaOptions.length > 0) setSelectedCampanhas(allOptionIds(campanhaOptions)) }, [campanhaOptions, selectedCampanhas.size])
  useEffect(() => { if (selectedConjuntos.size === 0 && conjuntoOptions.length > 0) setSelectedConjuntos(allOptionIds(conjuntoOptions)) }, [conjuntoOptions, selectedConjuntos.size])

  const filteredLeads = useMemo(() => {
    if (selectedSetores.size === 0 || selectedCursos.size === 0 || selectedOrigens.size === 0 || selectedCampanhas.size === 0 || selectedConjuntos.size === 0) return []
    return dateFilteredLeads.filter((lead) =>
      selectedSetores.has(String(lead.__setor)) &&
      leadMatchesSelectedCourses(lead, selectedCursos) &&
      selectedOrigens.has(leadOrigin(lead)) &&
      selectedCampanhas.has(leadCampaign(lead)) &&
      selectedConjuntos.has(leadAdset(lead))
    )
  }, [dateFilteredLeads, selectedSetores, selectedCursos, selectedOrigens, selectedCampanhas, selectedConjuntos])

  const filteredExtLeads = useMemo(() => filteredLeads.filter((lead) => lead.__setor === 'Extensão'), [filteredLeads])
  const filteredVestLeads = useMemo(() => filteredLeads.filter((lead) => lead.__setor === 'Vestibular'), [filteredLeads])
  const rangeLabel = formatRangeLabel(fromDate, toDate)
  const vestibularMeta = useMemo(() => resolveVestibularMeta(config), [config])
  const stats = useMemo(() => {
    const extLeads = filteredExtLeads
    const vestLeads = filteredVestLeads
    const all = [...extLeads, ...vestLeads]

    const extSales = extLeads.filter(isSale)
    const vestSales = vestLeads.filter(isSale)

    const revenue = extLeads
      .filter(isSale)
      .reduce((acc: number, curr: any) => acc + getOfficialRevenueValue(curr), 0)

    const orphanLeads = all.filter(
      (lead: any) =>
        !String(
          lead.responsavel_closer || lead.responsavel_sdr || lead.responsavel || lead.consultor || lead.vendedor || ''
        ).trim()
    ).length

    const extConversion = extLeads.length > 0 ? (extSales.length / extLeads.length) * 100 : 0
    const vestConversion = vestLeads.length > 0 ? (vestSales.length / vestLeads.length) * 100 : 0
    const ticketMedio = extSales.length > 0 ? revenue / extSales.length : 0
    const receitaPorLead = extLeads.length > 0 ? revenue / extLeads.length : 0
    const semCampanha = all.filter((lead: any) => !String(lead.campanha_de_origem || '').trim()).length
    const semConjunto = all.filter((lead: any) => !String(lead.conjunto_anuncios || lead.conjunto_nome || '').trim()).length
    const semCurso = all.filter((lead: any) => leadCourse(lead) === 'Não informado').length
    const semOrigem = all.filter((lead: any) => leadOrigin(lead) === 'Não informado').length
    const extOrphanLeads = extLeads.filter(
      (lead: any) => !String(lead.responsavel_closer || lead.responsavel_sdr || lead.responsavel || lead.consultor || lead.vendedor || '').trim()
    ).length
    const vestOrphanLeads = vestLeads.filter(
      (lead: any) => !String(lead.responsavel_closer || lead.responsavel_sdr || lead.responsavel || lead.consultor || lead.vendedor || '').trim()
    ).length

    return {
      revenue,
      orphanLeads,
      extOrphanLeads,
      vestOrphanLeads,
      extLeads: extLeads.length,
      vestLeads: vestLeads.length,
      extSales: extSales.length,
      vestSales: vestSales.length,
      extConversion,
      vestConversion,
      ticketMedio,
      receitaPorLead,
      semCampanha,
      semConjunto,
      semCurso,
      semOrigem,
    }
  }, [filteredExtLeads, filteredVestLeads])

  const alerts = useMemo((): AlertRule[] => {
    const list: AlertRule[] = []

    list.push({
      id: 'ORPHAN_LEADS',
      severity: 'warning',
      message: `${fmtNum(stats.orphanLeads)} lead(s) sem responsável atribuído`,
      triggered: stats.orphanLeads > 0,
    })

    list.push({
      id: 'LOW_CONVERSION_EXT',
      severity: 'critical',
      message: `Conversão Extensão crítica: ${stats.extConversion.toFixed(1)}% (abaixo de 5%)`,
      triggered: stats.extConversion < 5 && stats.extLeads > 20,
    })

    list.push({
      id: 'LOW_CONVERSION_VEST',
      severity: 'critical',
      message: `Conversão Vestibular crítica: ${stats.vestConversion.toFixed(1)}% (abaixo de 5%)`,
      triggered: stats.vestConversion < 5 && stats.vestLeads > 20,
    })

    list.push({
      id: 'ZERO_REVENUE',
      severity: 'critical',
      message: 'Faturamento zerado — nenhuma venda com valor registrado em Extensão',
      triggered: stats.revenue === 0 && stats.extSales > 0,
    })

    return list
  }, [stats])

  const callsByName = useMemo(() => {
    const map = new Map<string, number>()
    const sourceRows = goToActivityRows.length > 0
      ? goToActivityRows.map((row) => ({ name: row.name || row.userName, calls: row.calls ?? row.totalCalls }))
      : (goToSummary?.ranking || [])

    sourceRows.forEach((row: any) => {
      const key = normalizeOwnerKey(row.name)
      const calls = Number(row.calls || 0)
      if (!key || !Number.isFinite(calls) || calls <= 0) return
      map.set(key, (map.get(key) || 0) + calls)
    })
    return map
  }, [goToActivityRows, goToSummary])

  const discountStats = useMemo(() => {
    const courseBaseValues = buildCourseBaseValues(filteredExtLeads.filter(isSale))
    const byVendedor: Record<string, { total: number; count: number; revenue: number; impactValue: number }> = {}

    for (const lead of filteredExtLeads.filter(isSale)) {
      const rawLead = lead as any
      const discount = parseMetricMoney(rawLead.desconto_percentual)
      if (!Number.isFinite(discount) || discount <= 0 || discount >= 100) continue
      const owners = extCloserOwners(rawLead)
      const fallbackOwners = owners.length > 0 ? owners : ownersOrFallback([rawLead.responsavel_closer, rawLead.vendedor, rawLead.responsavel_sdr, rawLead.responsavel])
      const valor = getOfficialRevenueValue(rawLead)
      const impactValue = discountValueFromLead(rawLead, courseBaseValues)
      const weight = 1 / fallbackOwners.length

      fallbackOwners.forEach((name) => {
        if (!byVendedor[name]) byVendedor[name] = { total: 0, count: 0, revenue: 0, impactValue: 0 }
        byVendedor[name].total += discount * weight
        byVendedor[name].count += weight
        byVendedor[name].revenue += valor * weight
        byVendedor[name].impactValue += impactValue * weight
      })
    }

    return Object.entries(byVendedor)
      .map(([name, d]) => ({
        name,
        avgDiscount: d.count > 0 ? d.total / d.count : 0,
        count: d.count,
        revenue: d.revenue,
        impactValue: d.impactValue,
      }))
      .filter(v => v.count > 0)
      .sort((a, b) => b.impactValue - a.impactValue)
  }, [filteredExtLeads])

  const executiveStats = useMemo(() => {
    const extOpen = filteredExtLeads.filter(isOpenPipeline)
    const extOpenValue = extOpen.reduce((acc: number, lead: any) => acc + getOfficialRevenueValue(lead), 0)
    const vestGap = Math.max(0, vestibularMeta.total - stats.vestSales)
    return {
      extOpen: extOpen.length,
      extOpenValue,
      vestTarget: vestibularMeta.total,
      vestGap,
      vestProgress: vestibularMeta.total > 0 ? (stats.vestSales / vestibularMeta.total) * 100 : 0,
    }
  }, [filteredExtLeads, stats.vestSales, vestibularMeta.total])

  const funnelStats = useMemo(() => {
    const currentPhase = (lead: any) => canonicalKpiPhase(lead.etapa_atual || lead.current_phase?.name || lead.fase)
    const rules = {
      ext: [
        { label: 'Novas oportunidades', matches: (phase: string) => phase.includes('NOVA') },
        { label: 'Contato', matches: (phase: string) => phase.includes('CONTATO') || phase.includes('DEMISSAO') },
        { label: 'Reunião agendada', matches: (phase: string) => phase.includes('AGEND') || phase.includes('REAGEND') },
        { label: 'Reunião realizada', matches: (phase: string) => phase.includes('REALIZADA') || phase.includes('REALIZADO') },
        { label: 'Negociação/atenção', matches: (phase: string) => phase.includes('NEGOCI') || phase.includes('ATENCAO') },
        { label: 'Boleto/link', matches: (phase: string) => phase.includes('BOLETO') || phase.includes('LINK') },
        { label: 'Ganho', matches: (phase: string) => phase.includes('GANHO') || phase.includes('INSCRICAO') || phase.includes('CONFIRMOU') || phase.includes('CONTRATO') || phase.includes('FINANCEIRO') },
        { label: 'Perdido', matches: (phase: string) => phase.includes('PERDIDO') },
      ],
      vest: [
        { label: 'Novas oportunidades', matches: (phase: string) => phase.includes('NOVA') },
        { label: 'Contato em andamento', matches: (phase: string) => phase.includes('CONTATO') || phase.includes('PROVA') },
        { label: 'Agendado/reagendar', matches: (phase: string) => phase.includes('AGEND') || phase.includes('REAGEND') },
        { label: 'Negociação', matches: (phase: string) => phase.includes('NEGOCI') },
        { label: 'Matrícula/pré', matches: (phase: string) => phase.includes('MATRICULA') || phase.includes('PRE MATRICULA') || phase.includes('INSCRICAO') || phase.includes('CONFIRMOU') },
        { label: 'Perdido', matches: (phase: string) => phase.includes('PERDIDO') },
      ],
    }
    const buildCurrentStages = (rows: any[], stageRules: typeof rules.ext) => {
      const seen = new Set<any>()
      const stages = stageRules.map((rule) => {
        const matched = rows.filter((lead) => {
          const phase = currentPhase(lead)
          if (!phase || seen.has(lead) || !rule.matches(phase)) return false
          seen.add(lead)
          return true
        })
        return { label: rule.label, value: matched.length }
      })
      const other = rows.length - seen.size
      return other > 0 ? [...stages, { label: 'Outras etapas', value: other }] : stages
    }
    const extStages = buildCurrentStages(filteredExtLeads, rules.ext)
    const vestStages = buildCurrentStages(filteredVestLeads, rules.vest)
    return { extStages, vestStages, extTotal: filteredExtLeads.length, vestTotal: filteredVestLeads.length }
  }, [filteredExtLeads, filteredVestLeads])

  const funnelConcentrations = useMemo(() => {
    const toConcentrations = (stages: { label: string; value: number }[], total: number): RankedInsightRow[] => {
      return stages
        .filter((stage) => stage.value > 0)
        .map((stage) => {
          const pct = total > 0 ? (stage.value / total) * 100 : 0
          return {
            name: stage.label,
            primary: fmtNum(stage.value),
            secondary: `${pct.toFixed(0)}% dos leads filtrados`,
            tone: pct >= 40 ? 'warning' : 'neutral',
          } as RankedInsightRow
        })
        .sort((a, b) => Number(b.primary.replace(/\D/g, '') || 0) - Number(a.primary.replace(/\D/g, '') || 0))
        .slice(0, 4)
    }

    return {
      ext: toConcentrations(funnelStats.extStages, funnelStats.extTotal),
      vest: toConcentrations(funnelStats.vestStages, funnelStats.vestTotal),
    }
  }, [funnelStats])

  const executiveMetrics = useMemo<ExecutiveMetric[]>(() => [
    {
      title: 'Faturamento Extensão',
      value: stats.revenue > 0 ? fmtCur(stats.revenue) : '—',
      subtitle: `${fmtNum(stats.extSales)} venda(s) · ticket ${stats.ticketMedio > 0 ? fmtCur(stats.ticketMedio) : '—'}`,
      tone: stats.revenue > 0 ? 'success' : 'warning',
    },
    {
      title: 'Vendas Extensão',
      value: fmtNum(stats.extSales),
      subtitle: `${stats.extConversion.toFixed(1)}% de conversão · ${fmtNum(stats.extLeads)} leads`,
      tone: stats.extSales > 0 ? 'success' : 'warning',
    },
    {
      title: 'Matrículas / Meta',
      value: `${fmtNum(stats.vestSales)} / ${fmtNum(executiveStats.vestTarget)}`,
      subtitle: `${executiveStats.vestProgress.toFixed(0)}% atingido · gap ${fmtNum(executiveStats.vestGap)}`,
      tone: executiveStats.vestGap > 0 ? 'warning' : 'success',
    },
    {
      title: 'Pipeline aberto',
      value: executiveStats.extOpenValue > 0 ? fmtCur(executiveStats.extOpenValue) : '—',
      subtitle: `${fmtNum(executiveStats.extOpen)} lead(s) em fases abertas`,
      tone: executiveStats.extOpenValue > 0 ? 'warning' : 'neutral',
    },
    {
      title: 'Risco de base',
      value: fmtNum(stats.orphanLeads),
      subtitle: 'leads sem responsável no filtro atual',
      tone: stats.orphanLeads > 0 ? 'danger' : 'success',
    },
  ], [executiveStats, stats])

  const sectorComparisonRows = useMemo(() => [
    { setor: 'Extensão', leads: stats.extLeads, conversoes: stats.extSales, receita: stats.revenue },
    { setor: 'Vestibular', leads: stats.vestLeads, conversoes: stats.vestSales },
  ], [stats])

  const dataQualityMetrics = useMemo<DataQualityMetric[]>(() => {
    const total = Math.max(filteredLeads.length, 0)
    return [
      {
        label: 'Responsável',
        filled: Math.max(0, total - stats.orphanLeads),
        missing: stats.orphanLeads,
        total,
        description: 'Accountability comercial e ranking por pessoa.',
      },
      {
        label: 'Campanha',
        filled: Math.max(0, total - stats.semCampanha),
        missing: stats.semCampanha,
        total,
        description: 'Attribution Meta/Pipefy e leitura de mídia.',
      },
      {
        label: 'Conjunto',
        filled: Math.max(0, total - stats.semConjunto),
        missing: stats.semConjunto,
        total,
        description: 'Diagnóstico por conjunto de anúncios.',
      },
      {
        label: 'Curso/segmento',
        filled: Math.max(0, total - stats.semCurso),
        missing: stats.semCurso,
        total,
        description: 'Cortes por produto e planejamento comercial.',
      },
      {
        label: 'Origem',
        filled: Math.max(0, total - stats.semOrigem),
        missing: stats.semOrigem,
        total,
        description: 'Entendimento de canal e intenção do lead.',
      },
      {
        label: 'Data',
        filled: Math.max(0, total),
        missing: excludedUndatedLeads,
        total: total + excludedUndatedLeads,
        description: 'Consistência dos filtros de período.',
      },
    ]
  }, [excludedUndatedLeads, filteredLeads.length, stats])

  const operationalRiskRows = useMemo<RankedInsightRow[]>(() => [
    {
      name: 'Extensão sem responsável',
      primary: fmtNum(stats.extOrphanLeads),
      secondary: `${stats.extLeads > 0 ? ((stats.extOrphanLeads / stats.extLeads) * 100).toFixed(0) : 0}% dos leads Extensão`,
      tone: stats.extOrphanLeads > 0 ? 'danger' : 'success',
    },
    {
      name: 'Vestibular sem responsável',
      primary: fmtNum(stats.vestOrphanLeads),
      secondary: `${stats.vestLeads > 0 ? ((stats.vestOrphanLeads / stats.vestLeads) * 100).toFixed(0) : 0}% dos leads Vestibular`,
      tone: stats.vestOrphanLeads > 0 ? 'warning' : 'success',
    },
    {
      name: 'Sem campanha',
      primary: fmtNum(stats.semCampanha),
      secondary: 'bloqueia attribution de marketing',
      tone: stats.semCampanha > 0 ? 'danger' : 'success',
    },
    {
      name: 'Sem conjunto',
      primary: fmtNum(stats.semConjunto),
      secondary: 'bloqueia diagnóstico por adset',
      tone: stats.semConjunto > 0 ? 'danger' : 'success',
    },
  ], [stats])

  const normalizedMetaRows = useMemo(
    () => (metaAds ?? []).map(normalizeDirectorMetaRow).filter((row) => isTrackedCampaign(row.campaign) || row.spend > 0),
    [metaAds]
  )

  const marketingRows = useMemo(
    () => filterByDateRange(
      normalizedMetaRows,
      fromDate,
      toDate,
      (row) => (row.dateMs > 0 ? new Date(row.dateMs) : null)
    ),
    [normalizedMetaRows, fromDate, toDate]
  )

  const marketingDataWindowLabel = useMemo(() => {
    const dates = marketingRows.map((row) => row.dateMs).filter((dateMs) => dateMs > 0)
    if (dates.length === 0) return 'Meta sem dados no filtro'
    return `Meta ${formatDateLabel(Math.min(...dates))} - ${formatDateLabel(Math.max(...dates))}`
  }, [marketingRows])

  const marketingStats = useMemo(() => {
    const metaByCampaign: Record<string, MarketingCampaignRow> = {}
    const leadByCampaign: Record<string, MarketingCampaignRow> = {}

    for (const row of marketingRows) {
      if (!isTrackedCampaign(row.campaign)) continue
      const key = campaignJoinKey(row.campaign)
      if (!metaByCampaign[key]) {
        metaByCampaign[key] = {
          campaign: row.campaign,
          spend: 0,
          impressions: 0,
          clicks: 0,
          metaLeads: 0,
          pipefyLeads: 0,
          extLeads: 0,
          vestLeads: 0,
          sales: 0,
          extSales: 0,
          vestSales: 0,
          revenue: 0,
          status: 'Sem lead Pipefy',
        }
      }
      metaByCampaign[key].spend += row.spend
      metaByCampaign[key].impressions += row.impressions
      metaByCampaign[key].clicks += row.linkClicks || row.clicks
      metaByCampaign[key].metaLeads += row.leads
    }

    let leadsWithCampaign = 0
    let extLeadsWithCampaign = 0
    let vestLeadsWithCampaign = 0
    for (const lead of filteredLeads) {
      const campaign = pipefyCampaignOf(lead)
      if (!isTrackedCampaign(campaign)) continue
      leadsWithCampaign += 1
      if ((lead as any).__setor === 'Extensão') extLeadsWithCampaign += 1
      if ((lead as any).__setor === 'Vestibular') vestLeadsWithCampaign += 1
      const key = campaignJoinKey(campaign)
      if (!leadByCampaign[key]) {
        leadByCampaign[key] = {
          campaign,
          spend: 0,
          impressions: 0,
          clicks: 0,
          metaLeads: 0,
          pipefyLeads: 0,
          extLeads: 0,
          vestLeads: 0,
          sales: 0,
          extSales: 0,
          vestSales: 0,
          revenue: 0,
          status: 'Sem Meta',
        }
      }
      const grouped = leadByCampaign[key]
      grouped.pipefyLeads += 1
      if ((lead as any).__setor === 'Extensão') grouped.extLeads += 1
      if ((lead as any).__setor === 'Vestibular') grouped.vestLeads += 1
      if (isSale(lead)) {
        grouped.sales += 1
        if ((lead as any).__setor === 'Extensão') {
          grouped.extSales += 1
          grouped.revenue += getOfficialRevenueValue(lead as any)
        }
        if ((lead as any).__setor === 'Vestibular') grouped.vestSales += 1
      }
    }

    const keys = new Set([...Object.keys(metaByCampaign), ...Object.keys(leadByCampaign)])
    const campaigns = Array.from(keys).map((key) => {
      const meta = metaByCampaign[key]
      const pipefy = leadByCampaign[key]
      return {
        campaign: meta?.campaign || pipefy?.campaign || 'Não informado',
        spend: meta?.spend || 0,
        impressions: meta?.impressions || 0,
        clicks: meta?.clicks || 0,
        metaLeads: meta?.metaLeads || 0,
        pipefyLeads: pipefy?.pipefyLeads || 0,
        extLeads: pipefy?.extLeads || 0,
        vestLeads: pipefy?.vestLeads || 0,
        sales: pipefy?.sales || 0,
        extSales: pipefy?.extSales || 0,
        vestSales: pipefy?.vestSales || 0,
        revenue: pipefy?.revenue || 0,
        status: meta && pipefy ? 'Cruzado' : meta ? 'Sem lead Pipefy' : 'Sem Meta',
      } as MarketingCampaignRow
    })

    const spend = marketingRows.reduce((acc, row) => acc + row.spend, 0)
    const impressions = marketingRows.reduce((acc, row) => acc + row.impressions, 0)
    const clicks = marketingRows.reduce((acc, row) => acc + (row.linkClicks || row.clicks), 0)
    const metaLeads = marketingRows.reduce((acc, row) => acc + row.leads, 0)
    const crossedRows = campaigns.filter((row) => row.status === 'Cruzado')
    const matchedPipefyLeads = crossedRows.reduce((acc, row) => acc + row.pipefyLeads, 0)
    const crossedSpend = crossedRows.reduce((acc, row) => acc + row.spend, 0)
    const crossedExtSales = crossedRows.reduce((acc, row) => acc + row.extSales, 0)
    const crossedVestSales = crossedRows.reduce((acc, row) => acc + row.vestSales, 0)
    const crossedRevenue = crossedRows.reduce((acc, row) => acc + row.revenue, 0)
    const crossedExtLeads = crossedRows.reduce((acc, row) => acc + row.extLeads, 0)
    const crossedVestLeads = crossedRows.reduce((acc, row) => acc + row.vestLeads, 0)
    const crossedExtSpend = crossedRows.reduce((acc, row) => acc + sectorSpend(row, 'extensao'), 0)
    const crossedVestSpend = crossedRows.reduce((acc, row) => acc + sectorSpend(row, 'vestibular'), 0)
    const spendWithoutLead = campaigns.filter((row) => row.spend > 0 && row.pipefyLeads === 0).reduce((acc, row) => acc + row.spend, 0)
    const investmentMatchCoverage = spend > 0 ? (crossedSpend / spend) * 100 : 0

    const rankingBestExtCpa = crossedRows
      .filter((row) => row.extSales > 0 && sectorSpend(row, 'extensao') > 0)
      .sort((a, b) => (sectorSpend(a, 'extensao') / a.extSales) - (sectorSpend(b, 'extensao') / b.extSales))
      .slice(0, 5)
    const rankingWorstExtCpa = crossedRows
      .filter((row) => row.extSales > 0 && sectorSpend(row, 'extensao') > 0)
      .sort((a, b) => (sectorSpend(b, 'extensao') / b.extSales) - (sectorSpend(a, 'extensao') / a.extSales))
      .slice(0, 5)
    const rankingBestVestCpa = crossedRows
      .filter((row) => row.vestSales > 0 && sectorSpend(row, 'vestibular') > 0)
      .sort((a, b) => (sectorSpend(a, 'vestibular') / a.vestSales) - (sectorSpend(b, 'vestibular') / b.vestSales))
      .slice(0, 5)
    const rankingWorstVestCpa = crossedRows
      .filter((row) => row.vestSales > 0 && sectorSpend(row, 'vestibular') > 0)
      .sort((a, b) => (sectorSpend(b, 'vestibular') / b.vestSales) - (sectorSpend(a, 'vestibular') / a.vestSales))
      .slice(0, 5)
    const rankingRevenue = crossedRows
      .filter((row) => row.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5)
    const rankingWaste = campaigns
      .filter((row) => row.spend > 0 && row.sales === 0)
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 5)

    const statusDistribution: MarketingStatusDistributionRow[] = (['Cruzado', 'Sem lead Pipefy', 'Sem Meta'] as MarketingCampaignRow['status'][])
      .map((status) => {
        const statusRows = campaigns.filter((row) => row.status === status)
        return {
          name: status,
          value: statusRows.length,
          spend: statusRows.reduce((acc, row) => acc + row.spend, 0),
        }
      })
      .filter((row) => row.value > 0 || row.spend > 0)

    const sectorSummary: MarketingSectorSummaryRow[] = [
      {
        sector: 'Extensão',
        spend: crossedExtSpend,
        leads: crossedExtLeads,
        sales: crossedExtSales,
        cpl: crossedExtLeads > 0 ? crossedExtSpend / crossedExtLeads : 0,
        cpa: crossedExtSales > 0 ? crossedExtSpend / crossedExtSales : 0,
        revenue: crossedRevenue,
        roas: crossedExtSpend > 0 ? crossedRevenue / crossedExtSpend : 0,
      },
      {
        sector: 'Vestibular',
        spend: crossedVestSpend,
        leads: crossedVestLeads,
        sales: crossedVestSales,
        cpl: crossedVestLeads > 0 ? crossedVestSpend / crossedVestLeads : 0,
        cpa: crossedVestSales > 0 ? crossedVestSpend / crossedVestSales : 0,
      },
    ]

    const weeklyMap: Record<string, MarketingTrendRow> = {}
    const ensureWeek = (week: string) => {
      const key = week || 'Sem data'
      if (!weeklyMap[key]) {
        weeklyMap[key] = { week: key, label: key === 'Sem data' ? key : formatWeekLabel(key), spend: 0, crossedSpend: 0, leads: 0, extLeads: 0, vestLeads: 0, sales: 0, extSales: 0, vestSales: 0, revenue: 0 }
      }
      return weeklyMap[key]
    }

    for (const row of marketingRows) {
      const week = weekKeyFromDate(row.dateMs > 0 ? new Date(row.dateMs) : null)
      const bucket = ensureWeek(week)
      bucket.spend += row.spend
      if (leadByCampaign[campaignJoinKey(row.campaign)]) bucket.crossedSpend += row.spend
    }

    for (const lead of filteredLeads) {
      const campaign = pipefyCampaignOf(lead)
      if (!isTrackedCampaign(campaign) || !metaByCampaign[campaignJoinKey(campaign)]) continue
      const bucket = ensureWeek(weekKeyFromDate(leadDate(lead)))
      bucket.leads += 1
      if ((lead as any).__setor === 'Extensão') bucket.extLeads += 1
      if ((lead as any).__setor === 'Vestibular') bucket.vestLeads += 1
      if (isSale(lead)) {
        bucket.sales += 1
        if ((lead as any).__setor === 'Extensão') {
          bucket.extSales += 1
          bucket.revenue += getOfficialRevenueValue(lead as any)
        }
        if ((lead as any).__setor === 'Vestibular') bucket.vestSales += 1
      }
    }

    const weeklyTrend = Object.values(weeklyMap)
      .sort((a, b) => a.week.localeCompare(b.week))
      .slice(-8)

    const originAssistMap: Record<string, MarketingOriginAssistRow> = {}
    for (const lead of filteredLeads) {
      const origin = leadOrigin(lead)
      if (!originAssistMap[origin]) {
        originAssistMap[origin] = { origin, leads: 0, extLeads: 0, vestLeads: 0, sales: 0, extSales: 0, vestSales: 0, revenue: 0, withCampaign: 0 }
      }
      const row = originAssistMap[origin]
      row.leads += 1
      if (pipefyCampaignOf(lead)) row.withCampaign += 1
      if ((lead as any).__setor === 'Extensão') row.extLeads += 1
      if ((lead as any).__setor === 'Vestibular') row.vestLeads += 1
      if (isSale(lead)) {
        row.sales += 1
        if ((lead as any).__setor === 'Extensão') {
          row.extSales += 1
          row.revenue += getOfficialRevenueValue(lead as any)
        }
        if ((lead as any).__setor === 'Vestibular') row.vestSales += 1
      }
    }

    const originAssistRows = Object.values(originAssistMap)
      .sort((a, b) => b.leads - a.leads || b.sales - a.sales || b.revenue - a.revenue)
      .slice(0, 10)

    const metaOnlyRows = campaigns.filter((row) => row.status === 'Sem lead Pipefy' && row.spend > 0)
    const pipefyOnlyRows = campaigns.filter((row) => row.status === 'Sem Meta' && row.pipefyLeads > 0)
    const matchSuggestions = metaOnlyRows
      .flatMap((metaRow) => pipefyOnlyRows.map((pipefyRow) => ({
        metaCampaign: metaRow.campaign,
        pipefyCampaign: pipefyRow.campaign,
        score: campaignSimilarity(metaRow.campaign, pipefyRow.campaign),
        spend: metaRow.spend,
        leads: pipefyRow.pipefyLeads,
      })))
      .filter((row) => row.score >= 0.35)
      .sort((a, b) => b.score - a.score || b.spend - a.spend || b.leads - a.leads)
      .slice(0, 8)

    const alerts: MarketingAlert[] = [
      {
        title: 'Investimento sem lead',
        description: `${fmtCur(spendWithoutLead)} em campanhas Meta sem lead Pipefy cruzado.`,
        tone: spendWithoutLead > 0 ? 'warning' : 'success',
      },
      {
        title: 'Match de investimento',
        description: `${investmentMatchCoverage.toFixed(0)}% do investimento Meta está ligado a campanhas com lead Pipefy.`,
        tone: investmentMatchCoverage >= 70 ? 'success' : investmentMatchCoverage >= 40 ? 'warning' : 'danger',
      },
      {
        title: 'CPA Extensão',
        description: crossedExtSales > 0 ? `${fmtCur(crossedExtSpend / crossedExtSales)} por venda Extensão cruzada.` : 'Sem venda Extensão cruzada para calcular CPA.',
        tone: crossedExtSales > 0 ? 'success' : 'warning',
      },
      {
        title: 'ROAS Extensão',
        description: crossedExtSpend > 0 ? `${(crossedRevenue / crossedExtSpend).toFixed(2)}x em receita Extensão cruzada.` : 'Sem investimento Extensão cruzado para calcular ROAS.',
        tone: crossedExtSpend > 0 && crossedRevenue / crossedExtSpend >= 1 ? 'success' : 'warning',
      },
    ]

    return {
      spend,
      impressions,
      clicks,
      metaLeads,
      leadsWithCampaign,
      extLeadsWithCampaign,
      vestLeadsWithCampaign,
      matchedPipefyLeads,
      crossedSpend,
      crossedExtSales,
      crossedVestSales,
      crossedExtLeads,
      crossedVestLeads,
      crossedRevenue,
      crossedExtSpend,
      crossedVestSpend,
      spendWithoutLead,
      investmentMatchCoverage,
      campaignCoverage: filteredLeads.length > 0 ? (leadsWithCampaign / filteredLeads.length) * 100 : 0,
      matchCoverage: leadsWithCampaign > 0 ? (matchedPipefyLeads / leadsWithCampaign) * 100 : 0,
      cplMeta: metaLeads > 0 ? spend / metaLeads : 0,
      cplExtensao: crossedExtLeads > 0 ? crossedExtSpend / crossedExtLeads : 0,
      cplVestibular: crossedVestLeads > 0 ? crossedVestSpend / crossedVestLeads : 0,
      cpaExtensao: crossedExtSales > 0 ? crossedExtSpend / crossedExtSales : 0,
      cpaVestibular: crossedVestSales > 0 ? crossedVestSpend / crossedVestSales : 0,
      roasExtensao: crossedExtSpend > 0 ? crossedRevenue / crossedExtSpend : 0,
      campaignsWithSpend: campaigns.filter((row) => row.spend > 0).length,
      statusDistribution,
      sectorSummary,
      alerts,
      weeklyTrend,
      originAssistRows,
      matchSuggestions,
      rankingBestExtCpa,
      rankingWorstExtCpa,
      rankingBestVestCpa,
      rankingWorstVestCpa,
      rankingRevenue,
      rankingWaste,
      rows: campaigns
        .filter((row) => row.spend > 0 || row.metaLeads > 0)
        .sort((a, b) => b.spend - a.spend || b.pipefyLeads - a.pipefyLeads || b.sales - a.sales)
        .slice(0, 12),
      attributionGaps: campaigns
        .filter((row) => row.status !== 'Cruzado')
        .sort((a, b) => b.spend - a.spend || b.pipefyLeads - a.pipefyLeads)
        .slice(0, 6),
    }
  }, [marketingRows, filteredLeads])

  const pipelineRisk = useMemo(() => {
    const now = Date.now()
    return filteredExtLeads
      .filter((lead: any) => {
        if (isSale(lead)) return false
        const phase = canonicalKpiPhase(lead.etapa_atual || lead.fase)
        if (phase.includes('PERDIDO')) return false
        const isHot = phase.includes('NEGOCI') || phase.includes('BOLETO') || phase.includes('CONTRATO') || phase.includes('FINANCEIRO')
        if (!isHot) return false
        const updatedAt = leadDate(lead)
        if (!updatedAt) return false
        return (now - updatedAt.getTime()) / 86400000 > 7
      })
      .map((lead: any) => ({
        name: String(lead.nome_lead || lead.nome || 'Lead').trim() || 'Lead',
        phase: String(lead.etapa_atual || lead.fase || '—'),
        owner: ownerOfExt(lead),
        daysStale: Math.floor((now - (leadDate(lead)?.getTime() ?? now)) / 86400000),
      }))
      .sort((a: any, b: any) => b.daysStale - a.daysStale)
      .slice(0, 15)
  }, [filteredExtLeads])

  const segmentRevenue = useMemo(() => {
    const grouped = filteredExtLeads.reduce<Record<string, { leads: number; sales: number; revenue: number }>>((acc, lead: any) => {
      const segment = segmentOfExt(lead)
      if (!acc[segment]) acc[segment] = { leads: 0, sales: 0, revenue: 0 }
      acc[segment].leads += 1
      if (isSale(lead)) {
        acc[segment].sales += 1
        acc[segment].revenue += getOfficialRevenueValue(lead)
      }
      return acc
    }, {})

    return Object.entries(grouped)
      .map(([segment, data]) => ({ segment, ...data, conversion: data.leads > 0 ? (data.sales / data.leads) * 100 : 0 }))
      .filter((row) => row.segment !== 'Não informado')
      .sort((a, b) => b.revenue - a.revenue || b.leads - a.leads)
      .slice(0, 8)
  }, [filteredExtLeads])

  const productivityExt = useMemo(() => {
    const grouped: Record<string, ProductivityRow> = {}

    filteredExtLeads.forEach((lead: any) => {
      const sdrOwners = extSdrOwners(lead)
      const closerOwners = extCloserOwners(lead)
      const leadOwners = sdrOwners.length > 0 ? sdrOwners : (closerOwners.length > 0 ? closerOwners : ownersOrFallback([lead.responsavel_sdr, lead.responsavel_closer, lead.vendedor, lead.responsavel]))
      const saleOwners = closerOwners.length > 0 ? closerOwners : leadOwners
      const scheduled = isExtScheduled(lead)
      const meeting = isExtMeetingDone(lead)
      const sold = isSale(lead)
      const revenue = sold ? getOfficialRevenueValue(lead) : 0

      addWeightedMetric(grouped, leadOwners, (row, weight) => {
        row.leads += weight
        if (scheduled) row.scheduled += weight
      })

      addWeightedMetric(grouped, saleOwners, (row, weight) => {
        if (meeting) row.meetings += weight
        if (sold) {
          row.sales += weight
          row.revenue = (row.revenue || 0) + revenue * weight
        }
      })
    })

    return mergeCallsIntoProductivity(
      Object.values(grouped)
        .map((row) => ({ ...row, conversion: row.leads > 0 ? (row.sales / row.leads) * 100 : 0 }))
        .sort((a, b) => (b.revenue || 0) - (a.revenue || 0) || b.sales - a.sales || b.meetings - a.meetings || b.leads - a.leads)
        .slice(0, 8),
      callsByName
    )
  }, [callsByName, filteredExtLeads])

  const productivityVest = useMemo(() => {
    const grouped: Record<string, ProductivityRow> = {}

    filteredVestLeads.forEach((lead: any) => {
      const owners = ownersOrFallback([lead.consultor, lead.responsavel, lead.vendedor])
      const scheduled = isVestScheduledLead(lead)
      const meeting = isVestMeetingDone(lead)
      const sold = isSale(lead)

      addWeightedMetric(grouped, owners, (row, weight) => {
        row.leads += weight
        if (scheduled) row.scheduled += weight
        if (meeting) row.meetings += weight
        if (sold) row.sales += weight
      })
    })

    return mergeCallsIntoProductivity(
      Object.values(grouped)
        .map((row) => ({ ...row, conversion: row.leads > 0 ? (row.sales / row.leads) * 100 : 0 }))
        .sort((a, b) => b.sales - a.sales || b.meetings - a.meetings || b.conversion - a.conversion || b.leads - a.leads)
        .slice(0, 8),
      callsByName
    )
  }, [callsByName, filteredVestLeads])

  const segmentRevenueBars = useMemo(() => segmentRevenue.map((row) => ({
    label: row.segment,
    value: row.revenue,
    sub: `${fmtNum(row.sales)} venda(s) · ${fmtNum(row.leads)} lead(s) · ${row.conversion.toFixed(1)}% conv.`,
  })), [segmentRevenue])

  const extProductivityBars = useMemo(() => productivityExt.map((row) => ({
    label: row.owner,
    value: row.revenue || 0,
    sub: `${fmtCount(row.sales)} venda(s) · ${fmtCount(row.scheduled)} agend. · ${fmtCount(row.calls)} chamadas`,
  })), [productivityExt])

  const vestProductivityBars = useMemo(() => productivityVest.map((row) => ({
    label: row.owner,
    value: row.sales,
    sub: `${fmtCount(row.sales)} matr. · ${fmtCount(row.scheduled)} agend. · ${fmtCount(row.calls)} chamadas`,
  })), [productivityVest])

  const handleRefresh = async () => {
    setIsRefreshing(true)
    try {
      await refreshData(metaRefreshOptions)
    } finally {
      setIsRefreshing(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center" style={{ background: 'var(--bg-0)' }}>
        <div className="animate-spin rounded-full h-10 w-10" style={{ border: '2px solid var(--line-2)', borderBottomColor: 'var(--brand)' }} />
      </div>
    )
  }

  const directorFilterGroups = [
    { key: 'setor', label: 'Setor', options: setorOptions, selectedIds: selectedSetores, onChange: setSelectedSetores, onSelectAll: () => setSelectedSetores(allOptionIds(setorOptions)), isOpen: openFilter === 'setor', onToggle: () => setOpenFilter(openFilter === 'setor' ? null : 'setor') },
    { key: 'curso', label: 'Curso', options: cursoOptions, selectedIds: selectedCursos, onChange: setSelectedCursos, onSelectAll: () => setSelectedCursos(allOptionIds(cursoOptions)), isOpen: openFilter === 'curso', onToggle: () => setOpenFilter(openFilter === 'curso' ? null : 'curso') },
    { key: 'origem', label: 'Origem', options: origemOptions, selectedIds: selectedOrigens, onChange: setSelectedOrigens, onSelectAll: () => setSelectedOrigens(allOptionIds(origemOptions)), isOpen: openFilter === 'origem', onToggle: () => setOpenFilter(openFilter === 'origem' ? null : 'origem') },
    { key: 'campanha', label: 'Campanha', options: campanhaOptions, selectedIds: selectedCampanhas, onChange: setSelectedCampanhas, onSelectAll: () => setSelectedCampanhas(allOptionIds(campanhaOptions)), isOpen: openFilter === 'campanha', onToggle: () => setOpenFilter(openFilter === 'campanha' ? null : 'campanha') },
    { key: 'conjunto', label: 'Conjunto', options: conjuntoOptions, selectedIds: selectedConjuntos, onChange: setSelectedConjuntos, onSelectAll: () => setSelectedConjuntos(allOptionIds(conjuntoOptions)), isOpen: openFilter === 'conjunto', onToggle: () => setOpenFilter(openFilter === 'conjunto' ? null : 'conjunto') },
  ]

  return (
    <div className="flex-1 overflow-auto px-6 pb-10" style={{ background: 'var(--bg-0)' }}>
      <DashboardHeader
        title="Diretoria Comercial"
        subtitle="Visão consolidada — Extensão · Vestibular"
        breadcrumb="GESTÃO / DIRETORIA"
        onRefresh={handleRefresh}
        isRefreshing={isRefreshing}
        actions={(
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, maxWidth: 980 }}>
            <DashboardFilterBar
              fromDate={fromDate}
              toDate={toDate}
              onDateChange={(from, to) => { setFromDate(from); setToDate(to) }}
              onSemester={() => { setFromDate(toIsoDate(currentSemesterStart())); setToDate('') }}
              onAllDates={() => { setFromDate(''); setToDate('') }}
              groups={directorFilterGroups}
            />
            <span className="text-[11px]" style={{ color: 'var(--ink-3)' }}>{fmtNum(filteredLeads.length)} leads · {rangeLabel}</span>
            {excludedUndatedLeads > 0 ? (
              <span className="text-[11px]" style={{ color: 'var(--warn)' }}>
                {fmtNum(excludedUndatedLeads)} lead(s) sem data fora do período
              </span>
            ) : null}
          </div>
        )}
      />

      <div className="mt-8 space-y-8">
        <DirectorTabBar activeTab={activeTab} onChange={setActiveTab} />

        {activeTab === 'resumo' && (
          <div className="space-y-6">
            <SectionHeader
              eyebrow="Cockpit"
              title="Resumo executivo"
              description="Leitura executiva separada por área. Extensão, Vestibular e Marketing não são somados quando a métrica muda de significado."
              tag={rangeLabel}
            />
            <ExecutiveReliabilityStrip />
            <CommercialDecisionPanel stats={stats} executiveStats={executiveStats} marketingStats={marketingStats} />
            <ExecutiveMetricBand metrics={executiveMetrics} />
            <DirectorComparisonChart
              data={sectorComparisonRows}
              title="Resultado por setor"
              description="Compara volume de leads e conversões sem misturar faturamento de Extensão com matrícula de Vestibular."
            />
            <RankedInsightTable
              title="Riscos operacionais"
              description="Pontos que mais atrapalham gestão executiva e accountability."
              rows={operationalRiskRows}
            />

            <section className="panel p-6">
              <SectionHeader title="Alertas automáticos" description="Pontos que exigem atenção antes de interpretar os números." />
              <div className="mt-4">
                <AlertsPanel alerts={alerts} compact />
              </div>
            </section>
          </div>
        )}

        {activeTab === 'funil' && (
          <div className="space-y-6">
            <SectionHeader
              eyebrow="Funil e gargalos"
              title="Onde o comercial está travando"
              description="Leitura de estoque atual: quantos leads estão em cada etapa neste momento, sem contar histórico de passagem."
              tag={rangeLabel}
            />
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <FunnelStageRail
                title="Funil Extensão"
                description="Foco em receita: identificar volume parado entre agendamento, realização, negociação, boleto/link e ganho."
                stages={funnelStats.extStages}
              />
              <FunnelStageRail
                title="Funil Vestibular"
                description="Foco em matrícula/meta: acompanhar avanço de lead até contato/prova, negociação e matrícula."
                stages={funnelStats.vestStages}
              />
            </div>
            <FunnelLossPanel extDrops={funnelConcentrations.ext} vestDrops={funnelConcentrations.vest} />
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <KPICard title="Pipeline aberto Extensão" value={executiveStats.extOpenValue > 0 ? fmtCur(executiveStats.extOpenValue) : '—'} subtitle={`${fmtNum(executiveStats.extOpen)} leads em fases abertas`} isAccent />
              <KPICard title="Boleto/link Extensão" value={fmtNum(funnelStats.extStages.find((stage) => stage.label === 'Boleto/link')?.value || 0)} subtitle="possível gargalo de fechamento" />
              <KPICard title="Gap Vestibular" value={fmtNum(executiveStats.vestGap)} subtitle={`${executiveStats.vestProgress.toFixed(0)}% da meta`} isAccent />
              <KPICard title="Leads sem responsável" value={fmtNum(stats.orphanLeads)} subtitle="bloqueia accountability" />
            </div>
            {pipelineRisk.length > 0 && (
              <section className="panel p-6">
                <SectionHeader
                  title="Pipeline em risco · Extensão"
                  description="Leads em Negociação, Boleto/Link, Contrato ou Financeiro sem movimentação há mais de 7 dias."
                  tag={`${pipelineRisk.length} parados`}
                />
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="text-[10px] uppercase tracking-widest" style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)' }}>
                        <th className="pb-3">Lead</th>
                        <th className="pb-3">Etapa</th>
                        <th className="pb-3">Responsável</th>
                        <th className="pb-3 text-right">Parado há</th>
                      </tr>
                    </thead>
                    <tbody className="text-sm">
                      {pipelineRisk.map((row: any, i: number) => (
                        <tr key={`${row.name}-${i}`} style={{ borderBottom: i === pipelineRisk.length - 1 ? 'none' : '1px solid var(--line)' }}>
                          <td className="py-3 font-semibold" style={{ color: 'var(--ink-0)' }}>{row.name}</td>
                          <td className="py-3" style={{ color: 'var(--ink-1)' }}>{row.phase}</td>
                          <td className="py-3" style={{ color: 'var(--ink-2)' }}>{row.owner}</td>
                          <td className="py-3 text-right font-bold tabular-nums" style={{ color: row.daysStale > 14 ? 'var(--neg)' : 'var(--warn)' }}>
                            {row.daysStale}d
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <section className="panel p-6">
              <SectionHeader title="Alertas automáticos" description="Pontos que exigem ação operacional antes de cobrar resultado final." />
              <div className="mt-4">
                <AlertsPanel alerts={alerts} compact />
              </div>
            </section>
          </div>
        )}

        {activeTab === 'marketing' && (
          <div className="space-y-6">
            <SectionHeader
              eyebrow="Marketing comercial"
              title="Campanhas, investimento e KPIs por setor"
              description="Dados Meta e Pipefy vêm do Supabase. Investimento e eficiência de topo são confiáveis; CPL, CPA e ROAS final seguem como leitura parcial até attribution fechar."
              tag={`${fmtNum(marketingStats.campaignsWithSpend)} campanhas · parcial`}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <KPICard title="Investimento Meta" value={marketingStats.spend > 0 ? fmtCur(marketingStats.spend) : '—'} subtitle="dados de mídia do Meta no período" isAccent />
              <KPICard title="Invest. cruzado" value={marketingStats.crossedSpend > 0 ? fmtCur(marketingStats.crossedSpend) : '—'} subtitle="campanhas Meta com lead Pipefy" />
              <KPICard title="Match de investimento" value={`${marketingStats.investmentMatchCoverage.toFixed(0)}%`} subtitle={`${fmtCur(marketingStats.spendWithoutLead)} sem lead cruzado`} isAccent />
              <KPICard title="Qualidade Pipefy" value={`${marketingStats.campaignCoverage.toFixed(0)}%`} subtitle={`${fmtNum(marketingStats.leadsWithCampaign)} de ${fmtNum(filteredLeads.length)} leads com campanha`} />
            </div>

            <MarketingQualityPanel
              campaignCoverage={marketingStats.campaignCoverage}
              matchCoverage={marketingStats.matchCoverage}
              investmentMatchCoverage={marketingStats.investmentMatchCoverage}
              filteredLeads={filteredLeads.length}
              leadsWithCampaign={marketingStats.leadsWithCampaign}
              spendWithoutLead={marketingStats.spendWithoutLead}
              metaWindowLabel={marketingDataWindowLabel}
            />
            <MarketingAlertPanel alerts={marketingStats.alerts} />

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <MarketingStatusDonut rows={marketingStats.statusDistribution} />
              <MarketingSectorBarChart rows={marketingStats.sectorSummary} />
            </div>

            <MarketingSectorComparison rows={marketingStats.sectorSummary} />

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <MarketingRankingTable title="Melhores CPAs Extensão" rows={marketingStats.rankingBestExtCpa} metric="cpa" sector="extensao" />
              <MarketingRankingTable title="Melhores CPAs Vestibular" rows={marketingStats.rankingBestVestCpa} metric="cpa" sector="vestibular" />
              <MarketingRankingTable title="Maior receita Extensão" rows={marketingStats.rankingRevenue} metric="revenue" />
              <MarketingRankingTable title="Maior desperdício aparente" rows={marketingStats.rankingWaste} metric="waste" />
            </div>

            <MarketingWeeklyTrend rows={marketingStats.weeklyTrend} />
            <MarketingFormulaPanel />
            <MarketingOriginAssistPanel rows={marketingStats.originAssistRows} />
            <MarketingCampaignTable title="Desempenho por campanha · Marketing x Comercial" rows={marketingStats.rows} />
            <AttributionGapPanel rows={marketingStats.attributionGaps} />
            <CampaignMatchSuggestions rows={marketingStats.matchSuggestions} />
          </div>
        )}

        {activeTab === 'atendimento' && (
          <div className="space-y-6">
            <SectionHeader
              eyebrow="Operação comercial"
              title="SLA de atendimento e ligações"
              description="GoTo entra aqui como indicador de capacidade, cadência e distribuição de atendimento entre Extensão e Vestibular."
              tag="GoTo"
            />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <ReliabilityCard title="Chamadas e duração" status="partial" description="Boa para volume operacional e ranking; respeita o período filtrado no dashboard." />
              <ReliabilityCard title="Ranking por operador" status="partial" description="Usar para carga e cadência, não para remuneração enquanto mapeamento individual não estiver auditado." />
              <ReliabilityCard title="Roteamento inbound" status="blocked" description="Não concluir distribuição por número/URA até validar roteamento GoTo." />
            </div>
            <AttendanceExecutivePanel summary={goToSummary} />
            <div style={{ minWidth: 0, maxWidth: '100%', overflow: 'hidden' }}>
              <GoToProvider>
                <GoToActivity
                  sectorLabel="Extensão + Vestibular"
                  allowedGroups={['all', 'extensao', 'vestibular']}
                  defaultGroup="all"
                  dateStart={fromDate}
                  dateEnd={toDate || undefined}
                  requiresConnection={false}
                  onSummary={setGoToSummary}
                />
              </GoToProvider>
            </div>
          </div>
        )}

        {activeTab === 'extensao' && (
          <div className="space-y-6">
            <SectionHeader
              eyebrow="Extensão"
              title="Receita, segmento e produtividade"
              description="Leitura comercial da Extensão. Receita oficial usa sempre valor negociado e não mistura Vestibular."
              tag={`${fmtNum(stats.extLeads)} leads`}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <KPICard title="Leads Extensão" value={fmtNum(stats.extLeads)} />
              <KPICard title="Vendas Extensão" value={fmtNum(stats.extSales)} isAccent />
              <KPICard title="Conversão Extensão" value={`${stats.extConversion.toFixed(1)}%`} />
              <KPICard title="Faturamento Extensão" value={fmtCur(stats.revenue)} subtitle="soma do valor negociado" isAccent />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <RankedBarList
                title="Receita por segmento"
                description="Ranking visual de faturamento com valor negociado das vendas de Extensão."
                rows={segmentRevenueBars}
                valueFormatter={fmtCur}
              />
              <RankedBarList
                title="Produtividade por pessoa"
                description="Ordenado por receita, depois vendas e volume de leads."
                rows={extProductivityBars}
                valueFormatter={fmtCur}
              />
            </div>

            <section className="panel p-6">
              <SectionHeader title="Tabela de receita por segmento" description="Usa apenas o campo segmento da Extensão e soma só valor negociado das vendas." tag="Extensão" />
              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-widest" style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)' }}>
                      <th className="pb-3">Segmento</th>
                      <th className="pb-3 text-center">Leads</th>
                      <th className="pb-3 text-center">Vendas</th>
                      <th className="pb-3 text-right">Conversão</th>
                      <th className="pb-3 text-right">Faturamento</th>
                    </tr>
                  </thead>
                  <tbody className="text-sm">
                    {segmentRevenue.length > 0 ? segmentRevenue.map((row) => (
                      <tr key={row.segment} style={{ borderBottom: '1px solid var(--line)' }}>
                        <td className="py-3 font-medium" style={{ color: 'var(--ink-0)' }}>{row.segment}</td>
                        <td className="py-3 text-center" style={{ color: 'var(--ink-1)' }}>{row.leads}</td>
                        <td className="py-3 text-center" style={{ color: 'var(--ink-1)' }}>{row.sales}</td>
                        <td className="py-3 text-right font-bold" style={{ color: 'var(--brand)' }}>{row.conversion.toFixed(1)}%</td>
                        <td className="py-3 text-right font-semibold" style={{ color: row.revenue > 0 ? 'var(--pos)' : 'var(--ink-3)' }}>{row.revenue > 0 ? fmtCur(row.revenue) : '—'}</td>
                      </tr>
                    )) : (
                      <tr>
                        <td colSpan={5} className="py-4 text-center text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem segmentos preenchidos no período.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <ProductivityTable title="Produtividade por pessoa · Extensão" rows={productivityExt} revenue />

            {discountStats.length > 0 && (
              <section className="panel p-6">
                <SectionHeader title="Desconto por vendedor em iswon" description="Somente vendas ganhas de Extensão com desconto percentual registrado." tag="Extensão" />
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="text-[10px] uppercase tracking-widest" style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)' }}>
                        <th className="pb-3">Vendedor</th>
                        <th className="pb-3 text-center">Vendas c/ desconto</th>
                        <th className="pb-3 text-right">Desconto médio</th>
                        <th className="pb-3 text-right">Valor negociado c/ desconto</th>
                        <th className="pb-3 text-right">Desconto concedido (R$)</th>
                      </tr>
                    </thead>
                    <tbody className="text-sm">
                      {discountStats.map((row) => (
                        <tr key={row.name} style={{ borderBottom: '1px solid var(--line)' }}>
                          <td className="py-3 font-medium" style={{ color: 'var(--ink-1)' }}>{row.name}</td>
                          <td className="py-3 text-center" style={{ color: 'var(--ink-2)' }}>{fmtCount(row.count)}</td>
                          <td className="py-3 text-right font-bold" style={{ color: row.avgDiscount > 15 ? 'var(--neg)' : row.avgDiscount > 8 ? 'var(--warn)' : 'var(--pos)' }}>{row.avgDiscount.toFixed(1)}%</td>
                          <td className="py-3 text-right" style={{ color: 'var(--ink-1)' }}>{fmtCur(row.revenue)}</td>
                          <td className="py-3 text-right font-semibold" style={{ color: 'var(--neg)' }}>{fmtCur(row.impactValue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}

        {activeTab === 'vestibular' && (
          <div className="space-y-6">
            <SectionHeader
              eyebrow="Vestibular"
              title="Matrículas, meta e consultores"
              description="Leitura isolada do Vestibular para não confundir matrícula com faturamento de Extensão."
              tag={`${fmtNum(stats.vestLeads)} leads`}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <KPICard title="Leads Vestibular" value={fmtNum(stats.vestLeads)} />
              <KPICard title="Matrículas" value={fmtNum(stats.vestSales)} isAccent />
              <KPICard title="Conversão Vestibular" value={`${stats.vestConversion.toFixed(1)}%`} />
              <KPICard title="Gap da meta" value={fmtNum(executiveStats.vestGap)} subtitle={`${executiveStats.vestProgress.toFixed(0)}% da meta`} isAccent />
            </div>
            <section className="panel p-6">
              <SectionHeader title="Progresso contra meta" description="Leitura de matrícula, sem misturar com faturamento de Extensão." tag={`${executiveStats.vestProgress.toFixed(0)}%`} />
              <div className="mt-5 h-4 rounded-full overflow-hidden" style={{ background: 'var(--bg-3)', border: '1px solid var(--line)' }}>
                <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(3, executiveStats.vestProgress))}%`, background: executiveStats.vestProgress >= 100 ? 'var(--pos)' : 'var(--brand)' }} />
              </div>
              <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
                <ReliabilityCard title="Matrículas realizadas" status="partial" description={`${fmtNum(stats.vestSales)} de ${fmtNum(executiveStats.vestTarget)} matrículas registradas no filtro.`} />
                <ReliabilityCard title="Gap atual" status={executiveStats.vestGap > 0 ? 'partial' : 'trusted'} description={`${fmtNum(executiveStats.vestGap)} matrícula(s) faltantes para a meta configurada.`} />
                <ReliabilityCard title="Conversão" status="partial" description={`${stats.vestConversion.toFixed(1)}% dos leads filtrados viraram matrícula.`} />
              </div>
            </section>
            <RankedBarList
              title="Produtividade por consultor"
              description="Ranking de matrículas; usa leads e conversão como contexto."
              rows={vestProductivityBars}
            />
            <ProductivityTable title="Produtividade por pessoa · Vestibular" rows={productivityVest} />
          </div>
        )}

        {activeTab === 'dados' && (
          <div className="space-y-6">
            <SectionHeader
              eyebrow="Diagnóstico"
              title="Qualidade e rastreabilidade dos dados"
              description="Campos vazios que afetam leitura de mídia, operação e atribuição."
              tag={`${fmtNum(filteredLeads.length)} leads`}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <KPICard title="Sem responsável" value={fmtNum(stats.orphanLeads)} subtitle="impacta gestão da equipe" />
              <KPICard title="Sem campanha" value={fmtNum(stats.semCampanha)} subtitle="impacta leitura de mídia" />
              <KPICard title="Sem conjunto" value={fmtNum(stats.semConjunto)} subtitle="impacta análise por conjunto de anúncios" />
              <KPICard title="Match campanha" value={`${marketingStats.matchCoverage.toFixed(0)}%`} subtitle={`Base: ${fmtNum(marketingStats.leadsWithCampaign)} leads com campanha preenchida`} isAccent />
            </div>
            <DataQualityGrid metrics={dataQualityMetrics} />
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <RankedInsightTable
                title="Riscos por qualidade"
                description="Campos faltantes que mais comprometem leitura executiva."
                rows={operationalRiskRows}
              />
              <section className="panel p-6">
                <SectionHeader title="Alertas automáticos" description="Problemas operacionais detectados pelos dados atuais." />
                <div className="mt-4">
                  <AlertsPanel alerts={alerts} compact />
                </div>
              </section>
            </div>
            <AttributionGapPanel rows={marketingStats.attributionGaps} />
          </div>
        )}
      </div>
    </div>
  )
}
