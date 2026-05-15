import { PipefyCard } from '../pipefy/types';
import { SegmentStat } from '../../types/dashboard';
import { extractRevenue } from './metrics';
import { isPhaseOneOf, WINNER_PHASES } from './normalize';

export function buildSegmentStats(sdrCards: PipefyCard[], closerCards: PipefyCard[]): SegmentStat[] {
  const segments: Record<string, { revenue: number, count: number }> = {};
  
  // Usually segments are more relevant in closer cards where there is confirmed revenue
  closerCards.forEach(card => {
    const isWinner = card.confirmed_sale || isPhaseOneOf(card.current_phase.name, WINNER_PHASES);
    // Fonte oficial: coluna AA ("segmento") da planilha.
    const segmentField = card.fields.find((f: any) =>
      f.name.toLowerCase().includes('segmento de atuação') ||
      f.name.toLowerCase() === 'segmento'
    );

    let segment =
      String(card.segmento || segmentField?.value || '')
        .trim();

    if (!segment || segment === '-' || segment === '0') {
      segment = 'Outros';
    }
    
    // Clean segment name (remove decorations like ✪ ✪ ✪)
    segment = segment.replace(/[✪\s/]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!segment) segment = 'Outros';

    const revenue = extractRevenue(card);
    
    if (isWinner) {
      if (!segments[segment]) {
        segments[segment] = { revenue: 0, count: 0 };
      }
      segments[segment].count++;
      segments[segment].revenue += revenue;
    }
  });

  return Object.entries(segments)
    .map(([segment, data]) => ({ segment, ...data }))
    .sort((a, b) => b.revenue - a.revenue);
}
