'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { FilterSelect, FilterSelectOption } from './FilterSelect';
import { getEffectiveDashboardDateRange, useDashboardFilterPreferences } from '@/contexts/DashboardFiltersContext';
import { currentSemesterStart, toIsoDate } from '@/lib/dashboard/filters';

export interface DashboardFilterGroup {
  key: string;
  label: string;
  options: FilterSelectOption[];
  selectedIds: Set<string>;
  isOpen: boolean;
  onToggle: () => void;
  onChange: (selected: Set<string>) => void;
  onSelectAll?: () => void;
}

export interface DashboardFilterBarProps {
  fromDate: string;
  toDate: string;
  onDateChange: (from: string, to: string) => void;
  onSemester?: () => void;
  onAllDates?: () => void;
  groups?: DashboardFilterGroup[];
  align?: 'left' | 'right';
}

const inputStyle: React.CSSProperties = {
  background: 'var(--bg-1)',
  color: 'var(--ink-1)',
  border: '1px solid var(--line)',
  borderRadius: 8,
  padding: '6px 8px',
  fontSize: 12,
  outline: 'none',
};

const buttonStyle: React.CSSProperties = {
  background: 'var(--bg-3)',
  color: 'var(--ink-2)',
  border: '1px solid var(--line)',
  borderRadius: 8,
  padding: '6px 10px',
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer',
};

const activeButtonStyle: React.CSSProperties = {
  ...buttonStyle,
  background: 'var(--brand)',
  color: 'var(--brand-ink)',
  borderColor: 'var(--brand)',
};

function getTodayRange() {
  const today = toIsoDate(new Date());
  return { fromDate: today, toDate: today };
}

function getWeekRange() {
  const end = new Date();
  end.setHours(0, 0, 0, 0);
  const start = new Date(end);
  const daysSinceMonday = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - daysSinceMonday);
  return { fromDate: toIsoDate(start), toDate: toIsoDate(end) };
}

function getMonthRange() {
  const end = new Date();
  end.setHours(0, 0, 0, 0);
  const start = new Date(end.getFullYear(), end.getMonth(), 1);
  return { fromDate: toIsoDate(start), toDate: toIsoDate(end) };
}

export function DashboardFilterBar({
  fromDate,
  toDate,
  onDateChange,
  onSemester,
  onAllDates,
  groups = [],
  align = 'right',
}: DashboardFilterBarProps) {
  const { preferences, isReady, setDatePreference, setFilterValues, clearFilter, resetPreferences } = useDashboardFilterPreferences();
  const [clearedFilterNotice, setClearedFilterNotice] = useState<string | null>(null);
  const [manuallyClearedFilters, setManuallyClearedFilters] = useState<Set<string>>(() => new Set());

  const effectiveDateRange = useMemo(
    () => getEffectiveDashboardDateRange(preferences.date),
    [preferences.date]
  );
  const groupKeySignature = useMemo(
    () => groups.map((group) => group.key).join('|'),
    [groups]
  );

  useEffect(() => {
    if (!isReady || !effectiveDateRange) return;
    if (fromDate === effectiveDateRange.fromDate && toDate === effectiveDateRange.toDate) return;
    onDateChange(effectiveDateRange.fromDate, effectiveDateRange.toDate);
  }, [effectiveDateRange, fromDate, isReady, onDateChange, toDate]);

  useEffect(() => {
    setClearedFilterNotice(null);
    setManuallyClearedFilters(new Set());
  }, [groupKeySignature]);

  useEffect(() => {
    if (!isReady || manuallyClearedFilters.size === 0) return;
    groups.forEach((group) => {
      if (!manuallyClearedFilters.has(group.key) || group.selectedIds.size === 0) return;
      group.onChange(new Set());
    });
  }, [groups, isReady, manuallyClearedFilters]);

  useEffect(() => {
    if (!isReady) return;
    groups.forEach((group) => {
      const saved = preferences.filters[group.key];
      if (!saved || saved.length === 0 || group.options.length === 0) return;

      const optionIds = new Set(group.options.map((option) => String(option.id)));
      const matchingSaved = saved.filter((value) => optionIds.has(value));
      if (matchingSaved.length === 0) return;

      const next = new Set(matchingSaved);
      const current = Array.from(group.selectedIds).map(String).sort();
      const wanted = Array.from(next).sort();
      if (current.length === wanted.length && current.every((value, index) => value === wanted[index])) return;
      group.onChange(next);
    });
  }, [groups, isReady, preferences.filters]);

  const filterCompatibility = useMemo(() => (
    groups.map((group) => {
      const saved = preferences.filters[group.key] || [];
      const optionIds = new Set(group.options.map((option) => String(option.id)));
      const matchingSaved = saved.filter((value) => optionIds.has(value));
      return {
        key: group.key,
        label: group.label,
        optionCount: group.options.length,
        saved,
        matchingSaved,
        group,
      };
    })
  ), [groups, preferences.filters]);

  useEffect(() => {
    if (!isReady) return;
    const invalid = filterCompatibility.filter((entry) => entry.saved.length > 0 && entry.optionCount > 0 && entry.matchingSaved.length === 0);
    if (invalid.length === 0) return;

    invalid.forEach((entry) => {
      setManuallyClearedFilters((previous) => {
        const next = new Set(previous);
        next.delete(entry.key);
        return next;
      });
      clearFilter(entry.key);
      if (entry.group.onSelectAll) entry.group.onSelectAll();
      else entry.group.onChange(new Set(entry.group.options.map((option) => String(option.id))));
    });

    setClearedFilterNotice(
      invalid.length === 1
        ? `Filtro pessoal limpo: ${invalid[0].label} não tem match nesta aba/período.`
        : `Filtros pessoais limpos: ${invalid.map((entry) => entry.label).join(', ')} sem match nesta aba/período.`
    );
  }, [clearFilter, filterCompatibility, isReady]);

  const activeCompatibleFilterCount = useMemo(() => {
    const dateCount = preferences.date.mode === 'default' ? 0 : 1;
    const compatibleFilters = filterCompatibility.filter((entry) => entry.matchingSaved.length > 0).length;
    return dateCount + compatibleFilters;
  }, [filterCompatibility, preferences.date.mode]);

  const todayRange = useMemo(getTodayRange, []);
  const weekRange = useMemo(getWeekRange, []);
  const monthRange = useMemo(getMonthRange, []);
  const isRangeActive = (range: { fromDate: string; toDate: string }) => fromDate === range.fromDate && toDate === range.toDate;

  const applyFixedRange = (range: { fromDate: string; toDate: string }) => {
    setClearedFilterNotice(null);
    setDatePreference({ mode: 'fixed', fromDate: range.fromDate, toDate: range.toDate, days: null });
    onDateChange(range.fromDate, range.toDate);
  };

  const resetAllFilters = () => {
    setClearedFilterNotice(null);
    setManuallyClearedFilters(new Set());
    resetPreferences();
    groups.forEach((group) => {
      if (group.onSelectAll) group.onSelectAll();
      else group.onChange(new Set(group.options.map((option) => String(option.id))));
    });
    if (onSemester) {
      onSemester();
      return;
    }
    onDateChange('', '');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: align === 'right' ? 'flex-end' : 'flex-start', gap: 8 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: align === 'right' ? 'flex-end' : 'flex-start',
          alignItems: 'flex-start',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        {groups.map((group) => (
          <FilterSelect
            key={group.key}
            label={group.label}
            options={group.options}
            selectedIds={group.selectedIds}
            onChange={(selected) => {
              const normalized = new Set(Array.from(selected).map(String));
              setManuallyClearedFilters((previous) => {
                const next = new Set(previous);
                if (normalized.size === 0) next.add(group.key);
                else next.delete(group.key);
                return next;
              });
              if (normalized.size >= group.options.length) clearFilter(group.key);
              else setFilterValues(group.key, normalized);
              setClearedFilterNotice(null);
              group.onChange(normalized);
            }}
            onSelectAll={() => {
              setManuallyClearedFilters((previous) => {
                const next = new Set(previous);
                next.delete(group.key);
                return next;
              });
              clearFilter(group.key);
              setClearedFilterNotice(null);
              if (group.onSelectAll) group.onSelectAll();
              else group.onChange(new Set(group.options.map((option) => String(option.id))));
            }}
            onClearSelection={() => {
              const empty = new Set<string>();
              setManuallyClearedFilters((previous) => new Set(previous).add(group.key));
              setFilterValues(group.key, empty);
              setClearedFilterNotice(null);
              group.onChange(empty);
            }}
            isOpen={group.isOpen}
            onToggle={group.onToggle}
            multi
            panelStyle={{ position: 'absolute', zIndex: 60, minWidth: 300, maxWidth: 720 }}
          />
        ))}

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--ink-3)', fontSize: 11 }}>
            de
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setClearedFilterNotice(null);
                setDatePreference({ mode: 'fixed', fromDate: e.target.value, toDate, days: null });
                onDateChange(e.target.value, toDate);
              }}
              style={inputStyle}
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--ink-3)', fontSize: 11 }}>
            até
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setClearedFilterNotice(null);
                setDatePreference({ mode: 'fixed', fromDate, toDate: e.target.value, days: null });
                onDateChange(fromDate, e.target.value);
              }}
              style={inputStyle}
            />
          </label>
          <button
            type="button"
            onClick={() => applyFixedRange(todayRange)}
            style={isRangeActive(todayRange) ? activeButtonStyle : buttonStyle}
          >
            Hoje
          </button>
          <button
            type="button"
            onClick={() => applyFixedRange(weekRange)}
            style={isRangeActive(weekRange) ? activeButtonStyle : buttonStyle}
          >
            Semana
          </button>
          <button
            type="button"
            onClick={() => applyFixedRange(monthRange)}
            style={isRangeActive(monthRange) ? activeButtonStyle : buttonStyle}
          >
            Mês
          </button>
          {onSemester && (
            <button
              type="button"
              onClick={() => {
                setClearedFilterNotice(null);
                setDatePreference({ mode: 'semester', fromDate: '', toDate: '', days: null });
                onSemester();
              }}
              style={fromDate === toIsoDate(currentSemesterStart()) && !toDate ? activeButtonStyle : buttonStyle}
            >
              Semestre
            </button>
          )}
          {onAllDates && (
            <button
              type="button"
              onClick={() => {
                setClearedFilterNotice(null);
                setDatePreference({ mode: 'all', fromDate: '', toDate: '', days: null });
                onAllDates();
              }}
              style={!fromDate && !toDate ? activeButtonStyle : buttonStyle}
            >
              Tudo
            </button>
          )}
          {activeCompatibleFilterCount > 0 && (
            <>
              <span style={{ padding: '6px 8px', borderRadius: 8, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', background: 'var(--brand-soft)', color: 'var(--brand)', border: '1px solid var(--brand-line)' }}>
                pessoal {activeCompatibleFilterCount}
              </span>
              <button
                type="button"
                onClick={resetAllFilters}
                style={{ ...buttonStyle, background: 'transparent', color: 'var(--warn)', borderColor: 'color-mix(in oklab, var(--warn) 42%, var(--line))' }}
              >
                Limpar filtros
              </button>
            </>
          )}
        </div>
      </div>
      {clearedFilterNotice && (
        <span style={{ fontSize: 11, color: 'var(--warn)' }}>{clearedFilterNotice}</span>
      )}
    </div>
  );
}
