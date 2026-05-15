import { PipefyCard } from '../pipefy/types';
import { FunnelStage } from '../../types/dashboard';
import { normalizePhase } from './normalize';

const EXTENSAO_ORDER = [
  { key: 'novas oportunidades',    display: 'Novas Oportunidades' },
  { key: '1 contato',              display: '1° Contato' },
  { key: '2 contato',              display: '2° Contato' },
  { key: '3 contato',              display: '3° Contato' },
  { key: 'contato efetivado',      display: 'Contato Efetivado' },
  { key: 'reuniao agendada',       display: 'Reunião Agendada' },
  { key: 'reuniao realizada',      display: 'Reunião Realizada' },
  { key: 'em negociacao',          display: 'Em Negociação' },
  { key: 'confirmou participacao', display: 'Confirmou Participação' },
  { key: 'inscricao realizada',    display: 'Inscrição Realizada' },
  { key: 'boleto link enviado',    display: 'Boleto/Link Enviado' },
  { key: 'contrato assinado',      display: 'Contrato Assinado' },
  { key: 'financeiro realizado',   display: 'Financeiro Realizado' },
  { key: 'ganho',                  display: 'Ganho' },
];

const VESTIBULAR_ORDER = [
  { key: 'novas oportunidades',      display: 'Novas Oportunidades' },
  { key: 'contato em andamento',     display: 'Contato em Andamento' },
  { key: 'negociacao',               display: 'Negociação' },
  { key: 'negociacao avancada',      display: 'Negociação Avançada' },
  { key: 'agendado',                 display: 'Agendado' },
  { key: 'matricula pre matricula',  display: 'Matrícula / Pré-Matrícula' },
];

// Fases que existem no Pipefy mas com sufixos/variações — mapeadas para a chave canônica
const EXTENSAO_PHASE_OVERRIDES: Record<string, string> = {
  '3 contato demissao': '3 contato',
};

function buildPhaseMap(cards: PipefyCard[]): Map<string, number> {
  const map = new Map<string, number>();
  const seenCards = new Set<string>();

  for (const card of cards) {
    let key = normalizePhase(card.current_phase.name);

    if (EXTENSAO_PHASE_OVERRIDES[key]) {
      key = EXTENSAO_PHASE_OVERRIDES[key];
    }

    const uniqueCardKey =
      card.id?.trim() ||
      `${card.title.trim().toLowerCase()}-${key}-${card.created_at || ''}`;
    if (seenCards.has(uniqueCardKey)) continue;
    seenCards.add(uniqueCardKey);

    map.set(key, (map.get(key) || 0) + 1);
  }
  return map;
}

export function buildFunnel(sdrCards: PipefyCard[], closerCards: PipefyCard[], setor: string = 'extensao'): FunnelStage[] {
  const allCards = [...sdrCards, ...closerCards];
  const phaseMap = buildPhaseMap(allCards);
  const order = setor === 'vestibular' ? VESTIBULAR_ORDER : EXTENSAO_ORDER;

  const results: FunnelStage[] = order.map(({ key, display }) => ({
    phase: key,
    displayName: display,
    count: phaseMap.get(key) || 0,
    pipe: 'SDR',
    conversionFromPrev: undefined,
  }));

  // Fases fora do funil principal (terminais ou desvios)
  // 'no show' com espaço — forma normalizada de "No-Show" via normalizePhase
  const extraPhases = [
    { key: 'perdido',   display: 'Perdido' },
    { key: 'reagendar', display: 'Reagendar' },
    { key: 'no show',   display: 'No-Show' },
  ];

  for (const { key, display } of extraPhases) {
    const count = phaseMap.get(key);
    if (count !== undefined) {
      results.push({ phase: key, displayName: display, count, pipe: 'SDR' });
    }
  }

  return results;
}
