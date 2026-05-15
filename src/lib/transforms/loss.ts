import { PipefyCard } from '../pipefy/types';
import { LossReasonStat } from '../../types/dashboard';
import { normalizePhase } from './normalize';

export function buildLossReasonStats(
  sdrCards: PipefyCard[],
  closerCards: PipefyCard[]
): LossReasonStat[] {
  const reasons: Record<string, number> = {};
  const seenCards = new Set<string>();
  const sourceCards = [...sdrCards, ...closerCards];
  
  const lostCards = sourceCards.filter((card) => {
    const phase = normalizePhase(card.current_phase.name);
    return phase === 'perdido';
  });

  lostCards.forEach(card => {
    const cardKey =
      card.id?.trim() ||
      `${card.title.trim().toLowerCase()}::${card.current_phase?.name || ''}::${card.created_at || ''}`;
    if (seenCards.has(cardKey)) return;
    
    let rawReason = card.motivo_perda?.trim() || 'Não informado';

    // Fallback if the direct field is empty for some reason
    if (rawReason === 'Não informado') {
      const reasonField = card.fields.find(f => 
        f.name.toLowerCase().includes('perda') || 
        f.name.toLowerCase().includes('motivo')
      );
      rawReason = reasonField?.value?.trim() || 'Não informado';
    }
    
    if (rawReason === '-' || rawReason === '0') rawReason = 'Não informado';

    // Normalize and Shorten
    let normalized = rawReason;
    const lower = rawReason.toLowerCase();

    if (lower.includes('interesse') || lower.includes('nao quer')) {
      normalized = 'Falta de Interesse';
    } else if (lower.includes('orcamento') || lower.includes('financeiro') || lower.includes('preço') || lower.includes('dinheiro') || lower.includes('caro')) {
      normalized = 'Financeiro/Preço';
    } else if (lower.includes('tempo') || lower.includes('agenda') || lower.includes('prioridade')) {
      normalized = 'Falta de Tempo';
    } else if (lower.includes('retorno') || lower.includes('nao atende') || lower.includes('nao responde') || lower.includes('sumiu')) {
      normalized = 'Sem Retorno';
    } else if (lower.includes('outro curso') || lower.includes('doutorado') || lower.includes('faculdade')) {
      normalized = 'Outro Curso/Estudo';
    } else if (lower.includes('proxima turma') || lower.includes('semestre')) {
      normalized = 'Próxima Turma';
    } else if (normalized !== 'Não informado') {
      normalized = 'Outros';
    }
    
    reasons[normalized] = (reasons[normalized] || 0) + 1;
    seenCards.add(cardKey);
  });

  const sortedEntries = Object.entries(reasons)
    .sort((a, b) => b[1] - a[1]);

  const topReasons = sortedEntries.slice(0, 7);
  const otherReasons = sortedEntries.slice(7);

  const result = topReasons.map(([reason, count]) => ({ reason, count }));

  if (otherReasons.length > 0) {
    const othersCount = otherReasons.reduce((sum, entry) => sum + entry[1], 0);
    result.push({ reason: 'Outros', count: othersCount });
  }

  return result;
}
