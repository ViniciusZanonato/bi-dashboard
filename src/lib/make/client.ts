type QueryValue = string | number | boolean | null | undefined
type QueryParams = Record<string, QueryValue>

export interface MakeScenario {
  id: number
  name: string
  teamId: number
  isActive: boolean
  isinvalid?: boolean
  isPaused?: boolean
  operations?: number
  dlqCount?: number
  allDlqCount?: number
  folderId?: number | null
  scheduling?: { type?: string | null } | null
  lastEdit?: string
}

export interface MakeDlq {
  id: string
  reason?: string
  created?: string
  resolved?: boolean
  retry?: boolean
  attempts?: number
}

export interface MakeAnalyticsEntry {
  id: number
  name: string
  status?: string
  teamId?: number
  executions?: number
  operations?: number
  errors?: number
  errorRate?: number
}

export interface MakeAnalyticsResponse {
  total?: {
    executions?: number
    operations?: number
    errors?: number
    errorRate?: number
  }
  analytics?: MakeAnalyticsEntry[]
}

export class MakeClient {
  constructor() {}

  private getIpcRenderer() {
    if (typeof window === 'undefined') return null
    return (window as any).ipcRenderer || null
  }

  private async request(endpoint: string, query: QueryParams = {}, method = 'GET', body?: unknown) {
    const ipc = this.getIpcRenderer()
    const normalizeIpcResult = (result: any) => {
      if (result?.__ipc_error) {
        throw new Error(`Make API Error: ${result.status} ${JSON.stringify(result.data || {})}`)
      }
      return result
    }

    if (ipc?.makeApiRequest) {
      const result = await ipc.makeApiRequest({ endpoint, query, method, body })
      return normalizeIpcResult(result)
    }
    if (ipc?.invoke) {
      const result = await ipc.invoke('make-api-request', { endpoint, query, method, body })
      return normalizeIpcResult(result)
    }

    const response = await fetch('/api/make', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ endpoint, query, method, body }),
    }).catch(() => null)

    if (!response) {
      throw new Error('Falha ao conectar ao proxy web do Make.')
    }

    const payload = await response.json().catch(() => ({}))
    if (!response.ok) {
      const message =
        String(payload?.error || payload?.message || '').trim() ||
        `Make API Error ${response.status}`
      throw new Error(message)
    }
    return payload
  }

  async listScenarios(teamId: number): Promise<{ scenarios: MakeScenario[]; pg?: Record<string, unknown> }> {
    return this.request('/api/v2/scenarios', {
      teamId: Number.isFinite(teamId) && teamId > 0 ? teamId : undefined,
      'pg[limit]': 1000,
      'pg[sortBy]': 'operations',
      'pg[sortDir]': 'desc',
    })
  }

  async getTeam(teamId: number): Promise<{ team?: { id: number; name: string; organizationId?: number } }> {
    if (Number.isFinite(teamId) && teamId > 0) {
      return this.request(`/api/v2/teams/${teamId}`)
    }
    return this.request('/api/v2/teams/self')
  }

  async listDlqs(scenarioId: number): Promise<{ dlqs: MakeDlq[] }> {
    return this.request('/api/v2/dlqs', { scenarioId })
  }

  async getAnalytics(
    organizationId: number,
    teamId: number,
    dateFromIso: string,
    dateToIso: string
  ): Promise<MakeAnalyticsResponse> {
    const endpoint = Number.isFinite(organizationId) && organizationId > 0
      ? `/api/v2/analytics/${organizationId}`
      : '/api/v2/analytics/default'
    return this.request(endpoint, {
      teamId,
      'timeframe[dateFrom]': dateFromIso,
      'timeframe[dateTo]': dateToIso,
      'pg[limit]': 200,
      'pg[sortBy]': 'errors',
      'pg[sortDir]': 'desc',
      'pg[returnTotalCount]': true,
    })
  }
}
