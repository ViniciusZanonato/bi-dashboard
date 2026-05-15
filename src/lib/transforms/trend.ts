import { PipefyCard } from '../pipefy/types';
import { extractOrigin } from './origins';
import { isCourseTag, normalizeTag } from './normalize';

export interface LeadTrendPoint {
  date: string;       // DD/MM
  landingPage: number;
  metaAds: number;    // Meta + WhatsApp merged
  organic: number;
  other: number;
}

export interface LeadTrendData {
  all: LeadTrendPoint[];
  byCourse: Record<string, LeadTrendPoint[]>; // courseKey -> points
  courseNames: Record<string, string>;        // courseKey -> display name
}

function classifyOrigin(origin: string | null): 'landingPage' | 'metaAds' | 'organic' | 'other' {
  if (!origin) return 'other';
  const o = origin.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (o.includes('landing') || o.includes(' lp') || o === 'lp') return 'landingPage';
  if (
    o.includes('meta') || o.includes('ads') || o.includes('whatsapp') ||
    o.includes('facebook') || o.includes('instagram') || o.includes('trafego')
  ) return 'metaAds';
  if (
    o.includes('organic') || o.includes('organico') || o.includes('indicac') ||
    o.includes('egresso') || o.includes('professor') || o.includes('parceiro') ||
    o.includes('empresa') || o.includes('contato antigo')
  ) return 'organic';
  return 'other';
}

function getDateBR(dateStr: string): string | null {
  if (!dateStr) return null;
  try {
    let d: Date;
    if (dateStr.includes('/')) {
      const [day, month, year] = dateStr.split('/');
      d = new Date(`${year}-${month}-${day}`);
    } else {
      d = new Date(dateStr);
    }
    if (isNaN(d.getTime())) return null;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `${day}/${month}`;
  } catch {
    return null;
  }
}

function makeEmptyPoints(today: Date): Map<string, LeadTrendPoint> {
  const map = new Map<string, LeadTrendPoint>();
  for (let i = 34; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const key = `${day}/${month}`;
    map.set(key, { date: key, landingPage: 0, metaAds: 0, organic: 0, other: 0 });
  }
  return map;
}

function getCourseKey(card: PipefyCard): string | null {
  const courseLabels = card.labels.filter(l => isCourseTag(l.name));
  if (courseLabels.length === 0) return null;
  return normalizeTag(courseLabels[0].name);
}

function getCourseDisplayName(card: PipefyCard): string | null {
  const courseLabels = card.labels.filter(l => isCourseTag(l.name));
  if (courseLabels.length === 0) return null;
  return courseLabels[0].name;
}

export function buildLeadTrend(sdrCards: PipefyCard[]): LeadTrendData {
  const today = new Date();
  const allMap = makeEmptyPoints(today);
  const courseDataMap = new Map<string, Map<string, LeadTrendPoint>>();
  const courseNames: Record<string, string> = {};

  const seen = new Set<string>();

  for (const card of sdrCards) {
    const title = card.title.trim().toLowerCase();
    if (seen.has(title)) continue;
    seen.add(title);

    const dateKey = getDateBR(card.created_at);
    if (!dateKey || !allMap.has(dateKey)) continue;

    const origin = extractOrigin(card);
    const bucket = classifyOrigin(origin);

    // Accumulate into "all"
    allMap.get(dateKey)![bucket]++;

    // Accumulate into per-course
    const courseKey = getCourseKey(card);
    if (courseKey) {
      const displayName = getCourseDisplayName(card);
      if (displayName) courseNames[courseKey] = displayName;

      if (!courseDataMap.has(courseKey)) {
        courseDataMap.set(courseKey, makeEmptyPoints(today));
      }
      courseDataMap.get(courseKey)!.get(dateKey)![bucket]++;
    }
  }

  const byCourse: Record<string, LeadTrendPoint[]> = {};
  courseDataMap.forEach((map, key) => {
    byCourse[key] = Array.from(map.values());
  });

  return {
    all: Array.from(allMap.values()),
    byCourse,
    courseNames,
  };
}
