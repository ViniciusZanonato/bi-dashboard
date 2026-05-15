import { PipefyCard } from '../pipefy/types';
import { SellerRow } from '../../types/dashboard';
import { isPhase, isPhaseOneOf, WINNER_PHASES, CLOSER_PHASES } from './normalize';
import { extractRevenue } from './metrics';
import { splitOwnerNames, uniqueOwnerNames } from '../owners';
import { getLeadIdentity } from './leadIdentity';

interface SellerAccumulator {
  name: string;
  sales: number;
  revenue: number;
  meetings: number;
  noShows: number;
  leads: number;
}

function isCloserCard(card: PipefyCard): boolean {
  return (card.pipe?.name || '').toLowerCase().includes('closer');
}

function assigneeNames(card: PipefyCard): string[] {
  return uniqueOwnerNames(card.assignees.map((assignee) => assignee.name || ''));
}

function sellersForLead(cards: PipefyCard[], setor: string): string[] {
  if (setor === 'vestibular') {
    const owners = uniqueOwnerNames(cards.flatMap(assigneeNames));
    return owners.length > 0 ? owners : ['Sem Responsável'];
  }

  const sdrOwners = uniqueOwnerNames(cards
    .filter((card) => !isCloserCard(card))
    .flatMap(assigneeNames));

  if (sdrOwners.length > 0) return sdrOwners;

  const closerOwners = uniqueOwnerNames(cards.flatMap((card) => {
    const responsaveis = splitOwnerNames(card.responsavel_fechamento);
    return responsaveis.length > 0 ? responsaveis : assigneeNames(card);
  }));

  return closerOwners.length > 0 ? closerOwners : ['Sem Responsável'];
}

export function buildSellerStats(
  sdrCards: PipefyCard[],
  closerCards: PipefyCard[],
  setor: string = 'extensao'
): SellerRow[] {
  const map = new Map<string, SellerAccumulator>();

  function getOrCreate(name: string): SellerAccumulator {
    if (!map.has(name)) {
      map.set(name, { name, sales: 0, revenue: 0, meetings: 0, noShows: 0, leads: 0 });
    }
    return map.get(name)!;
  }

  const leadsByIdentity = new Map<string, PipefyCard[]>();
  const allCards = [...sdrCards, ...closerCards];
  
  for (const card of allCards) {
    const leadKey = getLeadIdentity(card);
    if (!leadsByIdentity.has(leadKey)) {
      leadsByIdentity.set(leadKey, []);
    }
    leadsByIdentity.get(leadKey)!.push(card);
  }

  for (const [, cards] of leadsByIdentity.entries()) {
    const isSale = cards.some(c => c.confirmed_sale || isPhaseOneOf(c.current_phase.name, WINNER_PHASES));
    const leadRevenue = isSale
      ? cards.reduce((max, card) => {
          const isWinner = card.confirmed_sale || isPhaseOneOf(card.current_phase.name, WINNER_PHASES);
          if (!isWinner) return max;
          return Math.max(max, extractRevenue(card));
        }, 0)
      : 0;
    
    const hasIntermediateSuccess = cards.some(c => {
      if (setor === 'vestibular') {
        const phase = c.current_phase.name.toLowerCase();
        return phase.includes('agendado') || phase.includes('contato') || phase.includes('negociacao');
      } else {
        return c.passed_realized;
      }
    });

    const isNoShow = setor !== 'vestibular' &&
      cards.some(c => isPhase(c.current_phase.name, CLOSER_PHASES.NO_SHOW));

    const sellers = sellersForLead(cards, setor);
    const weight = 1 / sellers.length;

    for (const seller of sellers) {
      const acc = getOrCreate(seller);
      acc.leads += weight;
      if (isSale) {
        acc.sales += weight;
        acc.revenue += leadRevenue * weight;
      }
      if (hasIntermediateSuccess) acc.meetings += weight;
      if (isNoShow) acc.noShows += weight;
    }
  }

  const rows: SellerRow[] = Array.from(map.values())
    .map((s) => ({
      name: s.name,
      sales: s.sales,
      revenue: s.revenue,
      meetings: s.meetings,
      noShows: s.noShows,
      leads: s.leads,
      conversionRate: s.leads > 0 ? (s.sales / s.leads) * 100 : 0,
      rank: 0,
    }));

  rows.sort((a, b) => {
    if (a.name === 'Sem Responsável') return 1;
    if (b.name === 'Sem Responsável') return -1;
    return b.sales - a.sales || b.meetings - a.meetings;
  });

  let rankCounter = 1;
  rows.forEach((r) => {
    if (r.name !== 'Sem Responsável') {
      r.rank = rankCounter++;
    } else {
      r.rank = 0;
    }
  });

  return rows;
}
