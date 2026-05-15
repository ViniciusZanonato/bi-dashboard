export type DashboardKey =
  | 'minhas-informacoes'
  | 'consolidado'
  | 'automacoes'
  | 'goto'
  | 'goto-geral'
  | 'goto-extensao'
  | 'goto-vestibular'
  | 'extensao'
  | 'vestibular'
  | 'marketing'
  | 'contratos'
  | 'config'
  | 'tv-marketing'
  | 'tv-vestibular'
  | 'tv-extensao'
  | 'comercial'

export interface FunctionPreset {
  key: string
  label: string
  defaultDashboards: DashboardKey[]
  canManageUsers?: boolean
}

export const DASHBOARD_KEYS: DashboardKey[] = [
  'minhas-informacoes',
  'consolidado',
  'automacoes',
  'goto-geral',
  'goto-extensao',
  'goto-vestibular',
  'extensao',
  'vestibular',
  'marketing',
  'contratos',
  'config',
  'tv-marketing',
  'tv-vestibular',
  'tv-extensao',
  'comercial'
]

export const LEGACY_DASHBOARD_KEYS: DashboardKey[] = ['goto']

export const GOTO_DASHBOARD_KEYS: DashboardKey[] = ['goto-geral', 'goto-extensao', 'goto-vestibular']
export const TV_CONFIG_DASHBOARD_KEYS: DashboardKey[] = ['tv-marketing', 'tv-vestibular', 'tv-extensao']
export const MANAGEABLE_DASHBOARD_KEYS: DashboardKey[] = DASHBOARD_KEYS

export const DASHBOARD_LABELS: Record<DashboardKey, string> = {
  'minhas-informacoes': 'Minhas Informações',
  consolidado: 'Dashboard Consolidado',
  automacoes: 'Dashboard Automações',
  goto: 'Dashboard GoTo',
  'goto-geral': 'GoTo · Geral',
  'goto-extensao': 'GoTo · Extensão',
  'goto-vestibular': 'GoTo · Vestibular',
  extensao: 'Dashboard Extensão',
  vestibular: 'Dashboard Vestibular',
  marketing: 'Dashboard Marketing',
  contratos: 'Dashboard Contratos',
  config: 'Configurações',
  'tv-marketing': 'Config TV · Marketing',
  'tv-vestibular': 'Config TV · Vestibular',
  'tv-extensao': 'Config TV · Extensão',
  comercial: 'Diretoria Comercial'
}

// Aliases de nomes pessoais (andre, rafael, douglas, eduardo) foram removidos por
// segurança — identificadores de acesso devem referenciar cargos, não indivíduos.
const FUNCTION_ALIASES: Record<string, 'admin' | 'gestor' | 'colaborador'> = {
  admin: 'admin',
  administrador: 'admin',
  gestor: 'gestor',
  gestor_comercial: 'gestor',
  gestor_vestibular: 'gestor',
  gestor_marketing: 'gestor',
  diretor_comercial: 'gestor',
  colaborador: 'colaborador',
  analista_operacoes: 'colaborador'
}

// Aliases de nomes pessoais foram removidos por segurança — roles legadas baseadas
// em nome próprio não devem conceder acesso elevado a novos usuários.
const LEGACY_ROLE_TO_FUNCTION: Record<string, string> = {
  admin: 'admin',
}

export const FUNCTION_PRESETS: FunctionPreset[] = [
  {
    key: 'admin',
    label: 'Admin',
    defaultDashboards: ['minhas-informacoes', 'consolidado', 'automacoes', 'goto-geral', 'goto-extensao', 'goto-vestibular', 'extensao', 'vestibular', 'marketing', 'contratos', 'config', 'tv-marketing', 'tv-vestibular', 'tv-extensao', 'comercial'],
    canManageUsers: true
  },
  {
    key: 'gestor',
    label: 'Gestor',
    defaultDashboards: ['minhas-informacoes', 'consolidado', 'goto-geral', 'goto-extensao', 'goto-vestibular', 'extensao', 'vestibular', 'marketing', 'config', 'comercial']
  },
  {
    key: 'colaborador',
    label: 'Colaborador',
    defaultDashboards: ['minhas-informacoes', 'config']
  }
]

const dashboardSet = new Set<DashboardKey>([...DASHBOARD_KEYS, ...LEGACY_DASHBOARD_KEYS])
const functionPresetMap = new Map(FUNCTION_PRESETS.map((preset) => [preset.key, preset]))
const unique = <T,>(items: T[]) => Array.from(new Set(items))

const toBool = (value: unknown) => {
  if (typeof value === 'boolean') return value
  const normalized = String(value || '').trim().toLowerCase()
  return ['1', 'true', 'yes', 'sim'].includes(normalized)
}

const parseDashboardString = (value: string) => {
  const trimmed = value.trim()
  if (!trimmed) return []

  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const parsed = JSON.parse(trimmed)
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim().toLowerCase())
      }
    } catch {
      // noop
    }
  }

  return trimmed
    .split(/[,;|]/g)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
}

const parseDashboardSource = (value: unknown): DashboardKey[] => {
  if (Array.isArray(value)) return normalizeDashboardKeys(value)
  if (typeof value === 'string') return normalizeDashboardKeys(parseDashboardString(value))
  if (value && typeof value === 'object') {
    if ('dashboards' in value) return parseDashboardSource((value as { dashboards?: unknown }).dashboards)
    const activeKeys = Object.entries(value as Record<string, unknown>)
      .filter(([, flag]) => Boolean(flag))
      .map(([key]) => key)
    return normalizeDashboardKeys(activeKeys)
  }
  return []
}

const prettifyKey = (value: string) =>
  value
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase())

export const normalizeFunctionKey = (value: string) => {
  const normalized = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  if (!normalized) return 'colaborador'
  return FUNCTION_ALIASES[normalized] || 'colaborador'
}

export const normalizeDashboardKeys = (values: unknown[]): DashboardKey[] => {
  const expanded = values.flatMap((value) => {
    const normalized = String(value || '').trim().toLowerCase()
    if (normalized === 'goto') return GOTO_DASHBOARD_KEYS
    return [normalized]
  })
  const mapped = expanded
    .filter((value): value is DashboardKey => dashboardSet.has(value as DashboardKey))
    .filter((value) => value !== 'goto')
  return unique(mapped)
}

export const hasAnyGoToDashboard = (dashboards: DashboardKey[]) =>
  dashboards.some((dashboard) => GOTO_DASHBOARD_KEYS.includes(dashboard))

export const hasAnyTvConfigDashboard = (dashboards: DashboardKey[]) =>
  dashboards.some((dashboard) => TV_CONFIG_DASHBOARD_KEYS.includes(dashboard))

export const getDefaultDashboardsForFunction = (functionKey: string): DashboardKey[] => {
  const normalized = normalizeFunctionKey(functionKey)
  const preset = functionPresetMap.get(normalized)
  if (preset) return [...preset.defaultDashboards]
  return ['config']
}

export const getFunctionLabel = (functionKey: string) => {
  const normalized = normalizeFunctionKey(functionKey)
  const preset = functionPresetMap.get(normalized)
  if (preset) return preset.label
  return prettifyKey(normalized)
}

export const serializeRoleAccess = (functionKey: string, dashboards: DashboardKey[]) => {
  const normalizedFunction = normalizeFunctionKey(functionKey)
  const normalizedDashboards = normalizeDashboardKeys(dashboards)
  const persistedDashboards = normalizedDashboards.length > 0 ? normalizedDashboards : getDefaultDashboardsForFunction(normalizedFunction)
  return `${normalizedFunction}#${persistedDashboards.join(',')}`
}

const parseRoleValue = (roleValue: unknown) => {
  const raw = String(roleValue || '').trim().toLowerCase()
  if (!raw) return { roleToken: '', dashboards: [] as DashboardKey[] }
  const [tokenRaw, dashboardsRaw] = raw.split('#', 2)
  const roleToken = normalizeFunctionKey(LEGACY_ROLE_TO_FUNCTION[tokenRaw] || tokenRaw)
  const dashboards = dashboardsRaw ? normalizeDashboardKeys(parseDashboardString(dashboardsRaw)) : []
  return { roleToken, dashboards }
}

export interface ResolvedProfileAccess {
  functionKey: string
  functionLabel: string
  dashboards: DashboardKey[]
  canManageUsers: boolean
}

export const resolveProfileAccess = (profileRow: Record<string, unknown>): ResolvedProfileAccess => {
  const parsedRole = parseRoleValue(profileRow.role)
  const functionKeyCandidates = [
    profileRow.function_key,
    profileRow.function,
    profileRow.role_key,
    parsedRole.roleToken
  ]
    .map((value) => normalizeFunctionKey(String(value || '')))
    .filter(Boolean)
  const functionKey = functionKeyCandidates[0] || 'colaborador'

  const dashboardCandidates = [
    profileRow.dashboard_permissions,
    profileRow.allowed_dashboards,
    profileRow.dashboards,
    profileRow.permissions
  ]

  let dashboards = [] as DashboardKey[]
  for (const candidate of dashboardCandidates) {
    const parsed = parseDashboardSource(candidate)
    if (parsed.length > 0) { dashboards = parsed; break }
  }

  if (dashboards.length === 0) {
    dashboards = parsedRole.dashboards.length > 0 ? parsedRole.dashboards : getDefaultDashboardsForFunction(functionKey)
  }

  const functionLabelCandidates = [
    profileRow.function_name,
    profileRow.job_title,
    profileRow.position,
    profileRow.cargo,
    profileRow.role_name
  ]
    .map((value) => String(value || '').trim())
    .filter(Boolean)

  const functionLabel = functionLabelCandidates[0] || getFunctionLabel(functionKey)

  const canManageUsers =
    functionPresetMap.get(functionKey)?.canManageUsers === true ||
    toBool(profileRow.is_admin) ||
    toBool(profileRow.can_manage_users) ||
    String(profileRow.permissions || '').toLowerCase().includes('manage_users')

  return {
    functionKey,
    functionLabel,
    dashboards: normalizeDashboardKeys(dashboards),
    canManageUsers
  }
}
