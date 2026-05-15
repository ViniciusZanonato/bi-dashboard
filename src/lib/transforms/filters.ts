import { PipefyCard } from '../pipefy/types';

function normalizePeriodValue(value: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normalizeCourseToken(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function filterByPeriod(cards: PipefyCard[], periodStr: string): PipefyCard[] {
  if (!periodStr || periodStr.toLowerCase() === 'tudo') return cards;
  
  const trimmedPeriod = periodStr.trim();
  const normPeriod = normalizePeriodValue(periodStr);
  
  // 1. Handle "Este Mês"
  if (normPeriod === 'este mes') {
    const today = new Date();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const yyyy = today.getFullYear();
    const targetMonth = `${mm}/${yyyy}`;
    return cards.filter(card => {
      const date = card.created_at || '';
      return date.includes(targetMonth) || date.startsWith(`${yyyy}-${mm}`);
    });
  }

  // 2. Handle Date Range: "DD/MM/YYYY a DD/MM/YYYY"
  if (normPeriod.includes(' a ')) {
    const [startStr, endStr] = trimmedPeriod.split(' a ').map(s => s.trim());
    
    const parseDate = (s: string) => {
      const parts = s.split('/');
      if (parts.length === 3) {
        return new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
      }
      return new Date(s);
    };

    const start = parseDate(startStr);
    const end = parseDate(endStr);
    end.setHours(23, 59, 59, 999);

    return cards.filter(card => {
      const cardDateRaw = card.created_at || '';
      const cardDate = parseDate(cardDateRaw.slice(0, 10));
      return cardDate >= start && cardDate <= end;
    });
  }

  // 3. Fallback to simple include (e.g. "03/2026" or "2026-03")
  return cards.filter(card => {
    const date = card.created_at || '';
    return date.includes(trimmedPeriod);
  });
}

export function filterByCourses(cards: PipefyCard[], hiddenCourses: string[]): PipefyCard[] {
  if (!hiddenCourses || hiddenCourses.length === 0) return cards;
  
  const hiddenSet = new Set(hiddenCourses.map(normalizeCourseToken).filter(Boolean));
  
  return cards.filter(card => {
    return !card.labels.some(l => {
      return hiddenSet.has(normalizeCourseToken(l.name));
    });
  });
}
