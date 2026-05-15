import 'server-only';

import { cleanMetaAccessToken, resolveMetaAdAccounts } from '@/lib/meta/client';
import { envValue, getMetaApiEnv, type MetaApiEnv } from '@/lib/meta/env';
import { getSupabaseServiceClient } from '@/lib/supabase/server';

export interface StoredMetaIntegrationConfig {
  access_token?: string;
  account_hints?: string;
  enabled?: boolean;
  saved_at?: string;
  saved_by?: string;
}

export interface MetaApiSettingsStatus {
  enabled: boolean;
  hasToken: boolean;
  hasAccountHints: boolean;
  accountHints: string;
  tokenPreview: string;
  source: 'supabase' | 'env' | 'none';
  connected: boolean;
  updatedAt: string;
}

export interface ResolvedMetaApiSettings extends MetaApiEnv {
  source: 'supabase' | 'env' | 'none';
}

const META_SERVICE = 'meta';

function maskToken(token: string) {
  const safe = cleanMetaAccessToken(token);
  if (!safe) return '';
  if (safe.length <= 12) return `${safe.slice(0, 4)}...`;
  return `${safe.slice(0, 6)}...${safe.slice(-4)}`;
}

function normalizeAccountHints(value: string) {
  return String(value || '')
    .split(/[,\n;|]/g)
    .map((item) => item.trim())
    .filter(Boolean)
    .join(',');
}

function toStoredConfig(value: unknown): StoredMetaIntegrationConfig {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as StoredMetaIntegrationConfig)
    : {};
}

export async function getStoredMetaIntegration() {
  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from('user_integrations')
    .select('id,user_id,config,connected,updated_at')
    .eq('service', META_SERVICE)
    .eq('connected', true)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  const config = toStoredConfig((data as { config?: unknown }).config);
  return {
    id: String((data as { id?: unknown }).id || ''),
    userId: String((data as { user_id?: unknown }).user_id || ''),
    connected: Boolean((data as { connected?: unknown }).connected),
    config,
    updatedAt: String((data as { updated_at?: unknown }).updated_at || ''),
  };
}

export async function getResolvedMetaApiSettings(): Promise<ResolvedMetaApiSettings> {
  const stored = await getStoredMetaIntegration().catch(() => null);
  const storedToken = cleanMetaAccessToken(String(stored?.config.access_token || ''));
  if (stored?.connected && storedToken) {
    const accountHints = normalizeAccountHints(String(stored.config.account_hints || ''));
    return {
      enabled: stored.config.enabled !== false,
      token: storedToken,
      accountHints,
      hasToken: true,
      hasAccountHints: Boolean(accountHints),
      source: 'supabase',
    };
  }

  const env = getMetaApiEnv();
  return { ...env, source: env.hasToken ? 'env' : 'none' };
}

export async function getMetaApiSettingsStatus(): Promise<MetaApiSettingsStatus> {
  const stored = await getStoredMetaIntegration().catch(() => null);
  const storedToken = cleanMetaAccessToken(String(stored?.config.access_token || ''));
  if (stored?.connected && storedToken) {
    const accountHints = normalizeAccountHints(String(stored.config.account_hints || ''));
    return {
      enabled: stored.config.enabled !== false,
      hasToken: true,
      hasAccountHints: Boolean(accountHints),
      accountHints,
      tokenPreview: maskToken(storedToken),
      source: 'supabase',
      connected: true,
      updatedAt: stored.updatedAt,
    };
  }

  const env = getMetaApiEnv();
  return {
    enabled: env.enabled,
    hasToken: env.hasToken,
    hasAccountHints: env.hasAccountHints,
    accountHints: env.accountHints,
    tokenPreview: maskToken(env.token),
    source: env.hasToken ? 'env' : 'none',
    connected: env.hasToken,
    updatedAt: '',
  };
}

export async function saveMetaApiSettings(input: {
  userId: string;
  accessToken?: string;
  accountHints?: string;
  enabled?: boolean;
}) {
  const supabase = getSupabaseServiceClient();
  const existingForUser = await supabase
    .from('user_integrations')
    .select('id,config')
    .eq('user_id', input.userId)
    .eq('service', META_SERVICE)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingForUser.error) throw existingForUser.error;

  const latestStored = existingForUser.data ? null : await getStoredMetaIntegration().catch(() => null);
  const targetId = String((existingForUser.data as { id?: unknown } | null)?.id || latestStored?.id || '');
  const existingConfig = toStoredConfig(
    (existingForUser.data as { config?: unknown } | null)?.config ?? latestStored?.config
  );
  const nextToken = input.accessToken === undefined
    ? cleanMetaAccessToken(String(existingConfig.access_token || ''))
    : cleanMetaAccessToken(input.accessToken);
  const nextHints = normalizeAccountHints(input.accountHints ?? String(existingConfig.account_hints || ''));
  const nextConfig: StoredMetaIntegrationConfig = {
    ...existingConfig,
    access_token: nextToken,
    account_hints: nextHints,
    enabled: input.enabled !== false,
    saved_at: new Date().toISOString(),
    saved_by: input.userId,
  };
  const payload = {
    user_id: input.userId,
    service: META_SERVICE,
    config: nextConfig,
    connected: Boolean(nextToken),
    updated_at: new Date().toISOString(),
  };

  if (targetId) {
    const { error } = await supabase
      .from('user_integrations')
      .update(payload)
      .eq('id', targetId);
    if (error) throw error;
    return;
  }

  const { error } = await supabase.from('user_integrations').insert(payload);
  if (error) throw error;
}

export async function disconnectMetaApiSettings(userId: string) {
  const supabase = getSupabaseServiceClient();
  const existingForUser = await supabase
    .from('user_integrations')
    .select('id,config')
    .eq('user_id', userId)
    .eq('service', META_SERVICE)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingForUser.error) throw existingForUser.error;
  const latestStored = existingForUser.data ? null : await getStoredMetaIntegration().catch(() => null);
  const targetId = String((existingForUser.data as { id?: unknown } | null)?.id || latestStored?.id || '');
  if (!targetId) return;

  const config = toStoredConfig((existingForUser.data as { config?: unknown } | null)?.config ?? latestStored?.config);
  const { error } = await supabase
    .from('user_integrations')
    .update({
      connected: false,
      config: {
        account_hints: config.account_hints || '',
        enabled: false,
        disconnected_at: new Date().toISOString(),
        disconnected_by: userId,
      },
      updated_at: new Date().toISOString(),
    })
    .eq('id', targetId);
  if (error) throw error;
}

export async function testMetaApiSettings(input: { accessToken?: string; accountHints?: string }) {
  const resolved = await getResolvedMetaApiSettings();
  const token = cleanMetaAccessToken(input.accessToken ?? resolved.token);
  const accountHints = normalizeAccountHints(input.accountHints ?? resolved.accountHints);
  if (!token) throw new Error('Token Meta ausente.');

  const accounts = await resolveMetaAdAccounts(token, accountHints, { includeInactive: true });
  return {
    accounts,
    accountCount: accounts.length,
    tokenPreview: maskToken(token),
  };
}

export function getMetaApiVersionLabel() {
  return envValue('META_API_VERSION_LABEL') || 'Graph API v25.0';
}
