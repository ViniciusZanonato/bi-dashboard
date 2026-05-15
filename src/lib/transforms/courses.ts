import { PipefyCard } from '../pipefy/types';
import { CourseStats } from '../../types/dashboard';
import { normalizeTag, isPhaseOneOf, CLOSER_DOWNSTREAM_PHASES, WINNER_PHASES } from './normalize';
import { extractRevenue } from './metrics';
import { extractOrigin } from './origins';

// Cursos autorizados
const ALLOWED_COURSES: { key: string; displayName: string }[] = [
  { key: 'AFE', displayName: 'AFE' },
  { key: 'ESCOLA_DE_NEGOCIOS', displayName: 'Escola de Negócios' },
  { key: 'ESP_CDIA', displayName: 'Esp. CDIA' },
  { key: 'ESP_BUSINESS_LAW', displayName: 'Esp. Business Law' },
  { key: 'ESP_ONTOPSICOLOGIA', displayName: 'Esp. Ontopsicologia' },
  { key: 'MBA_BUSINESS_INTUITION', displayName: 'MBA Business Intuition' },
  { key: 'ESP_PEDAGOGIA_OPL', displayName: 'Esp. Pedagogia OPL' },
];

const ALLOWED_KEYS = new Set(ALLOWED_COURSES.map((c) => c.key));

function getDisplayName(key: string): string {
  return ALLOWED_COURSES.find((c) => c.key === key)?.displayName ?? key;
}

interface CourseAccumulator {
  displayName: string;
  leads: number;
  sales: number;
  meetings: number;
  revenue: number;
  leadsLandingPage: number;
  leadsOrganic: number;
  leadsMetaAds: number;
  originMap: Map<string, { leads: number; confirmed: number }>;
}

function getCourseLeadIdentity(card: PipefyCard): string {
  const normalizedTitle = card.title.trim().toLowerCase();
  return card.id || `${normalizedTitle}::${card.created_at || ''}`;
}

function extractCourseTags(card: PipefyCard): string[] {
  const extracted = new Set<string>();
  
  for (const label of card.labels) {
    const norm = normalizeTag(label.name);
    for (const allowedKey of ALLOWED_KEYS) {
      if (
        norm === allowedKey || 
        norm.startsWith(allowedKey + '_') || 
        norm.endsWith('_' + allowedKey) || 
        norm.includes('_' + allowedKey + '_')
      ) {
        extracted.add(allowedKey);
      }
    }
  }
  
  // Also check the explicit 'etiquetas' field from Column F
  const etiquetasField = card.fields.find(f => f.name === 'etiquetas');
  if (etiquetasField?.value) {
    const norm = normalizeTag(etiquetasField.value);
    for (const allowedKey of ALLOWED_KEYS) {
      if (norm === allowedKey || norm.includes(allowedKey)) {
        extracted.add(allowedKey);
      }
    }
  }

  return Array.from(extracted);
}

export function buildCourseStats(
  sdrCards: PipefyCard[],
  closerCards: PipefyCard[]
): CourseStats[] {
  const map = new Map<string, CourseAccumulator>();
  const leadIdsPerCourse = new Map<string, Set<string>>();
  const winnerIdsPerCourse = new Map<string, Set<string>>();
  const meetingIdsPerCourse = new Map<string, Set<string>>();

  function getOrCreate(key: string): CourseAccumulator {
    if (!map.has(key)) {
      map.set(key, { 
        displayName: getDisplayName(key), 
        leads: 0, sales: 0, meetings: 0, revenue: 0,
        leadsLandingPage: 0, leadsOrganic: 0, leadsMetaAds: 0,
        originMap: new Map<string, { leads: number; confirmed: number }>()
      });
      leadIdsPerCourse.set(key, new Set<string>());
      winnerIdsPerCourse.set(key, new Set<string>());
      meetingIdsPerCourse.set(key, new Set<string>());
    }
    return map.get(key)!;
  }

  const leadOriginAssignment = new Map<string, string>(); // courseKey|leadId -> originLabel

  function getAssignedOrigin(courseKey: string, leadId: string, originLabel: string): string {
    const id = `${courseKey}|${leadId}`;
    if (!leadOriginAssignment.has(id)) {
      leadOriginAssignment.set(id, originLabel);
    }
    return leadOriginAssignment.get(id)!;
  }

  // 1. Process Closer Cards (higher priority for status/origin identification)
  for (const card of closerCards) {
    const keys = extractCourseTags(card);
    const originLabel = extractOrigin(card) ?? 'Não informado';
    const leadId = getCourseLeadIdentity(card);
    const isWinner = card.confirmed_sale || isPhaseOneOf(card.current_phase.name, WINNER_PHASES);
    const hasMeeting = card.passed_realized || isPhaseOneOf(card.current_phase.name, CLOSER_DOWNSTREAM_PHASES);

    for (const key of keys) {
      const acc = getOrCreate(key);
      const leadIds = leadIdsPerCourse.get(key)!;
      const winnerIds = winnerIdsPerCourse.get(key)!;
      const meetingIds = meetingIdsPerCourse.get(key)!;

      const fixedOrigin = getAssignedOrigin(key, leadId, originLabel);

      if (!leadIds.has(leadId)) {
        acc.leads += 1;
        leadIds.add(leadId);
        
        const isLandingPage = fixedOrigin.includes('Landing Page');
        const isOrganic = fixedOrigin.includes('Orgânico');
        const isMetaAds = fixedOrigin.includes('Meta Ads') || fixedOrigin.includes('Whatsapp');
        if (isLandingPage) acc.leadsLandingPage += 1;
        if (isOrganic) acc.leadsOrganic += 1;
        if (isMetaAds) acc.leadsMetaAds += 1;

        // NEW UNIQUE LEAD for this course and origin
        const originEntry = acc.originMap.get(fixedOrigin) ?? { leads: 0, confirmed: 0 };
        originEntry.leads += 1;
        acc.originMap.set(fixedOrigin, originEntry);
      }

      if (isWinner && !winnerIds.has(leadId)) {
        acc.sales += 1;
        acc.revenue += extractRevenue(card);
        winnerIds.add(leadId);
        
        const originEntry = acc.originMap.get(fixedOrigin) ?? { leads: 0, confirmed: 0 };
        originEntry.confirmed += 1;
        acc.originMap.set(fixedOrigin, originEntry);
      }

      if (hasMeeting && !meetingIds.has(leadId)) {
        acc.meetings += 1;
        meetingIds.add(leadId);
      }
    }
  }

  // 2. Process SDR Cards
  for (const card of sdrCards) {
    const keys = extractCourseTags(card);
    const originLabel = extractOrigin(card) ?? 'Não informado';
    const leadId = getCourseLeadIdentity(card);

    for (const key of keys) {
      const acc = getOrCreate(key);
      const leadIds = leadIdsPerCourse.get(key)!;
      const fixedOrigin = getAssignedOrigin(key, leadId, originLabel);

      if (!leadIds.has(leadId)) {
        acc.leads += 1;
        leadIds.add(leadId);

        const isLandingPage = fixedOrigin.includes('Landing Page');
        const isOrganic = fixedOrigin.includes('Orgânico');
        const isMetaAds = fixedOrigin.includes('Meta Ads') || fixedOrigin.includes('Whatsapp');
        if (isLandingPage) acc.leadsLandingPage += 1;
        if (isOrganic) acc.leadsOrganic += 1;
        if (isMetaAds) acc.leadsMetaAds += 1;

        const originEntry = acc.originMap.get(fixedOrigin) ?? { leads: 0, confirmed: 0 };
        originEntry.leads += 1;
        acc.originMap.set(fixedOrigin, originEntry);
      }
    }
  }

  // Retorna na ordem dos cursos autorizados
  return ALLOWED_COURSES
    .map(({ key }) => {
      const acc = map.get(key);
      if (!acc) return null;

      // Converter o mapa de origens em array estatístico
      const originStats = Array.from(acc.originMap.entries())
        .map(([origin, counts]) => {
          // Alignment Strategy: 
          // count: Total unique leads (SDR + Closer) for this origin
          // confirmedCount: Only those that became Sales (WINNER)
          // leadCount: The rest (Non-Sales)
          return {
            origin,
            count: counts.leads, 
            leadCount: Math.max(0, counts.leads - counts.confirmed),
            confirmedCount: counts.confirmed,
            percentage: acc.leads > 0 ? (counts.leads / acc.leads) * 100 : 0 
          };
        })
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

      return {
        courseKey: key,
        displayName: acc.displayName,
        leads: acc.leads,
        sales: acc.sales,
        meetings: acc.meetings,
        revenue: acc.revenue,
        averageTicket: acc.sales > 0 ? acc.revenue / acc.sales : 0,
        leadsLandingPage: acc.leadsLandingPage,
        leadsOrganic: acc.leadsOrganic,
        leadsMetaAds: acc.leadsMetaAds,
        conversionRate: acc.leads > 0 ? (acc.sales / acc.leads) * 100 : 0,
        originStats,
      };
    })
    .filter((c): c is CourseStats => c !== null && c.leads > 0);
}
