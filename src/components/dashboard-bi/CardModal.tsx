import React, { useEffect, useMemo, useState } from 'react'
import { PipefyClient } from '@/lib/pipefy/client'

interface CardModalProps {
  cardId: string
  onClose: () => void
}

type ModalTab = 'pipe' | 'database'

type PipefyField = {
  name?: string
  value?: unknown
  report_value?: unknown
  array_value?: unknown
  filled_at?: string
  updated_at?: string
  phase_field?: {
    id?: string
    label?: string
    phase?: {
      id?: string
      name?: string
    }
  }
}

type PipefyPhaseHistory = {
  phase?: {
    id?: string
    name?: string
  }
  firstTimeIn?: string
  lastTimeOut?: string
  duration?: number
}

type PipefyCard = {
  id: string
  title?: string
  url?: string
  assignees?: Array<{ name?: string }>
  current_phase?: { name?: string; id?: string }
  phases_history?: PipefyPhaseHistory[]
  fields?: PipefyField[]
}

const normalize = (value: unknown) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

const fieldValue = (field: PipefyField) => {
  const raw = field.array_value ?? field.report_value ?? field.value
  if (Array.isArray(raw)) {
    const values = raw
      .map((entry) => String(entry || '').trim())
      .filter(Boolean)
    return values.length ? values.join(' | ') : '—'
  }
  const text = String(raw ?? '').trim()
  return text || '—'
}

const toMillis = (value: unknown) => {
  if (!value) return 0
  const date = new Date(String(value))
  const time = date.getTime()
  return Number.isFinite(time) ? time : 0
}

const formatDateTime = (value: unknown) => {
  const time = toMillis(value)
  if (!time) return '—'
  return new Date(time).toLocaleString('pt-BR')
}

const formatDuration = (seconds: unknown) => {
  const total = Number(seconds)
  if (!Number.isFinite(total) || total <= 0) return '—'
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  if (hours > 0) return `${hours}h ${minutes}min`
  return `${minutes}min`
}

const extractPipeCardId = (value: unknown) => {
  const text = String(value ?? '')
  const directUrl = text.match(/open-cards\/(\d+)/i)
  if (directUrl?.[1]) return directUrl[1]
  const digits = text.match(/\b\d{5,}\b/)
  return digits?.[0] || null
}

const extractPipeCardIds = (value: unknown) => {
  if (Array.isArray(value)) {
    return value
      .map((entry) => extractPipeCardId(entry))
      .filter((entry): entry is string => Boolean(entry))
  }

  const text = String(value ?? '')
  if (!text) return []
  const matches = text.match(/\b\d{5,}\b/g)
  return matches ? Array.from(new Set(matches)) : []
}

const getLeadNameFromCard = (card: PipefyCard | null) => {
  if (!card) return ''
  const fieldMatch = card.fields?.find((field) => {
    const label = normalize(field.name)
    return (
      label.includes('nome completo') ||
      label === 'nome do lead' ||
      label === 'nome'
    )
  })
  const fieldName = fieldMatch ? String(fieldMatch.report_value ?? fieldMatch.value ?? '').trim() : ''
  return fieldName || String(card.title || '').trim()
}

const getPipefyErrorText = (error: unknown) => {
  if (error instanceof Error && error.message.trim()) return error.message.trim()
  try {
    const serialized = JSON.stringify(error)
    if (serialized && serialized !== '{}' && serialized !== 'null') return serialized
  } catch {
    // noop
  }
  return 'Falha ao carregar dados do Pipefy. Verifique se as credenciais do Pipefy estão disponíveis.'
}

const extractDatabaseCardId = (card: PipefyCard | null) => {
  if (!card?.fields?.length) return null

  const contactField = card.fields.find((field) => normalize(field.name) === 'contato')
  if (contactField) {
    const contactIds = extractPipeCardIds(contactField.array_value ?? contactField.value ?? contactField.report_value)
    if (contactIds.length) return contactIds[0]
  }

  const likelyDbField = card.fields.find((field) => {
    const label = normalize(field.name)
    return (
      label.includes('banco') ||
      label.includes('database') ||
      label.includes('id banco') ||
      label.includes('id do banco')
    )
  })

  if (!likelyDbField) return null
  return extractPipeCardId(likelyDbField.report_value ?? likelyDbField.value)
}

export const CardModal: React.FC<CardModalProps> = ({ cardId, onClose }) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('pipe')
  const [pipeCard, setPipeCard] = useState<PipefyCard | null>(null)
  const [databaseCard, setDatabaseCard] = useState<PipefyCard | null>(null)
  const [databaseCardId, setDatabaseCardId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingDatabase, setIsLoadingDatabase] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    const loadCard = async () => {
      setIsLoading(true)
      setErrorMessage(null)
      setPipeCard(null)
      setDatabaseCard(null)
      setDatabaseCardId(null)
      setActiveTab('pipe')

      try {
        const client = new PipefyClient()

        let data: any
        try {
          data = await client.fetchCard(cardId)
        } catch (fetchError) {
          throw fetchError
        }

        const card = data?.card as PipefyCard
        if (cancelled) return
        setPipeCard(card)

        let dbId = extractDatabaseCardId(card)
        if (!dbId) {
          const leadName = getLeadNameFromCard(card)
          if (leadName) {
            const lookup = await client.findDatabaseCardByName(leadName).catch(() => null)
            const foundId = lookup?.findCards?.edges?.[0]?.node?.id
            if (foundId) dbId = String(foundId)
          }
        }

        if (!dbId || dbId === cardId) return

        if (cancelled) return
        setDatabaseCardId(dbId)
        setIsLoadingDatabase(true)
        const dbData = await client.fetchCard(dbId)
        if (cancelled) return
        setDatabaseCard(dbData?.card as PipefyCard)
      } catch (error) {
        if (cancelled) return
        const message = getPipefyErrorText(error)
        console.error('Failed to load card from Pipefy:', message, error)
        setErrorMessage(message)
      } finally {
        if (cancelled) return
        setIsLoading(false)
        setIsLoadingDatabase(false)
      }
    }

    void loadCard()

    return () => {
      cancelled = true
    }
  }, [cardId])

  const tabClass = () => `px-4 py-2 text-[11px] uppercase tracking-widest font-bold rounded-lg border transition-all`
  const tabStyle = (tab: ModalTab): React.CSSProperties => activeTab === tab
    ? { background: 'var(--brand)', color: 'var(--brand-ink)', borderColor: 'var(--brand)' }
    : { color: 'var(--ink-2)', borderColor: 'var(--line)' }

  const hasDatabaseData = useMemo(() => Boolean(databaseCard), [databaseCard])
  const phaseSnapshots = useMemo(() => {
    if (!pipeCard?.phases_history?.length) return []

    const history = [...pipeCard.phases_history].sort((a, b) => toMillis(a.firstTimeIn) - toMillis(b.firstTimeIn))
    const fields = pipeCard.fields || []

    return history.map((entry, index) => {
      const phaseId = String(entry.phase?.id || '')
      const startAt = toMillis(entry.firstTimeIn)
      const nextStart = toMillis(history[index + 1]?.firstTimeIn)
      const endAt = toMillis(entry.lastTimeOut) || nextStart || Date.now()

      const stageFields = fields.filter((field) => {
        if (fieldValue(field) === '—') return false
        return String(field.phase_field?.phase?.id || '') === phaseId
      })

      const updatedFields = fields
        .filter((field) => {
          if (fieldValue(field) === '—') return false
          const updatedAt = toMillis(field.updated_at || field.filled_at)
          if (!updatedAt || !startAt || !endAt) return false
          return updatedAt >= startAt && updatedAt <= endAt
        })
        .sort((a, b) => toMillis(a.updated_at || a.filled_at) - toMillis(b.updated_at || b.filled_at))

      return {
        key: `${phaseId}-${entry.firstTimeIn || index}`,
        phaseName: entry.phase?.name || 'Fase',
        firstTimeIn: entry.firstTimeIn,
        lastTimeOut: entry.lastTimeOut,
        duration: entry.duration,
        stageFields,
        updatedFields
      }
    })
  }, [pipeCard])

  if (!cardId) return null

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-4xl max-h-[92vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200" style={{ background: 'var(--bg-1)', border: '1px solid var(--line-2)' }}>
        {/* Header */}
        <div className="p-6 flex justify-between items-start backdrop-blur-sm" style={{ borderBottom: '1px solid var(--line)', background: 'var(--bg-2)' }}>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded" style={{ color: 'var(--brand)', background: 'var(--brand-soft)', border: '1px solid var(--brand-line)' }}>#{cardId}</span>
              <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--ink-3)' }}>{pipeCard?.current_phase?.name || 'PIPEFY'}</span>
            </div>
            <h2 className="text-xl font-bold" style={{ color: 'var(--ink-0)' }}>{pipeCard?.title || 'Carregando lead...'}</h2>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg transition-colors" style={{ color: 'var(--ink-3)' }}>
            <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="px-6 py-4 flex flex-wrap items-center gap-2" style={{ borderBottom: '1px solid var(--line)', background: 'var(--bg-1)' }}>
          <button type="button" className={tabClass()} style={tabStyle('pipe')} onClick={() => setActiveTab('pipe')}>
            Informações do Pipe
          </button>
          <button type="button" className={tabClass()} style={tabStyle('database')} onClick={() => setActiveTab('database')}>
            Informações do Banco de Dados
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-6 space-y-6">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center h-40 gap-4">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: 'var(--brand)' }}></div>
              <p className="text-sm" style={{ color: 'var(--ink-3)' }}>Buscando dados no Pipefy...</p>
            </div>
          ) : errorMessage ? (
            <div className="rounded-xl p-4" style={{ border: '1px solid oklch(0.65 0.18 25 / 0.3)', background: 'oklch(0.65 0.18 25 / 0.08)' }}>
              <p className="text-sm font-semibold" style={{ color: 'var(--neg)' }}>Não foi possível carregar o card.</p>
              <p className="text-xs mt-1" style={{ color: 'var(--ink-2)' }}>{errorMessage}</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl" style={{ border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
                  <p className="text-[10px] uppercase font-bold mb-1" style={{ color: 'var(--ink-3)' }}>Responsável</p>
                  <p className="text-sm font-medium" style={{ color: 'var(--ink-0)' }}>{pipeCard?.assignees?.[0]?.name || 'Sem responsável'}</p>
                </div>
                <div className="p-4 rounded-xl" style={{ border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
                  <p className="text-[10px] uppercase font-bold mb-1" style={{ color: 'var(--ink-3)' }}>Fase Atual</p>
                  <p className="text-sm font-medium" style={{ color: 'var(--ink-0)' }}>{pipeCard?.current_phase?.name || 'Não informado'}</p>
                </div>
                <div className="p-4 rounded-xl text-right" style={{ border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
                  <p className="text-[10px] uppercase font-bold mb-1" style={{ color: 'var(--ink-3)' }}>Link Pipefy</p>
                  <a href={pipeCard?.url || `https://app.pipefy.com/open-cards/${cardId}`} target="_blank" rel="noopener noreferrer" className="text-sm font-bold hover:underline" style={{ color: 'var(--brand)' }}>
                    Abrir no navegador ↗
                  </a>
                </div>
              </div>

              {activeTab === 'pipe' && (
                <>
                  <section className="space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--ink-3)' }}>Campos do Pipefy</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-y-5 gap-x-8">
                      {pipeCard?.fields?.length ? (
                        pipeCard.fields.map((field, index) => (
                          <div key={`${field.name || 'campo'}-${index}`}>
                            <p className="text-[10px] uppercase font-bold mb-1" style={{ color: 'var(--ink-3)' }}>{field.name || 'Campo'}</p>
                            <p className="text-sm p-2 rounded break-words" style={{ color: 'var(--ink-0)', background: 'var(--bg-3)', border: '1px solid var(--line)' }}>{fieldValue(field)}</p>
                          </div>
                        ))
                      ) : (
                        <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem campos retornados pelo Pipefy.</p>
                      )}
                    </div>
                  </section>

                  <section className="space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--ink-3)' }}>Dados por etapa percorrida</h3>
                    <div className="space-y-3">
                      {phaseSnapshots.length > 0 ? (
                        phaseSnapshots.map((stage) => (
                          <div key={stage.key} className="rounded-xl p-4 space-y-4" style={{ border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[10px] font-black uppercase tracking-widest" style={{ color: 'var(--brand)' }}>{stage.phaseName}</span>
                              <span className="text-[10px] px-2 py-0.5 rounded" style={{ background: 'var(--bg-2)', color: 'var(--ink-2)' }}>
                                Entrada: {formatDateTime(stage.firstTimeIn)}
                              </span>
                              <span className="text-[10px] px-2 py-0.5 rounded" style={{ background: 'var(--bg-2)', color: 'var(--ink-2)' }}>
                                Saída: {formatDateTime(stage.lastTimeOut)}
                              </span>
                              <span className="text-[10px] px-2 py-0.5 rounded" style={{ background: 'var(--bg-2)', color: 'var(--ink-2)' }}>
                                Duração: {formatDuration(stage.duration)}
                              </span>
                            </div>

                            <div>
                              <p className="text-[10px] uppercase tracking-widest mb-2" style={{ color: 'var(--ink-3)' }}>Campos da etapa</p>
                              {stage.stageFields.length > 0 ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                  {stage.stageFields.map((field, index) => (
                                    <div key={`${stage.key}-phase-field-${index}`} className="rounded-lg p-2.5" style={{ border: '1px solid var(--line)', background: 'var(--bg-2)' }}>
                                      <p className="text-[10px] uppercase" style={{ color: 'var(--ink-3)' }}>
                                        {field.phase_field?.label || field.name || 'Campo'}
                                      </p>
                                      <p className="text-xs mt-1 break-words" style={{ color: 'var(--ink-0)' }}>{fieldValue(field)}</p>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-xs italic" style={{ color: 'var(--ink-3)' }}>Sem campos específicos desta etapa.</p>
                              )}
                            </div>

                            <div>
                              <p className="text-[10px] uppercase tracking-widest mb-2" style={{ color: 'var(--ink-3)' }}>Atualizações registradas na etapa</p>
                              {stage.updatedFields.length > 0 ? (
                                <div className="space-y-2">
                                  {stage.updatedFields.map((field, index) => (
                                    <div key={`${stage.key}-updated-field-${index}`} className="rounded-lg p-2.5" style={{ border: '1px solid var(--line)', background: 'var(--bg-2)' }}>
                                      <div className="flex justify-between gap-2 text-[10px] uppercase" style={{ color: 'var(--ink-3)' }}>
                                        <span className="truncate">{field.name || field.phase_field?.label || 'Campo'}</span>
                                        <span>{formatDateTime(field.updated_at || field.filled_at)}</span>
                                      </div>
                                      <p className="text-xs mt-1 break-words" style={{ color: 'var(--ink-0)' }}>{fieldValue(field)}</p>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-xs italic" style={{ color: 'var(--ink-3)' }}>Sem atualização de campo identificada nessa etapa.</p>
                              )}
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem histórico de etapas retornado para este card.</p>
                      )}
                    </div>
                  </section>
                </>
              )}

              {activeTab === 'database' && (
                <section className="space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--ink-3)' }}>Banco de Dados no Pipefy</h3>
                  {isLoadingDatabase ? (
                    <div className="flex items-center gap-3 text-sm" style={{ color: 'var(--ink-2)' }}>
                      <div className="animate-spin rounded-full h-4 w-4 border-b" style={{ borderColor: 'var(--brand)' }} />
                      Buscando card do banco de dados...
                    </div>
                  ) : hasDatabaseData ? (
                    <>
                      <div className="rounded-xl p-4" style={{ border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
                        <p className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--ink-3)' }}>Card do banco</p>
                        <p className="font-semibold mt-1" style={{ color: 'var(--ink-0)' }}>
                          #{databaseCard?.id} — {databaseCard?.title || 'Sem título'}
                        </p>
                        <p className="text-xs mt-1" style={{ color: 'var(--ink-2)' }}>
                          Fase: {databaseCard?.current_phase?.name || 'Não informado'}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-y-5 gap-x-8">
                        {databaseCard?.fields?.length ? (
                          databaseCard.fields.map((field, index) => (
                            <div key={`${field.name || 'db-campo'}-${index}`}>
                              <p className="text-[10px] uppercase font-bold mb-1" style={{ color: 'var(--ink-3)' }}>{field.name || 'Campo'}</p>
                              <p className="text-sm p-2 rounded break-words" style={{ color: 'var(--ink-0)', background: 'var(--bg-3)', border: '1px solid var(--line)' }}>{fieldValue(field)}</p>
                            </div>
                          ))
                        ) : (
                          <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem campos no card do banco de dados.</p>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="rounded-xl p-4" style={{ border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
                      <p className="text-sm" style={{ color: 'var(--ink-2)' }}>
                        Não foi encontrado campo de referência para o banco de dados neste card.
                      </p>
                      <p className="text-xs mt-1" style={{ color: 'var(--ink-3)' }}>
                        {databaseCardId
                          ? `ID detectado: ${databaseCardId}, mas sem retorno do card.`
                          : 'Nenhum ID de banco mapeado nos campos do card principal.'}
                      </p>
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-6 flex justify-end" style={{ borderTop: '1px solid var(--line)', background: 'var(--bg-2)' }}>
          <button onClick={onClose} className="px-5 py-2 text-sm font-bold transition-colors" style={{ color: 'var(--ink-2)' }}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  )
}
