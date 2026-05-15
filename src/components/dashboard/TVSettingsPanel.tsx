'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Edit3, Loader2, Plus, RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import type { MarketingCampaignOption, MarketingProject, TvMarketingProjectFormValue } from '@/lib/marketing/projects';
import { VESTIBULAR_FRONT_GOALS } from '@/lib/dashboard/vestibular-meta';

type TvScope = 'marketing' | 'vestibular' | 'extensao';

interface TvSetting {
  scope: TvScope;
  dateStart: string;
  dateEnd: string;
  rollingDays: number | null;
  excludedKeys: string[];
  rankingExcludedKeys: string[];
  activeCampaignKeys: string[];
  vestibularGoalTotal: number;
  vestibularFrontGoals: Record<string, number>;
  updatedAt: string;
  updatedBy: string | null;
}

interface TvOption {
  key: string;
  label: string;
  source: 'fixed' | 'supabase';
}

interface TvPayload {
  settings: Record<TvScope, TvSetting>;
  options: Record<TvScope, TvOption[]>;
  rankingOptions: Record<TvScope, TvOption[]>;
  marketingProjects: MarketingProject[];
  marketingCampaignOptions: MarketingCampaignOption[];
}

const SCOPE_TABS: Array<{ key: TvScope; label: string; description: string }> = [
  { key: 'marketing', label: 'Marketing', description: 'Projetos exibidos na TV de marketing.' },
  { key: 'vestibular', label: 'Vestibular', description: 'Cursos contabilizados na TV do processo seletivo.' },
  { key: 'extensao', label: 'Extensão', description: 'Cursos contabilizados na TV de extensão.' },
];

const ROLLING_PRESETS = [120, 90, 60, 30, 7];

const emptySetting = (scope: TvScope): TvSetting => ({
  scope,
  dateStart: '',
  dateEnd: '',
  rollingDays: null,
  excludedKeys: [],
  rankingExcludedKeys: [],
  activeCampaignKeys: [],
  vestibularGoalTotal: 0,
  vestibularFrontGoals: {},
  updatedAt: '',
  updatedBy: null,
});

const normalizeSetting = (scope: TvScope, setting?: Partial<TvSetting>): TvSetting => ({
  ...emptySetting(scope),
  ...setting,
  rollingDays: typeof setting?.rollingDays === 'number' ? setting.rollingDays : null,
  activeCampaignKeys: Array.isArray(setting?.activeCampaignKeys) ? setting.activeCampaignKeys : [],
  vestibularGoalTotal: typeof setting?.vestibularGoalTotal === 'number' ? setting.vestibularGoalTotal : 0,
  vestibularFrontGoals: setting?.vestibularFrontGoals && typeof setting.vestibularFrontGoals === 'object' ? setting.vestibularFrontGoals : {},
});

const toDateInputValue = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getRollingWindow = (days: number | null) => {
  if (!days) return { dateStart: '', dateEnd: '' };
  const end = new Date();
  end.setHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setDate(start.getDate() - days + 1);
  return { dateStart: toDateInputValue(start), dateEnd: toDateInputValue(end) };
};

const getErrorText = (error: unknown) => error instanceof Error ? error.message : 'Falha ao carregar configurações TV.';

const emptyProjectDraft = (sortOrder: number): TvMarketingProjectFormValue => ({
  name: '',
  sector: 'Vestibular',
  logoUrl: '',
  goalLeads: 0,
  dateStart: '',
  dateEnd: '',
  campaignKeys: [],
  campaignMatchers: [],
  active: true,
  sortOrder,
});

const projectToDraft = (project: MarketingProject): TvMarketingProjectFormValue => ({
  id: project.id,
  name: project.name,
  sector: project.sector || 'Vestibular',
  logoUrl: project.logoSrc || '',
  goalLeads: project.goalLeads || 0,
  dateStart: project.dateStart || '',
  dateEnd: project.dateEnd || '',
  campaignKeys: project.campaignKeys || [],
  campaignMatchers: project.campaignMatchers || [],
  active: project.active !== false,
  sortOrder: project.sortOrder || 0,
});

interface TVSettingsPanelProps {
  allowedScopes?: readonly TvScope[];
}

export function TVSettingsPanel({ allowedScopes }: TVSettingsPanelProps = {}) {
  const visibleScopes = useMemo(() => {
    const allowed = new Set(allowedScopes?.length ? allowedScopes : SCOPE_TABS.map((tab) => tab.key));
    return SCOPE_TABS.filter((tab) => allowed.has(tab.key));
  }, [allowedScopes]);
  const [activeScope, setActiveScope] = useState<TvScope>(visibleScopes[0]?.key ?? 'marketing');
  const [settings, setSettings] = useState<Record<TvScope, TvSetting>>({
    marketing: emptySetting('marketing'),
    vestibular: emptySetting('vestibular'),
    extensao: emptySetting('extensao'),
  });
  const [options, setOptions] = useState<Record<TvScope, TvOption[]>>({
    marketing: [],
    vestibular: [],
    extensao: [],
  });
  const [rankingOptions, setRankingOptions] = useState<Record<TvScope, TvOption[]>>({
    marketing: [],
    vestibular: [],
    extensao: [],
  });
  const [marketingProjects, setMarketingProjects] = useState<MarketingProject[]>([]);
  const [marketingCampaignOptions, setMarketingCampaignOptions] = useState<MarketingCampaignOption[]>([]);
  const [projectDraft, setProjectDraft] = useState<TvMarketingProjectFormValue>(() => emptyProjectDraft(10));
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [isSavingProject, setIsSavingProject] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeSetting = settings[activeScope];
  const activeOptions = options[activeScope];
  const activeRankingOptions = rankingOptions[activeScope];
  const effectiveWindow = useMemo(() => {
    if (activeSetting.rollingDays) return getRollingWindow(activeSetting.rollingDays);
    return { dateStart: activeSetting.dateStart, dateEnd: activeSetting.dateEnd };
  }, [activeSetting.dateEnd, activeSetting.dateStart, activeSetting.rollingDays]);
  const enabledCount = useMemo(
    () => activeOptions.filter((option) => !activeSetting.excludedKeys.includes(option.key)).length,
    [activeOptions, activeSetting.excludedKeys]
  );
  const rankingEnabledCount = useMemo(
    () => activeRankingOptions.filter((option) => !activeSetting.rankingExcludedKeys.includes(option.key)).length,
    [activeRankingOptions, activeSetting.rankingExcludedKeys]
  );
  const marketingEnabledCount = useMemo(
    () => marketingProjects.filter((project) => project.active !== false).length,
    [marketingProjects]
  );

  useEffect(() => {
    if (visibleScopes.length > 0 && !visibleScopes.some((scope) => scope.key === activeScope)) {
      setActiveScope(visibleScopes[0].key);
    }
  }, [activeScope, visibleScopes]);

  const loadSettings = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/tv-settings', { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao carregar configurações TV.');
      const data = payload as TvPayload & { ok: true };
      setSettings({
        marketing: normalizeSetting('marketing', data.settings.marketing),
        vestibular: normalizeSetting('vestibular', data.settings.vestibular),
        extensao: normalizeSetting('extensao', data.settings.extensao),
      });
      setOptions({
        marketing: data.options?.marketing ?? [],
        vestibular: data.options?.vestibular ?? [],
        extensao: data.options?.extensao ?? [],
      });
      setRankingOptions({
        marketing: data.rankingOptions?.marketing ?? [],
        vestibular: data.rankingOptions?.vestibular ?? [],
        extensao: data.rankingOptions?.extensao ?? [],
      });
      setMarketingProjects(data.marketingProjects ?? []);
      setMarketingCampaignOptions(data.marketingCampaignOptions ?? []);
      setProjectDraft(emptyProjectDraft(((data.marketingProjects ?? []).length + 1) * 10));
    } catch (err) {
      setError(getErrorText(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings();
  }, []);

  const patchActiveSetting = (patch: Partial<TvSetting>) => {
    setSettings((current) => ({
      ...current,
      [activeScope]: { ...current[activeScope], ...patch },
    }));
  };

  const toggleOption = (key: string) => {
    const excluded = activeSetting.excludedKeys.includes(key)
      ? activeSetting.excludedKeys.filter((item) => item !== key)
      : [...activeSetting.excludedKeys, key];
    patchActiveSetting({ excludedKeys: excluded });
  };

  const toggleRankingOption = (key: string) => {
    const excluded = activeSetting.rankingExcludedKeys.includes(key)
      ? activeSetting.rankingExcludedKeys.filter((item) => item !== key)
      : [...activeSetting.rankingExcludedKeys, key];
    patchActiveSetting({ rankingExcludedKeys: excluded });
  };

  const patchVestibularFrontGoal = (key: string, value: number) => {
    patchActiveSetting({
      vestibularFrontGoals: {
        ...activeSetting.vestibularFrontGoals,
        [key]: Math.max(0, Math.trunc(Number(value || 0))),
      },
    });
  };

  const resetActive = () => {
    patchActiveSetting({ dateStart: '', dateEnd: '', rollingDays: null, excludedKeys: [], rankingExcludedKeys: [], activeCampaignKeys: [], vestibularGoalTotal: 0, vestibularFrontGoals: {} });
    if (activeScope === 'marketing') {
      setEditingProjectId(null);
      setProjectDraft(emptyProjectDraft((marketingProjects.length + 1) * 10));
    }
    setMessage(null);
    setError(null);
  };

  const patchProjectDraft = (patch: Partial<TvMarketingProjectFormValue>) => {
    setProjectDraft((current) => ({ ...current, ...patch }));
  };

  const beginEditProject = (project: MarketingProject) => {
    setEditingProjectId(project.id);
    setProjectDraft(projectToDraft(project));
    setMessage(null);
    setError(null);
  };

  const beginNewProject = () => {
    setEditingProjectId(null);
    setProjectDraft(emptyProjectDraft((marketingProjects.length + 1) * 10));
    setMessage(null);
    setError(null);
  };

  const toggleCampaign = (option: MarketingCampaignOption) => {
    const selected = projectDraft.campaignKeys.includes(option.key);
    patchProjectDraft({
      campaignKeys: selected
        ? projectDraft.campaignKeys.filter((key) => key !== option.key)
        : [...projectDraft.campaignKeys, option.key],
      campaignMatchers: selected
        ? projectDraft.campaignMatchers.filter((label) => label !== option.label)
        : [...projectDraft.campaignMatchers, option.label],
    });
  };

  const saveProject = async () => {
    setIsSavingProject(true);
    setMessage(null);
    setError(null);
    try {
      const url = editingProjectId
        ? `/api/tv-settings/marketing-projects/${encodeURIComponent(editingProjectId)}`
        : '/api/tv-settings/marketing-projects';
      const response = await fetch(url, {
        method: editingProjectId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(projectDraft),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao salvar projeto.');
      await loadSettings();
      setEditingProjectId(null);
      setMessage('Projeto TV salvo com sucesso.');
    } catch (err) {
      setError(getErrorText(err));
    } finally {
      setIsSavingProject(false);
    }
  };

  const deleteProject = async (project: MarketingProject) => {
    setIsSavingProject(true);
    setMessage(null);
    setError(null);
    try {
      const response = await fetch(`/api/tv-settings/marketing-projects/${encodeURIComponent(project.id)}`, { method: 'DELETE' });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao excluir projeto.');
      await loadSettings();
      setMessage('Projeto TV excluído.');
    } catch (err) {
      setError(getErrorText(err));
    } finally {
      setIsSavingProject(false);
    }
  };

  const uploadLogo = async (file: File | null) => {
    if (!file) return;
    setIsUploadingLogo(true);
    setError(null);
    try {
      const form = new FormData();
      form.set('image', file);
      form.set('projectName', projectDraft.name || 'projeto');
      const response = await fetch('/api/tv-settings/marketing-projects/upload', { method: 'POST', body: form });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao enviar imagem.');
      patchProjectDraft({ logoUrl: payload.logoUrl });
      setMessage('Imagem enviada com sucesso.');
    } catch (err) {
      setError(getErrorText(err));
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const saveActive = async () => {
    setIsSaving(true);
    setMessage(null);
    setError(null);
    try {
      const response = await fetch('/api/tv-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(activeSetting),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao salvar configuração TV.');
      patchActiveSetting(payload.setting);
      setMessage('Configuração TV salva com sucesso.');
    } catch (err) {
      setError(getErrorText(err));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', minHeight: 260 }}>
        <Loader2 style={{ width: 22, height: 22, color: 'var(--brand)', animation: 'spin 0.8s linear infinite' }} />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 980 }}>
      <div>
        <h3 style={{ margin: 0, fontSize: 18, color: 'var(--ink-0)' }}>Modo TV</h3>
        <p style={{ marginTop: 4, fontSize: 12, color: 'var(--ink-2)' }}>
          Estas regras afetam somente /marketing, /vestibular e /extensao.
        </p>
      </div>

      <div style={{ display: 'inline-flex', width: 'fit-content', padding: 3, borderRadius: 12, background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
        {visibleScopes.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => { setActiveScope(tab.key); setMessage(null); setError(null); }}
            style={{
              padding: '8px 14px',
              borderRadius: 10,
              border: 'none',
              cursor: 'pointer',
              fontSize: 11,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              background: activeScope === tab.key ? 'var(--brand)' : 'transparent',
              color: activeScope === tab.key ? 'var(--brand-ink)' : 'var(--ink-3)',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div style={{ borderRadius: 16, padding: 20, border: '1px solid var(--line)', background: 'var(--bg-1)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'flex-start', marginBottom: 18 }}>
          <div>
            <h4 style={{ margin: 0, fontSize: 15, color: 'var(--ink-0)' }}>{SCOPE_TABS.find((tab) => tab.key === activeScope)?.label}</h4>
            <p style={{ marginTop: 4, fontSize: 12, color: 'var(--ink-2)' }}>{SCOPE_TABS.find((tab) => tab.key === activeScope)?.description}</p>
          </div>
          <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--ink-3)', textAlign: 'right' }}>
            {activeScope === 'marketing'
              ? `${marketingEnabledCount}/${marketingProjects.length} projetos ativos`
              : `${enabledCount}/${activeOptions.length} cursos`}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 18 }}>
          <div>
            <span style={{ display: 'block', marginBottom: 8, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>Janela móvel</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {ROLLING_PRESETS.map((days) => {
                const active = activeSetting.rollingDays === days;
                return (
                  <button
                    key={days}
                    type="button"
                    onClick={() => patchActiveSetting({ rollingDays: days, dateStart: '', dateEnd: '' })}
                    style={{
                      padding: '7px 10px',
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
                    {days} dias
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => patchActiveSetting({ rollingDays: null })}
                style={{
                  padding: '7px 10px',
                  borderRadius: 10,
                  border: `1px solid ${!activeSetting.rollingDays ? 'var(--brand)' : 'var(--line)'}`,
                  background: !activeSetting.rollingDays ? 'var(--brand)' : 'var(--bg-2)',
                  color: !activeSetting.rollingDays ? 'var(--brand-ink)' : 'var(--ink-1)',
                  cursor: 'pointer',
                  fontSize: 11,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                }}
              >
                Datas fixas
              </button>
            </div>
            {activeSetting.rollingDays && (
              <p style={{ marginTop: 8, fontSize: 11, color: 'var(--ink-3)' }}>
                Aplicando automaticamente de {effectiveWindow.dateStart} ate {effectiveWindow.dateEnd}; essa faixa avança todo dia.
              </p>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(180px, 240px))', gap: 12 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>Data inicial</span>
            <input
              type="date"
              value={activeSetting.rollingDays ? effectiveWindow.dateStart : activeSetting.dateStart}
              disabled={Boolean(activeSetting.rollingDays)}
              onChange={(event) => patchActiveSetting({ dateStart: event.target.value, rollingDays: null })}
              style={{ borderRadius: 12, padding: '9px 12px', fontSize: 13, outline: 'none', background: 'var(--bg-2)', border: '1px solid var(--line)', color: 'var(--ink-0)', opacity: activeSetting.rollingDays ? 0.65 : 1 }}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>Data final</span>
            <input
              type="date"
              value={activeSetting.rollingDays ? effectiveWindow.dateEnd : activeSetting.dateEnd}
              disabled={Boolean(activeSetting.rollingDays)}
              onChange={(event) => patchActiveSetting({ dateEnd: event.target.value, rollingDays: null })}
              style={{ borderRadius: 12, padding: '9px 12px', fontSize: 13, outline: 'none', background: 'var(--bg-2)', border: '1px solid var(--line)', color: 'var(--ink-0)', opacity: activeSetting.rollingDays ? 0.65 : 1 }}
            />
          </label>
          </div>
        </div>

        {activeScope === 'marketing' ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 0.85fr) minmax(320px, 1.15fr)', gap: 16, marginBottom: 16, alignItems: 'start' }}>
            <div style={{ borderRadius: 14, overflow: 'hidden', border: '1px solid var(--line)', background: 'var(--bg-2)' }}>
              <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
                <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>Projetos TV</span>
                <button type="button" onClick={beginNewProject} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid var(--line)', background: 'var(--bg-1)', color: 'var(--ink-1)', borderRadius: 10, padding: '7px 9px', fontSize: 10, fontWeight: 800, cursor: 'pointer', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  <Plus style={{ width: 12, height: 12 }} />
                  Novo
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, maxHeight: 540, overflowY: 'auto' }}>
                {marketingProjects.map((project) => (
                  <div key={project.id} style={{ border: `1px solid ${project.active === false ? 'var(--line)' : 'var(--brand-line)'}`, background: project.active === false ? 'var(--bg-1)' : 'var(--brand-soft)', borderRadius: 12, padding: 10, display: 'grid', gridTemplateColumns: '44px 1fr auto', gap: 10, alignItems: 'center' }}>
                    <div style={{ width: 44, height: 44, borderRadius: 10, overflow: 'hidden', background: '#fff', border: '1px solid var(--line)' }}>
                      {project.logoSrc ? (
                        <div
                          aria-hidden="true"
                          style={{ width: '100%', height: '100%', backgroundImage: `url("${project.logoSrc}")`, backgroundPosition: 'center', backgroundRepeat: 'no-repeat', backgroundSize: 'contain' }}
                        />
                      ) : null}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <p style={{ margin: 0, fontSize: 13, fontWeight: 800, color: 'var(--ink-0)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{project.name}</p>
                      <p style={{ margin: '3px 0 0', fontSize: 10, color: 'var(--ink-3)' }}>
                        {project.sector} · meta {project.goalLeads || 0} leads · {project.campaignKeys?.length || 0} campanha(s)
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" onClick={() => beginEditProject(project)} title="Editar projeto" style={{ display: 'grid', placeItems: 'center', width: 30, height: 30, borderRadius: 8, border: '1px solid var(--line)', background: 'var(--bg-2)', color: 'var(--ink-1)', cursor: 'pointer' }}>
                        <Edit3 style={{ width: 13, height: 13 }} />
                      </button>
                      <button type="button" onClick={() => void deleteProject(project)} title="Excluir projeto" disabled={isSavingProject} style={{ display: 'grid', placeItems: 'center', width: 30, height: 30, borderRadius: 8, border: '1px solid var(--line)', background: 'var(--bg-2)', color: 'var(--neg)', cursor: isSavingProject ? 'not-allowed' : 'pointer', opacity: isSavingProject ? 0.55 : 1 }}>
                        <Trash2 style={{ width: 13, height: 13 }} />
                      </button>
                    </div>
                  </div>
                ))}
                {marketingProjects.length === 0 && (
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--ink-3)' }}>Nenhum projeto configurado.</p>
                )}
              </div>
            </div>

            <div style={{ borderRadius: 14, border: '1px solid var(--line)', background: 'var(--bg-2)', padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', marginBottom: 14 }}>
                <div>
                  <p style={{ margin: 0, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>{editingProjectId ? 'Editar projeto' : 'Novo projeto'}</p>
                  <h5 style={{ margin: '4px 0 0', fontSize: 15, color: 'var(--ink-0)' }}>{projectDraft.name || 'Projeto de marketing'}</h5>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--ink-2)' }}>
                  <input type="checkbox" checked={projectDraft.active} onChange={(event) => patchProjectDraft({ active: event.target.checked })} style={{ accentColor: '#f59e0b' }} />
                  Ativo
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <span style={{ fontSize: 10, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>Nome</span>
                  <input value={projectDraft.name} onChange={(event) => patchProjectDraft({ name: event.target.value })} style={{ borderRadius: 10, padding: '9px 10px', background: 'var(--bg-1)', color: 'var(--ink-0)', border: '1px solid var(--line)', outline: 'none' }} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <span style={{ fontSize: 10, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>Setor</span>
                  <select value={projectDraft.sector} onChange={(event) => patchProjectDraft({ sector: event.target.value })} style={{ borderRadius: 10, padding: '9px 10px', background: 'var(--bg-1)', color: 'var(--ink-0)', border: '1px solid var(--line)', outline: 'none' }}>
                    <option>Vestibular</option>
                    <option>Extensao</option>
                  </select>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <span style={{ fontSize: 10, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>Meta de leads</span>
                  <input type="number" min={0} value={projectDraft.goalLeads} onChange={(event) => patchProjectDraft({ goalLeads: Number(event.target.value || 0) })} style={{ borderRadius: 10, padding: '9px 10px', background: 'var(--bg-1)', color: 'var(--ink-0)', border: '1px solid var(--line)', outline: 'none' }} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <span style={{ fontSize: 10, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>Ordem</span>
                  <input type="number" value={projectDraft.sortOrder} onChange={(event) => patchProjectDraft({ sortOrder: Number(event.target.value || 0) })} style={{ borderRadius: 10, padding: '9px 10px', background: 'var(--bg-1)', color: 'var(--ink-0)', border: '1px solid var(--line)', outline: 'none' }} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <span style={{ fontSize: 10, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>Data inicial</span>
                  <input type="date" value={projectDraft.dateStart} onChange={(event) => patchProjectDraft({ dateStart: event.target.value })} style={{ borderRadius: 10, padding: '9px 10px', background: 'var(--bg-1)', color: 'var(--ink-0)', border: '1px solid var(--line)', outline: 'none' }} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <span style={{ fontSize: 10, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>Data final/meta</span>
                  <input type="date" value={projectDraft.dateEnd} onChange={(event) => patchProjectDraft({ dateEnd: event.target.value })} style={{ borderRadius: 10, padding: '9px 10px', background: 'var(--bg-1)', color: 'var(--ink-0)', border: '1px solid var(--line)', outline: 'none' }} />
                </label>
              </div>

              <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'end' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <span style={{ fontSize: 10, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>Imagem por URL</span>
                  <input value={projectDraft.logoUrl} onChange={(event) => patchProjectDraft({ logoUrl: event.target.value })} placeholder="https://..." style={{ borderRadius: 10, padding: '9px 10px', background: 'var(--bg-1)', color: 'var(--ink-0)', border: '1px solid var(--line)', outline: 'none' }} />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--bg-1)', color: 'var(--ink-1)', cursor: isUploadingLogo ? 'not-allowed' : 'pointer', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  {isUploadingLogo ? <Loader2 style={{ width: 14, height: 14, animation: 'spin 0.8s linear infinite' }} /> : <Upload style={{ width: 14, height: 14 }} />}
                  Upload
                  <input type="file" accept="image/*" disabled={isUploadingLogo} onChange={(event) => void uploadLogo(event.target.files?.[0] ?? null)} style={{ display: 'none' }} />
                </label>
              </div>

              <div style={{ marginTop: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--bg-1)', overflow: 'hidden' }}>
                <div style={{ padding: '9px 12px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>Campanhas mapeadas</span>
                  <span style={{ fontSize: 10, color: 'var(--ink-3)' }}>{projectDraft.campaignKeys.length}/{marketingCampaignOptions.length}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 7, padding: 10, maxHeight: 220, overflowY: 'auto' }}>
                  {marketingCampaignOptions.map((option) => {
                    const checked = projectDraft.campaignKeys.includes(option.key);
                    return (
                      <label key={option.key} style={{ display: 'flex', alignItems: 'center', gap: 8, borderRadius: 10, padding: '8px 9px', cursor: 'pointer', border: checked ? '1px solid var(--brand-line)' : '1px solid var(--line)', background: checked ? 'var(--brand-soft)' : 'var(--bg-2)' }}>
                        <input type="checkbox" checked={checked} onChange={() => toggleCampaign(option)} style={{ accentColor: '#f59e0b' }} />
                        <span style={{ minWidth: 0, flex: 1, fontSize: 11, color: checked ? 'var(--ink-0)' : 'var(--ink-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{option.label}</span>
                      </label>
                    );
                  })}
                  {marketingCampaignOptions.length === 0 && <p style={{ margin: 0, fontSize: 12, color: 'var(--ink-3)' }}>Nenhuma campanha Meta encontrada.</p>}
                </div>
              </div>

              <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" onClick={() => void saveProject()} disabled={isSavingProject} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '10px 13px', borderRadius: 11, border: 'none', background: 'var(--brand)', color: 'var(--brand-ink)', cursor: isSavingProject ? 'not-allowed' : 'pointer', opacity: isSavingProject ? 0.6 : 1, fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  {isSavingProject ? <Loader2 style={{ width: 14, height: 14, animation: 'spin 0.8s linear infinite' }} /> : <Save style={{ width: 14, height: 14 }} />}
                  Salvar projeto
                </button>
                <button type="button" onClick={beginNewProject} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '10px 13px', borderRadius: 11, border: '1px solid var(--line)', background: 'var(--bg-1)', color: 'var(--ink-1)', cursor: 'pointer', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  <Plus style={{ width: 14, height: 14 }} />
                  Limpar formulário
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ borderRadius: 14, overflow: 'hidden', border: '1px solid var(--line)', background: 'var(--bg-2)', marginBottom: 16 }}>
            <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>Cursos</span>
              <span style={{ fontSize: 10, color: 'var(--ink-3)' }}>Desmarcados deixam de contar na TV</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8, padding: 12, maxHeight: 360, overflowY: 'auto' }}>
              {activeOptions.map((option) => {
                const checked = !activeSetting.excludedKeys.includes(option.key);
                return (
                  <label
                    key={option.key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '9px 10px',
                      borderRadius: 12,
                      cursor: 'pointer',
                      border: checked ? '1px solid var(--brand-line)' : '1px solid var(--line)',
                      background: checked ? 'var(--brand-soft)' : 'var(--bg-1)',
                      color: checked ? 'var(--ink-0)' : 'var(--ink-3)',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOption(option.key)}
                      style={{ accentColor: '#f59e0b' }}
                    />
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{option.label}</span>
                    {option.source === 'supabase' && (
                      <span style={{ fontSize: 9, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Base</span>
                    )}
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {activeScope === 'vestibular' && (
          <div style={{ borderRadius: 14, overflow: 'hidden', border: '1px solid var(--line)', background: 'var(--bg-2)', marginBottom: 16 }}>
            <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>Metas por Frente</span>
              <span style={{ fontSize: 10, color: 'var(--ink-3)' }}>Meta total e metas individuais de matrícula</span>
            </div>
            <div style={{ padding: 12, display: 'grid', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, maxWidth: 220 }}>
                <span style={{ fontSize: 10, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>Meta total</span>
                <input type="number" min={0} value={activeSetting.vestibularGoalTotal} onChange={(event) => patchActiveSetting({ vestibularGoalTotal: Number(event.target.value || 0) })} style={{ borderRadius: 10, padding: '9px 10px', background: 'var(--bg-1)', color: 'var(--ink-0)', border: '1px solid var(--line)', outline: 'none' }} />
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                {VESTIBULAR_FRONT_GOALS.map((front) => (
                  <label key={front.key} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <span style={{ fontSize: 10, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>{front.label}</span>
                    <input type="number" min={0} value={activeSetting.vestibularFrontGoals[front.key] || 0} onChange={(event) => patchVestibularFrontGoal(front.key, Number(event.target.value || 0))} style={{ borderRadius: 10, padding: '9px 10px', background: 'var(--bg-1)', color: 'var(--ink-0)', border: '1px solid var(--line)', outline: 'none' }} />
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeScope !== 'marketing' && (
          <div style={{ borderRadius: 14, overflow: 'hidden', border: '1px solid var(--line)', background: 'var(--bg-2)', marginBottom: 16 }}>
            <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>
                Ranking TV
              </span>
              <span style={{ fontSize: 10, color: 'var(--ink-3)' }}>{rankingEnabledCount}/{activeRankingOptions.length} pessoas visíveis</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8, padding: 12, maxHeight: 360, overflowY: 'auto' }}>
              {activeRankingOptions.length === 0 ? (
                <p style={{ gridColumn: '1 / -1', margin: 0, fontSize: 12, color: 'var(--ink-3)' }}>
                  Nenhuma pessoa encontrada para este setor.
                </p>
              ) : activeRankingOptions.map((option) => {
                const checked = !activeSetting.rankingExcludedKeys.includes(option.key);
                return (
                  <label
                    key={option.key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '9px 10px',
                      borderRadius: 12,
                      cursor: 'pointer',
                      border: checked ? '1px solid var(--brand-line)' : '1px solid var(--line)',
                      background: checked ? 'var(--brand-soft)' : 'var(--bg-1)',
                      color: checked ? 'var(--ink-0)' : 'var(--ink-3)',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleRankingOption(option.key)}
                      style={{ accentColor: '#f59e0b' }}
                    />
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{option.label}</span>
                    <span style={{ fontSize: 9, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Base</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {error && <p style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--neg)', marginBottom: 10 }}><AlertCircle style={{ width: 14, height: 14 }} /> {error}</p>}
        {message && <p style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--pos)', marginBottom: 10 }}><CheckCircle2 style={{ width: 14, height: 14 }} /> {message}</p>}

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => void saveActive()}
            disabled={isSaving}
            style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '10px 14px', borderRadius: 12, border: 'none', background: 'var(--brand)', color: 'var(--brand-ink)', cursor: isSaving ? 'not-allowed' : 'pointer', opacity: isSaving ? 0.6 : 1, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}
          >
            {isSaving ? <Loader2 style={{ width: 14, height: 14, animation: 'spin 0.8s linear infinite' }} /> : <Save style={{ width: 14, height: 14 }} />}
            Salvar
          </button>
          <button
            type="button"
            onClick={resetActive}
            style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '10px 14px', borderRadius: 12, border: '1px solid var(--line)', background: 'var(--bg-2)', color: 'var(--ink-1)', cursor: 'pointer', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}
          >
            <RotateCcw style={{ width: 14, height: 14 }} />
            Restaurar padrão
          </button>
        </div>
      </div>
    </div>
  );
}
