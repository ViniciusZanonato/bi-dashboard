/**
 * Google Sheets Client
 * Fetches data from public Google Sheets as CSV and parses it into JSON.
 */

type AllowedSheet =
  | 'extensao_leads'
  | 'leads_sdr'
  | 'leads_vestibular'
  | 'config'
  | 'analytics_meta'
  | 'analytics_meta_campaigns';

const MAX_CSV_BYTES = 15 * 1024 * 1024; // 15MB limit (increased slightly)
const HEADER_RECOVERY_MIN_LENGTH = 4;

const SHEET_HEADER_ALIASES: Record<AllowedSheet, Record<string, string>> = {
  extensao_leads: {
    card_id: 'card_id',
    pipe: 'pipe',
    nome_lead: 'nome_lead',
    etapa_atual: 'etapa_atual',
    data_criacao: 'data_criacao',
    data_atualizacao: 'data_atualizacao',
    responsavel_sdr: 'responsavel_sdr',
    responsavel_closer: 'responsavel_closer',
    curso_etiqueta: 'curso_etiqueta',
    etiquetas: 'etiquetas',
    labels: 'etiquetas',
    tags: 'etiquetas',
    origem_lead: 'origem_lead',
    campanha_de_origem: 'campanha_de_origem',
    conjunto_anuncios: 'conjunto_anuncios',
    cidade: 'cidade',
    qtd_tentativas: 'qtd_tentativas',
    tipos_tentativas: 'tipos_tentativas',
    followup: 'followup',
    budget_orcamento: 'budget_orcamento',
    need_necessidade: 'need_necessidade',
    timeline_prazo: 'timeline_prazo',
    data_reuniao: 'data_reuniao',
    detalhes_reuniao: 'detalhes_reuniao',
    passou_por_agendada: 'passou_por_agendada',
    passou_por_realizada: 'passou_por_realizada',
    venda_confirmada: 'venda_confirmada',
    motivo_perda: 'motivo_perda',
    detalhes_perda: 'detalhes_perda',
    segmento: 'segmento',
    nome_segmento: 'segmento',
    segmento_nome: 'segmento',
    valor_negociado: 'valor_negociado',
    forma_pagamento: 'forma_pagamento',
    condicao_parcelamento: 'condicao_parcelamento',
    desconto_percentual: 'desconto_percentual',
    responsavel_financeiro: 'responsavel_financeiro',
    curso_final: 'curso_final'
  },
  leads_sdr: {
    card_id: 'card_id',
    nome_lead: 'nome_lead',
    etapa_atual: 'etapa_atual',
    origem_lead: 'origem_lead',
    campanha_de_origem: 'campanha_de_origem'
  },
  leads_vestibular: {
    card_id: 'card_id',
    pipe: 'pipe',
    nome_lead: 'nome_lead',
    etapa_atual: 'etapa_atual',
    data_criacao: 'data_criacao',
    data_atualizacao: 'data_atualizacao',
    responsavel: 'responsavel',
    curso_interesse: 'curso_interesse',
    curso_final: 'curso_final',
    etiquetas: 'etiquetas',
    labels: 'etiquetas',
    tags: 'etiquetas',
    origem_lead: 'origem_lead',
    campanha_de_origem: 'campanha_de_origem',
    conjunto_anuncios: 'conjunto_anuncios',
    cidade: 'cidade',
    qtd_tentativas: 'qtd_tentativas',
    tipos_tentativas: 'tipos_tentativas',
    lead_atendeu: 'lead_atendeu',
    tipo_visita: 'tipo_visita',
    data_reuniao_visita: 'data_reuniao_visita',
    passou_por_agendada: 'passou_por_agendada',
    venda_confirmada: 'venda_confirmada',
    motivo_perda: 'motivo_perda',
    observacao_inicial: 'observacao_inicial',
    resposta_lead: 'resposta_lead',
    notas_negociacao: 'notas_negociacao',
    interesse_necessidade: 'interesse_necessidade',
    data_matricula: 'data_matricula',
    phases_history_json: 'phases_history_json'
  },
  config: {
    param: 'param',
    value: 'value',
    descricao: 'descricao',
    ultima_atualizacao: 'ultima_atualizacao'
  },
  analytics_meta: {
    data_inicio: 'data_inicio',
    date_start: 'data_inicio',
    data_fim: 'data_fim',
    date_stop: 'data_fim',
    data: 'data',
    date: 'data',
    conta_id: 'conta_id',
    account_id: 'conta_id',
    conta_nome: 'conta_nome',
    account_name: 'conta_nome',
    campanha_id: 'campanha_id',
    id_campanha: 'id_campanha',
    campaign_id: 'campanha_id',
    nome_da_campanha: 'campanha_nome',
    campanha: 'campanha_nome',
    campaign: 'campanha_nome',
    campanha_nome: 'campanha_nome',
    campaign_name: 'campanha_nome',
    conjunto_id: 'conjunto_id',
    adset_id: 'conjunto_id',
    conjunto_nome: 'conjunto_nome',
    conjunto_anuncios: 'conjunto_anuncios',
    conjunto_de_anuncios: 'conjunto_nome',
    adset_name: 'conjunto_nome',
    ad_set: 'conjunto_anuncios',
    anuncio_id: 'anuncio_id',
    ad_id: 'anuncio_id',
    anuncio_nome: 'anuncio_nome',
    ad_name: 'anuncio_nome',
    objetivo: 'objetivo',
    objective: 'objetivo',
    otimizacao: 'otimizacao',
    optimization_goal: 'otimizacao',
    plataforma: 'plataforma',
    publisher_platform: 'plataforma',
    impressoes: 'impressoes',
    impressions: 'impressoes',
    alcance: 'alcance',
    reach: 'alcance',
    frequencia: 'frequencia',
    frequency: 'frequencia',
    cliques: 'cliques',
    clicks: 'cliques',
    cliques_link: 'cliques_link',
    inline_link_clicks: 'cliques_link',
    cliques_saida: 'cliques_saida',
    ctr: 'ctr',
    ctr_percent: 'ctr',
    ctr_percentual: 'ctr',
    ctr_link_percent: 'ctr_link',
    inline_link_click_ctr: 'ctr_link',
    cpc_r: 'cpc',
    cpc: 'cpc',
    cpm_r: 'cpm',
    cpm: 'cpm',
    investimento_r: 'investimento',
    investimentor: 'investimento',
    investimento: 'investimento',
    spend: 'investimento',
    gasto: 'investimento',
    investimento_social: 'investimento_social',
    social_spend: 'investimento_social',
    landing_page_views: 'landing_page_views',
    landing_page_view: 'landing_page_views',
    leads_meta: 'leads_meta',
    leads: 'leads',
    compras: 'compras',
    purchases: 'compras',
    valor_compras: 'valor_compras',
    purchase_value: 'valor_compras',
    cpl_r: 'cpl',
    cpl: 'cpl',
    cpa_compra: 'cpa_compra',
    roas: 'roas',
    video_plays: 'video_plays',
    video_25: 'video_25',
    video_50: 'video_50',
    video_75: 'video_75',
    video_95: 'video_95',
    video_100: 'video_100',
    thruplays: 'thruplays',
    acoes_json: 'acoes_json',
    custos_acoes_json: 'custos_acoes_json',
    valores_acoes_json: 'valores_acoes_json',
    chave_linha: 'chave_linha',
    extraido_em: 'extraido_em',
    campanha_status: 'campanha_status',
    campaign_status: 'campanha_status',
    status: 'campanha_status',
    campanha_effective_status: 'campanha_effective_status',
    campaign_effective_status: 'campanha_effective_status',
    effective_status: 'campanha_effective_status',
    campanha_configured_status: 'campanha_configured_status',
    campaign_configured_status: 'campanha_configured_status',
    configured_status: 'campanha_configured_status'
  },
  analytics_meta_campaigns: {
    conta_id: 'conta_id',
    account_id: 'conta_id',
    conta_nome: 'conta_nome',
    account_name: 'conta_nome',
    campanha_id: 'campanha_id',
    campaign_id: 'campanha_id',
    id: 'campanha_id',
    campanha_nome: 'campanha_nome',
    campaign_name: 'campanha_nome',
    name: 'campanha_nome',
    campanha_status: 'campanha_status',
    campaign_status: 'campanha_status',
    status: 'campanha_status',
    campanha_effective_status: 'campanha_effective_status',
    campaign_effective_status: 'campanha_effective_status',
    effective_status: 'campanha_effective_status',
    campanha_configured_status: 'campanha_configured_status',
    campaign_configured_status: 'campanha_configured_status',
    configured_status: 'campanha_configured_status',
    objetivo: 'objetivo',
    objective: 'objetivo',
    criado_em: 'criado_em',
    created_time: 'criado_em',
    atualizado_em: 'atualizado_em',
    updated_time: 'atualizado_em',
    extraido_em: 'extraido_em'
  }
};

function getExpectedHeaders(sheetName: AllowedSheet) {
  return Array.from(new Set(Object.values(SHEET_HEADER_ALIASES[sheetName])));
}

function normalizeSheetId(rawId: string) {
  const trimmed = rawId.trim();
  const match = trimmed.match(/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  const extracted = match ? match[1] : trimmed;

  // Defensive fix for IDs pasted with an extra leading "G".
  // Real Google Sheet IDs in this app start with "1...".
  if (extracted.startsWith('G1') && extracted.length > 30) {
    return extracted.slice(1);
  }

  return extracted;
}

const SHEET_GIDS: Record<AllowedSheet, string | null> = {
  extensao_leads: '578633882',
  leads_vestibular: '1297390965',
  leads_sdr: null,
  config: null,
  analytics_meta: '621478257',
  analytics_meta_campaigns: '1814702850'
};

function getCsvUrls(rawSheetId: string, sheetName: AllowedSheet) {
  const normalized = normalizeSheetId(rawSheetId);
  const candidates = [normalized];

  if (normalized.startsWith('G') && normalized.length > 30) {
    candidates.push(normalized.slice(1));
  }

  return candidates.map((sheetId) => {
    const gid = SHEET_GIDS[sheetName];
    const baseUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv`;
    return gid 
      ? `${baseUrl}&gid=${gid}`
      : `${baseUrl}&sheet=${encodeURIComponent(sheetName)}`;
  });
}

function resolveSheetId() {
  return String(process.env.GOOGLE_SHEETS_ID || process.env.GOOGLE_SHEET_ID || '').trim();
}

type RawSheetRow = Record<string, string>;

function normalizeHeaderToken(raw: string) {
  return String(raw || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function canonicalizeHeader(raw: string, sheetName: AllowedSheet) {
  const normalized = normalizeHeaderToken(raw);
  if (!normalized) return '';

  const aliases = SHEET_HEADER_ALIASES[sheetName];
  if (aliases[normalized]) {
    return aliases[normalized];
  }

  const aliasKeys = Object.keys(aliases).sort((a, b) => b.length - a.length);
  for (const key of aliasKeys) {
    if (key.length < HEADER_RECOVERY_MIN_LENGTH) continue;
    if (
      normalized === key ||
      normalized.endsWith(`_${key}`) ||
      normalized.startsWith(`${key}_`) ||
      normalized.includes(`_${key}_`)
    ) {
      return aliases[key];
    }
  }

  return normalized;
}

function scoreHeaderRow(cells: string[], expectedHeaders: string[], sheetName: AllowedSheet) {
  const normalizedCells = cells.map((cell) => canonicalizeHeader(cell, sheetName)).filter(Boolean);
  const normalizedSet = new Set(normalizedCells);
  const expectedHits = expectedHeaders.reduce((acc, header) => acc + (normalizedSet.has(header) ? 1 : 0), 0);
  return expectedHits;
}

function detectHeaderRow(lines: string[][], sheetName: AllowedSheet) {
  const expectedHeaders = getExpectedHeaders(sheetName);
  let bestIndex = 0;
  let bestScore = -1;

  for (let i = 0; i < lines.length; i++) {
    const row = lines[i];
    const nonEmpty = row.filter((cell) => String(cell || '').trim().length > 0).length;
    if (nonEmpty === 0) continue;

    const score = scoreHeaderRow(row, expectedHeaders, sheetName);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  // Fallback for unexpected sheets: first reasonably populated row.
  if (bestScore <= 0) {
    for (let i = 0; i < lines.length; i++) {
      const nonEmpty = lines[i].filter((cell) => String(cell || '').trim().length > 0).length;
      if (nonEmpty >= 2) return i;
    }
    return 0;
  }

  return bestIndex;
}

function parseStackedConfigRows(headerLine: string[]): RawSheetRow[] {
  const columns = headerLine.map((cell) =>
    String(cell || '')
      .split(/\r?\n/)
      .map((value) => value.trim())
      .filter(Boolean)
  );

  if (columns.length < 2) return [];

  const paramHeader = canonicalizeHeader(columns[0]?.[0] || '', 'config');
  const valueHeader = canonicalizeHeader(columns[1]?.[0] || '', 'config');
  const descriptionHeader = canonicalizeHeader(columns[2]?.[0] || '', 'config');
  const updatedHeader = canonicalizeHeader(columns[3]?.[0] || '', 'config');

  if (paramHeader !== 'param' || valueHeader !== 'value') {
    return [];
  }

  const rowCount = Math.max(...columns.map((column) => column.length), 1) - 1;
  const rows: RawSheetRow[] = [];

  for (let index = 0; index < rowCount; index++) {
    const row: RawSheetRow = {
      [paramHeader]: columns[0]?.[index + 1] || '',
      [valueHeader]: columns[1]?.[index + 1] || ''
    };

    if (descriptionHeader) {
      row[descriptionHeader] = columns[2]?.[index + 1] || '';
    }

    if (updatedHeader) {
      row[updatedHeader] = columns[3]?.[index + 1] || '';
    }

    if (Object.values(row).some((value) => String(value || '').trim().length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

function parseCompressedConfigRows(headerLine: string[]): RawSheetRow[] {
  const valueCell = String(headerLine[1] || '').trim();
  if (!valueCell) return [];

  const rows: RawSheetRow[] = [];
  const filterMatch = valueCell.match(/^value\s+(.+?)(?=\s+\d{6,}\b|\s+https?:\/\/|$)/i);
  const ids = valueCell.match(/\b\d{6,}\b/g) || [];
  const url = valueCell.match(/https?:\/\/\S+/i)?.[0] || '';

  if (filterMatch?.[1]) {
    rows.push({ param: 'filter_period', value: filterMatch[1].trim() });
  }

  if (ids[0]) rows.push({ param: 'sdr_pipe_id', value: ids[0] });
  if (ids[1]) rows.push({ param: 'closer_pipe_id', value: ids[1] });
  if (ids[2]) rows.push({ param: 'vestibular_pipe_id', value: ids[2] });
  if (url) rows.push({ param: 'apps_script_url', value: url });

  return rows;
}

/**
 * Basic CSV Parser (handles quotes and commas)
 */
function parseCsv(csv: string, sheetName: AllowedSheet): RawSheetRow[] {
  const result: string[][] = [];
  let currentLine: string[] = [];
  let currentValue = '';
  let inQuotes = false;
  
  for (let i = 0; i < csv.length; i++) {
    const char = csv[i];
    const nextChar = csv[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentValue += '"'; // Escaped quote
        i++; // Skip the next quote
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      currentLine.push(currentValue.trim());
      currentValue = '';
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') {
        i++; // Skip newline
      }
      currentLine.push(currentValue.trim());
      result.push(currentLine);
      currentLine = [];
      currentValue = '';
    } else {
      currentValue += char;
    }
  }
  
  if (currentValue !== '' || currentLine.length > 0) {
    currentLine.push(currentValue.trim());
    result.push(currentLine);
  }

  if (result.length < 2) return [];

  const headerIndex = detectHeaderRow(result, sheetName);
  const stackedRows = sheetName === 'config' ? parseStackedConfigRows(result[headerIndex]) : [];
  const compressedRows =
    sheetName === 'config' && stackedRows.length === 0
      ? parseCompressedConfigRows(result[headerIndex])
      : [];
  const headers = result[headerIndex].map((header) => canonicalizeHeader(header, sheetName));
  const standardRows = result
    .slice(headerIndex + 1)
    .filter((line) => line.some((value) => String(value || '').trim().length > 0))
    .map(values => {
    const obj: RawSheetRow = {};
    headers.forEach((header, i) => {
      obj[header] = values[i] || '';
    });
    return obj;
  });

  return [...stackedRows, ...compressedRows, ...standardRows];
}

export async function fetchSheetData(sheetName: AllowedSheet): Promise<RawSheetRow[]> {
  const sheetId = resolveSheetId();
  if (!sheetId) {
    console.error('Variável de ambiente GOOGLE_SHEETS_ID (ou GOOGLE_SHEET_ID) não configurada.');
    return [];
  }

  const urls = getCsvUrls(sheetId, sheetName);
  for (const url of urls) {
    const urlWithCacheBuster = `${url}&_t=${Date.now()}`;
    try {
      const response = await fetch(urlWithCacheBuster, { cache: 'no-store' });
      if (!response.ok) continue;

      const contentLength = response.headers.get('content-length');
      if (contentLength && parseInt(contentLength) > MAX_CSV_BYTES) {
        console.error(`Sheet ${sheetName} response too large: ${contentLength} bytes`);
        continue;
      }

      const csv = await response.text();
      if (csv.length > MAX_CSV_BYTES) {
        console.error(`Sheet ${sheetName} CSV too large after read: ${csv.length} bytes`);
        continue;
      }

      const parsed = parseCsv(csv, sheetName);
      if (parsed.length > 0) return parsed;
    } catch (e) {
      console.error(`Error fetching sheet ${sheetName} from ${url}:`, e);
    }
  }

  return [];
}

export async function fetchAllSheetsData() {
  const [extRows, vestRows, configRows, metaRows, metaCampaignRows] = await Promise.all([
    fetchSheetData('extensao_leads'),
    fetchSheetData('leads_vestibular'),
    fetchSheetData('config'),
    fetchSheetData('analytics_meta'),
    fetchSheetData('analytics_meta_campaigns')
  ]);

  const config: Record<string, string> = {};
  configRows.forEach(row => {
    if (row.param) config[row.param] = row.value || '';
  });

  // Isolamento total: SDR (Extensão) usa extRows, Vestibular usa vestRows. Sem misturas.
  return { sdrRows: extRows, vestRows, config, metaRows, metaCampaignRows };
}
