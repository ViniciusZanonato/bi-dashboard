'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle, Camera, CheckCircle2, KeyRound, Link2, Loader2,
  Monitor, Palette, Plus, RefreshCw, Search, Shield, SlidersHorizontal, Trash2, UserPlus, Users,
} from 'lucide-react';
import Image from 'next/image';
import { useAuth } from '@/contexts/AuthContext';
import { ThemeToggle } from '@/components/dashboard/ThemeToggle';
import { TVSettingsPanel } from '@/components/dashboard/TVSettingsPanel';
import { PersonalFiltersPanel } from '@/components/dashboard/PersonalFiltersPanel';
import { DashboardEmptyState, DashboardErrorState } from '@/components/dashboard-bi/DashboardState';
import {
  DashboardKey,
  DASHBOARD_LABELS,
  FUNCTION_PRESETS,
  MANAGEABLE_DASHBOARD_KEYS,
  TV_CONFIG_DASHBOARD_KEYS,
  getDefaultDashboardsForFunction,
  getFunctionLabel,
  hasAnyTvConfigDashboard,
  normalizeDashboardKeys,
  normalizeFunctionKey,
} from '@/lib/access-control';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ManagedProfile {
  id: string;
  email: string;
  name: string;
  avatarUrl: string;
  avatarColor: string;
  pipefyAliases: string[];
  functionKey: string;
  dashboards: DashboardKey[];
  canManageUsers: boolean;
  active: boolean;
  updatedAt: string;
  lastSeenAt: string;
}

interface PipefySyncTableResult {
  table: string;
  fetchedFromPipefy: number;
  existingBefore: number;
  missingBeforeUpsert: number;
  extraInSupabase: number;
  upserted: number;
  deletedMissing: number;
}

interface PipefySyncResult {
  dryRun: boolean;
  startedAt: string;
  finishedAt: string;
  results: PipefySyncTableResult[];
}

interface GoToSyncResult {
  dryRun: boolean;
  mode: 'dry_run' | 'incremental' | 'backfill';
  startedAt: string;
  finishedAt: string;
  accountKey: string;
  windowStart: string;
  windowEnd: string;
  pagesFetched: number;
  callsFetched: number;
  callsUpserted: number;
  usersUpserted: number;
  linesUpserted: number;
  phoneNumbersUpserted: number;
}

interface MetaSettingsStatus {
  enabled: boolean;
  hasToken: boolean;
  hasAccountHints: boolean;
  accountHints: string;
  tokenPreview: string;
  source: 'supabase' | 'env' | 'none';
  connected: boolean;
  updatedAt: string;
}

interface MetaTestResult {
  accountCount: number;
  accounts: Array<{ id: string; name: string; accountStatus?: number }>;
  tokenPreview: string;
}

interface AuditLogRow {
  id: string;
  created_at: string;
  actor_email: string | null;
  actor_name: string | null;
  event_area: string;
  event_action: string;
  status: 'success' | 'failure' | 'warning' | 'info';
  target_label: string | null;
  request_path: string | null;
  error_message: string | null;
}

type ConfigTab = 'usuarios' | 'permissoes' | 'integracoes' | 'filtros' | 'aparencia' | 'tv' | 'auditoria';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const getErrorText = (error: unknown) => {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null) {
    const maybeMessage = (error as { message?: string }).message;
    const maybeDetails = (error as { details?: string }).details;
    if (maybeMessage && maybeDetails) return `${maybeMessage} (${maybeDetails})`;
    if (maybeMessage) return maybeMessage;
  }
  return 'Falha ao criar conta no Supabase.';
};

const configTimeAgo = (iso: string): string => {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'agora';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d`;
  return new Date(iso).toLocaleDateString('pt-BR');
};

const AVATAR_PALETTE = ['#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#3b82f6'];
const deriveAvatarColor = (name: string): string => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
};

const getInitials = (name: string): string => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const getRoleBadge = (functionKey: string): { bg: string; color: string; border: string } => {
  const key = normalizeFunctionKey(functionKey);
  switch (key) {
    case 'admin': return { bg: 'var(--brand-soft)', color: 'var(--brand)', border: '1px solid var(--brand-line)' };
    case 'gestor': return { bg: 'rgba(59,130,246,0.12)', color: '#93c5fd', border: '1px solid rgba(59,130,246,0.25)' };
    default: return { bg: 'var(--bg-3)', color: 'var(--ink-2)', border: '1px solid var(--line)' };
  }
};

const CONFIG_INPUT_STYLE: React.CSSProperties = {
  background: 'var(--bg-2)',
  border: '1px solid var(--line)',
  color: 'var(--ink-1)',
};

// ─── Main component ───────────────────────────────────────────────────────────

export default function ConfigPage() {
  const { user } = useAuth();
  const canManageUsers = Boolean(user?.canManageUsers);
  const userDashboards = normalizeDashboardKeys(user?.dashboards ?? []);
  const userTvConfigKeys = TV_CONFIG_DASHBOARD_KEYS.filter((key) => userDashboards.includes(key));
  const canManageTvConfigAccess = canManageUsers || userTvConfigKeys.length > 0;
  const canOpenTvSettings = canManageUsers || userDashboards.includes('config') || hasAnyTvConfigDashboard(userDashboards);
  const currentUserId = user?.id || '';
  const roleTitle = user?.functionLabel || '';

  const defaultPreset = FUNCTION_PRESETS.find((p) => p.key === 'gestor') || FUNCTION_PRESETS[0];
  const [configTab, setConfigTab] = useState<ConfigTab>(() => {
    if (typeof window === 'undefined') return 'usuarios';
    return new URLSearchParams(window.location.search).get('tab') === 'filtros' ? 'filtros' : 'usuarios';
  });
  const visibleTvScopes = useMemo(() => {
    if (canManageUsers || userDashboards.includes('config')) return ['marketing', 'vestibular', 'extensao'] as const;
    return [
      userDashboards.includes('tv-marketing') ? 'marketing' : null,
      userDashboards.includes('tv-vestibular') ? 'vestibular' : null,
      userDashboards.includes('tv-extensao') ? 'extensao' : null,
    ].filter(Boolean) as Array<'marketing' | 'vestibular' | 'extensao'>;
  }, [canManageUsers, userDashboards]);

  // ── Profile / aparência ────────────────────────────────────────────────────
  const [profileName, setProfileName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [selectedAvatarColor, setSelectedAvatarColor] = useState('#6366f1');
  const [currentAvatarUrl, setCurrentAvatarUrl] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSaveMessage, setProfileSaveMessage] = useState<string | null>(null);
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Create user ────────────────────────────────────────────────────────────
  const [newUserName, setNewUserName] = useState('');
  const [newUserLogin, setNewUserLogin] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserFunctionKey, setNewUserFunctionKey] = useState(defaultPreset.key);
  const [newUserDashboards, setNewUserDashboards] = useState<DashboardKey[]>(getDefaultDashboardsForFunction(defaultPreset.key));
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [createUserMessage, setCreateUserMessage] = useState<string | null>(null);
  const [createUserError, setCreateUserError] = useState<string | null>(null);

  // ── Managed profiles ───────────────────────────────────────────────────────
  const [managedProfiles, setManagedProfiles] = useState<ManagedProfile[]>([]);
  const [profilesLoading, setProfilesLoading] = useState(false);
  const [profilesError, setProfilesError] = useState<string | null>(null);
  const [profilesMessage, setProfilesMessage] = useState<string | null>(null);
  const [savingProfileId, setSavingProfileId] = useState<string | null>(null);
  const [deletingProfileId, setDeletingProfileId] = useState<string | null>(null);
  const [expandedProfileId, setExpandedProfileId] = useState<string | null>(null);
  const [profileSearch, setProfileSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'todos' | 'admin' | 'gestor' | 'colaborador'>('todos');
  const [googleStatus, setGoogleStatus] = useState<'loading' | 'connected' | 'disconnected' | 'needs_reconnect'>('loading');
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [isDisconnectingGoogle, setIsDisconnectingGoogle] = useState(false);
  const [isPipefySyncing, setIsPipefySyncing] = useState(false);
  const [pipefySyncMessage, setPipefySyncMessage] = useState<string | null>(null);
  const [pipefySyncError, setPipefySyncError] = useState<string | null>(null);
  const [pipefySyncResult, setPipefySyncResult] = useState<PipefySyncResult | null>(null);
  const [isGoToSyncing, setIsGoToSyncing] = useState(false);
  const [gotoSyncMessage, setGotoSyncMessage] = useState<string | null>(null);
  const [gotoSyncError, setGotoSyncError] = useState<string | null>(null);
  const [gotoSyncResult, setGotoSyncResult] = useState<GoToSyncResult | null>(null);
  const [metaSettings, setMetaSettings] = useState<MetaSettingsStatus | null>(null);
  const [metaApiVersion, setMetaApiVersion] = useState('Graph API');
  const [metaAccessToken, setMetaAccessToken] = useState('');
  const [metaAccountHints, setMetaAccountHints] = useState('');
  const [metaApiEnabled, setMetaApiEnabled] = useState(true);
  const [metaConfigLoading, setMetaConfigLoading] = useState(false);
  const [metaConfigSaving, setMetaConfigSaving] = useState(false);
  const [metaConfigTesting, setMetaConfigTesting] = useState(false);
  const [metaConfigMessage, setMetaConfigMessage] = useState<string | null>(null);
  const [metaConfigError, setMetaConfigError] = useState<string | null>(null);
  const [metaTestResult, setMetaTestResult] = useState<MetaTestResult | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [auditStatus, setAuditStatus] = useState('');
  const [auditArea, setAuditArea] = useState('');
  const [auditAction, setAuditAction] = useState('');
  const [auditFrom, setAuditFrom] = useState('');
  const [auditTo, setAuditTo] = useState('');
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const filteredProfiles = useMemo(() => {
    let result = managedProfiles;
    const query = profileSearch.trim().toLowerCase();
    if (query) result = result.filter((p) => `${p.name} ${p.email} ${getFunctionLabel(p.functionKey)}`.toLowerCase().includes(query));
    if (roleFilter !== 'todos') result = result.filter((p) => normalizeFunctionKey(p.functionKey) === roleFilter);
    return result;
  }, [managedProfiles, profileSearch, roleFilter]);

  const activeCount = useMemo(() => managedProfiles.filter((p) => p.active).length, [managedProfiles]);
  const inactiveCount = managedProfiles.length - activeCount;
  const editableDashboardKeys = canManageUsers ? MANAGEABLE_DASHBOARD_KEYS : userTvConfigKeys;

  // ── Load profile ───────────────────────────────────────────────────────────
  useEffect(() => {
    const loadProfile = async () => {
      if (!currentUserId) return;
      setIsLoadingProfile(true);
      try {
        const response = await fetch('/api/profile/settings', { cache: 'no-store' });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao carregar perfil.');
        if (payload.profile) {
          const name = String(payload.profile.name || '');
          setProfileName(name);
          setDisplayName(String(payload.profile.display_name || name));
          setBio(String(payload.profile.bio || ''));
          setSelectedAvatarColor(String(payload.profile.avatar_color || '#6366f1'));
          setCurrentAvatarUrl(payload.profile.avatar_url || null);
        }
      } catch { /* silencioso */ }
      finally { setIsLoadingProfile(false); }
    };
    void loadProfile();
  }, [currentUserId]);

  // ── Load managed profiles ──────────────────────────────────────────────────
  const loadProfiles = useCallback(async () => {
    if (!canManageTvConfigAccess) return;
    setProfilesLoading(true);
    setProfilesError(null);
    try {
      const response = await fetch('/api/config/profiles', { cache: 'no-store' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao carregar usuários.');
      setManagedProfiles(payload.profiles || []);
    } catch (error) { setProfilesError(getErrorText(error)); }
    finally { setProfilesLoading(false); }
  }, [canManageTvConfigAccess]);

  useEffect(() => { if (canManageTvConfigAccess) void loadProfiles(); }, [canManageTvConfigAccess, loadProfiles]);

  useEffect(() => {
    if (!canManageUsers && !canOpenTvSettings && (configTab === 'usuarios' || configTab === 'permissoes' || configTab === 'tv')) {
      setConfigTab('aparencia');
    }
    if (!canManageUsers && canOpenTvSettings && !canManageTvConfigAccess && configTab === 'usuarios') {
      setConfigTab('tv');
    }
    if (!canManageUsers && canOpenTvSettings && configTab === 'permissoes') {
      setConfigTab('tv');
    }
  }, [canManageUsers, canManageTvConfigAccess, canOpenTvSettings, configTab]);

  useEffect(() => {
    if (!currentUserId) return;
    const controller = new AbortController();
    const loadGoogleStatus = async () => {
      try {
        const response = await fetch('/api/minhas-informacoes', { cache: 'no-store', signal: controller.signal });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.ok) throw new Error('Falha ao carregar Google.');
        setGoogleStatus(payload.google?.status || 'disconnected');
        setGoogleEmail(payload.google?.email || null);
      } catch {
        setGoogleStatus('disconnected');
        setGoogleEmail(null);
      }
    };
    void loadGoogleStatus();
    return () => controller.abort();
  }, [currentUserId]);

  // ── Profile save ───────────────────────────────────────────────────────────
  const saveProfile = async () => {
    setIsSavingProfile(true); setProfileSaveError(null); setProfileSaveMessage(null);
    try {
      const form = new FormData();
      form.set('displayName', displayName);
      form.set('bio', bio);
      form.set('avatarColor', selectedAvatarColor);
      form.set('removeAvatar', !avatarFile && !currentAvatarUrl ? 'true' : 'false');
      if (avatarFile) form.set('avatar', avatarFile);

      const response = await fetch('/api/profile/settings', { method: 'PATCH', body: form });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao salvar perfil.');
      if (avatarFile && payload.avatarUrl) setCurrentAvatarUrl(payload.avatarUrl);
      if (!avatarFile && !currentAvatarUrl) setCurrentAvatarUrl(null);
      if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
      setAvatarFile(null); setAvatarPreviewUrl(null);
      setProfileSaveMessage('Perfil atualizado com sucesso.');
    } catch (error) { setProfileSaveError(getErrorText(error)); }
    finally { setIsSavingProfile(false); }
  };

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageUsers) return;
    const login = newUserLogin.trim().toLowerCase();
    const password = newUserPassword.trim();
    const name = newUserName.trim() || login.split('@')[0] || 'Novo usuário';
    const selectedDashboards = normalizeDashboardKeys(newUserDashboards);
    if (!login || !password || password.length < 8) { setCreateUserError('Informe login/e-mail e senha com pelo menos 8 caracteres.'); return; }
    if (selectedDashboards.length === 0) { setCreateUserError('Selecione ao menos um dashboard para a conta.'); return; }
    setIsCreatingUser(true); setCreateUserError(null); setCreateUserMessage(null);
    try {
      const normalizedFunction = normalizeFunctionKey(newUserFunctionKey);
      const response = await fetch('/api/config/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login, password, name, functionKey: normalizedFunction, dashboards: selectedDashboards }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao criar conta.');
      setCreateUserMessage('Conta criada com sucesso.');
      setNewUserName(''); setNewUserLogin(''); setNewUserPassword('');
      setNewUserFunctionKey(defaultPreset.key);
      setNewUserDashboards(getDefaultDashboardsForFunction(defaultPreset.key));
      await loadProfiles();
    } catch (error) { setCreateUserError(getErrorText(error)); }
    finally { setIsCreatingUser(false); }
  };

  // ── Managed profile ops ────────────────────────────────────────────────────
  const updateManagedProfile = (id: string, updater: (p: ManagedProfile) => ManagedProfile) =>
    setManagedProfiles((current) => current.map((p) => (p.id === id ? updater(p) : p)));

  const handleManagedFunctionChange = (profileId: string, value: string) => {
    const normalized = normalizeFunctionKey(value);
    updateManagedProfile(profileId, (p) => ({ ...p, functionKey: normalized, dashboards: getDefaultDashboardsForFunction(normalized), canManageUsers: normalized === 'admin' }));
  };

  const handleManagedAliasesChange = (profileId: string, value: string) => {
    const aliases = value.split(',').map((item) => item.trim()).filter(Boolean);
    updateManagedProfile(profileId, (p) => ({ ...p, pipefyAliases: aliases }));
  };

  const toggleManagedDashboard = (profileId: string, dashboard: DashboardKey) => {
    updateManagedProfile(profileId, (p) => {
      const next = p.dashboards.includes(dashboard)
        ? p.dashboards.filter((item) => item !== dashboard)
        : [...p.dashboards, dashboard];
      return { ...p, dashboards: normalizeDashboardKeys(next) };
    });
  };

  const saveManagedProfile = async (profile: ManagedProfile) => {
    if (!canManageUsers) return;
    const normalizedFunction = normalizeFunctionKey(profile.functionKey);
    const normalizedDashboards = normalizeDashboardKeys(profile.dashboards);
    if (normalizedDashboards.length === 0) { setProfilesError(`Selecione ao menos um dashboard para ${profile.name}.`); return; }
    setSavingProfileId(profile.id); setProfilesError(null); setProfilesMessage(null);
    try {
      const response = await fetch('/api/config/profiles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: profile.id, functionKey: normalizedFunction, dashboards: normalizedDashboards, active: profile.active, pipefyAliases: profile.pipefyAliases }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao salvar permissões.');
      setProfilesMessage(`Permissões atualizadas para ${profile.name}.`);
      updateManagedProfile(profile.id, (current) => ({ ...current, functionKey: normalizedFunction, dashboards: normalizedDashboards, canManageUsers: normalizedFunction === 'admin', pipefyAliases: profile.pipefyAliases }));
    } catch (error) { setProfilesError(getErrorText(error)); }
    finally { setSavingProfileId(null); }
  };

  const deleteManagedProfile = async (profile: ManagedProfile) => {
    if (!canManageUsers || profile.id === currentUserId) return;
    const label = profile.name || profile.email;
    const confirmed = window.confirm(`Excluir definitivamente a conta de ${label}?\n\nEssa ação remove o acesso e não pode ser desfeita.`);
    if (!confirmed) return;

    setDeletingProfileId(profile.id);
    setProfilesError(null);
    setProfilesMessage(null);
    try {
      const response = await fetch('/api/config/profiles', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: profile.id }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao excluir usuário.');
      setManagedProfiles((current) => current.filter((item) => item.id !== profile.id));
      setExpandedProfileId((current) => current === profile.id ? null : current);
      setProfilesMessage(`Conta removida: ${label}.`);
    } catch (error) {
      setProfilesError(getErrorText(error));
    } finally {
      setDeletingProfileId(null);
    }
  };

  // ── Avatar file ops ────────────────────────────────────────────────────────
  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { setProfileSaveError('Selecione uma imagem válida (JPG, PNG, WebP).'); return; }
    if (file.size > 2 * 1024 * 1024) { setProfileSaveError('A imagem deve ter no máximo 2 MB.'); return; }
    if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
    setAvatarFile(file);
    setAvatarPreviewUrl(URL.createObjectURL(file));
    setProfileSaveError(null);
    e.target.value = '';
  };

  const removeAvatar = () => {
    if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
    setAvatarFile(null); setAvatarPreviewUrl(null); setCurrentAvatarUrl(null);
  };

  const disconnectGoogle = async () => {
    setIsDisconnectingGoogle(true);
    try {
      const response = await fetch('/api/google/disconnect', { method: 'POST' });
      if (!response.ok) throw new Error('Falha ao desconectar Google Agenda.');
      setGoogleStatus('disconnected');
      setGoogleEmail(null);
    } catch {
      setGoogleStatus('needs_reconnect');
    } finally {
      setIsDisconnectingGoogle(false);
    }
  };

  const runPipefyReconcile = async (dryRun: boolean, pruneMissing = false) => {
    if (!canManageUsers) return;
    if (pruneMissing) {
      const confirmed = window.confirm('Cruzar Pipefy com Supabase e excluir definitivamente os registros que não existem mais no Pipefy?\n\nEssa ação remove leads órfãos das tabelas usadas nos dashboards.');
      if (!confirmed) return;
    }
    setIsPipefySyncing(true);
    setPipefySyncMessage(null);
    setPipefySyncError(null);
    try {
      const response = await fetch('/api/config/pipefy-reconcile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: 'all', dryRun, pruneMissing }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao sincronizar Pipefy.');
      setPipefySyncResult(payload as PipefySyncResult);
      const rows = Array.isArray(payload.results) ? payload.results as PipefySyncTableResult[] : [];
      const total = rows.reduce((sum, item) => sum + (dryRun ? item.fetchedFromPipefy : item.upserted), 0);
      const deleted = rows.reduce((sum, item) => sum + (item.deletedMissing || 0), 0);
      const stale = rows.reduce((sum, item) => sum + (item.extraInSupabase || 0), 0);
      setPipefySyncMessage(
        pruneMissing
          ? `Cruzamento concluído: ${deleted} órfãos excluídos de ${stale} encontrados.`
          : dryRun
            ? `Validação concluída: ${total} cards lidos no Pipefy.`
            : `Sincronização concluída: ${total} registros atualizados.`
      );
    } catch (error) {
      setPipefySyncError(getErrorText(error));
    } finally {
      setIsPipefySyncing(false);
    }
  };

  const runGoToReconcile = async (dryRun: boolean, mode: 'incremental' | 'backfill') => {
    if (!canManageUsers) return;
    setIsGoToSyncing(true);
    setGotoSyncMessage(null);
    setGotoSyncError(null);
    try {
      const response = await fetch('/api/config/goto-reconcile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dryRun,
          mode,
          startTime: mode === 'backfill' ? '2026-01-01T00:00:00.000Z' : undefined,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao sincronizar GoTo.');
      setGotoSyncResult(payload as GoToSyncResult);
      setGotoSyncMessage(
        dryRun
          ? `Validacao concluida: ${payload.callsFetched || 0} chamadas encontradas.`
          : `Sincronizacao concluida: ${payload.callsUpserted || 0} chamadas, ${payload.usersUpserted || 0} usuarios e ${payload.linesUpserted || 0} linhas.`
      );
    } catch (error) {
      setGotoSyncError(getErrorText(error));
    } finally {
      setIsGoToSyncing(false);
    }
  };

  const loadMetaSettings = useCallback(async () => {
    if (!canManageUsers) return;
    setMetaConfigLoading(true);
    setMetaConfigError(null);
    try {
      const response = await fetch('/api/config/meta', { cache: 'no-store' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao carregar Meta API.');
      const settings = payload.settings as MetaSettingsStatus;
      setMetaSettings(settings);
      setMetaApiVersion(String(payload.apiVersion || 'Graph API'));
      setMetaAccountHints(settings.accountHints || '');
      setMetaApiEnabled(settings.enabled !== false);
      setMetaAccessToken('');
    } catch (error) {
      setMetaConfigError(getErrorText(error));
    } finally {
      setMetaConfigLoading(false);
    }
  }, [canManageUsers]);

  const saveMetaSettings = async () => {
    if (!canManageUsers) return;
    setMetaConfigSaving(true);
    setMetaConfigMessage(null);
    setMetaConfigError(null);
    setMetaTestResult(null);
    try {
      const response = await fetch('/api/config/meta', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessToken: metaAccessToken.trim() || undefined,
          accountHints: metaAccountHints,
          enabled: metaApiEnabled,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao salvar Meta API.');
      setMetaSettings(payload.settings as MetaSettingsStatus);
      setMetaAccessToken('');
      setMetaConfigMessage('Meta API atualizada.');
    } catch (error) {
      setMetaConfigError(getErrorText(error));
    } finally {
      setMetaConfigSaving(false);
    }
  };

  const testMetaSettings = async () => {
    if (!canManageUsers) return;
    setMetaConfigTesting(true);
    setMetaConfigMessage(null);
    setMetaConfigError(null);
    setMetaTestResult(null);
    try {
      const response = await fetch('/api/config/meta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessToken: metaAccessToken.trim() || undefined,
          accountHints: metaAccountHints,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao testar Meta API.');
      setMetaTestResult(payload as MetaTestResult);
      setMetaConfigMessage(`Token validado: ${payload.accountCount || 0} conta(s) acessível(is).`);
    } catch (error) {
      setMetaConfigError(getErrorText(error));
    } finally {
      setMetaConfigTesting(false);
    }
  };

  const disconnectMetaSettings = async () => {
    if (!canManageUsers) return;
    setMetaConfigSaving(true);
    setMetaConfigMessage(null);
    setMetaConfigError(null);
    setMetaTestResult(null);
    try {
      const response = await fetch('/api/config/meta', { method: 'DELETE' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao desconectar Meta API.');
      setMetaSettings(payload.settings as MetaSettingsStatus);
      setMetaAccessToken('');
      setMetaAccountHints(payload.settings?.accountHints || '');
      setMetaApiEnabled(payload.settings?.enabled !== false);
      setMetaConfigMessage('Token salvo removido. A leitura volta para env quando existir.');
    } catch (error) {
      setMetaConfigError(getErrorText(error));
    } finally {
      setMetaConfigSaving(false);
    }
  };

  const loadAuditLogs = useCallback(async () => {
    if (!canManageUsers) return;
    setAuditLoading(true);
    setAuditError(null);
    try {
      const params = new URLSearchParams();
      if (auditStatus) params.set('status', auditStatus);
      if (auditArea) params.set('area', auditArea);
      if (auditAction.trim()) params.set('action', auditAction.trim());
      if (auditFrom) params.set('from', auditFrom);
      if (auditTo) params.set('to', auditTo);
      params.set('limit', '120');
      const response = await fetch(`/api/config/audit-logs?${params.toString()}`, { cache: 'no-store' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao carregar auditoria.');
      setAuditLogs(Array.isArray(payload.logs) ? payload.logs : []);
    } catch (error) {
      setAuditError(getErrorText(error));
      setAuditLogs([]);
    } finally {
      setAuditLoading(false);
    }
  }, [auditAction, auditArea, auditFrom, auditStatus, auditTo, canManageUsers]);

  useEffect(() => {
    if (configTab === 'auditoria' && canManageUsers) void loadAuditLogs();
  }, [canManageUsers, configTab, loadAuditLogs]);

  useEffect(() => {
    if (configTab === 'integracoes' && canManageUsers) void loadMetaSettings();
  }, [canManageUsers, configTab, loadMetaSettings]);

  const CONFIG_NAV: Array<{ key: ConfigTab; label: string; Icon: React.ComponentType<any> }> = [
    ...(canManageTvConfigAccess ? [{ key: 'usuarios' as const, label: 'Usuários', Icon: Users }] : []),
    ...(canManageUsers ? [{ key: 'permissoes' as const, label: 'Permissões', Icon: Shield }] : []),
    ...(userDashboards.includes('config') || canManageUsers ? [{ key: 'integracoes' as const, label: 'Integrações', Icon: Link2 }] : []),
    ...(userDashboards.includes('config') || canManageUsers ? [{ key: 'filtros' as const, label: 'Filtros', Icon: SlidersHorizontal }] : []),
    ...(canOpenTvSettings ? [{ key: 'tv' as const, label: 'TV', Icon: Monitor }] : []),
    ...(canManageUsers ? [{ key: 'auditoria' as const, label: 'Auditoria', Icon: Shield }] : []),
    { key: 'aparencia',   label: 'Aparência',   Icon: Palette },
  ];

  const ROLE_FILTERS: Array<{ key: typeof roleFilter; label: string }> = [
    { key: 'todos', label: 'Todos' }, { key: 'admin', label: 'Admin' },
    { key: 'gestor', label: 'Gestor' }, { key: 'colaborador', label: 'Colaborador' },
  ];

  const integrationStatus = [
    {
      name: 'Supabase',
      status: process.env.NEXT_PUBLIC_SUPABASE_URL ? 'Via API server' : 'Sem URL pública',
      detail: 'Leads, Meta, perfis, TV settings e auditoria por rotas server-side',
      ok: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    },
    {
      name: 'Make',
      status: process.env.NEXT_PUBLIC_MAKE_TEAM_ID ? 'Configurado' : 'Sem TEAM_ID público',
      detail: 'Cenários, DLQ e analytics de automações',
      ok: Boolean(process.env.NEXT_PUBLIC_MAKE_TEAM_ID),
    },
    {
      name: 'Meta Ads',
      status: metaSettings?.connected ? (metaSettings.source === 'supabase' ? 'Token salvo' : 'Env server') : 'Sem token',
      detail: metaSettings?.tokenPreview ? `${metaApiVersion} usando ${metaSettings.tokenPreview}` : `${metaApiVersion} sem token ativo`,
      ok: Boolean(metaSettings?.connected),
    },
    {
      name: 'Pipefy',
      status: 'Proxy web',
      detail: 'Consulta e operação de contratos via API interna',
      ok: true,
    },
    {
      name: 'Google Agenda',
      status: googleStatus === 'connected' ? 'Conectado' : googleStatus === 'needs_reconnect' ? 'Reconectar' : googleStatus === 'loading' ? 'Verificando' : 'Desconectado',
      detail: googleEmail ? `Conta conectada: ${googleEmail}` : 'Usado na aba Minhas Informações para próximos compromissos',
      ok: googleStatus === 'connected',
    },
    {
      name: 'GoTo',
      status: 'Supabase',
      detail: 'Chamadas persistidas em goto_calls e sync por reconcile server-side',
      ok: true,
    },
  ];

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--bg-0)' }}>

      {/* Header */}
      <div style={{ flexShrink: 0, padding: '16px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--line)' }}>
        <div>
          <p style={{ fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: 4, color: 'var(--ink-3)' }}>SISTEMA / CONFIGURAÇÕES</p>
          <h1 className="heading-serif" style={{ fontSize: 24, color: 'var(--ink-0)' }}>Configurações</h1>
          <p style={{ fontSize: 12, marginTop: 4, color: 'var(--ink-2)' }}>Permissionamento e ajustes</p>
        </div>
        {canManageUsers && (
          <button onClick={() => setConfigTab('permissoes')}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 16px', borderRadius: 12, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: 'pointer', background: 'var(--brand)', color: 'var(--brand-ink)', border: '1px solid var(--brand)' }}>
            <UserPlus style={{ width: 14, height: 14 }} /> Criar conta
          </button>
        )}
      </div>

      {/* Body */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>

        {/* Left sub-nav */}
        <div style={{ display: 'flex', flexDirection: 'column', borderRight: '1px solid var(--line)', flexShrink: 0, width: 200, padding: 12, gap: 4, background: 'var(--bg-1)' }}>
          {CONFIG_NAV.map(({ key, label, Icon }) => {
            const active = configTab === key;
            return (
              <button key={key} onClick={() => setConfigTab(key)}
                style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 12, fontSize: 12, textAlign: 'left', cursor: 'pointer', transition: 'all 0.15s', ...(active ? { background: 'var(--brand-soft)', color: 'var(--brand)', border: '1px solid var(--brand-line)', fontWeight: 600 } : { background: 'transparent', color: 'var(--ink-2)', border: '1px solid transparent', fontWeight: 500 }) }}>
                <Icon style={{ width: 16, height: 16, flexShrink: 0 }} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Main content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 24 }}>

          {/* ── USUÁRIOS ── */}
          {configTab === 'usuarios' && canManageTvConfigAccess && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: 200, maxWidth: 400 }}>
                  <Search style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', width: 14, height: 14, color: 'var(--ink-3)', pointerEvents: 'none' }} />
                  <input type="text" value={profileSearch} onChange={(e) => setProfileSearch(e.target.value)}
                    style={{ width: '100%', borderRadius: 12, padding: '10px 12px 10px 36px', fontSize: 12, outline: 'none', background: 'var(--bg-2)', border: '1px solid var(--line)', color: 'var(--ink-0)' }}
                    placeholder="Buscar por nome, e-mail ou função..." />
                </div>
                <div style={{ padding: '8px 12px', borderRadius: 12, fontSize: 12, display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
                  <span style={{ color: 'var(--pos)', fontWeight: 700 }}>{activeCount} ativos</span>
                  <span style={{ color: 'var(--ink-3)' }}>·</span>
                  <span style={{ color: 'var(--ink-3)' }}>{inactiveCount} inativos</span>
                </div>
                <div style={{ display: 'inline-flex', padding: 2, borderRadius: 12, background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
                  {ROLE_FILTERS.map(({ key, label }) => (
                    <button key={key} onClick={() => setRoleFilter(key)}
                      style={{ padding: '6px 12px', fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', borderRadius: 10, cursor: 'pointer', border: 'none', transition: 'all 0.15s', ...(roleFilter === key ? { background: 'var(--brand)', color: 'var(--brand-ink)' } : { background: 'transparent', color: 'var(--ink-3)' }) }}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ borderRadius: 16, overflowX: 'auto', overflowY: 'hidden', border: '1px solid var(--line)', background: 'var(--bg-1)' }}>
                {profilesLoading ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '80px 0' }}>
                    <Loader2 style={{ width: 20, height: 20, color: 'var(--brand)', animation: 'spin 0.8s linear infinite' }} />
                  </div>
                ) : profilesError ? (
                  <div style={{ padding: 16 }}>
                    <DashboardErrorState
                      title="Não foi possível carregar usuários"
                      description="Verifique as permissões da tabela profiles ou tente sincronizar novamente."
                    />
                  </div>
                ) : filteredProfiles.length === 0 ? (
                  <div style={{ padding: 16 }}>
                    <DashboardEmptyState
                      title="Nenhum usuário encontrado"
                      description="Ajuste os filtros ou crie uma nova conta para liberar acesso aos dashboards."
                    />
                  </div>
                ) : (
                  <div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px,1fr) 130px 180px 180px 90px 90px 112px', gap: 12, padding: '12px 20px', borderBottom: '1px solid var(--line)', background: 'var(--bg-2)', minWidth: 1126 }}>
                      {['Usuário', 'Função', 'Dashboards', 'Fallback nome Pipefy', 'Status', 'Último login', ''].map((h, i) => (
                        <p key={i} style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>{h}</p>
                      ))}
                    </div>
                    {filteredProfiles.map((profile) => {
                      const role = getRoleBadge(profile.functionKey);
                      const isCurrent = profile.id === currentUserId;
                      const isSaving = savingProfileId === profile.id;
                      const isDeleting = deletingProfileId === profile.id;
                      const avBg = profile.avatarColor || deriveAvatarColor(profile.name || profile.email);
                      const expanded = expandedProfileId === profile.id;
                      return (
                        <React.Fragment key={profile.id}>
                          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px,1fr) 130px 180px 180px 90px 90px 112px', gap: 12, padding: '12px 20px', alignItems: 'center', borderBottom: expanded ? 'none' : '1px solid var(--line)', minWidth: 1166 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                              {profile.avatarUrl ? (
                                <Image
                                  src={profile.avatarUrl}
                                  alt={`Foto de ${profile.name || profile.email}`}
                                  width={32}
                                  height={32}
                                  unoptimized
                                  style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover', flexShrink: 0, border: `1px solid ${avBg}` }}
                                />
                              ) : (
                                <div style={{ width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0, background: avBg, color: '#fff' }}>
                                  {getInitials(profile.name || profile.email)}
                                </div>
                              )}
                              <div style={{ minWidth: 0 }}>
                                <p style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--ink-0)' }}>
                                  {profile.name}{isCurrent && <span style={{ marginLeft: 6, fontSize: 9, fontWeight: 400, color: 'var(--ink-3)' }}>(você)</span>}
                                </p>
                                <p style={{ fontSize: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--ink-3)' }}>{profile.email}</p>
                              </div>
                            </div>
                            <select value={profile.functionKey} onChange={(e) => handleManagedFunctionChange(profile.id, e.target.value)} disabled={isCurrent || !canManageUsers}
                              style={{ borderRadius: 8, padding: '6px 8px', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', outline: 'none', cursor: isCurrent || !canManageUsers ? 'not-allowed' : 'pointer', opacity: isCurrent || !canManageUsers ? 0.6 : 1, ...role }}>
                              {FUNCTION_PRESETS.map((preset) => <option key={preset.key} value={preset.key}>{preset.label}</option>)}
                            </select>
                            <button
                              type="button"
                              onClick={() => setExpandedProfileId(expanded ? null : profile.id)}
                              style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center', border: '1px solid var(--line)', borderRadius: 8, padding: '6px 8px', background: expanded ? 'var(--brand-soft)' : 'var(--bg-2)', cursor: 'pointer', textAlign: 'left' }}
                              title="Editar dashboards"
                            >
                              {profile.dashboards.slice(0, 2).map((d) => (
                                <span key={d} style={{ padding: '2px 5px', borderRadius: 4, fontSize: 8, textTransform: 'uppercase', letterSpacing: '0.04em', background: 'var(--bg-3)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}>
                                  {DASHBOARD_LABELS[d]}
                                </span>
                              ))}
                              {profile.dashboards.length > 2 && <span style={{ fontSize: 9, alignSelf: 'center', color: 'var(--ink-3)' }}>+{profile.dashboards.length - 2}</span>}
                            </button>
                            <input
                              value={(profile.pipefyAliases || []).join(', ')}
                              onChange={(e) => handleManagedAliasesChange(profile.id, e.target.value)}
                              disabled={!canManageUsers}
                              placeholder="Opcional"
                              style={{ width: '100%', borderRadius: 8, padding: '6px 8px', fontSize: 10, outline: 'none', background: 'var(--bg-2)', border: '1px solid var(--line)', color: 'var(--ink-1)', opacity: canManageUsers ? 1 : 0.65 }}
                            />
                            <button onClick={() => updateManagedProfile(profile.id, (p) => ({ ...p, active: !p.active }))} disabled={isCurrent || !canManageUsers}
                              style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, fontWeight: 600, textTransform: 'uppercase', background: 'none', border: 'none', cursor: isCurrent || !canManageUsers ? 'not-allowed' : 'pointer', opacity: isCurrent || !canManageUsers ? 0.6 : 1 }}>
                              <span style={{ width: 8, height: 8, borderRadius: '50%', background: profile.active ? 'var(--pos)' : 'var(--neg)', boxShadow: profile.active ? '0 0 6px var(--pos)' : 'none' }} />
                              <span style={{ color: profile.active ? 'var(--pos)' : 'var(--ink-3)' }}>{profile.active ? 'Ativo' : 'Inativo'}</span>
                            </button>
                            <p style={{ fontSize: 10, color: 'var(--ink-3)' }}>{profile.lastSeenAt ? configTimeAgo(profile.lastSeenAt) : 'Nunca'}</p>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                              <button onClick={() => void saveManagedProfile(profile)} disabled={isSaving || isDeleting}
                                style={{ display: 'grid', placeItems: 'center', width: 32, height: 32, borderRadius: 8, color: 'var(--brand)', background: 'var(--brand-soft)', border: '1px solid var(--brand-line)', cursor: isSaving || isDeleting ? 'not-allowed' : 'pointer', opacity: isSaving || isDeleting ? 0.4 : 1 }} title="Salvar alterações">
                                {isSaving ? <Loader2 style={{ width: 14, height: 14, animation: 'spin 0.8s linear infinite' }} /> : <CheckCircle2 style={{ width: 14, height: 14 }} />}
                              </button>
                              <button onClick={() => void deleteManagedProfile(profile)} disabled={isCurrent || !canManageUsers || isSaving || isDeleting}
                                style={{ display: 'grid', placeItems: 'center', width: 32, height: 32, borderRadius: 8, color: 'var(--neg)', background: 'rgba(239,68,68,0.10)', border: '1px solid rgba(239,68,68,0.25)', cursor: isCurrent || !canManageUsers || isSaving || isDeleting ? 'not-allowed' : 'pointer', opacity: isCurrent || !canManageUsers || isSaving || isDeleting ? 0.4 : 1 }} title={isCurrent ? 'Você não pode excluir sua própria conta' : 'Excluir conta'}>
                                {isDeleting ? <Loader2 style={{ width: 14, height: 14, animation: 'spin 0.8s linear infinite' }} /> : <Trash2 style={{ width: 14, height: 14 }} />}
                              </button>
                            </div>
                          </div>
                          {expanded && (
                            <div style={{ minWidth: 1166, padding: '0 20px 16px 20px', borderBottom: '1px solid var(--line)', background: 'var(--bg-1)' }}>
                              <div style={{ border: '1px solid var(--line)', borderRadius: 12, padding: 12, background: 'var(--bg-2)' }}>
                                <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-3)', marginBottom: 10 }}>
                                  {canManageUsers ? 'Dashboards liberados' : 'Configurações de TV liberadas'} para {profile.name}
                                </p>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8 }}>
                                  {editableDashboardKeys.map((dashboard) => {
                                    const checked = profile.dashboards.includes(dashboard);
                                    return (
                                      <label key={dashboard} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 34, padding: '8px 10px', borderRadius: 8, cursor: isCurrent ? 'not-allowed' : 'pointer', opacity: isCurrent ? 0.55 : 1, background: checked ? 'var(--brand-soft)' : 'var(--bg-1)', border: checked ? '1px solid var(--brand-line)' : '1px solid var(--line)', color: checked ? 'var(--ink-0)' : 'var(--ink-2)', fontSize: 11 }}>
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          disabled={isCurrent}
                                          onChange={() => toggleManagedDashboard(profile.id, dashboard)}
                                          style={{ accentColor: '#f59e0b' }}
                                        />
                                        <span>{DASHBOARD_LABELS[dashboard]}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}
              </div>

              {profilesError && <p style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--ink-3)' }}><AlertCircle style={{ width: 14, height: 14 }} /> Detalhe técnico: {profilesError}</p>}
              {profilesMessage && <p style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--pos)' }}><CheckCircle2 style={{ width: 14, height: 14 }} /> {profilesMessage}</p>}
            </div>
          )}

          {configTab === 'usuarios' && !canManageTvConfigAccess && (
            <div style={{ borderRadius: 16, padding: 40, textAlign: 'center', border: '1px solid var(--line)', background: 'var(--bg-1)' }}>
              <Shield style={{ width: 32, height: 32, margin: '0 auto 12px', opacity: 0.3, color: 'var(--ink-3)' }} />
              <p style={{ fontSize: 14, color: 'var(--ink-2)' }}>Você não tem permissão para gerenciar usuários.</p>
            </div>
          )}

          {/* ── PERMISSÕES ── */}
          {configTab === 'permissoes' && canManageUsers && (
            <div style={{ maxWidth: 640, borderRadius: 16, padding: 24, border: '1px solid var(--brand-line)', background: 'var(--brand-soft)' }}>
              <h4 style={{ fontSize: 16, fontWeight: 700, marginBottom: 8, color: 'var(--ink-0)' }}>Criar conta de acesso</h4>
              <p style={{ fontSize: 12, marginBottom: 20, color: 'var(--ink-2)' }}>
                Cria usuário na tabela <code>profiles</code> com função e dashboards definidos por conta.
              </p>

              <form onSubmit={(e) => void createUser(e)} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {[
                  { label: 'Nome do colaborador', type: 'text', value: newUserName, onChange: setNewUserName, placeholder: 'Ex.: João da Silva', required: false },
                  { label: 'Login / E-mail', type: 'email', value: newUserLogin, onChange: setNewUserLogin, placeholder: 'usuario@example.com', required: true },
                  { label: 'Senha', type: 'password', value: newUserPassword, onChange: setNewUserPassword, placeholder: 'mínimo 4 caracteres', required: true },
                ].map(({ label, type, value, onChange, placeholder, required }) => (
                  <div key={label}>
                    <label style={{ display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 6, color: 'var(--ink-3)' }}>{label}</label>
                    <input type={type} value={value} onChange={(e) => onChange(e.target.value)} required={required} minLength={type === 'password' ? 4 : undefined}
                      style={{ width: '100%', borderRadius: 12, padding: '8px 12px', fontSize: 14, outline: 'none', background: 'var(--bg-2)', border: '1px solid var(--line)', color: 'var(--ink-0)' }}
                      placeholder={placeholder} />
                  </div>
                ))}

                <div>
                  <label style={{ display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 6, color: 'var(--ink-3)' }}>Função</label>
                  <select value={newUserFunctionKey} onChange={(e) => { const n = normalizeFunctionKey(e.target.value); setNewUserFunctionKey(n); setNewUserDashboards(getDefaultDashboardsForFunction(n)); }}
                    style={{ width: '100%', borderRadius: 12, padding: '8px 12px', fontSize: 14, outline: 'none', background: 'var(--bg-2)', border: '1px solid var(--line)', color: 'var(--ink-1)' }}>
                    {FUNCTION_PRESETS.map((preset) => <option key={preset.key} value={preset.key}>{preset.label}</option>)}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 8, color: 'var(--ink-3)' }}>Dashboards liberados</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {MANAGEABLE_DASHBOARD_KEYS.map((dk) => (
                      <label key={dk} style={{ display: 'flex', alignItems: 'center', gap: 8, borderRadius: 12, padding: '8px 12px', fontSize: 12, cursor: 'pointer', border: '1px solid var(--line)', background: 'var(--bg-2)', color: 'var(--ink-1)' }}>
                        <input type="checkbox" checked={newUserDashboards.includes(dk)}
                          onChange={() => setNewUserDashboards((current) => { const next = current.includes(dk) ? current.filter((k) => k !== dk) : [...current, dk]; return normalizeDashboardKeys(next); })}
                          style={{ accentColor: '#f59e0b' }} />
                        <span>{DASHBOARD_LABELS[dk]}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {createUserError && <p style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--neg)' }}><AlertCircle style={{ width: 14, height: 14 }} /> {createUserError}</p>}
                {createUserMessage && <p style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--pos)' }}><CheckCircle2 style={{ width: 14, height: 14 }} /> {createUserMessage}</p>}

                <button type="submit" disabled={isCreatingUser}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 16px', borderRadius: 12, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: isCreatingUser ? 'not-allowed' : 'pointer', opacity: isCreatingUser ? 0.5 : 1, background: 'var(--brand)', color: 'var(--brand-ink)', border: 'none' }}>
                  {isCreatingUser ? <Loader2 style={{ width: 14, height: 14, animation: 'spin 0.8s linear infinite' }} /> : <Plus style={{ width: 14, height: 14 }} />}
                  {isCreatingUser ? 'Criando...' : 'Criar conta'}
                </button>
              </form>
            </div>
          )}

          {configTab === 'permissoes' && !canManageUsers && (
            <div style={{ borderRadius: 16, padding: 40, textAlign: 'center', border: '1px solid var(--line)', background: 'var(--bg-1)' }}>
              <Shield style={{ width: 32, height: 32, margin: '0 auto 12px', opacity: 0.3, color: 'var(--ink-3)' }} />
              <p style={{ fontSize: 14, color: 'var(--ink-2)' }}>Apenas administradores podem criar contas.</p>
            </div>
          )}

          {/* ── INTEGRAÇÕES ── */}
          {configTab === 'integracoes' && (
            <div style={{ maxWidth: 920, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <section className="panel p-6">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Link2 style={{ width: 18, height: 18, color: 'var(--brand)' }} />
                    <h4 style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-0)' }}>Integrações operacionais</h4>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      onClick={() => { window.location.href = '/api/google/auth?next=/dashboard/config'; }}
                      style={{ padding: '8px 12px', borderRadius: 10, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: 'pointer', background: 'var(--brand)', color: 'var(--brand-ink)', border: '1px solid var(--brand)' }}
                    >
                      {googleStatus === 'connected' ? 'Reconectar Google' : 'Conectar Google'}
                    </button>
                    {googleStatus === 'connected' && (
                      <button
                        onClick={() => void disconnectGoogle()}
                        disabled={isDisconnectingGoogle}
                        style={{ padding: '8px 12px', borderRadius: 10, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: isDisconnectingGoogle ? 'not-allowed' : 'pointer', opacity: isDisconnectingGoogle ? 0.5 : 1, background: 'var(--bg-2)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}
                      >
                        Desconectar
                      </button>
                    )}
                  </div>
                </div>
                <p style={{ fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.5 }}>
                  Status de leitura das integrações usadas pelos dashboards. Tokens sensíveis continuam no servidor/env ou nas tabelas protegidas.
                </p>
              </section>

              {canManageUsers && (
                <section className="panel p-6">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 16 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <KeyRound style={{ width: 18, height: 18, color: 'var(--brand)' }} />
                        <h4 style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-0)' }}>Meta API</h4>
                      </div>
                      <p style={{ marginTop: 8, fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.5 }}>
                        {metaConfigLoading
                          ? 'Carregando configuração atual...'
                          : metaSettings?.connected
                            ? `Ativa via ${metaSettings.source === 'supabase' ? 'configuração salva' : 'env server'}${metaSettings.tokenPreview ? ` (${metaSettings.tokenPreview})` : ''}.`
                            : 'Nenhum token ativo encontrado.'}
                      </p>
                    </div>
                    <button
                      onClick={() => void loadMetaSettings()}
                      disabled={metaConfigLoading}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 10, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: metaConfigLoading ? 'not-allowed' : 'pointer', opacity: metaConfigLoading ? 0.5 : 1, background: 'var(--bg-2)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}
                    >
                      {metaConfigLoading ? <Loader2 style={{ width: 13, height: 13, animation: 'spin 0.8s linear infinite' }} /> : <RefreshCw style={{ width: 13, height: 13 }} />}
                      Atualizar
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <label style={{ display: 'block' }}>
                        <span style={{ display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 6, color: 'var(--ink-3)' }}>Access token</span>
                        <input
                          type="password"
                          value={metaAccessToken}
                          onChange={(event) => setMetaAccessToken(event.target.value)}
                          placeholder={metaSettings?.hasToken ? 'Novo token Meta' : 'Cole o token Meta'}
                          autoComplete="off"
                          style={{ width: '100%', borderRadius: 12, padding: '10px 12px', fontSize: 13, outline: 'none', ...CONFIG_INPUT_STYLE }}
                        />
                      </label>
                      <label style={{ display: 'block' }}>
                        <span style={{ display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 6, color: 'var(--ink-3)' }}>Ad accounts</span>
                        <textarea
                          value={metaAccountHints}
                          onChange={(event) => setMetaAccountHints(event.target.value)}
                          placeholder="act_123, act_456"
                          rows={3}
                          style={{ width: '100%', resize: 'vertical', borderRadius: 12, padding: '10px 12px', fontSize: 13, outline: 'none', ...CONFIG_INPUT_STYLE }}
                        />
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--ink-2)' }}>
                        <input type="checkbox" checked={metaApiEnabled} onChange={(event) => setMetaApiEnabled(event.target.checked)} />
                        Usar Meta API em tempo real antes do fallback Supabase
                      </label>
                    </div>

                    <div style={{ borderRadius: 12, padding: 14, background: 'var(--bg-2)', border: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div>
                        <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-3)' }}>Status</p>
                        <strong style={{ display: 'block', marginTop: 4, color: metaSettings?.connected ? 'var(--pos)' : 'var(--warn)', fontSize: 14 }}>
                          {metaSettings?.connected ? 'Conectado' : 'Desconectado'}
                        </strong>
                      </div>
                      <div>
                        <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-3)' }}>Fonte</p>
                        <p style={{ marginTop: 4, fontSize: 12, color: 'var(--ink-2)' }}>{metaSettings?.source || 'none'} · {metaApiVersion}</p>
                      </div>
                      <div>
                        <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-3)' }}>Token</p>
                        <p style={{ marginTop: 4, fontSize: 12, color: 'var(--ink-2)' }}>{metaSettings?.tokenPreview || '—'}</p>
                      </div>
                      {metaSettings?.updatedAt && (
                        <div>
                          <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-3)' }}>Atualizado</p>
                          <p style={{ marginTop: 4, fontSize: 12, color: 'var(--ink-2)' }}>{configTimeAgo(metaSettings.updatedAt)}</p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
                    <button
                      onClick={() => void testMetaSettings()}
                      disabled={metaConfigTesting || metaConfigSaving}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 12px', borderRadius: 10, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: metaConfigTesting || metaConfigSaving ? 'not-allowed' : 'pointer', opacity: metaConfigTesting || metaConfigSaving ? 0.5 : 1, background: 'var(--bg-2)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}
                    >
                      {metaConfigTesting ? <Loader2 style={{ width: 13, height: 13, animation: 'spin 0.8s linear infinite' }} /> : null}
                      Testar
                    </button>
                    <button
                      onClick={() => void saveMetaSettings()}
                      disabled={metaConfigSaving || metaConfigTesting}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 12px', borderRadius: 10, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: metaConfigSaving || metaConfigTesting ? 'not-allowed' : 'pointer', opacity: metaConfigSaving || metaConfigTesting ? 0.5 : 1, background: 'var(--brand)', color: 'var(--brand-ink)', border: '1px solid var(--brand)' }}
                    >
                      {metaConfigSaving ? <Loader2 style={{ width: 13, height: 13, animation: 'spin 0.8s linear infinite' }} /> : <CheckCircle2 style={{ width: 13, height: 13 }} />}
                      Salvar Meta API
                    </button>
                    {metaSettings?.source === 'supabase' && (
                      <button
                        onClick={() => void disconnectMetaSettings()}
                        disabled={metaConfigSaving || metaConfigTesting}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 12px', borderRadius: 10, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: metaConfigSaving || metaConfigTesting ? 'not-allowed' : 'pointer', opacity: metaConfigSaving || metaConfigTesting ? 0.5 : 1, background: 'rgba(239,68,68,0.08)', color: 'var(--warn)', border: '1px solid rgba(239,68,68,0.25)' }}
                      >
                        Remover salvo
                      </button>
                    )}
                  </div>

                  {metaConfigError && (
                    <p style={{ marginTop: 12, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--neg)' }}>
                      <AlertCircle style={{ width: 14, height: 14 }} /> {metaConfigError}
                    </p>
                  )}
                  {metaConfigMessage && (
                    <p style={{ marginTop: 12, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--pos)' }}>
                      <CheckCircle2 style={{ width: 14, height: 14 }} /> {metaConfigMessage}
                    </p>
                  )}
                  {metaTestResult && metaTestResult.accounts.length > 0 && (
                    <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
                      {metaTestResult.accounts.slice(0, 5).map((account) => (
                        <div key={account.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '9px 11px', borderRadius: 10, background: 'var(--bg-2)', border: '1px solid var(--line)', fontSize: 11 }}>
                          <strong style={{ color: 'var(--ink-0)' }}>{account.name}</strong>
                          <span style={{ color: 'var(--ink-3)' }}>{account.id}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {integrationStatus.map((item) => (
                  <div key={item.name} className="panel p-5">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                      <h5 style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink-0)' }}>{item.name}</h5>
                      <span
                        style={{
                          padding: '4px 8px',
                          borderRadius: 999,
                          fontSize: 10,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.08em',
                          color: item.ok ? 'var(--pos)' : 'var(--warn)',
                          background: item.ok ? 'rgba(34,197,94,0.1)' : 'rgba(234,179,8,0.1)',
                          border: `1px solid ${item.ok ? 'rgba(34,197,94,0.25)' : 'rgba(234,179,8,0.25)'}`,
                        }}
                      >
                        {item.status}
                      </span>
                    </div>
                    <p style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 10, lineHeight: 1.45 }}>{item.detail}</p>
                  </div>
                ))}
              </div>

              {canManageUsers && (
                <section className="panel p-6">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <RefreshCw style={{ width: 18, height: 18, color: 'var(--brand)' }} />
                        <h4 style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-0)' }}>Forçar Pipefy → Supabase</h4>
                      </div>
                      <p style={{ marginTop: 8, fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.5 }}>
                        Lê os pipes SDR, Closer e Vestibular no Pipefy e atualiza as tabelas de leads usadas pelos dashboards.
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        onClick={() => void runPipefyReconcile(true)}
                        disabled={isPipefySyncing}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 10, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: isPipefySyncing ? 'not-allowed' : 'pointer', opacity: isPipefySyncing ? 0.5 : 1, background: 'var(--bg-2)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}
                      >
                        {isPipefySyncing ? <Loader2 style={{ width: 13, height: 13, animation: 'spin 0.8s linear infinite' }} /> : null}
                        Validar
                      </button>
                      <button
                        onClick={() => void runPipefyReconcile(false)}
                        disabled={isPipefySyncing}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 10, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: isPipefySyncing ? 'not-allowed' : 'pointer', opacity: isPipefySyncing ? 0.5 : 1, background: 'var(--brand)', color: 'var(--brand-ink)', border: '1px solid var(--brand)' }}
                      >
                        {isPipefySyncing ? <Loader2 style={{ width: 13, height: 13, animation: 'spin 0.8s linear infinite' }} /> : null}
                        Forçar sync
                      </button>
                      <button
                        onClick={() => void runPipefyReconcile(false, true)}
                        disabled={isPipefySyncing}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 10, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: isPipefySyncing ? 'not-allowed' : 'pointer', opacity: isPipefySyncing ? 0.5 : 1, background: 'rgba(239, 68, 68, 0.12)', color: 'var(--neg)', border: '1px solid rgba(239, 68, 68, 0.35)' }}
                      >
                        {isPipefySyncing ? <Loader2 style={{ width: 13, height: 13, animation: 'spin 0.8s linear infinite' }} /> : <Trash2 style={{ width: 13, height: 13 }} />}
                        Cruzar e excluir órfãos
                      </button>
                    </div>
                  </div>

                  {pipefySyncError && (
                    <p style={{ marginTop: 12, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--neg)' }}>
                      <AlertCircle style={{ width: 14, height: 14 }} /> {pipefySyncError}
                    </p>
                  )}
                  {pipefySyncMessage && (
                    <p style={{ marginTop: 12, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--pos)' }}>
                      <CheckCircle2 style={{ width: 14, height: 14 }} /> {pipefySyncMessage}
                    </p>
                  )}
                  {pipefySyncResult && (
                    <div style={{ marginTop: 14, display: 'grid', gap: 8 }}>
                      {pipefySyncResult.results.map((row) => (
                        <div key={row.table} style={{ display: 'grid', gridTemplateColumns: '1fr repeat(6, auto)', gap: 12, alignItems: 'center', padding: '10px 12px', borderRadius: 10, background: 'var(--bg-2)', border: '1px solid var(--line)', fontSize: 11 }}>
                          <strong style={{ color: 'var(--ink-0)' }}>{row.table}</strong>
                          <span style={{ color: 'var(--ink-2)' }}>Pipefy {row.fetchedFromPipefy}</span>
                          <span style={{ color: 'var(--ink-2)' }}>Antes {row.existingBefore}</span>
                          <span style={{ color: row.missingBeforeUpsert > 0 ? 'var(--warn)' : 'var(--ink-2)' }}>Novos {row.missingBeforeUpsert}</span>
                          <span style={{ color: row.extraInSupabase > 0 ? 'var(--warn)' : 'var(--ink-2)' }}>Órfãos {row.extraInSupabase}</span>
                          <span style={{ color: pipefySyncResult.dryRun ? 'var(--ink-2)' : 'var(--pos)' }}>Upsert {row.upserted}</span>
                          <span style={{ color: row.deletedMissing > 0 ? 'var(--neg)' : 'var(--ink-2)' }}>Excluídos {row.deletedMissing || 0}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {canManageUsers && (
                <section className="panel p-6">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <RefreshCw style={{ width: 18, height: 18, color: 'var(--brand)' }} />
                        <h4 style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-0)' }}>Forcar GoTo - Supabase</h4>
                      </div>
                      <p style={{ marginTop: 8, fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.5 }}>
                        Sincroniza usuarios, linhas, numeros e chamadas concluidas do GoTo para o historico persistente.
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        onClick={() => void runGoToReconcile(true, 'incremental')}
                        disabled={isGoToSyncing}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 10, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: isGoToSyncing ? 'not-allowed' : 'pointer', opacity: isGoToSyncing ? 0.5 : 1, background: 'var(--bg-2)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}
                      >
                        {isGoToSyncing ? <Loader2 style={{ width: 13, height: 13, animation: 'spin 0.8s linear infinite' }} /> : null}
                        Validar
                      </button>
                      <button
                        onClick={() => void runGoToReconcile(false, 'incremental')}
                        disabled={isGoToSyncing}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 10, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: isGoToSyncing ? 'not-allowed' : 'pointer', opacity: isGoToSyncing ? 0.5 : 1, background: 'var(--brand)', color: 'var(--brand-ink)', border: '1px solid var(--brand)' }}
                      >
                        {isGoToSyncing ? <Loader2 style={{ width: 13, height: 13, animation: 'spin 0.8s linear infinite' }} /> : null}
                        Sync 48h
                      </button>
                      <button
                        onClick={() => void runGoToReconcile(false, 'backfill')}
                        disabled={isGoToSyncing}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 10, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: isGoToSyncing ? 'not-allowed' : 'pointer', opacity: isGoToSyncing ? 0.5 : 1, background: 'var(--bg-2)', color: 'var(--ink-1)', border: '1px solid var(--line)' }}
                      >
                        Backfill 2026
                      </button>
                    </div>
                  </div>

                  {gotoSyncError && (
                    <p style={{ marginTop: 12, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--neg)' }}>
                      <AlertCircle style={{ width: 14, height: 14 }} /> {gotoSyncError}
                    </p>
                  )}
                  {gotoSyncMessage && (
                    <p style={{ marginTop: 12, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--pos)' }}>
                      <CheckCircle2 style={{ width: 14, height: 14 }} /> {gotoSyncMessage}
                    </p>
                  )}
                  {gotoSyncResult && (
                    <div style={{ marginTop: 14, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                      {[
                        ['Chamadas', gotoSyncResult.callsFetched],
                        ['Upserts', gotoSyncResult.callsUpserted],
                        ['Usuarios', gotoSyncResult.usersUpserted],
                        ['Linhas', gotoSyncResult.linesUpserted],
                        ['Numeros', gotoSyncResult.phoneNumbersUpserted],
                        ['Paginas', gotoSyncResult.pagesFetched],
                      ].map(([label, value]) => (
                        <div key={String(label)} style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--bg-2)', border: '1px solid var(--line)', fontSize: 11 }}>
                          <span style={{ color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{label}</span>
                          <strong style={{ display: 'block', marginTop: 4, color: 'var(--ink-0)', fontSize: 16 }}>{String(value)}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

          {/* ── TV ── */}
          {configTab === 'tv' && canOpenTvSettings && <TVSettingsPanel allowedScopes={visibleTvScopes} />}

          {/* ── AUDITORIA ── */}
          {configTab === 'auditoria' && canManageUsers && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 1180 }}>
              <section style={{ borderRadius: 16, padding: 20, border: '1px solid var(--line)', background: 'var(--bg-1)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
                  <div>
                    <h4 style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-0)' }}>Audit logs</h4>
                    <p style={{ marginTop: 4, fontSize: 12, color: 'var(--ink-2)' }}>Eventos server-side de login, sync, usuários, TV, Pipefy, Make, Meta e GoTo.</p>
                  </div>
                  <button
                    onClick={() => void loadAuditLogs()}
                    disabled={auditLoading}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 12px', borderRadius: 10, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: auditLoading ? 'not-allowed' : 'pointer', opacity: auditLoading ? 0.55 : 1, background: 'var(--brand)', color: 'var(--brand-ink)', border: '1px solid var(--brand)' }}
                  >
                    {auditLoading ? <Loader2 style={{ width: 13, height: 13, animation: 'spin 0.8s linear infinite' }} /> : <RefreshCw style={{ width: 13, height: 13 }} />}
                    Atualizar
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8, marginBottom: 14 }}>
                  <select value={auditStatus} onChange={(e) => setAuditStatus(e.target.value)} style={{ borderRadius: 10, padding: '8px 10px', fontSize: 12, outline: 'none', ...CONFIG_INPUT_STYLE }}>
                    <option value="">Todos status</option>
                    <option value="success">success</option>
                    <option value="warning">warning</option>
                    <option value="failure">failure</option>
                    <option value="info">info</option>
                  </select>
                  <input value={auditArea} onChange={(e) => setAuditArea(e.target.value)} placeholder="Área: goto, users..." style={{ borderRadius: 10, padding: '8px 10px', fontSize: 12, outline: 'none', ...CONFIG_INPUT_STYLE }} />
                  <input value={auditAction} onChange={(e) => setAuditAction(e.target.value)} placeholder="Ação contém..." style={{ borderRadius: 10, padding: '8px 10px', fontSize: 12, outline: 'none', ...CONFIG_INPUT_STYLE }} />
                  <input type="date" value={auditFrom} onChange={(e) => setAuditFrom(e.target.value)} style={{ borderRadius: 10, padding: '8px 10px', fontSize: 12, outline: 'none', ...CONFIG_INPUT_STYLE }} />
                  <input type="date" value={auditTo} onChange={(e) => setAuditTo(e.target.value)} style={{ borderRadius: 10, padding: '8px 10px', fontSize: 12, outline: 'none', ...CONFIG_INPUT_STYLE }} />
                </div>

                {auditError && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 10, marginBottom: 12, background: 'rgba(239,68,68,0.08)', color: 'var(--warn)', border: '1px solid rgba(239,68,68,0.25)', fontSize: 12 }}>
                    <AlertCircle style={{ width: 14, height: 14 }} /> {auditError}
                  </div>
                )}

                <div style={{ borderRadius: 12, overflow: 'hidden', border: '1px solid var(--line)' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '150px 130px 160px 110px 1fr 180px', gap: 10, padding: '10px 12px', background: 'var(--bg-2)', borderBottom: '1px solid var(--line)' }}>
                    {['Data', 'Status', 'Área/Ação', 'Ator', 'Alvo/Erro', 'Rota'].map((h) => (
                      <p key={h} style={{ fontSize: 9, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-3)' }}>{h}</p>
                    ))}
                  </div>
                  {auditLoading ? (
                    <div style={{ display: 'flex', justifyContent: 'center', padding: 36 }}>
                      <Loader2 style={{ width: 20, height: 20, color: 'var(--brand)', animation: 'spin 0.8s linear infinite' }} />
                    </div>
                  ) : auditLogs.length === 0 ? (
                    <div style={{ padding: 24 }}>
                      <DashboardEmptyState title="Nenhum evento encontrado" description="Ajuste os filtros ou aguarde novos eventos de uso." />
                    </div>
                  ) : (
                    auditLogs.map((log) => (
                      <div key={log.id} style={{ display: 'grid', gridTemplateColumns: '150px 130px 160px 110px 1fr 180px', gap: 10, padding: '10px 12px', borderBottom: '1px solid var(--line)', alignItems: 'center' }}>
                        <p style={{ fontSize: 11, color: 'var(--ink-2)' }}>{configTimeAgo(log.created_at)}</p>
                        <span style={{ width: 'fit-content', padding: '3px 7px', borderRadius: 999, fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: log.status === 'success' ? 'var(--pos)' : log.status === 'failure' ? 'var(--warn)' : 'var(--ink-2)', background: 'var(--bg-3)', border: '1px solid var(--line)' }}>{log.status}</span>
                        <p style={{ fontSize: 11, color: 'var(--ink-1)' }}>{log.event_area}<br /><span style={{ color: 'var(--ink-3)' }}>{log.event_action}</span></p>
                        <p style={{ fontSize: 11, color: 'var(--ink-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{log.actor_name || log.actor_email || 'Sistema'}</p>
                        <p style={{ fontSize: 11, color: log.error_message ? 'var(--warn)' : 'var(--ink-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{log.error_message || log.target_label || '—'}</p>
                        <p style={{ fontSize: 11, color: 'var(--ink-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{log.request_path || '—'}</p>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          )}

          {/* ── FILTROS PESSOAIS ── */}
          {configTab === 'filtros' && (
            <div style={{ maxWidth: 980 }}>
              <PersonalFiltersPanel embedded />
            </div>
          )}

          {/* ── APARÊNCIA ── */}
          {configTab === 'aparencia' && (
            <div style={{ maxWidth: 480, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ borderRadius: 16, padding: 24, border: '1px solid var(--line)', background: 'var(--bg-1)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
                  <Palette style={{ width: 16, height: 16, color: 'var(--brand)' }} />
                  <h4 style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-0)' }}>Perfil</h4>
                </div>

                {/* Preview */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24, padding: 16, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--bg-2)' }}>
                  {isLoadingProfile ? (
                    <div style={{ width: 56, height: 56, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, background: 'var(--bg-3)' }}>
                      <Loader2 style={{ width: 20, height: 20, color: 'var(--brand)', animation: 'spin 0.8s linear infinite' }} />
                    </div>
                  ) : (
                    <div style={{ position: 'relative', flexShrink: 0, cursor: 'pointer' }} onClick={() => fileInputRef.current?.click()}>
                      {(avatarPreviewUrl || currentAvatarUrl) ? (
                        <Image src={avatarPreviewUrl ?? currentAvatarUrl!} alt="Avatar" width={56} height={56} unoptimized style={{ borderRadius: '50%', objectFit: 'cover', border: `2px solid ${selectedAvatarColor}` }} />
                      ) : (
                        <div style={{ width: 56, height: 56, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 700, background: selectedAvatarColor, color: '#fff' }}>
                          {getInitials(displayName || profileName)}
                        </div>
                      )}
                    </div>
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 14, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--ink-0)' }}>{displayName || profileName || 'Seu nome'}</p>
                    <p style={{ fontSize: 12, marginTop: 2, color: 'var(--ink-3)' }}>{roleTitle}</p>
                    {bio && <p style={{ fontSize: 12, marginTop: 4, fontStyle: 'italic', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--ink-2)' }}>{bio}</p>}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
                    <button onClick={() => fileInputRef.current?.click()}
                      style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8, fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: 'pointer', background: 'var(--bg-3)', border: '1px solid var(--line)', color: 'var(--ink-1)' }}>
                      <Camera style={{ width: 12, height: 12 }} />
                      {avatarPreviewUrl || currentAvatarUrl ? 'Trocar' : 'Adicionar'}
                    </button>
                    {(avatarPreviewUrl || currentAvatarUrl) && (
                      <button onClick={removeAvatar}
                        style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8, fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: 'pointer', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', color: '#f87171' }}>
                        <Trash2 style={{ width: 12, height: 12 }} /> Remover
                      </button>
                    )}
                  </div>
                </div>

                <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }} onChange={handleAvatarFileChange} />

                {!(avatarPreviewUrl || currentAvatarUrl) && (
                  <div style={{ marginBottom: 20 }}>
                    <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 8, color: 'var(--ink-3)' }}>Cor do avatar</p>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {AVATAR_PALETTE.map((color) => (
                        <button key={color} onClick={() => setSelectedAvatarColor(color)}
                          style={{ width: 28, height: 28, borderRadius: '50%', cursor: 'pointer', border: 'none', background: color, outline: selectedAvatarColor === color ? `2px solid ${color}` : '2px solid transparent', outlineOffset: 3, opacity: selectedAvatarColor === color ? 1 : 0.5, transform: selectedAvatarColor === color ? 'scale(1.15)' : 'scale(1)', transition: 'all 0.15s' }} />
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ marginBottom: 16 }}>
                  <label style={{ display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 6, color: 'var(--ink-3)' }}>Nome de exibição</label>
                  <input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={80}
                    style={{ width: '100%', borderRadius: 12, padding: '8px 12px', fontSize: 14, outline: 'none', background: 'var(--bg-2)', border: '1px solid var(--line)', color: 'var(--ink-0)' }}
                    placeholder={profileName || 'Seu nome'} />
                </div>

                <div style={{ marginBottom: 20 }}>
                  <label style={{ display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 6, color: 'var(--ink-3)' }}>Bio / Cargo</label>
                  <input type="text" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={120}
                    style={{ width: '100%', borderRadius: 12, padding: '8px 12px', fontSize: 14, outline: 'none', background: 'var(--bg-2)', border: '1px solid var(--line)', color: 'var(--ink-0)' }}
                    placeholder="Ex.: Gestora Comercial, Vendedor Sênior..." />
                  <p style={{ fontSize: 10, marginTop: 4, textAlign: 'right', color: 'var(--ink-3)' }}>{bio.length}/120</p>
                </div>

                {profileSaveError && <p style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12, color: 'var(--neg)' }}><AlertCircle style={{ width: 14, height: 14, flexShrink: 0 }} /> {profileSaveError}</p>}
                {profileSaveMessage && <p style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12, color: 'var(--pos)' }}><CheckCircle2 style={{ width: 14, height: 14, flexShrink: 0 }} /> {profileSaveMessage}</p>}

                <button onClick={() => void saveProfile()} disabled={isSavingProfile || isLoadingProfile}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 16px', borderRadius: 12, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: isSavingProfile || isLoadingProfile ? 'not-allowed' : 'pointer', opacity: isSavingProfile || isLoadingProfile ? 0.5 : 1, background: 'var(--brand)', color: 'var(--brand-ink)', border: 'none' }}>
                  {isSavingProfile ? <Loader2 style={{ width: 14, height: 14, animation: 'spin 0.8s linear infinite' }} /> : <CheckCircle2 style={{ width: 14, height: 14 }} />}
                  {isSavingProfile ? 'Salvando...' : 'Salvar perfil'}
                </button>
              </div>

              {/* Theme Toggle */}
              <ThemeToggle />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
