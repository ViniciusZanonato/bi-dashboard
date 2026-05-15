import { PipefyCard } from '../pipefy/types';
import { RecentSale } from '../../types/dashboard';
import { isPhaseOneOf, WINNER_PHASES, normalizeTag } from './normalize';
import { extractRevenue } from './metrics';

export function buildRecentSales(closerCards: PipefyCard[]): RecentSale[] {
  const sales: RecentSale[] = [];

  for (const card of closerCards) {
    const isWinner = card.confirmed_sale || isPhaseOneOf(card.current_phase.name, WINNER_PHASES);
    if (!isWinner) continue;

    // We need a date to sort. Usually Pipefy cards have updated_at or created_at.
    // If we have 'ultima_atualizacao' in fields, we could use it, 
    // but the mapper maps it to card.updated_at.
    const dateStr = card.updated_at || card.created_at;
    const value = extractRevenue(card);

    // Find a course name to display
    const courseLabels = card.labels.filter(l => {
      const norm = normalizeTag(l.name);
      return !['LEAD_QUENTE', 'LEAD_FRIO', 'LEAD_MORNO', 'PRIORIDADE', 'URGENTE', 'FOLLOW_UP'].includes(norm);
    });
    const course = courseLabels.length > 0 ? courseLabels[0].name : 'Não informado';

    const seller = card.assignees.length > 0 ? card.assignees[0].name : 'Sem responsável';

    sales.push({
      id: card.id,
      clientName: card.title.trim() || 'Cliente sem nome',
      course,
      value,
      date: dateStr,
      seller,
    });
  }

  // Sort by date descending (newest first)
  sales.sort((a, b) => {
    // If dates are invalid, they go to the bottom
    const dateA = new Date(a.date).getTime() || 0;
    const dateB = new Date(b.date).getTime() || 0;
    return dateB - dateA;
  });

  // Return top 15 recent sales
  return sales.slice(0, 15);
}
