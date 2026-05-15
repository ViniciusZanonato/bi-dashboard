import { PipefyCard } from '../pipefy/types';

export function normalizeLeadTitle(card: Pick<PipefyCard, 'title'>): string {
  return String(card.title || '').trim().toLowerCase();
}

export function getLeadIdentity(card: Pick<PipefyCard, 'id' | 'title'>): string {
  const cardId = String(card.id || '').trim();
  if (cardId) {
    return `card:${cardId}`;
  }

  return `legacy-title:${normalizeLeadTitle(card)}`;
}
