'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { KPICard } from '@/components/dashboard-bi/KPICard';
import { DashboardHeader } from '@/components/dashboard-bi/DashboardHeader';
import { MakeAnalyticsResponse, MakeClient, MakeDlq, MakeScenario } from '@/lib/make/client';

type ErrorScenarioRow = {
  id: number;
  name: string;
  isActive: boolean;
  isInvalid: boolean;
  isPaused: boolean;
  monthlyErrors: number;
  openErrors: number;
  lastErrorAt: string | null;
  topReason: string;
  errorRate: number;
};

type AutomationSnapshot = {
  teamId: number;
  teamName: string;
  organizationId: number | null;
  totalScenarios: number;
  activeScenarios: number;
  scenariosWithOpenErrors: number;
  monthlyErrors: number;
  monthlyErrorRate: number;
  operationsMonth: number;
  executionsMonth: number;
  analyticsEnabled: boolean;
  errorRows: ErrorScenarioRow[];
  topOperations: MakeScenario[];
};

const fmtInt = new Intl.NumberFormat('pt-BR');
const fmtPct = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

const parseDate = (value: unknown) => {
  const text = String(value || '').trim();
  if (!text) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
};

const buildScenarioEditorUrl = (zoneUrl: string, teamId: number, scenarioId: number) => {
  const withProtocol = /^https?:\/\//i.test(zoneUrl) ? zoneUrl : `https://${zoneUrl}`;
  const base = withProtocol.replace(/\/+$/, '');
  return `${base}/${teamId}/scenarios/${scenarioId}/edit`;
};

const getTopReason = (dlqs: MakeDlq[]) => {
  const counts = dlqs.reduce<Record<string, number>>((acc, dlq) => {
    const reason = String(dlq.reason || 'Erro não identificado').trim();
    acc[reason] = (acc[reason] || 0) + 1;
    return acc;
  }, {});
  const winner = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return winner?.[0] || 'Sem detalhe';
};

export default function AutomacoesPage() {
  const makeZoneUrl = process.env.NEXT_PUBLIC_MAKE_ZONE_URL || 'https://us1.make.com';
  const makeTeamId = Number(process.env.NEXT_PUBLIC_MAKE_TEAM_ID || 0);
  const makeOrgId = Number(process.env.NEXT_PUBLIC_MAKE_ORGANIZATION_ID || 0);
  const makeScenariosUrl = process.env.NEXT_PUBLIC_MAKE_SCENARIOS_URL || '';
  const makeUseAnalytics = String(process.env.NEXT_PUBLIC_MAKE_USE_ANALYTICS || '').toLowerCase() === 'true';

  const [snapshot, setSnapshot] = useState<AutomationSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const client = useMemo(() => new MakeClient(), []);

  const loadData = useCallback(async () => {
    try {
      const [scenariosResponse, teamResponse] = await Promise.all([
        client.listScenarios(makeTeamId),
        client.getTeam(makeTeamId),
      ]);

      const scenarios = (scenariosResponse?.scenarios || []) as MakeScenario[];
      const scenarioMap = new Map<number, MakeScenario>();
      scenarios.forEach((scenario) => scenarioMap.set(Number(scenario.id), scenario));

      const resolvedTeamId = Number(teamResponse?.team?.id || makeTeamId || 0);
      const teamName = String(teamResponse?.team?.name || `Time ${resolvedTeamId || 'Make'}`);
      const organizationId =
        makeOrgId > 0 ? makeOrgId : Number(teamResponse?.team?.organizationId || 0) || null;

      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      let analyticsEnabled = false;
      let analyticsData: MakeAnalyticsResponse | null = null;

      if (organizationId && makeUseAnalytics) {
        try {
          analyticsData = await client.getAnalytics(
            organizationId,
            resolvedTeamId,
            monthStart.toISOString(),
            now.toISOString()
          );
          analyticsEnabled = true;
        } catch {
          analyticsEnabled = false;
          analyticsData = null;
        }
      }

      const rowMap = new Map<number, ErrorScenarioRow>();
      const ensureRow = (scenarioId: number, fallbackName?: string) => {
        if (!rowMap.has(scenarioId)) {
          const scenario = scenarioMap.get(scenarioId);
          rowMap.set(scenarioId, {
            id: scenarioId,
            name: String(scenario?.name || fallbackName || `Cenário #${scenarioId}`),
            isActive: Boolean(scenario?.isActive),
            isInvalid: Boolean(scenario?.isinvalid),
            isPaused: Boolean(scenario?.isPaused),
            monthlyErrors: 0,
            openErrors: Number(scenario?.allDlqCount ?? scenario?.dlqCount ?? 0),
            lastErrorAt: null,
            topReason: 'Sem detalhe',
            errorRate: 0,
          });
        }
        return rowMap.get(scenarioId)!;
      };

      scenarios
        .filter((scenario) => Boolean(scenario.isinvalid))
        .forEach((scenario) => {
          const row = ensureRow(Number(scenario.id), scenario.name);
          row.monthlyErrors = Math.max(row.monthlyErrors, 1);
          row.lastErrorAt = row.lastErrorAt || String(scenario.lastEdit || '');
          row.topReason = 'Cenário inválido/desabilitado por erro';
        });

      (analyticsData?.analytics || [])
        .filter((entry) => Number(entry.errors || 0) > 0)
        .forEach((entry) => {
          const scenarioId = Number(entry.id || 0);
          if (!scenarioId) return;
          const row = ensureRow(scenarioId, entry.name);
          row.monthlyErrors = Number(entry.errors || 0);
          row.errorRate = Number(entry.errorRate || 0);
        });

      const candidates = scenarios.filter(
        (scenario) => Number(scenario.allDlqCount ?? scenario.dlqCount ?? 0) > 0
      );
      const dlqResults = await Promise.allSettled(
        candidates.map((scenario) => client.listDlqs(Number(scenario.id)))
      );

      dlqResults.forEach((result, index) => {
        const scenario = candidates[index];
        if (!scenario) return;
        const row = ensureRow(Number(scenario.id), scenario.name);

        if (result.status !== 'fulfilled') {
          row.openErrors = Number(scenario.allDlqCount ?? scenario.dlqCount ?? row.openErrors);
          return;
        }

        const dlqs = Array.isArray(result.value?.dlqs) ? result.value.dlqs : [];
        const unresolved = dlqs.filter((dlq) => dlq.resolved !== true);
        const monthlyErrors = dlqs.filter((dlq) => {
          const createdAt = parseDate(dlq.created);
          return createdAt ? createdAt >= monthStart : false;
        }).length;

        const lastError = dlqs
          .map((dlq) => parseDate(dlq.created))
          .filter((value): value is Date => value instanceof Date)
          .sort((a, b) => b.getTime() - a.getTime())[0];

        row.openErrors = unresolved.length;
        if (!analyticsEnabled) {
          row.monthlyErrors = monthlyErrors;
        }
        row.lastErrorAt = lastError ? lastError.toISOString() : row.lastErrorAt;
        row.topReason = getTopReason(dlqs);
      });

      const errorRows = Array.from(rowMap.values())
        .filter((row) => row.isInvalid || row.openErrors > 0 || row.monthlyErrors > 0)
        .sort((a, b) => {
          if (Number(b.isInvalid) !== Number(a.isInvalid)) return Number(b.isInvalid) - Number(a.isInvalid);
          if (b.monthlyErrors !== a.monthlyErrors) return b.monthlyErrors - a.monthlyErrors;
          if (b.openErrors !== a.openErrors) return b.openErrors - a.openErrors;
          return a.name.localeCompare(b.name, 'pt-BR');
        });

      const totalScenarios = scenarios.length;
      const activeScenarios = scenarios.filter((scenario) => scenario.isActive).length;
      const scenariosWithOpenErrors = scenarios.filter(
        (scenario) => Boolean(scenario.isinvalid) || Number(scenario.allDlqCount ?? scenario.dlqCount ?? 0) > 0
      ).length;
      const monthlyErrors =
        Number(analyticsData?.total?.errors ?? 0) ||
        errorRows.reduce((acc, row) => acc + row.monthlyErrors, 0);
      const monthlyErrorRate =
        Number(analyticsData?.total?.errorRate ?? 0) ||
        (totalScenarios > 0
          ? (errorRows.filter((row) => row.monthlyErrors > 0).length / totalScenarios) * 100
          : 0);
      const operationsMonth =
        Number(analyticsData?.total?.operations ?? 0) ||
        scenarios.reduce((acc, scenario) => acc + Number(scenario.operations || 0), 0);
      const executionsMonth = Number(analyticsData?.total?.executions ?? 0);

      const topOperations = [...scenarios]
        .sort((a, b) => Number(b.operations || 0) - Number(a.operations || 0))
        .slice(0, 8);

      setSnapshot({
        teamId: resolvedTeamId,
        teamName,
        organizationId,
        totalScenarios,
        activeScenarios,
        scenariosWithOpenErrors,
        monthlyErrors,
        monthlyErrorRate,
        operationsMonth,
        executionsMonth,
        analyticsEnabled,
        errorRows,
        topOperations,
      });
      setError(null);
    } catch (fetchError) {
      const message =
        fetchError instanceof Error
          ? fetchError.message
          : 'Não foi possível carregar os dados das automações no Make.';
      setSnapshot(null);
      setError(message);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [client, makeOrgId, makeTeamId, makeUseAnalytics]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    await loadData();
  };

  if (isLoading) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-0)' }}>
        <div style={{ width: 40, height: 40, border: '2px solid var(--line)', borderBottomColor: 'var(--brand)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
      </div>
    );
  }

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '0 24px 40px', background: 'var(--bg-0)' }}>
      <DashboardHeader
        title="Automações"
        subtitle="Monitoramento real do Make: cenários, erros e desempenho mensal"
        breadcrumb="SISTEMA / AUTOMAÇÕES"
        onRefresh={handleRefresh}
        isRefreshing={isRefreshing}
      />

      <div style={{ marginTop: 32, display: 'flex', flexDirection: 'column', gap: 32 }}>
        {error && (
          <section className="panel" style={{ padding: 24, border: '1px solid oklch(0.65 0.18 25 / 0.3)', background: 'oklch(0.65 0.18 25 / 0.08)' }}>
            <h3 className="heading-serif" style={{ fontSize: 24, marginBottom: 8, color: 'var(--ink-0)' }}>
              Falha ao carregar automações
            </h3>
            <p style={{ fontSize: 14, color: 'var(--ink-1)' }}>{error}</p>
          </section>
        )}

        {snapshot && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 16 }}>
              <KPICard title="Cenários totais" value={snapshot.totalScenarios} isAccent />
              <KPICard title="Cenários ativos" value={snapshot.activeScenarios} />
              <KPICard title="Com erro aberto" value={snapshot.scenariosWithOpenErrors} />
              <KPICard title="Erros no mês" value={snapshot.monthlyErrors} />
              <KPICard title="Taxa de erro mensal" value={`${fmtPct.format(snapshot.monthlyErrorRate)}%`} />
              <KPICard
                title="Operações (mês)"
                value={fmtInt.format(snapshot.operationsMonth)}
                subtitle={snapshot.analyticsEnabled ? 'Analytics Make' : 'Fallback por cenários/DLQ'}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 24 }}>
              <section className="panel" style={{ padding: 24 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                  <h2 className="heading-serif" style={{ fontSize: 20, color: 'var(--ink-0)' }}>Cenários com erro</h2>
                  <span className="chip-label">{snapshot.errorRows.length} cenário(s)</span>
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                        <th style={{ paddingBottom: 12 }}>Cenário</th>
                        <th style={{ paddingBottom: 12, textAlign: 'center' }}>Status</th>
                        <th style={{ paddingBottom: 12, textAlign: 'center' }}>Erros mês</th>
                        <th style={{ paddingBottom: 12, textAlign: 'center' }}>Abertos</th>
                        <th style={{ paddingBottom: 12 }}>Último erro</th>
                        <th style={{ paddingBottom: 12 }}>Ação</th>
                      </tr>
                    </thead>
                    <tbody style={{ fontSize: 13 }}>
                      {snapshot.errorRows.length > 0 ? (
                        snapshot.errorRows.map((row) => (
                          <tr key={row.id} style={{ borderBottom: '1px solid var(--line)' }}>
                            <td style={{ padding: '12px 0' }}>
                              <p style={{ color: 'var(--ink-0)', fontWeight: 600 }}>{row.name}</p>
                              <p style={{ fontSize: 11, marginTop: 4, color: 'var(--ink-3)', maxWidth: 380, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {row.topReason}
                              </p>
                            </td>
                            <td style={{ padding: '12px 0', textAlign: 'center' }}>
                              <span style={{
                                color: row.isInvalid ? 'var(--neg)' : row.isActive ? 'var(--pos)' : row.isPaused ? 'var(--warn)' : 'var(--ink-3)',
                                fontWeight: 600,
                              }}>
                                {row.isInvalid ? 'Inválido' : row.isActive ? 'Ativo' : row.isPaused ? 'Pausado' : 'Inativo'}
                              </span>
                            </td>
                            <td style={{ padding: '12px 0', textAlign: 'center', color: 'var(--ink-0)' }}>{row.monthlyErrors}</td>
                            <td style={{ padding: '12px 0', textAlign: 'center', fontWeight: 700, color: 'var(--brand)' }}>{row.openErrors}</td>
                            <td style={{ padding: '12px 0', color: 'var(--ink-2)' }}>
                              {row.lastErrorAt ? new Date(row.lastErrorAt).toLocaleString('pt-BR') : '—'}
                            </td>
                            <td style={{ padding: '12px 0' }}>
                              <button
                                className="btn-ghost"
                                style={{ padding: '6px 12px', fontSize: 10 }}
                                onClick={() =>
                                  window.open(buildScenarioEditorUrl(makeZoneUrl, snapshot.teamId, row.id), '_blank', 'noopener,noreferrer')
                                }
                              >
                                Abrir cenário
                              </button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6} style={{ padding: '40px 0', textAlign: 'center', fontStyle: 'italic', color: 'var(--ink-3)' }}>
                            Nenhum cenário com erro detectado no período.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="panel" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
                <h2 className="heading-serif" style={{ fontSize: 18, color: 'var(--ink-0)' }}>Resumo operacional</h2>
                <div style={{ borderRadius: 12, padding: 16, border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
                  <p style={{ color: 'var(--ink-3)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em' }}>Time Make</p>
                  <p style={{ color: 'var(--ink-0)', fontWeight: 600, marginTop: 4 }}>{snapshot.teamName}</p>
                  <p style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 4 }}>ID {snapshot.teamId}</p>
                </div>
                <div style={{ borderRadius: 12, padding: 16, border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
                  <p style={{ color: 'var(--ink-3)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em' }}>Execuções no mês</p>
                  <p style={{ color: 'var(--brand)', fontSize: 24, fontWeight: 900, marginTop: 4 }}>{fmtInt.format(snapshot.executionsMonth)}</p>
                  <p style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 4 }}>
                    {snapshot.analyticsEnabled
                      ? 'Baseado em analytics oficial do Make.'
                      : 'Fallback por DLQ (analytics não disponível para este token/plano).'}
                  </p>
                </div>
                <button
                  className="btn-gold"
                  style={{ width: '100%', justifyContent: 'center', fontSize: 12 }}
                  onClick={() =>
                    window.open(
                      makeScenariosUrl ||
                        `${makeZoneUrl.replace(/\/+$/, '')}/${snapshot.teamId}/scenarios?type=scenario&folder=all&tab=all&sort=operationsDesc`,
                      '_blank',
                      'noopener,noreferrer'
                    )
                  }
                >
                  Abrir lista geral de cenários
                </button>
              </section>
            </div>

            <section className="panel" style={{ padding: 24 }}>
              <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-0)', marginBottom: 16 }}>Desempenho das automações · top 8 por operações</h2>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                      <th style={{ paddingBottom: 12 }}>Cenário</th>
                      <th style={{ paddingBottom: 12, textAlign: 'center' }}>Status</th>
                      <th style={{ paddingBottom: 12, textAlign: 'center' }}>Operações</th>
                      <th style={{ paddingBottom: 12, textAlign: 'center' }}>DLQ (abertas)</th>
                    </tr>
                  </thead>
                  <tbody style={{ fontSize: 13 }}>
                    {snapshot.topOperations.map((scenario) => (
                      <tr key={scenario.id} style={{ borderBottom: '1px solid var(--line)' }}>
                        <td style={{ padding: '12px 0', color: 'var(--ink-0)' }}>{scenario.name}</td>
                        <td style={{ padding: '12px 0', textAlign: 'center' }}>
                          <span style={{ color: scenario.isActive ? 'var(--pos)' : 'var(--ink-3)', fontWeight: 600 }}>
                            {scenario.isActive ? 'Ativo' : 'Inativo'}
                          </span>
                        </td>
                        <td style={{ padding: '12px 0', textAlign: 'center', color: 'var(--ink-0)' }}>
                          {fmtInt.format(Number(scenario.operations || 0))}
                        </td>
                        <td style={{ padding: '12px 0', textAlign: 'center', fontWeight: 700, color: 'var(--brand)' }}>
                          {Number(scenario.allDlqCount ?? scenario.dlqCount ?? 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
