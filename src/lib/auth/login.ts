export interface AuthLoginProfilePayload {
  [key: string]: unknown;
  id: string;
  email: string;
  login?: string;
  name: string;
  role?: string;
  function_key?: string;
  function_name?: string;
  dashboard_permissions?: string[];
  can_manage_users?: boolean;
}

const getErrorMessage = (payload: unknown) => {
  if (typeof payload === 'string' && payload.trim()) return payload.trim();
  if (payload && typeof payload === 'object') {
    const message = String(
      (payload as { error?: string; message?: string }).error ||
        (payload as { message?: string }).message ||
        ''
    ).trim();
    if (message) return message;
  }
  return 'Falha ao autenticar.';
};

export const loginWithEdgeFunction = async (
  identifier: string,
  password: string
): Promise<AuthLoginProfilePayload | null> => {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  }).catch(() => null);

  if (!response) throw new Error('Não foi possível conectar ao servidor de autenticação.');

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(getErrorMessage(payload));
  if (payload?.ok === false) {
    if (String(payload?.reason || '') === 'invalid_credentials') return null;
    throw new Error(getErrorMessage(payload));
  }

  const profile = payload?.profile;
  if (!profile || typeof profile !== 'object') return null;
  return profile as AuthLoginProfilePayload;
};
