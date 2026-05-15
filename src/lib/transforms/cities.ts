import { PipefyCard } from '../pipefy/types';
import { CityCount } from '../../types/dashboard';

// Foco em leads recentes (últimos 180 dias agora, para ter mais dados)
const DAYS_LOOKBACK = 180;

function isRecent(dateStr: string): boolean {
  if (!dateStr) return false;
  const created = new Date(dateStr).getTime();
  const cutoff = Date.now() - DAYS_LOOKBACK * 24 * 60 * 60 * 1000;
  return created >= cutoff;
}

function getCanonicalCity(str: string): string {
  if (!str) return '';
  const norm = str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  
  const map: Record<string, string> = {
    'santa maria': 'Santa Maria',
    'restinga seca': 'Restinga Sêca',
    'sao joao do polesine': 'São João do Polêsine',
    'faxinal do soturno': 'Faxinal do Soturno',
    'agudo': 'Agudo',
    'nova palma': 'Nova Palma',
    'dona francisca': 'Dona Francisca',
    'ivora': 'Ivorá',
    'porto alegre': 'Porto Alegre',
    'canoas': 'Canoas',
    'sao leopoldo': 'São Leopoldo',
    'novo hamburgo': 'Novo Hamburgo',
    'caxias do sul': 'Caxias do Sul',
    'passo fundo': 'Passo Fundo',
    'erechim': 'Erechim',
    'pelotas': 'Pelotas',
    'rio grande': 'Rio Grande',
    'santa cruz do sul': 'Santa Cruz do Sul',
    'lajeado': 'Lajeado',
    'ijui': 'Ijuí',
    'santa rosa': 'Santa Rosa',
    'santo angelo': 'Santo Ângelo',
  };

  if (map[norm]) return map[norm];
  return toTitleCase(str);
}

function toTitleCase(str: string): string {
  return str
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function buildCityCounts(cards: PipefyCard[]): CityCount[] {
  const map = new Map<string, { count: number; conversions: number }>();

  // Use the new explicit 'cidade' field if available, fallback to extraction if needed
  const recentCards = cards.filter((c) => isRecent(c.created_at));

  for (const card of recentCards) {
    let cityRaw = card.cidade;
    
    // Fallback search in fields if card.cidade is missing
    if (!cityRaw) {
      const cityField = card.fields.find(f => 
        f.name.toLowerCase().includes('cidade') || 
        f.name.toLowerCase().includes('municipio')
      );
      cityRaw = cityField?.value || '';
    }

    if (cityRaw && cityRaw.length > 1) {
      const city = getCanonicalCity(cityRaw);
      const isConverted = card.confirmed_sale;

      const current = map.get(city) || { count: 0, conversions: 0 };
      current.count++;
      if (isConverted) current.conversions++;
      map.set(city, current);
    }
  }

  return Array.from(map.entries())
    .map(([city, data]) => ({ 
      city, 
      count: data.count, 
      conversions: data.conversions 
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 100);
}
