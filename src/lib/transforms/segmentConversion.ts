import { PipefyCard } from '../pipefy/types';
import { SegmentConversion } from '../../types/dashboard';
import { extractOrigin } from './origins';
import { isPhaseOneOf, WINNER_PHASES, VESTIBULAR_PHASES, normalizePhase } from './normalize';

/**
 * Metas reais fornecidas pelo usuário para o Vestibular.
 */
const VESTIBULAR_GOAL_GROUPS: Record<string, number> = {
  'Tráfego Pago': 30,    // Meta Ads, Landing Page, Google Ads
  'Orgânico': 20,        // Orgânico
  'Contato Antigo': 40,  // Contato Antigo
  'Indique e Ganhe': 40, // Indicação
  'Transferência': 10,   // Transferência
  'Eventos': 10          // Eventos
};

/**
 * Mapeia as origens brutas do Pipefy para os grupos de metas definidos.
 * Origens não listadas aqui serão ignoradas na tabela de metas.
 */
function mapOriginToGoalGroup(origin: string): string | null {
  const o = origin.trim();
  
  // Grupo: Tráfego Pago
  if (o === 'Meta Ads' || o === 'Landing Page' || o === 'Google Ads') return 'Tráfego Pago';
  
  // Grupo: Orgânico
  if (o === 'Orgânico') return 'Orgânico';
  
  // Grupo: Contato Antigo
  if (o === 'Contato Antigo') return 'Contato Antigo';
  
  // Grupo: Indique e Ganhe (Mapeado de Indicação)
  if (o === 'Indicação') return 'Indique e Ganhe';
  
  // Grupo: Transferência
  if (o === 'Transferência') return 'Transferência';
  
  // Grupo: Eventos
  if (o === 'Eventos') return 'Eventos';

  // Outras origens (Egresso, Colaborador, etc.) são ignoradas na tabela de metas conforme solicitado
  return null;
}

export function buildSegmentConversion(
  allCards: PipefyCard[], 
  _unusedTotalTarget: number = 150,
  segmentMetasConfig: Record<string, number> = {}
): SegmentConversion[] {
  void _unusedTotalTarget;

  // Acumuladores por GRUPO de meta
  const groupStats: Record<string, { total: number; scheduled: number; converted: number }> = {};
  
  // Inicializa os grupos para garantir que apareçam mesmo com 0 leads
  Object.keys(VESTIBULAR_GOAL_GROUPS).forEach(group => {
    groupStats[group] = { total: 0, scheduled: 0, converted: 0 };
  });

  const seenLeads = new Set<string>();

  for (const card of allCards) {
    const title = card.title.trim().toLowerCase();
    if (seenLeads.has(title)) continue;
    seenLeads.add(title);

    const rawOrigin = extractOrigin(card) || 'Não informado';
    const goalGroup = mapOriginToGoalGroup(rawOrigin);
    
    // Se a origem não pertence a um grupo de meta relevante, ignora
    if (!goalGroup) continue;

    const phase = normalizePhase(card.current_phase.name);
    const isScheduled = !!card.passed_scheduled || phase === VESTIBULAR_PHASES.AGENDADO;
    const isConverted = card.confirmed_sale || isPhaseOneOf(phase, WINNER_PHASES);

    groupStats[goalGroup].total++;
    if (isScheduled) {
      groupStats[goalGroup].scheduled++;
    }
    if (isConverted) {
      groupStats[goalGroup].converted++;
    }
  }

  // Mescla metas do código com possíveis overrides da planilha
  const finalMetas = { ...VESTIBULAR_GOAL_GROUPS, ...segmentMetasConfig };

  const results: SegmentConversion[] = Object.entries(groupStats).map(([group, stats]) => {
    const meta = finalMetas[group] || 0;
    return {
      segment: group,
      totalLeads: stats.total,
      scheduledLeads: stats.scheduled,
      convertedLeads: stats.converted,
      conversionRate: stats.total > 0 ? (stats.converted / stats.total) * 100 : 0,
      meta,
      reachedPercentage: meta > 0 ? (stats.converted / meta) * 100 : 0
    };
  });

  // Ordena pela importância da meta
  return results.sort((a, b) => b.meta - a.meta);
}
