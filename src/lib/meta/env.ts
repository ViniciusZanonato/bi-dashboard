export interface MetaApiEnv {
  enabled: boolean;
  token: string;
  accountHints: string;
  hasToken: boolean;
  hasAccountHints: boolean;
}

export function envValue(key: string): string {
  return String(process.env[key] || process.env[`NEXT_PUBLIC_${key}`] || '')
    .replace(/\\r|\\n|\r|\n/g, '')
    .trim();
}

function serverEnvValue(...keys: string[]): string {
  for (const key of keys) {
    const value = String(process.env[key] || '')
      .replace(/\\r|\\n|\r|\n/g, '')
      .trim();
    if (value) return value;
  }
  return '';
}

export function getMetaApiEnv(): MetaApiEnv {
  const enabled = serverEnvValue('META_API_ENABLED').toLowerCase() === 'true';
  const token = serverEnvValue('META_ACCESS_TOKEN', 'META_TOKEN');
  const accountHints = serverEnvValue('META_AD_ACCOUNT_ID');

  return {
    enabled,
    token,
    accountHints,
    hasToken: Boolean(token),
    hasAccountHints: Boolean(accountHints),
  };
}
