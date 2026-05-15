import { PipefyCard } from '../pipefy/types';
import { LeadOriginStat } from '../../types/dashboard';
import { isPhaseOneOf, shouldIgnoreCard, WINNER_PHASES } from './normalize';
import { getLeadIdentity } from './leadIdentity';

const ORIGIN_FIELD_KEYS = ['origem do lead', 'origem', 'fonte', 'canal', 'source', 'lead source'];

export function extractOrigin(card: PipefyCard): string | null {
  for (const field of card.fields) {
    const norm = field.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    if (ORIGIN_FIELD_KEYS.some((k) => norm.includes(k)) && field.value) {
      const val = field.value.trim();
      // Filter out conversational noise (similar to seller names)
      if (val.length > 0 && val.length < 50 && val.split(' ').length < 8) {
        return val;
      }
    }
  }
  return null;
}

export function buildLeadOriginStats(sdrCards: PipefyCard[], closerCards: PipefyCard[]): LeadOriginStat[] {
  const map = new Map<string, { leads: number; confirmed: number }>();
  const processedLeadKeys = new Set<string>();
  const confirmedLeadKeys = new Set<string>();
  const leadOriginAssignment = new Map<string, string>();

  function getAssignedOrigin(leadKey: string, originLabel: string): string {
    if (!leadOriginAssignment.has(leadKey)) {
      leadOriginAssignment.set(leadKey, originLabel);
    }
    return leadOriginAssignment.get(leadKey)!;
  }

  // Process Closer Cards FIRST (more advanced)
  for (const card of closerCards) {
    if (shouldIgnoreCard(card)) continue;

    const originLabel = extractOrigin(card) ?? 'Não informado';
    const leadKey = getLeadIdentity(card);
    const fixedOrigin = getAssignedOrigin(leadKey, originLabel);
    
    if (!processedLeadKeys.has(leadKey)) {
      processedLeadKeys.add(leadKey);
      const entry = map.get(fixedOrigin) ?? { leads: 0, confirmed: 0 };
      entry.leads++;
      map.set(fixedOrigin, entry);
    }

    const isConverted = card.confirmed_sale || isPhaseOneOf(card.current_phase.name, WINNER_PHASES);
    if (isConverted && !confirmedLeadKeys.has(leadKey)) {
      confirmedLeadKeys.add(leadKey);
      const entry = map.get(fixedOrigin) ?? { leads: 0, confirmed: 0 };
      entry.confirmed++;
      map.set(fixedOrigin, entry);
    }
  }

  // Process SDR Cards SECOND
  for (const card of sdrCards) {
    if (shouldIgnoreCard(card)) continue;

    const originLabel = extractOrigin(card) ?? 'Não informado';
    const leadKey = getLeadIdentity(card);
    const fixedOrigin = getAssignedOrigin(leadKey, originLabel);

    if (!processedLeadKeys.has(leadKey)) {
      processedLeadKeys.add(leadKey);
      const entry = map.get(fixedOrigin) ?? { leads: 0, confirmed: 0 };
      entry.leads++;
      map.set(fixedOrigin, entry);
    }

    const isConverted = card.confirmed_sale || isPhaseOneOf(card.current_phase.name, WINNER_PHASES);
    if (isConverted && !confirmedLeadKeys.has(leadKey)) {
      confirmedLeadKeys.add(leadKey);
      const entry = map.get(fixedOrigin) ?? { leads: 0, confirmed: 0 };
      entry.confirmed++;
      map.set(fixedOrigin, entry);
    }
  }

  const allCardsCount = processedLeadKeys.size;

  return Array.from(map.entries())
    .map(([origin, { leads, confirmed }]) => {
      return {
        origin,
        count: leads,
        leadCount: Math.max(0, leads - confirmed),
        confirmedCount: confirmed,
        percentage: allCardsCount > 0 ? (leads / allCardsCount) * 100 : 0
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);
}

/**
 * Builds a timeline of lead volume per origin for the Vestibular sector.
 * Groups counts by date and origin.
 */
export function buildOriginTimeline(cards: PipefyCard[]) {
  const timeMap = new Map<string, Record<string, number>>();
  const origins = new Set<string>();

  for (const card of cards) {
    if (shouldIgnoreCard(card)) continue;

    const origin = extractOrigin(card) || 'Não informado';
    const dateStr = card.created_at.split('T')[0]; // YYYY-MM-DD
    
    origins.add(origin);

    if (!timeMap.has(dateStr)) {
      timeMap.set(dateStr, {});
    }
    
    const dayData = timeMap.get(dateStr)!;
    dayData[origin] = (dayData[origin] || 0) + 1;
  }

  // Convert to sorted array for Recharts
  const sortedDates = Array.from(timeMap.keys()).sort();
  
  return {
    data: sortedDates.map(date => {
      const dayData = timeMap.get(date)!;
      // Formata data para DD/MM
      const [, m, d] = date.split('-');
      return {
        date: `${d}/${m}`,
        fullDate: date,
        ...dayData
      };
    }),
    origins: Array.from(origins)
  };
}
