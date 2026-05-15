import { PipefyCard } from '../pipefy/types';

/**
 * Maps a flat row from Google Sheets to the internal PipefyCard structure.
 *
 * extensao_leads columns (SDR + Closer, snake_case):
 *   card_id | pipe | nome_lead | etapa_atual | data_criacao | data_atualizacao |
 *   responsavel_sdr | responsavel_closer | curso_etiqueta | etiquetas | origem_lead |
 *   campanha_de_origem | conjunto_anuncios | cidade | qtd_tentativas |
 *   tipos_tentativas | followup | budget_orcamento | need_necessidade |
 *   timeline_prazo | data_reuniao | detalhes_reuniao | passou_por_agendada |
 *   passou_por_realizada | venda_confirmada | motivo_perda | detalhes_perda |
 *   segmento | valor_negociado | forma_pagamento | condicao_parcelamento |
 *   desconto_percentual | responsavel_financeiro | curso_final
 *
 * leads_vestibular columns:
 *   card_id | pipe | nome_lead | etapa_atual | data_criacao | data_atualizacao |
 *   responsavel | curso_interesse | curso_final | etiquetas | origem_lead |
 *   campanha_de_origem | conjunto_anuncios | cidade | qtd_tentativas |
 *   tipos_tentativas | lead_atendeu | tipo_visita | data_reuniao_visita |
 *   passou_por_agendada | venda_confirmada | motivo_perda |
 *   observacao_inicial | resposta_lead | notas_negociacao |
 *   interesse_necessidade | data_matricula
 */
export function mapSheetRowToPipefyCard(row: any): PipefyCard {
  // responsavel funciona para vestibular (coluna "responsavel")
  // responsavel_sdr funciona para extensao (coluna "responsavel_sdr")
  const assigneeName = row.responsavel_sdr || row.responsavel || '';

  // labels: extensao usa curso_etiqueta; vestibular usa curso_interesse como label
  const labelsRaw = row.etiquetas || row.curso_etiqueta || row.curso_interesse || '';
  const labels = labelsRaw
    ? labelsRaw.split(',').map((l: string) => ({ name: l.trim() }))
    : [];
  const segmentName = String(row.segmento || row.nome_segmento || row.segmento_nome || '').trim();

  return {
    id: row.card_id || '',
    title: row.nome_lead || '',
    created_at: row.data_criacao || '',
    updated_at: row.data_atualizacao || '',
    current_phase: { name: row.etapa_atual || '' },
    assignees: assigneeName ? [{ name: assigneeName }] : [],
    labels,
    fields: [
      { name: 'Origem do Lead',        value: row.origem_lead || null },
      { name: 'Campanha de Origem',    value: row.campanha_de_origem || null },
      { name: 'Conjunto de Anúncios',  value: row.conjunto_anuncios || null },
      { name: 'Cidade',                value: row.cidade || null },
      { name: 'Curso de Interesse',    value: row.curso_interesse || null },
      { name: 'Curso Final',           value: row.curso_final || null },
      { name: 'Tipo de Visita',        value: row.tipo_visita || null },
      // Closer — negociação e segmento (IDs confirmados via API pipe 306824314)
      { name: 'Segmento de Atuação',   value: segmentName || null },
      { name: 'Negociação',            value: row.valor_negociado || null },
      { name: 'Forma de Pagamento',    value: row.forma_pagamento || null },
      { name: 'Responsável Financeiro', value: row.responsavel_financeiro || null },
      // Vestibular — campos adicionais (IDs confirmados via API pipe 307076453)
      { name: 'Notas Negociação',      value: row.notas_negociacao || null },
      { name: 'Interesse/Necessidade', value: row.interesse_necessidade || null },
    ],
    pipe: { name: row.pipe || '' },
    history: '',
    passed_scheduled: String(row.passou_por_agendada).toUpperCase() === 'SIM',
    passed_realized:  String(row.passou_por_realizada).toUpperCase() === 'SIM',
    confirmed_sale:   String(row.venda_confirmada).toUpperCase() === 'SIM',
    valor_negociado:          row.valor_negociado || '',
    campanha_de_origem:      row.campanha_de_origem || '',
    conjunto_anuncios:       row.conjunto_anuncios || '',
    cidade:                  row.cidade || '',
    qtd_tentativas:          parseInt(row.qtd_tentativas || '0', 10),
    motivo_perda:            row.motivo_perda || '',
    lead_atendeu:            row.lead_atendeu || '',
    tipo_visita:             row.tipo_visita || '',
    responsavel_fechamento:  row.responsavel_closer || row.responsavel_fechamento || '',
    segmento:                segmentName,
    etiquetas:               row.etiquetas || row.curso_etiqueta || '',
    phases_history_json:     row.phases_history_json || '',
  };
}

export function mapSheetDataToPipefyCards(rows: any[]): PipefyCard[] {
  return rows.map(mapSheetRowToPipefyCard);
}
