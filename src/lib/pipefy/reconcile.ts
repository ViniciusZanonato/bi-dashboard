import { createClient } from '@supabase/supabase-js';

const PIPEFY_GRAPHQL_URL = 'https://app.pipefy.com/graphql';
const PIPE_IDS = {
  SDR: process.env.SDR_PIPE_ID ?? 'your-sdr-pipe-id',
  CLOSER: process.env.CLOSER_PIPE_ID ?? 'your-closer-pipe-id',
  VESTIBULAR: process.env.VESTIBULAR_PIPE_ID ?? 'your-vestibular-pipe-id',
} as const;

const CLOSER_FIELD_IDS = {
  segmento: ['qual_o_segmento_de_atua_o'],
  valor_negociado: ['valor_total_da_negocia_o'],
  forma_pagamento: ['condi_o_de_pagamento_1'],
  curso_final: ['conex_o_de_database', 'curso', 'curso_de_interesse'],
  desconto: ['qual_a_porcentagem_de_desconto_da_negocia_o'],
  resp_financeiro: ['respons_vel_financeiro'],
  condicao_parc: ['condi_o_de_pagamento_2'],
};

// Attribution fields must survive Pipefy field-id drift. We first try canonical ids,
// then normalized names/labels exposed by GraphQL so dashboards can flag real gaps
// instead of masking blank campaign/adset values with fallback origins.
const EXT_ATTRIBUTION_FIELD_IDS = {
  origem: ['origem_do_lead', 'origem do lead'],
  campanha: ['campanha_de_origem', 'campanha de origem'],
  conjunto: [
    'conjunto_de_an_ncios',
    'conjunto_de_anuncios',
    'conjunto de anuncios',
    'conjunto de anúncios',
  ],
} as const;

const VEST_ATTRIBUTION_FIELD_IDS = {
  origem: ['origem_do_lead', 'origem do lead'],
  campanha: ['campanha_de_origem_1', 'campanha_de_origem', 'campanha de origem'],
  conjunto: [
    'conjunto_de_an_ncios_1',
    'conjunto_de_an_ncios',
    'conjunto_de_anuncios',
    'conjunto de anuncios',
    'conjunto de anúncios',
  ],
} as const;

// Map course names to Pipefy label/option IDs for your organization.
const COURSE_LABEL_FALLBACK_IDS: Record<string, string> = {
  'YOUR COURSE NAME': 'your-pipefy-label-id',
};

const FASES_AGENDADA = [
  'REUNIAO AGENDADA', 'REUNIAO REALIZADA', 'CONTATO EFETIVADO', 'GANHO',
  'EM ATENCAO', 'EM NEGOCIACAO', 'CONFIRMOU PARTICIPACAO', 'INSCRICAO REALIZADA',
  'CONTRATO ASSINADO', 'FINANCEIRO REALIZADO', 'BOLETO/LINK ENVIADO', 'NOSHOW',
  'AGENDADO', 'NEGOCIACAO AVANCANDA', 'MATRICULA / PRE-MATRICULA',
];
const FASES_REALIZADA = [
  'REUNIAO REALIZADA', 'GANHO', 'EM ATENCAO', 'EM NEGOCIACAO', 'CONFIRMOU PARTICIPACAO',
  'INSCRICAO REALIZADA', 'CONTRATO ASSINADO', 'FINANCEIRO REALIZADO', 'BOLETO/LINK ENVIADO',
];
const FASES_VENDA = [
  'GANHO', 'CONTRATO ASSINADO', 'INSCRICAO REALIZADA', 'FINANCEIRO REALIZADO',
  'BOLETO/LINK ENVIADO', 'CONFIRMOU PARTICIPACAO', 'MATRICULA / PRE-MATRICULA',
];

interface PipefyCard {
  id?: string | number;
  title?: string;
  created_at?: string;
  updated_at?: string;
  pipe?: { id?: string | number; name?: string };
  current_phase?: { name?: string };
  assignees?: Array<{ name?: string; email?: string }>;
  labels?: Array<{ name?: string }>;
  fields?: Array<{ name?: string; value?: string | null; array_value?: unknown[] | null; field?: { id?: string; label?: string; type?: string } }>;
  phases_history?: Array<{
    phase?: { name?: string };
    firstTimeIn?: string | null;
    lastTimeOut?: string | null;
    duration?: number | null;
  }>;
}

type PipefyField = NonNullable<PipefyCard['fields']>[number];
type PipefyPhaseHistory = NonNullable<PipefyCard['phases_history']>[number];
type CoursePrice = { id: string; name: string; value: string };

interface PipefyPhaseCardsResponse {
  phase: {
    cards: {
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
      edges: Array<{ node: PipefyCard }>;
    };
  } | null;
}

interface ReconcileOptions {
  dryRun?: boolean;
  target?: 'all' | 'extensao' | 'vestibular';
  limitPerPipe?: number;
  pruneMissing?: boolean;
}

interface ReconcileTableResult {
  table: string;
  fetchedFromPipefy: number;
  existingBefore: number;
  missingBeforeUpsert: number;
  extraInSupabase: number;
  upserted: number;
  deletedMissing: number;
}

interface ReconcileResult {
  dryRun: boolean;
  startedAt: string;
  finishedAt: string;
  results: ReconcileTableResult[];
}

function envValue(...keys: string[]) {
  for (const key of keys) {
    const value = process.env[key]?.trim();
    if (value) return value;
  }
  return '';
}

function cleanStr(value: unknown) {
  if (value === null || value === undefined) return '';
  const text = String(value).trim();
  return ['null', 'undefined', '[]', 'None', ';..;', '[]; '].includes(text) ? '' : text;
}

function moneyToNumber(value: unknown) {
  const raw = cleanStr(value).replace(/[^\d,.-]/g, '');
  if (!raw) return 0;
  const hasComma = raw.includes(',');
  const hasDot = raw.includes('.');
  let normalized = raw;
  if (hasComma && hasDot) normalized = raw.lastIndexOf(',') > raw.lastIndexOf('.') ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/,/g, '');
  else if (hasComma) normalized = raw.replace(/\./g, '').replace(',', '.');
  else normalized = raw.replace(/,/g, '');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function percentToNumber(value: unknown) {
  const raw = cleanStr(value).replace(/[^\d,.]/g, '').replace(',', '.');
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 100 ? parsed : 0;
}

function formatMoneyPtBr(value: number) {
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function cleanNome(value: unknown) {
  const text = cleanStr(value);
  if (!text) return '';
  const particles = ['de', 'da', 'do', 'dos', 'das', 'e'];
  return text.split(/\s+/).map((word, index) => {
    const lower = word.toLowerCase();
    if (index > 0 && particles.includes(lower)) return lower;
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }).join(' ').trim();
}

function uniqueText(values: string[]) {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const text = cleanStr(value);
    if (!text) continue;
    const key = normKey(text);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(text);
  }
  return result;
}

function cleanRespList(value: unknown) {
  const text = cleanStr(value);
  if (!text) return [];
  if (text.charAt(0) === '[') {
    try {
      const arr = JSON.parse(text);
      return Array.isArray(arr) ? uniqueText(arr.map(cleanNome)) : [];
    } catch {}
  }
  return uniqueText(
    text
      .split(/\s*(?:;|\|)\s*/)
      .flatMap((part) => part.split(/\s*,\s*/))
      .map(cleanNome)
  );
}

function cleanResp(value: unknown) {
  return cleanRespList(value).join(', ');
}

function cleanEmail(value: unknown) {
  return cleanStr(value).toLowerCase();
}

function assigneeNames(card: PipefyCard) {
  return uniqueText(safeArray<{ name?: string }>(card.assignees).map((assignee) => cleanNome(assignee?.name)));
}

function assigneeEmails(card: PipefyCard) {
  return uniqueText(safeArray<{ email?: string }>(card.assignees).map((assignee) => cleanEmail(assignee?.email)));
}

function cleanCidade(value: unknown) {
  const text = cleanStr(value);
  if (!text || text.length < 2 || /^[;.,\s]+$/.test(text)) return '';
  return text.split(/\s+/).map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ');
}

function normKey(value: unknown) {
  return cleanStr(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}

function inArrayInsensitive(list: string[], value: unknown) {
  const key = normKey(value);
  return list.some((item) => normKey(item) === key);
}

function safeArray<T = unknown>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : [];
}

function getF(fieldMap: Record<string, { v: string; a: unknown[] }>, id: string) {
  return fieldMap[id] || fieldMap[normKey(id)] || { v: '', a: [] };
}

function getFFirst(fieldMap: Record<string, { v: string; a: unknown[] }>, ids: string[]) {
  for (const id of ids) {
    const value = getF(fieldMap, id);
    if (value && (value.v || value.a.length)) return value;
  }
  return { v: '', a: [] };
}

function getCourseConnectorIds(fieldMap: Record<string, { v: string; a: unknown[] }>) {
  const ids = new Set<string>();
  for (const fieldId of CLOSER_FIELD_IDS.curso_final) {
    const field = getF(fieldMap, fieldId);
    for (const value of field.a) {
      const text = cleanStr(value);
      if (text) ids.add(text);
    }
    const direct = cleanStr(field.v);
    if (/^\d+$/.test(direct)) ids.add(direct);
  }
  return [...ids];
}

function courseIdFromLabels(labels: string[]) {
  const normalizedLabels = labels.map(normKey).filter(Boolean);
  for (const [label, id] of Object.entries(COURSE_LABEL_FALLBACK_IDS)) {
    if (normalizedLabels.some((item) => item === label || item.includes(label))) return id;
  }
  return '';
}

function buildFieldMap(card: PipefyCard) {
  const map: Record<string, { v: string; a: unknown[] }> = {};
  for (const item of safeArray<PipefyField>(card.fields)) {
    const payload = {
      v: cleanStr(item.value),
      a: safeArray(item.array_value),
    };
    const keys = new Set<string>();
    [item?.field?.id, item?.name, item?.field?.label].forEach((value) => {
      const raw = cleanStr(value);
      if (!raw) return;
      keys.add(raw);
      const normalized = normKey(raw);
      if (normalized) keys.add(normalized);
    });
    if (keys.size === 0) continue;
    keys.forEach((key) => {
      const existing = map[key];
      if (!existing || (!existing.v && existing.a.length === 0)) {
        map[key] = payload;
      }
    });
  }
  return map;
}

export function mapPipefyAttributionFields(card: PipefyCard, target: 'extensao' | 'vestibular') {
  const fieldMap = buildFieldMap(card);
  const aliases = target === 'extensao' ? EXT_ATTRIBUTION_FIELD_IDS : VEST_ATTRIBUTION_FIELD_IDS;
  return {
    origem_lead: getFFirst(fieldMap, [...aliases.origem]).v,
    campanha_de_origem: getFFirst(fieldMap, [...aliases.campanha]).v,
    conjunto_anuncios: getFFirst(fieldMap, [...aliases.conjunto]).v,
  };
}

function visibleLabels(card: PipefyCard) {
  return safeArray<{ name?: string }>(card.labels)
    .map((label) => cleanStr(label?.name))
    .filter((name) => name && !name.includes('✪') && name !== 'PIPE ANTIGO');
}

function dateOnly(value: unknown) {
  const text = cleanStr(value);
  return text.length > 10 ? text.substring(0, 10) : text;
}

function phasesHistoryJson(card: PipefyCard) {
  const history = safeArray<PipefyPhaseHistory>(card.phases_history).map((phase) => ({
    phase: phase?.phase ? cleanStr(phase.phase.name) || 'Desconhecida' : 'Desconhecida',
    firstTimeIn: phase?.firstTimeIn || null,
    lastTimeOut: phase?.lastTimeOut || null,
    duration: phase?.duration || 0,
  }));
  return history.length ? JSON.stringify(history) : '';
}

function cardToExtRecord(card: PipefyCard, pipeId: string, coursePrices: Map<string, CoursePrice> = new Map()) {
  const fm = buildFieldMap(card);
  const attribution = mapPipefyAttributionFields(card, 'extensao');
  const fase = card.current_phase?.name || '';
  const labels = visibleLabels(card);
  const tentativas = safeArray(getF(fm, 'selecione_as_tentavias').a);
  const followup = safeArray(getF(fm, 'follow_up').a).concat(safeArray(getF(fm, 'sexto_dia_de_contato').a));
  const allAssigneeNames = assigneeNames(card);
  const allAssigneeEmails = assigneeEmails(card);
  let responsavelSdr = cleanResp(getF(fm, 'respons_vel').v);
  if (!responsavelSdr && allAssigneeNames.length) responsavelSdr = allAssigneeNames.join(', ');
  const responsavelCloser = cleanResp(getF(fm, 'quem_vai_ser_respons_vel_por_este_fechamento').v) ||
    (pipeId === PIPE_IDS.CLOSER ? allAssigneeNames.join(', ') : '');
  const assigneeEmail = allAssigneeEmails.join(', ');

  const labelCourseId = pipeId === PIPE_IDS.CLOSER ? courseIdFromLabels(labels) : '';
  const cursoFinalArr = pipeId === PIPE_IDS.CLOSER
    ? uniqueText([...getCourseConnectorIds(fm), labelCourseId])
    : safeArray(getF(fm, 'conex_o_de_database').a).map(String);
  const courseInfo = pipeId === PIPE_IDS.CLOSER ? cursoFinalArr.map((id) => coursePrices.get(id)).find(Boolean) : null;
  const valorNegociado = getFFirst(fm, CLOSER_FIELD_IDS.valor_negociado).v;
  const desconto = getFFirst(fm, CLOSER_FIELD_IDS.desconto).v;
  const courseBaseValue = moneyToNumber(courseInfo?.value);
  const discountedCourseValue = pipeId === PIPE_IDS.CLOSER && courseBaseValue > 0
    ? formatMoneyPtBr(courseBaseValue * (1 - percentToNumber(desconto) / 100))
    : '';
  const labelText = labels.join(', ');

  return {
    card_id: String(card.id || ''),
    pipe: pipeId === PIPE_IDS.SDR ? 'SDR - GERAL' : 'CLOSER - GERAL',
    nome_lead: cleanNome(getF(fm, 'nome_do_lead').v || card.title),
    etapa_atual: fase,
    data_criacao: dateOnly(card.created_at),
    data_atualizacao: dateOnly(card.updated_at),
    responsavel_sdr: responsavelSdr,
    responsavel_sdr_email: pipeId === PIPE_IDS.SDR ? assigneeEmail : '',
    responsavel_closer: responsavelCloser,
    responsavel_closer_email: pipeId === PIPE_IDS.CLOSER ? assigneeEmail : '',
    curso_etiqueta: labelText,
    etiquetas: labelText,
    origem_lead: attribution.origem_lead,
    campanha_de_origem: attribution.campanha_de_origem,
    conjunto_anuncios: attribution.conjunto_anuncios,
    cidade: cleanCidade(getF(fm, 'cidade').v),
    qtd_tentativas: String(tentativas.length),
    tipos_tentativas: tentativas.join(', '),
    followup: followup.join(', '),
    budget_orcamento: getF(fm, 'budget_or_amento').v,
    need_necessidade: getF(fm, 'need_necessidade').v,
    timeline_prazo: getF(fm, 'timeline_prazo').v,
    data_reuniao: getF(fm, 'data_e_hora_da_reuni_o_liga_o').v,
    detalhes_reuniao: getF(fm, 'detalhes_da_reuni_o').v,
    passou_por_agendada: inArrayInsensitive(FASES_AGENDADA, fase) ? 'SIM' : 'NAO',
    passou_por_realizada: inArrayInsensitive(FASES_REALIZADA, fase) ? 'SIM' : 'NAO',
    venda_confirmada: inArrayInsensitive(FASES_VENDA, fase) ? 'SIM' : 'NAO',
    motivo_perda: getF(fm, 'motivo_da_perda').v,
    detalhes_perda: getF(fm, 'detalhes_da_perda').v,
    segmento: getFFirst(fm, CLOSER_FIELD_IDS.segmento).v,
    valor_negociado: valorNegociado || discountedCourseValue,
    forma_pagamento: getFFirst(fm, CLOSER_FIELD_IDS.forma_pagamento).v,
    condicao_parcelamento: getFFirst(fm, CLOSER_FIELD_IDS.condicao_parc).v,
    desconto_percentual: getFFirst(fm, CLOSER_FIELD_IDS.desconto).v,
    responsavel_financeiro: getFFirst(fm, CLOSER_FIELD_IDS.resp_financeiro).v,
    curso_final: cursoFinalArr.length ? String(cursoFinalArr[0]) : '',
    phases_history_json: phasesHistoryJson(card),
  };
}

function cardToVestRecord(card: PipefyCard) {
  const fm = buildFieldMap(card);
  const attribution = mapPipefyAttributionFields(card, 'vestibular');
  const fase = card.current_phase?.name || '';
  const labels = visibleLabels(card);
  const allAssigneeNames = assigneeNames(card);
  const allAssigneeEmails = assigneeEmails(card);
  let responsavel = cleanResp(getF(fm, 'respons_vel_pela_oportunidade').v);
  if (!responsavel && allAssigneeNames.length) responsavel = allAssigneeNames.join(', ');
  const assigneeEmail = allAssigneeEmails.join(', ');
  const tentativas = safeArray(getF(fm, 'tentativa_de_contato').a);

  return {
    card_id: String(card.id || ''),
    pipe: 'VESTIBULAR - INVERNO 2026.2',
    nome_lead: cleanNome(getF(fm, 'nome_do_lead').v || card.title),
    etapa_atual: fase,
    data_criacao: dateOnly(card.created_at),
    data_atualizacao: dateOnly(card.updated_at),
    responsavel,
    responsavel_email: assigneeEmail,
    curso_interesse: getF(fm, 'curso_de_interesse').v || getF(fm, 'curso_de_interesse_1').v,
    curso_final: getF(fm, 'curso_final_decidido').v,
    etiquetas: labels.join(', '),
    origem_lead: attribution.origem_lead,
    campanha_de_origem: attribution.campanha_de_origem,
    conjunto_anuncios: attribution.conjunto_anuncios,
    cidade: cleanCidade(getF(fm, 'cidade_1').v || getF(fm, 'cidade').v),
    qtd_tentativas: String(tentativas.length),
    tipos_tentativas: tentativas.join(', '),
    lead_atendeu: getF(fm, 'o_lead_atendeu').v,
    tipo_visita: getF(fm, 'tipo_de_visita').v,
    data_reuniao_visita: dateOnly(getF(fm, 'data_e_hora_da_visita').v),
    passou_por_agendada: inArrayInsensitive(FASES_AGENDADA, fase) ? 'SIM' : 'NAO',
    venda_confirmada: inArrayInsensitive(FASES_VENDA, fase) ? 'SIM' : 'NAO',
    motivo_perda: getF(fm, 'motivo_da_perda').v,
    observacao_inicial: getF(fm, 'observa_o').v,
    resposta_lead: getF(fm, 'resposta_do_lead').v,
    notas_negociacao: getF(fm, 'campo_aberto_para_descrever_a_negocia_o').v,
    interesse_necessidade: getF(fm, 'principal_interesse_ou_necessidade_do_lead').v,
    data_matricula: getF(fm, 'data_de_matr_cula').v,
    phases_history_json: phasesHistoryJson(card),
  };
}

async function pipefyRequest<T>(token: string, query: string, variables: Record<string, unknown>): Promise<T> {
  const response = await fetch(PIPEFY_GRAPHQL_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, variables }),
  });

  const payload = await response.json();
  if (!response.ok || payload.errors?.length) {
    throw new Error(payload.errors?.[0]?.message || `Pipefy HTTP ${response.status}`);
  }
  return payload.data as T;
}

async function fetchCardById(token: string, cardId: string) {
  const query = `
    query CardById($cardId: ID!) {
      card(id: $cardId) {
        id
        title
        fields { name value array_value field { id label type } }
      }
    }
  `;
  const data = await pipefyRequest<{ card: PipefyCard | null }>(token, query, { cardId });
  return data.card;
}

function extractCoursePrice(card: PipefyCard | null, id: string): CoursePrice | null {
  if (!card) return null;
  const fields = safeArray<PipefyField>(card.fields);
  const valueField = fields.find((field) => {
    const label = normKey(field.field?.label || field.name);
    return label.includes('VALOR TOTAL') || label.includes('VALOR DO CURSO') || label.includes('PRECO');
  });
  const value = cleanStr(valueField?.value);
  if (!value) return null;
  return {
    id,
    name: cleanStr(card.title) || id,
    value,
  };
}

async function fetchCoursePriceMap(token: string, cards: PipefyCard[]) {
  const ids = new Set<string>();
  for (const id of Object.values(COURSE_LABEL_FALLBACK_IDS)) ids.add(id);
  for (const card of cards) {
    const fm = buildFieldMap(card);
    for (const id of getCourseConnectorIds(fm)) ids.add(id);
  }

  const entries = await Promise.all(
    [...ids].map(async (id) => {
      try {
        return extractCoursePrice(await fetchCardById(token, id), id);
      } catch {
        return null;
      }
    }),
  );

  return new Map(entries.filter((entry): entry is CoursePrice => Boolean(entry)).map((entry) => [entry.id, entry]));
}

async function fetchPipePhases(token: string, pipeId: string) {
  const query = `
    query PipePhases($pipeId: ID!) {
      pipe(id: $pipeId) {
        phases { id name }
      }
    }
  `;
  const data = await pipefyRequest<{ pipe: { phases: Array<{ id: string; name: string }> } }>(token, query, { pipeId });
  return data.pipe?.phases ?? [];
}

async function fetchPhaseCards(token: string, phaseId: string, limit?: number) {
  const query = `
    query PhaseCards($phaseId: ID!, $after: String) {
      phase(id: $phaseId) {
        cards(first: 50, after: $after) {
          pageInfo { hasNextPage endCursor }
          edges {
            node {
              id
              title
              created_at
              updated_at
              pipe { id name }
              current_phase { name }
              assignees { name email }
              labels { name }
              fields { value array_value field { id } }
              phases_history {
                phase { name }
                firstTimeIn
                lastTimeOut
                duration
              }
            }
          }
        }
      }
    }
  `;

  const cards: PipefyCard[] = [];
  let after: string | null = null;
  do {
    const data: PipefyPhaseCardsResponse = await pipefyRequest<PipefyPhaseCardsResponse>(token, query, { phaseId, after });

    const page = data.phase?.cards;
    if (!page) break;
    for (const edge of page.edges) {
      cards.push(edge.node);
      if (limit && cards.length >= limit) return cards;
    }
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (after);

  return cards;
}

async function fetchPipeCards(token: string, pipeId: string, limitPerPipe?: number) {
  const phases = await fetchPipePhases(token, pipeId);
  const byId = new Map<string, PipefyCard>();

  for (const phase of phases) {
    const remaining = limitPerPipe ? Math.max(limitPerPipe - byId.size, 0) : undefined;
    if (remaining === 0) break;
    const cards = await fetchPhaseCards(token, phase.id, remaining);
    for (const card of cards) {
      if (card.id) byId.set(String(card.id), card);
    }
  }

  return [...byId.values()];
}

async function selectExistingIds(supabase: any, table: string): Promise<Set<string>> {
  const { data, error } = await supabase.from(table).select('card_id').limit(20000);
  if (error) throw new Error(`Supabase ${table} select error: ${error.message}`);
  return new Set<string>((data ?? []).map((row: any) => String(row.card_id)));
}

async function upsertBatches(supabase: any, table: string, records: Array<Record<string, unknown>>) {
  const batchSize = 500;
  for (let index = 0; index < records.length; index += batchSize) {
    const batch = records.slice(index, index + batchSize);
    const { error } = await supabase.from(table).upsert(batch, { onConflict: 'card_id' });
    if (error) throw new Error(`Supabase ${table} upsert error: ${error.message}`);
  }
}

async function deleteMissingBatches(supabase: any, table: string, ids: string[]) {
  const batchSize = 500;
  for (let index = 0; index < ids.length; index += batchSize) {
    const batch = ids.slice(index, index + batchSize);
    const { error } = await supabase.from(table).delete().in('card_id', batch);
    if (error) throw new Error(`Supabase ${table} delete missing error: ${error.message}`);
  }
}

async function reconcileTable(
  supabase: any,
  table: string,
  records: Array<Record<string, unknown>>,
  dryRun: boolean,
  pruneMissing: boolean,
): Promise<ReconcileTableResult> {
  const existingIds = await selectExistingIds(supabase, table);
  const fetchedIds = new Set<string>(records.map((record) => String(record.card_id)).filter(Boolean));
  const missingBeforeUpsert = [...fetchedIds].filter((id) => !existingIds.has(id)).length;
  const missingInPipefy = [...existingIds].filter((id) => !fetchedIds.has(id));
  const extraInSupabase = missingInPipefy.length;

  if (!dryRun && records.length > 0) {
    const now = new Date().toISOString();
    await upsertBatches(
      supabase,
      table,
      records.map((record) => ({ ...record, synced_at: now, updated_at: now })),
    );
  }

  if (!dryRun && pruneMissing && missingInPipefy.length > 0) {
    await deleteMissingBatches(supabase, table, missingInPipefy);
  }

  return {
    table,
    fetchedFromPipefy: records.length,
    existingBefore: existingIds.size,
    missingBeforeUpsert,
    extraInSupabase,
    upserted: dryRun ? 0 : records.length,
    deletedMissing: !dryRun && pruneMissing ? missingInPipefy.length : 0,
  };
}

export async function reconcilePipefyLeads(options: ReconcileOptions = {}): Promise<ReconcileResult> {
  const startedAt = new Date().toISOString();
  const pipefyToken = envValue('PIPEFY_TOKEN');
  const supabaseUrl = envValue('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL');
  const supabaseKey = envValue('SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SERVICE_KEY');

  if (!pipefyToken) throw new Error('PIPEFY_TOKEN ausente.');
  if (!supabaseUrl || !supabaseKey) throw new Error('Supabase server envs ausentes para reconciliação.');

  const supabase = createClient<any>(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const target = options.target ?? 'all';
  const results: ReconcileTableResult[] = [];

  if (target === 'all' || target === 'extensao') {
    const [sdrCards, closerCards] = await Promise.all([
      fetchPipeCards(pipefyToken, PIPE_IDS.SDR, options.limitPerPipe),
      fetchPipeCards(pipefyToken, PIPE_IDS.CLOSER, options.limitPerPipe),
    ]);
    const coursePrices = await fetchCoursePriceMap(pipefyToken, closerCards);
    const extRecords = [
      ...sdrCards.map((card) => cardToExtRecord(card, PIPE_IDS.SDR, coursePrices)),
      ...closerCards.map((card) => cardToExtRecord(card, PIPE_IDS.CLOSER, coursePrices)),
    ].filter((record) => record.card_id);
    results.push(await reconcileTable(supabase, 'pipefy_leads_extensao', extRecords, Boolean(options.dryRun), Boolean(options.pruneMissing)));
  }

  if (target === 'all' || target === 'vestibular') {
    const vestCards = await fetchPipeCards(pipefyToken, PIPE_IDS.VESTIBULAR, options.limitPerPipe);
    const vestRecords = vestCards.map(cardToVestRecord).filter((record) => record.card_id);
    results.push(await reconcileTable(supabase, 'pipefy_leads_vestibular', vestRecords, Boolean(options.dryRun), Boolean(options.pruneMissing)));
  }

  return {
    dryRun: Boolean(options.dryRun),
    startedAt,
    finishedAt: new Date().toISOString(),
    results,
  };
}
