import { PipefyCard } from '../pipefy/types';
import { CampaignStat } from '../../types/dashboard';
import { isPhaseOneOf, WINNER_PHASES } from './normalize';

function normStr(s: string): string {
  return String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function normalizeLeadIdentity(value: string): string {
  return normStr(value).replace(/\s+/g, ' ');
}

function getLeadIdentity(card: PipefyCard, index: number): string {
  const cardId = String(card.id || '').trim();
  if (cardId) return `id:${cardId}`;

  const title = normalizeLeadIdentity(card.title || '');
  if (title) return `title:${title}`;

  return `fallback:${index}:${normStr(card.created_at || '')}`;
}

function hasCampaign(card: PipefyCard): boolean {
  return String(card.campanha_de_origem || '').trim().length > 0;
}

function toTimestamp(value: string): number {
  const parsed = Date.parse(value || '');
  return Number.isFinite(parsed) ? parsed : 0;
}

function shouldReplaceCampaignCard(candidate: PipefyCard, current: PipefyCard): boolean {
  const candidateHasCampaign = hasCampaign(candidate);
  const currentHasCampaign = hasCampaign(current);

  if (candidateHasCampaign !== currentHasCampaign) {
    return candidateHasCampaign;
  }

  const updatedDiff = toTimestamp(candidate.updated_at) - toTimestamp(current.updated_at);
  if (updatedDiff !== 0) return updatedDiff > 0;

  const createdDiff = toTimestamp(candidate.created_at) - toTimestamp(current.created_at);
  if (createdDiff !== 0) return createdDiff > 0;

  return String(candidate.id || '').localeCompare(String(current.id || '')) > 0;
}

function isCampaignConversion(card: PipefyCard): boolean {
  return Boolean(card.confirmed_sale) || isPhaseOneOf(card.current_phase?.name || '', WINNER_PHASES);
}

export function buildCampaignStats(
  cards: PipefyCard[],
  metaRows: any[] = []
): CampaignStat[] {
  // Pre-build normalized lookup so meta matching is O(1) per campaign
  const metaByNorm = new Map<string, any>();
  for (const row of metaRows) {
    const key = normStr(row.campanha_nome || '');
    if (key && !metaByNorm.has(key)) metaByNorm.set(key, row);
  }

  const leadsByIdentity = new Map<string, { campaignCard: PipefyCard; converted: boolean }>();

  cards.forEach((card, index) => {
    const identity = getLeadIdentity(card, index);
    const current = leadsByIdentity.get(identity);
    const converted = isCampaignConversion(card);

    if (!current) {
      leadsByIdentity.set(identity, { campaignCard: card, converted });
      return;
    }

    if (shouldReplaceCampaignCard(card, current.campaignCard)) {
      current.campaignCard = card;
    }
    current.converted = current.converted || converted;
  });

  const campaignMap = new Map<string, { leads: number; conversions: number }>();

  leadsByIdentity.forEach(({ campaignCard, converted }) => {
    const campaign = String(campaignCard.campanha_de_origem || '').trim() || 'Não informado';
    const current = campaignMap.get(campaign) || { leads: 0, conversions: 0 };
    current.leads++;
    if (converted) current.conversions++;
    campaignMap.set(campaign, current);
  });

  const stats: CampaignStat[] = Array.from(campaignMap.entries()).map(([campaign, data]) => {
    const stat: CampaignStat = {
      campaign,
      leads: data.leads,
      conversions: data.conversions,
      conversionRate: data.leads > 0 ? (data.conversions / data.leads) * 100 : 0,
    };

    const metaMatch = metaByNorm.get(normStr(campaign));
    if (metaMatch) {
      stat.spend = parseFloat(metaMatch.investimento || '0');
      stat.cpl = parseFloat(metaMatch.cpl || '0');
    }

    return stat;
  });

  return stats.sort((a, b) => b.leads - a.leads);
}
