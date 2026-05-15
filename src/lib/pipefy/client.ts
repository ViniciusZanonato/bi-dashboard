// Configure these with your own Pipefy pipe IDs from your organization.
export const PIPES = {
  MBA_BUSINESS_INTUITION: 'your-pipe-id',
  ESP_ONTOPSICOLOGIA: 'your-pipe-id',
  SDR_GERAL: process.env.SDR_PIPE_ID ?? 'your-sdr-pipe-id',
  CLOSER_GERAL: process.env.CLOSER_PIPE_ID ?? 'your-closer-pipe-id',
  VESTIBULAR_INVERNO: process.env.VESTIBULAR_PIPE_ID ?? 'your-vestibular-pipe-id',
  IMERSAO: 'your-pipe-id',
  BANCO_DADOS_EXTENSAO: 'your-pipe-id',
}

// Configure these with your own Pipefy phase IDs.
export const PHASES = {
  MBA: {
    NOVAS_OPORTUNIDADES: 'your-phase-id',
    CONTATO_1: 'your-phase-id',
    CONTATO_2: 'your-phase-id',
    CONTATO_3: 'your-phase-id',
    REUNIAO_AGENDADA: 'your-phase-id',
    REUNIAO_REALIZADA: 'your-phase-id',
    MATRICULA_REALIZADA: 'your-phase-id',
    PERDIDO: 'your-phase-id',
  },
  SDR_GERAL: {
    NOVAS_OPORTUNIDADES: 'your-phase-id',
    REUNIAO_AGENDADA: 'your-phase-id',
    REUNIAO_REALIZADA: 'your-phase-id',
    GANHO: 'your-phase-id',
    PERDIDO: 'your-phase-id',
  },
  CLOSER_GERAL: {
    REUNIAO_AGENDADA:        'your-phase-id',
    NOSHOW:                  'your-phase-id',
    REUNIAO_REALIZADA:       'your-phase-id',
    EM_ATENCAO:              'your-phase-id',
    EM_NEGOCIACAO:           'your-phase-id',
    CONFIRMOU_PARTICIPACAO:  'your-phase-id',
    INSCRICAO_REALIZADA:     'your-phase-id',
    CONTRATO_ASSINADO:       'your-phase-id',
    FINANCEIRO_REALIZADO:    'your-phase-id',
    BOLETO_LINK_ENVIADO:     'your-phase-id',
    GANHO:                   'your-phase-id',
    PERDIDO:                 'your-phase-id',
  },
  BANCO_DADOS: {
    ATIVO: 'your-phase-id',
    CONCLUIDO: 'your-phase-id',
  },
}

type PipefyDesktopAction =
  | 'graphql'
  | 'fetchCard'
  | 'findDatabaseCardByName'
  | 'createComment'
  | 'moveCardToPhase'
  | 'updateCardField'
  | 'fetchPhaseCards'
  | 'fetchPhaseCardsDetailed'

export class PipefyClient {
  private baseUrl = 'https://app.pipefy.com/graphql'
  private apiProxyUrl = '/api/pipefy'  // Web proxy endpoint

  constructor(private token?: string) {}

  private getIpcRenderer() {
    if (typeof window === 'undefined') return null
    return (window as any).ipcRenderer || null
  }

  private async executeIpcAction(action: PipefyDesktopAction, args: Record<string, unknown>) {
    const ipc = this.getIpcRenderer()
    if (!ipc?.pipefyAction) return null
    return ipc.pipefyAction({ action, args })
  }

  private async request(query: string, variables: any = {}) {
    // Try IPC first (desktop)
    const ipc = this.getIpcRenderer()
    if (ipc?.pipefyAction) {
      try {
        return await this.executeIpcAction('graphql', { query, variables })
      } catch (e) {
        console.warn('[PipefyClient] IPC failed, falling back to API proxy:', e)
      }
    }

    // Fall back to API proxy (web)
    try {
      const response = await fetch(this.apiProxyUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query, variables }),
      })
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }
      
      const result = await response.json()
      if (result.errors) {
        throw new Error(result.errors[0]?.message || 'GraphQL error')
      }
      
      return result.data
    } catch (e) {
      throw new Error(`Falha ao conectar no Pipefy: ${e instanceof Error ? e.message : 'Erro desconhecido'}`)
    }
  }

  async fetchCard(cardId: string) {
    const ipcResult = await this.executeIpcAction('fetchCard', { cardId })
    if (ipcResult) return ipcResult
    const query = `
      query ($cardId: ID!) {
        card(id: $cardId) {
          id title url
          assignees { name email }
          current_phase { name id }
          phases_history { phase { id name } firstTimeIn lastTimeOut duration }
          fields {
            name value report_value array_value filled_at updated_at
            phase_field { id label phase { id name } }
          }
        }
      }
    `
    return this.request(query, { cardId })
  }

  async findDatabaseCardByName(leadName: string, pipeId = PIPES.BANCO_DADOS_EXTENSAO) {
    const ipcResult = await this.executeIpcAction('findDatabaseCardByName', { leadName, pipeId })
    if (ipcResult) return ipcResult

    const search = String(leadName || '').trim().toLowerCase()
    if (!search) return { findCards: { edges: [] } }

    const query = `
      query ($pipeId: ID!) {
        pipe(id: $pipeId) {
          cards {
            edges {
              node {
                id title url
                fields { name value report_value array_value }
              }
            }
          }
        }
      }
    `
    const data = await this.request(query, { pipeId })
    const edges = Array.isArray(data?.pipe?.cards?.edges) ? data.pipe.cards.edges : []
    const matches = edges.filter((edge: any) => {
      const node = edge?.node || {}
      const haystack = [
        node.title,
        ...(Array.isArray(node.fields)
          ? node.fields.flatMap((field: any) => [field?.name, field?.value, field?.report_value, ...(Array.isArray(field?.array_value) ? field.array_value : [])])
          : []),
      ].map((value) => String(value || '').toLowerCase().trim()).filter(Boolean)
      return haystack.some((value) => value.includes(search) || search.includes(value))
    })

    return { findCards: { edges: matches.slice(0, 5) } }
  }

  async moveCardToPhase(cardId: string, phaseId: string) {
    const ipcResult = await this.executeIpcAction('moveCardToPhase', { cardId, phaseId })
    if (ipcResult) return ipcResult
    const query = `
      mutation ($cardId: ID!, $destinationPhaseId: ID!) {
        moveCardToPhase(input: { card_id: $cardId, destination_phase_id: $destinationPhaseId }) {
          card { id title }
        }
      }
    `
    return this.request(query, { cardId, destinationPhaseId: phaseId })
  }

  async createComment(cardId: string, text: string) {
    const ipcResult = await this.executeIpcAction('createComment', { cardId, text })
    if (ipcResult) return ipcResult

    const query = `
      mutation ($cardId: ID!, $text: String!) {
        createComment(input: { card_id: $cardId, text: $text }) {
          comment { id text created_at }
        }
      }
    `
    return this.request(query, { cardId, text })
  }

  async updateCardField(cardId: string, fieldId: string, value: any) {
    const ipcResult = await this.executeIpcAction('updateCardField', { cardId, fieldId, value })
    if (ipcResult) return ipcResult
    const query = `
      mutation ($cardId: ID!, $fieldId: ID!, $value: [String]!) {
        updateCardField(input: { card_id: $cardId, field_id: $fieldId, new_value: $value }) {
          card { id }
        }
      }
    `
    return this.request(query, { cardId, fieldId, value: [String(value)] })
  }

  async fetchPhaseCardsDetailed(phaseId: string) {
    const ipcResult = await this.executeIpcAction('fetchPhaseCardsDetailed', { phaseId })
    if (ipcResult) return ipcResult
    const query = `
      query ($phaseId: ID!) {
        phase(id: $phaseId) {
          cards {
            edges {
              node {
                id title updated_at
                assignees { name email }
                current_phase { id name }
                fields {
                  name value report_value array_value filled_at updated_at
                  phase_field { id label phase { id name } }
                }
              }
            }
          }
        }
      }
    `
    return this.request(query, { phaseId })
  }
}
