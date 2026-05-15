'use client';

import React, { useMemo, useState } from 'react';
import { CalendarDays, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import {
  DashboardDateMode,
  getEffectiveDashboardDateRange,
  useDashboardFilterPreferences,
} from '@/contexts/DashboardFiltersContext';
import { DashboardHeader } from '@/components/dashboard-bi/DashboardHeader';
import { FilterSelect, FilterSelectOption } from '@/components/dashboard';
import {
  allOptionIds,
  buildFilterOptions,
  leadAdset,
  leadCampaign,
  leadCourse,
  leadOrigin,
} from '@/lib/dashboard/filters';

const LAST_DAY_PRESETS = [120, 90, 60, 30, 7];

const FILTER_GROUPS: Array<{ key: string; label: string; description: string }> = [
  { key: 'setor', label: 'Setor', description: 'Extensão, Vestibular ou visão consolidada.' },
  { key: 'curso', label: 'Curso', description: 'Cursos e frentes comerciais encontrados no Pipefy.' },
  { key: 'origem', label: 'Origem', description: 'Origem do lead ou canal informado.' },
  { key: 'campanha', label: 'Campanha', description: 'Campanha de origem no Pipefy/Meta.' },
  { key: 'conjunto', label: 'Conjunto', description: 'Conjunto de anúncios/adset.' },
  { key: 'plataforma', label: 'Plataforma', description: 'Plataforma de veiculação no Meta Ads.' },
  { key: 'objetivo', label: 'Objetivo', description: 'Objetivo de campanha no Meta Ads.' },
  { key: 'conta', label: 'Conta', description: 'Conta de anúncio do Meta.' },
];

const normalize = (value: unknown) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();

function textFromRow(row: Record<string, unknown>, keys: string[], fallback = 'Não informado') {
  const wanted = keys.map(normalize);
  for (const [key, value] of Object.entries(row)) {
    if (wanted.some((item) => normalize(key).includes(item))) {
      const text = String(value || '').trim();
      if (text) return text;
    }
  }
  return fallback;
}

function makeDatePreference(mode: DashboardDateMode, fromDate = '', toDate = '', days: number | null = null) {
  return { mode, fromDate, toDate, days };
}

function selectedFor(key: string, options: FilterSelectOption[], saved?: string[]) {
  if (!saved || saved.length === 0) return allOptionIds(options);
  const optionIds = new Set(options.map((option) => String(option.id)));
  const matched = saved.filter((value) => optionIds.has(value));
  return matched.length > 0 ? new Set(matched) : allOptionIds(options);
}

function DatePresetButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        padding: '8px 12px',
        borderRadius: 10,
        border: `1px solid ${active ? 'var(--brand)' : 'var(--line)'}`,
        background: active ? 'var(--brand)' : 'var(--bg-2)',
        color: active ? 'var(--brand-ink)' : 'var(--ink-1)',
        cursor: 'pointer',
        fontSize: 11,
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '0.06em',
      }}
    >
      {label}
    </button>
  );
}

export function PersonalFiltersPanel({ embedded = false }: { embedded?: boolean }) {
  const { leads, leadsVestibular, metaAds, isLoading } = useData();
  const { preferences, activeFilterCount, setDatePreference, setFilterValues, clearFilter, resetPreferences } = useDashboardFilterPreferences();
  const [openFilter, setOpenFilter] = useState<string | null>(null);

  const combinedLeads = useMemo(() => [
    ...(leads || []).map((lead) => ({ ...lead, __setor: 'Extensão' })),
    ...(leadsVestibular || []).map((lead) => ({ ...lead, __setor: 'Vestibular' })),
  ], [leads, leadsVestibular]);

  const optionsByKey = useMemo<Record<string, FilterSelectOption[]>>(() => ({
    setor: buildFilterOptions(combinedLeads, (lead) => String((lead as any).__setor || 'Não informado')),
    curso: buildFilterOptions(combinedLeads, leadCourse),
    origem: buildFilterOptions(combinedLeads, leadOrigin),
    campanha: buildFilterOptions(combinedLeads, leadCampaign),
    conjunto: buildFilterOptions(combinedLeads, leadAdset),
    plataforma: buildFilterOptions(metaAds || [], (row) => textFromRow(row as Record<string, unknown>, ['publisher_platform', 'plataforma'])),
    objetivo: buildFilterOptions(metaAds || [], (row) => textFromRow(row as Record<string, unknown>, ['objective', 'objetivo'])),
    conta: buildFilterOptions(metaAds || [], (row) => textFromRow(row as Record<string, unknown>, ['account_name', 'conta_nome', 'account_id', 'conta_id'])),
  }), [combinedLeads, metaAds]);

  const effectiveDate = getEffectiveDashboardDateRange(preferences.date);
  const fixedFrom = preferences.date.mode === 'fixed' ? preferences.date.fromDate : effectiveDate?.fromDate || '';
  const fixedTo = preferences.date.mode === 'fixed' ? preferences.date.toDate : effectiveDate?.toDate || '';

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center" style={{ background: 'var(--bg-0)', minHeight: 260 }}>
        <div className="animate-spin rounded-full h-10 w-10" style={{ border: '2px solid var(--line-2)', borderBottomColor: 'var(--brand)' }} />
      </div>
    );
  }

  const content = (
    <div className={embedded ? 'space-y-5' : 'mt-5 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-5'}>
      <div className="space-y-5">
        <section className="panel p-6">
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <CalendarDays style={{ width: 18, height: 18, color: 'var(--brand)' }} />
                <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-0)' }}>Janela de tempo</h2>
              </div>
              <p style={{ marginTop: 6, fontSize: 12, color: 'var(--ink-2)' }}>
                Quando ativo, esse período substitui o período inicial das abas que usam filtros do dashboard.
              </p>
            </div>
            <span style={{ padding: '6px 8px', borderRadius: 8, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', background: 'var(--bg-2)', color: 'var(--ink-3)', border: '1px solid var(--line)' }}>
              {preferences.date.mode === 'default' ? 'Padrão da aba' : 'Filtro pessoal ativo'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
            <DatePresetButton label="Padrão da aba" active={preferences.date.mode === 'default'} onClick={() => setDatePreference(makeDatePreference('default'))} />
            <DatePresetButton label="Tudo" active={preferences.date.mode === 'all'} onClick={() => setDatePreference(makeDatePreference('all'))} />
            <DatePresetButton label="Semestre" active={preferences.date.mode === 'semester'} onClick={() => setDatePreference(makeDatePreference('semester'))} />
            {LAST_DAY_PRESETS.map((days) => (
              <DatePresetButton
                key={days}
                label={`${days} dias`}
                active={preferences.date.mode === 'last_days' && preferences.date.days === days}
                onClick={() => setDatePreference(makeDatePreference('last_days', '', '', days))}
              />
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 220px))', gap: 12, marginTop: 16 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>Data inicial</span>
              <input
                type="date"
                value={fixedFrom}
                onChange={(event) => setDatePreference(makeDatePreference('fixed', event.target.value, preferences.date.mode === 'fixed' ? preferences.date.toDate : fixedTo))}
                style={{ borderRadius: 12, padding: '9px 12px', fontSize: 13, outline: 'none', background: 'var(--bg-2)', border: '1px solid var(--line)', color: 'var(--ink-0)' }}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>Data final</span>
              <input
                type="date"
                value={fixedTo}
                onChange={(event) => setDatePreference(makeDatePreference('fixed', preferences.date.mode === 'fixed' ? preferences.date.fromDate : fixedFrom, event.target.value))}
                style={{ borderRadius: 12, padding: '9px 12px', fontSize: 13, outline: 'none', background: 'var(--bg-2)', border: '1px solid var(--line)', color: 'var(--ink-0)' }}
              />
            </label>
          </div>
        </section>

        <section className="panel p-6">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <SlidersHorizontal style={{ width: 18, height: 18, color: 'var(--brand)' }} />
            <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-0)' }}>Filtros de conteúdo</h2>
          </div>
          <p style={{ marginBottom: 16, fontSize: 12, color: 'var(--ink-2)' }}>
            Deixe todos selecionados para não restringir aquela categoria. Ao escolher itens específicos, a mesma seleção será aplicada nas abas compatíveis.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
            {FILTER_GROUPS.map((group) => {
              const options = optionsByKey[group.key] || [];
              const selectedIds = selectedFor(group.key, options, preferences.filters[group.key]);
              return (
                <div key={group.key} style={{ borderRadius: 14, padding: 14, background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
                  <p style={{ marginBottom: 4, fontSize: 12, fontWeight: 700, color: 'var(--ink-0)' }}>{group.label}</p>
                  <p style={{ marginBottom: 10, fontSize: 11, color: 'var(--ink-3)' }}>{group.description}</p>
                  <FilterSelect
                    label={group.label}
                    options={options}
                    selectedIds={selectedIds}
                    isOpen={openFilter === group.key}
                    onToggle={() => setOpenFilter(openFilter === group.key ? null : group.key)}
                    onChange={(selected) => {
                      if (selected.size >= options.length) clearFilter(group.key);
                      else setFilterValues(group.key, Array.from(selected).map(String));
                    }}
                    onSelectAll={() => clearFilter(group.key)}
                    panelStyle={{ position: 'absolute', zIndex: 80, minWidth: 300, maxWidth: 520, maxHeight: 360, overflowY: 'auto' }}
                    multi
                  />
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <aside className="panel p-6" style={{ alignSelf: 'start', position: embedded ? 'static' : 'sticky', top: 20 }}>
        <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-0)' }}>Resumo</h2>
        <p style={{ marginTop: 8, fontSize: 12, color: 'var(--ink-2)', lineHeight: 1.5 }}>
          {activeFilterCount === 0
            ? 'Nenhum filtro pessoal ativo. As abas usam os próprios padrões.'
            : `${activeFilterCount} preferência(s) ativa(s) para este usuário.`}
        </p>
        {effectiveDate && (
          <p style={{ marginTop: 10, fontSize: 12, color: 'var(--ink-2)' }}>
            Período: {effectiveDate.fromDate || 'início'} até {effectiveDate.toDate || 'hoje/sem fim'}
          </p>
        )}
        <button
          type="button"
          onClick={resetPreferences}
          style={{ marginTop: 18, display: 'inline-flex', alignItems: 'center', gap: 7, padding: '10px 12px', borderRadius: 12, border: '1px solid var(--line)', background: 'var(--bg-2)', color: 'var(--ink-1)', cursor: 'pointer', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}
        >
          <RotateCcw style={{ width: 14, height: 14 }} />
          Limpar filtros pessoais
        </button>
      </aside>
    </div>
  );

  if (embedded) return content;

  return (
    <div className="flex-1 overflow-auto px-6 pb-10" style={{ background: 'var(--bg-0)' }}>
      <DashboardHeader
        title="Filtros pessoais"
        subtitle="Preferências salvas apenas para este usuário neste navegador."
        breadcrumb="OPERAÇÃO / FILTROS"
      />
      {content}
    </div>
  );
}
