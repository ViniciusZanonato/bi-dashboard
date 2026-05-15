'use client';

import React, { useState } from 'react';
import { GoToActivity, GoToGroupKey, GoToSummary } from '@/components/dashboard-bi/GoToActivity';
import { DashboardHeader } from '@/components/dashboard-bi/DashboardHeader';
import { KPICard } from '@/components/dashboard-bi/KPICard';
import { GoToProvider, useGoTo } from '@/contexts/GoToContext';

interface GoToReportPageProps {
  defaultGroup?: GoToGroupKey;
  allowedGroups?: GoToGroupKey[];
  title?: string;
  subtitle?: string;
  breadcrumb?: string;
  sectorLabel?: string;
  showSectorBreakdown?: boolean;
}

function formatDuration(seconds: number) {
  const total = Math.max(0, Math.floor(seconds || 0));
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatPeriodEndDate(value: string) {
  const [year, month, day] = value.split('-');
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

function formatTimeRange(startHour: string, endHour: string) {
  if (!startHour && !endHour) return 'dia inteiro';
  if (startHour && endHour) return `${startHour} - ${endHour}`;
  if (startHour) return `${startHour} - 23:59`;
  return `00:00 - ${endHour}`;
}

function GoToReportPageInner({
  defaultGroup = 'all',
  allowedGroups = ['all', 'extensao', 'vestibular'],
  title = 'GoTo - Telefonia',
  subtitle = 'Relatorio geral de chamadas, produtividade, medias e setores',
  breadcrumb = 'OPERACAO / GOTO',
  sectorLabel = 'Extensao + Vestibular',
  showSectorBreakdown = true,
}: GoToReportPageProps) {
  const { status } = useGoTo();
  const [summary, setSummary] = useState<GoToSummary | null>(null);
  const [dateEnd, setDateEnd] = useState(() => dateKey(new Date()));
  const [dateStart, setDateStart] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 6);
    return dateKey(date);
  });
  const [startHour, setStartHour] = useState('');
  const [endHour, setEndHour] = useState('');

  const currentSectorLabel = summary?.selectedGroupLabel || sectorLabel;
  const topCaller = summary?.ranking?.[0];
  const avgCallsPerCaller = summary && summary.ranking.length > 0 ? Math.round(summary.callsWeek / summary.ranking.length) : 0;
  const periodEndLabel = formatPeriodEndDate(dateEnd);
  const timeRangeLabel = formatTimeRange(startHour, endHour);
  const sectorCards = showSectorBreakdown
    ? summary?.sectorStats
    : summary?.sectorStats.filter((sector) => sector.group === defaultGroup);

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '0 24px 40px', background: 'var(--bg-0)' }}>
      <DashboardHeader title={title} subtitle={subtitle} breadcrumb={breadcrumb} />

      <section className="panel mt-6 p-4" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)', fontWeight: 800 }}>Periodo</p>
          <p style={{ marginTop: 4, fontSize: 12, color: 'var(--ink-2)' }}>Dados lidos do historico GoTo no Supabase · {timeRangeLabel}.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <input
            type="date"
            value={dateStart}
            onChange={(event) => setDateStart(event.target.value)}
            style={{ height: 38, borderRadius: 8, border: '1px solid var(--line)', background: 'var(--bg-2)', color: 'var(--ink-1)', padding: '0 10px', fontSize: 12 }}
          />
          <span style={{ color: 'var(--ink-3)', fontSize: 12 }}>ate</span>
          <input
            type="date"
            value={dateEnd}
            onChange={(event) => setDateEnd(event.target.value)}
            style={{ height: 38, borderRadius: 8, border: '1px solid var(--line)', background: 'var(--bg-2)', color: 'var(--ink-1)', padding: '0 10px', fontSize: 12 }}
          />
          <span style={{ color: 'var(--ink-3)', fontSize: 12 }}>horario</span>
          <input
            type="time"
            value={startHour}
            onChange={(event) => setStartHour(event.target.value)}
            style={{ height: 38, borderRadius: 8, border: '1px solid var(--line)', background: 'var(--bg-2)', color: 'var(--ink-1)', padding: '0 10px', fontSize: 12 }}
          />
          <span style={{ color: 'var(--ink-3)', fontSize: 12 }}>ate</span>
          <input
            type="time"
            value={endHour}
            onChange={(event) => setEndHour(event.target.value)}
            style={{ height: 38, borderRadius: 8, border: '1px solid var(--line)', background: 'var(--bg-2)', color: 'var(--ink-1)', padding: '0 10px', fontSize: 12 }}
          />
        </div>
      </section>

      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <KPICard title="Chamadas no dia final" value={summary?.callsToday ?? 0} subtitle={`${currentSectorLabel} · ${periodEndLabel}`} isAccent />
        <KPICard title="Chamadas no periodo" value={summary?.callsWeek ?? 0} subtitle="Volume consolidado" />
        <KPICard title="Atendidas" value={summary?.answeredCalls ?? 0} subtitle={`${summary?.attendanceRate ?? 0}% de atendimento`} />
        <KPICard title="Operadores ativos" value={summary?.ranking?.length ?? 0} subtitle="Com chamadas no periodo" />
        <KPICard title="Duracao total" value={formatDuration(summary?.totalDuration || 0)} subtitle="Tempo em chamadas" />
        <KPICard title="Duracao media" value={formatDuration(summary?.avgDuration || 0)} subtitle="Tempo medio por chamada" />
        <KPICard title="Entrada" value={summary?.directionCounts.inbound ?? 0} subtitle="Chamadas recebidas" />
        <KPICard title="Saida / internas" value={`${summary?.directionCounts.outbound ?? 0} / ${summary?.directionCounts.internal ?? 0}`} subtitle="Ativas e internas" />
      </div>

      <section className="panel mt-6 p-4">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--ink-0)' }}>{showSectorBreakdown ? 'Chamadas por setor' : `Resumo ${currentSectorLabel}`}</h2>
            <p style={{ marginTop: 4, fontSize: 12, color: 'var(--ink-3)' }}>Recorte calculado pelo mapeamento de ramais e usuarios GoTo no Supabase.</p>
          </div>
          <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-3)', fontWeight: 800 }}>
            {showSectorBreakdown ? 'Relatorio geral' : 'Pre-filtrado'}
          </span>
        </div>
        <div className={`grid grid-cols-1 ${showSectorBreakdown ? 'md:grid-cols-3' : 'md:grid-cols-1'} gap-3`}>
          {(sectorCards || [
            { group: defaultGroup, label: currentSectorLabel, calls: 0, answered: 0, avgDuration: 0, attendanceRate: 0, operators: 0 },
          ]).map((sector) => (
            <div key={sector.group} style={{ borderRadius: 12, padding: 16, border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
              <p style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-3)', fontWeight: 800 }}>{sector.label}</p>
              <p style={{ marginTop: 6, fontSize: 30, fontWeight: 900, color: 'var(--ink-0)' }}>{sector.calls.toLocaleString('pt-BR')}</p>
              <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11, color: 'var(--ink-2)' }}>
                <p>Atendidas: <strong style={{ color: 'var(--ink-0)' }}>{sector.answered.toLocaleString('pt-BR')}</strong></p>
                <p>Taxa: <strong style={{ color: 'var(--ink-0)' }}>{sector.attendanceRate}%</strong></p>
                <p>Media: <strong style={{ color: 'var(--ink-0)' }}>{formatDuration(sector.avgDuration)}</strong></p>
                <p>Operadores: <strong style={{ color: 'var(--ink-0)' }}>{sector.operators}</strong></p>
              </div>
            </div>
          ))}
        </div>
        {status?.needsReconnect && (
          <p style={{ marginTop: 12, fontSize: 11, color: 'var(--warn)' }}>
            A conexao pessoal GoTo desta sessao precisa reconectar, mas este relatorio usa o historico central salvo no Supabase.
          </p>
        )}
      </section>

      {!summary && (
        <section className="panel mt-6 p-6">
          <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-0)', marginBottom: 8 }}>Carregando historico GoTo</h2>
          <p className="text-sm" style={{ color: 'var(--ink-2)', lineHeight: 1.5 }}>
            A tela esta lendo as chamadas persistidas no Supabase. Se o periodo nao tiver chamadas, ajuste as datas acima.
          </p>
        </section>
      )}

      <div className="mt-8 grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)] gap-6">
        <GoToActivity
          sectorLabel={sectorLabel}
          allowedGroups={allowedGroups}
          defaultGroup={defaultGroup}
          hideGroupFilter={!showSectorBreakdown}
          dateStart={dateStart}
          dateEnd={dateEnd}
          startHour={startHour}
          endHour={endHour}
          requiresConnection={false}
          onSummary={setSummary}
        />

        <section className="panel" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 style={{ fontSize: 14, fontWeight: 800, color: 'var(--ink-0)' }}>Ranking de Ligações</h2>
            <p style={{ marginTop: 4, fontSize: 11, color: 'var(--ink-3)' }}>{currentSectorLabel} · {timeRangeLabel}</p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(summary?.ranking || []).slice(0, 12).map((row, index) => (
              <div key={row.name} style={{ borderRadius: 12, padding: 12, background: 'var(--bg-3)', border: '1px solid var(--line)' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '28px 1fr auto', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 11, fontWeight: 900, color: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' }}>{String(index + 1).padStart(2, '0')}</span>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 13, fontWeight: 800, color: 'var(--ink-0)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.name}</p>
                    <p style={{ marginTop: 3, fontSize: 10, color: 'var(--ink-3)' }}>
                      {row.answered.toLocaleString('pt-BR')} atendidas · {row.attendanceRate}% taxa
                    </p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <p style={{ fontSize: 20, fontWeight: 900, color: 'var(--brand)', fontVariantNumeric: 'tabular-nums' }}>{row.calls.toLocaleString('pt-BR')}</p>
                    <p style={{ fontSize: 10, color: 'var(--ink-3)' }}>chamadas</p>
                  </div>
                </div>
                <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 10, color: 'var(--ink-2)' }}>
                  <p>Media: <strong style={{ color: 'var(--ink-0)' }}>{formatDuration(row.avgDuration)}</strong></p>
                  <p>Total: <strong style={{ color: 'var(--ink-0)' }}>{formatDuration(row.totalDuration)}</strong></p>
                  <p>Entrada: <strong style={{ color: 'var(--ink-0)' }}>{row.directionCounts.inbound.toLocaleString('pt-BR')}</strong></p>
                  <p>Saida/int.: <strong style={{ color: 'var(--ink-0)' }}>{row.directionCounts.outbound.toLocaleString('pt-BR')} / {row.directionCounts.internal.toLocaleString('pt-BR')}</strong></p>
                </div>
              </div>
            ))}
            {(!summary || summary.ranking.length === 0) && (
              <div style={{ borderRadius: 12, padding: 16, background: 'var(--bg-3)', border: '1px solid var(--line)', color: 'var(--ink-3)', fontSize: 12, textAlign: 'center' }}>
                Sem chamadas no periodo selecionado.
              </div>
            )}
          </div>

          <h2 style={{ marginTop: 8, fontSize: 14, fontWeight: 600, color: 'var(--ink-0)' }}>Painel executivo GoTo</h2>

          <div style={{ borderRadius: 12, padding: 16, border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
            <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-3)' }}>Conta GoTo</p>
            <p style={{ color: 'var(--ink-0)', fontWeight: 600, marginTop: 4 }}>{status?.accountName || 'Historico GoTo no Supabase'}</p>
            {status?.principal && <p style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 4 }}>{status.principal}</p>}
          </div>

          <div style={{ borderRadius: 12, padding: 16, border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
            <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-3)' }}>Setor monitorado</p>
            <p style={{ color: 'var(--ink-0)', fontWeight: 600, marginTop: 4 }}>{currentSectorLabel}</p>
          </div>

          <div style={{ borderRadius: 12, padding: 16, border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
            <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-3)' }}>Top caller do período</p>
            <p style={{ color: 'var(--ink-0)', fontWeight: 600, marginTop: 4 }}>{topCaller?.name || '-'}</p>
            <p style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 4 }}>{topCaller ? `${topCaller.calls} chamadas · media ${formatDuration(topCaller.avgDuration)}` : 'Sem dados no periodo'}</p>
          </div>

          <div style={{ borderRadius: 12, padding: 16, border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
            <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-3)' }}>Media por colaborador</p>
            <p style={{ color: 'var(--brand)', fontSize: 24, fontWeight: 900, marginTop: 4 }}>{summary ? avgCallsPerCaller : 0}</p>
            <p style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 4 }}>Chamadas por operador com atividade.</p>
          </div>

          <div style={{ borderRadius: 12, padding: 16, border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
            <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-3)' }}>Duracao media</p>
            <p style={{ color: 'var(--ink-0)', fontSize: 24, fontWeight: 900, marginTop: 4 }}>{formatDuration(summary?.avgDuration || 0)}</p>
          </div>
        </section>
      </div>
    </div>
  );
}

export function GoToReportPage(props: GoToReportPageProps) {
  return (
    <GoToProvider>
      <GoToReportPageInner {...props} />
    </GoToProvider>
  );
}
