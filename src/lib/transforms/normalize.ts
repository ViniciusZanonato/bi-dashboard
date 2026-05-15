import { PipefyCard } from '../pipefy/types';

// Normaliza uma tag/fase para chave padronizada
// Ex: "Escola de Negócios" → "ESCOLA_DE_NEGOCIOS"
export function normalizeTag(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '_')
    .replace(/[^A-Z0-9_]/g, '');
}

// Normaliza nome de fase para comparação
// Ex: "Reunião Agendada" → "reuniao agendada"
// "1° CONTATO" -> "1 contato"
// "BOLETO/LINK ENVIADO" -> "boleto link enviado"
const PHASE_ALIASES: Record<string, string> = {
  negociacao_avancanda: 'negociacao avancada',
};

export function normalizePhase(name: string): string {
  const normalized = name
    .normalize('NFD') // Decompose accents
    .replace(/[\u0300-\u036f]/g, '') // Remove accents
    .replace(/[^\w\s]/gi, ' ') // Replace punctuation/special chars (like °, /, -) with space
    .replace(/\s+/g, ' ') // Collapse multiple spaces
    .toLowerCase()
    .trim();

  const aliasKey = normalized.replace(/\s+/g, '_');
  return PHASE_ALIASES[aliasKey] || normalized;
}

// Fases do SDR
export const SDR_PHASES = {
  NOVAS_OPORTUNIDADES: 'novas oportunidades',
  CONTATO_1: '1 contato',
  CONTATO_2: '2 contato',
  CONTATO_3: '3 contato',
  CONTATO_EFETIVADO: 'contato efetivado',
  REUNIAO_AGENDADA: 'reuniao agendada',
};

// Fases do Vestibular
export const VESTIBULAR_PHASES = {
  NOVAS_OPORTUNIDADES: 'novas oportunidades',
  CONTATO_ANDAMENTO: 'contato em andamento',
  NEGOCIACAO: 'negociacao',
  NEGOCIACAO_AVANCADA: 'negociacao avancada',
  AGENDADO: 'agendado',
  REAGENDAR: 'reagendar',
  MATRICULA: 'matricula pre matricula',
  PERDIDO: 'perdido',
};

// Fases do Closer
export const CLOSER_PHASES = {
  REUNIAO_AGENDADA: 'reuniao agendada',
  REUNIAO_REALIZADA: 'reuniao realizada',
  EM_ATENCAO: 'em atencao',
  EM_NEGOCIACAO: 'em negociacao', 
  CONFIRMOU_PARTICIPACAO: 'confirmou participacao',
  INSCRICAO_REALIZADA: 'inscricao realizada',
  BOLETO_LINK_ENVIADO: 'boleto link enviado',
  FINANCEIRO_REALIZADO: 'financeiro realizado',
  GANHO: 'ganho',
  
  // Legacy or alternates that might appear
  NO_SHOW: 'no show', 
  NEGOCIACAO: 'negociacao',
  INSCRICAO: 'inscricao',
  CONTRATO: 'contrato assinado', 
  FINANCEIRO: 'financeiro',
  PERDIDO: 'perdido',
};

// Fases "downstream" do Closer (indica progresso além da reunião)
export const CLOSER_DOWNSTREAM_PHASES = [
  CLOSER_PHASES.REUNIAO_REALIZADA,
  CLOSER_PHASES.EM_ATENCAO,
  CLOSER_PHASES.EM_NEGOCIACAO,
  CLOSER_PHASES.NEGOCIACAO,
  CLOSER_PHASES.CONFIRMOU_PARTICIPACAO,
  CLOSER_PHASES.INSCRICAO_REALIZADA,
  CLOSER_PHASES.INSCRICAO,
  CLOSER_PHASES.BOLETO_LINK_ENVIADO,
  CLOSER_PHASES.CONTRATO,
  CLOSER_PHASES.FINANCEIRO_REALIZADO,
  CLOSER_PHASES.FINANCEIRO,
  CLOSER_PHASES.GANHO,
];

// Fases consideradas como "venda ganha" (inscrição em diante)
export const WINNER_PHASES = [
  CLOSER_PHASES.CONFIRMOU_PARTICIPACAO,
  CLOSER_PHASES.INSCRICAO_REALIZADA,
  CLOSER_PHASES.INSCRICAO,
  CLOSER_PHASES.BOLETO_LINK_ENVIADO,
  CLOSER_PHASES.CONTRATO,
  CLOSER_PHASES.FINANCEIRO_REALIZADO,
  CLOSER_PHASES.FINANCEIRO,
  CLOSER_PHASES.GANHO,
  VESTIBULAR_PHASES.MATRICULA,
];

export function isPhase(phaseName: string, expected: string): boolean {
  return normalizePhase(phaseName) === expected;
}

export function isPhaseOneOf(phaseName: string, expected: string[]): boolean {
  const norm = normalizePhase(phaseName);
  return expected.some((e) => norm === e);
}

// Tags que representam cursos (filtrar tags operacionais)
const OPERATIONAL_TAGS = new Set([
  'LEAD_QUENTE',
  'LEAD_FRIO',
  'LEAD_MORNO',
  'SEM_INTERESSE',
  'NAO_ATENDEU',
  'REAGENDAR',
  'URGENTE',
  'PRIORIDADE',
  'FOLLOW_UP',
]);

export function isCourseTag(tag: string): boolean {
  return !OPERATIONAL_TAGS.has(normalizeTag(tag));
}

export function shouldIgnoreCard(card: PipefyCard): boolean {
  const hasStarInTitle = card.title.includes('✪');
  const hasStarInLabels = card.labels.some((l) => l.name.includes('✪'));
  return hasStarInTitle || hasStarInLabels;
}
