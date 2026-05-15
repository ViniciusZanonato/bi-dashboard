'use client'

import React from 'react'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface LossReasonItem {
  reason: string
  count: number
}

export interface LossReasonsPanelProps {
  items: LossReasonItem[]
  title?: string
  emptyMessage?: string
  maxItems?: number
}

// ─── Normalization ────────────────────────────────────────────────────────────

const NORMALIZE: Record<string, string> = {
  'interesse': 'Falta de Interesse',
  'nao quer': 'Falta de Interesse',
  'orcamento': 'Financeiro/Preço',
  'financeiro': 'Financeiro/Preço',
  'preco': 'Financeiro/Preço',
  'caro': 'Financeiro/Preço',
  'dinheiro': 'Financeiro/Preço',
  'tempo': 'Falta de Tempo',
  'agenda': 'Falta de Tempo',
  'prioridade': 'Falta de Tempo',
  'retorno': 'Sem Retorno',
  'nao atende': 'Sem Retorno',
  'nao responde': 'Sem Retorno',
  'sumiu': 'Sem Retorno',
  'outro curso': 'Outro Curso/Estudo',
  'doutorado': 'Outro Curso/Estudo',
  'faculdade': 'Outro Curso/Estudo',
  'proxima turma': 'Próxima Turma',
  'semestre': 'Próxima Turma',
}

export function buildLossReasonsFromLeads(leads: any[]): LossReasonItem[] {
  const lostLeads = leads.filter((l: any) => {
    const phase = String(l.fase || l.etapa_atual || '').toUpperCase()
    return phase.includes('PERD') || phase === 'PERDIDO'
  })

  const counts: Record<string, number> = {}
  for (const lead of lostLeads) {
    const raw = String((lead as any).motivo_perda || '').trim()
    if (!raw || raw === '-' || raw === '0') {
      counts['Não informado'] = (counts['Não informado'] || 0) + 1
      continue
    }
    const lower = raw
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
    const normalized =
      Object.entries(NORMALIZE).find(([k]) => lower.includes(k))?.[1] ?? 'Outros'
    counts[normalized] = (counts[normalized] || 0) + 1
  }

  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([reason, count]) => ({ reason, count }))
}

// ─── Component ────────────────────────────────────────────────────────────────

export const LossReasonsPanel: React.FC<LossReasonsPanelProps> = ({
  items,
  title = 'Motivos de Perda',
  emptyMessage = 'Nenhum motivo registrado no período.',
  maxItems = 7,
}) => {
  const visible = items.slice(0, maxItems)
  const maxCount = visible[0]?.count || 1

  const barColor = (index: number): string => {
    if (index === 0) return 'var(--neg)'
    if (index <= 2) return 'var(--warn)'
    return 'var(--ink-3)'
  }

  return (
    <div>
      <h2
        className="text-sm font-semibold mb-4"
        style={{ color: 'var(--ink-0)' }}
      >
        {title}
      </h2>

      {visible.length === 0 ? (
        <p className="text-xs italic" style={{ color: 'var(--ink-3)' }}>
          {emptyMessage}
        </p>
      ) : (
        <div className="space-y-3">
          {visible.map((item, i) => {
            const pct = (item.count / maxCount) * 100
            return (
              <div key={item.reason} className="flex items-center gap-3">
                <span
                  className="text-[11px] font-bold tabular-nums w-5 shrink-0 text-right"
                  style={{ color: 'var(--brand)' }}
                >
                  {i + 1}
                </span>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1 gap-2">
                    <span
                      className="text-[12px] truncate"
                      style={{ color: 'var(--ink-1)' }}
                    >
                      {item.reason}
                    </span>
                    <span
                      className="text-[12px] font-semibold tabular-nums shrink-0"
                      style={{ color: 'var(--ink-0)' }}
                    >
                      {item.count}
                    </span>
                  </div>
                  <div
                    className="w-full h-1.5 rounded-full overflow-hidden"
                    style={{ background: 'var(--bg-3)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(2, pct)}%`,
                        background: barColor(i),
                      }}
                    />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
