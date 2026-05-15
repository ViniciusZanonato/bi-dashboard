export interface KPIData {
  totalLeads: number;
  meetingsScheduled: number;
  meetingsDone: number;
  closedSales: number;
  conversionRate: number;
  realConversionRate: number;
  paidTrafficConversion: number;
  totalRevenue: number;
  noShowCount: number;
  inNegotiation: number;
}

export interface FunnelStage {
  phase: string;
  displayName: string;
  count: number;
  pipe: 'SDR' | 'CLOSER';
  conversionFromPrev?: number;
}

export interface SellerRow {
  name: string;
  sales: number;
  revenue: number;
  meetings: number;
  noShows: number;
  leads: number;
  conversionRate: number;
  rank: number;
}

export interface CourseStats {
  courseKey: string;
  displayName: string;
  leads: number;
  sales: number;
  meetings: number;
  leadsLandingPage: number;
  leadsOrganic: number;
  leadsMetaAds: number;
  revenue: number;
  averageTicket: number;
  conversionRate: number;
  originStats: LeadOriginStat[];
}

export interface DailyRhythm {
  date: string;
  meetingsDone: number;
  meetingsScheduled: number;
  noShows: number;
  newLeads: number;
  closedToday: number;
}

export interface CityCount {
  city: string;
  count: number;
  conversions: number;
}

export interface LeadOriginStat {
  origin: string;
  count: number;         // Total unique cards
  leadCount: number;     // Cards in SDR pipe
  confirmedCount: number; // Cards in Closer pipe
  percentage: number;
}

export interface AlertRule {
  id: string;
  severity: 'warning' | 'critical';
  message: string;
  triggered: boolean;
}

export interface RecentSale {
  id: string;
  clientName: string;
  course: string;
  value: number;
  date: string;
  seller: string;
}

export interface LossReasonStat {
  reason: string;
  count: number;
}

export interface SegmentStat {
  segment: string;
  revenue: number;
  count: number;
}

export interface SegmentConversion {
  segment: string;
  totalLeads: number;
  scheduledLeads: number;
  convertedLeads: number;
  conversionRate: number;
  meta: number;
  reachedPercentage: number;
}

export interface LeadTrendPoint {
  date: string;         // DD/MM
  landingPage: number;
  metaAds: number;      // Meta + WhatsApp unified
  organic: number;
  other: number;
}

export interface LeadTrendData {
  all: LeadTrendPoint[];
  byCourse: Record<string, LeadTrendPoint[]>;
  courseNames: Record<string, string>;
}

export interface CampaignStat {
  campaign: string;
  leads: number;
  conversions: number;
  conversionRate: number;
  spend?: number;
  cpl?: number;
}
export interface OriginTimelinePoint {
  date: string;
  fullDate: string;
  [origin: string]: any; // dynamic keys for origins
}

export interface OriginTimeline {
  data: OriginTimelinePoint[];
  origins: string[];
}

export interface DashboardData {
  kpis: KPIData;
  funnel: FunnelStage[];
  sellers: SellerRow[];
  courses: CourseStats[];
  dailyRhythm: DailyRhythm;
  cities: CityCount[];
  leadOrigins: LeadOriginStat[];
  leadOriginTimeline?: OriginTimeline; // Nova seção para timeline
  alerts: AlertRule[];
  recentSales: RecentSale[];
  lossReasons: LossReasonStat[];
  segments: SegmentStat[];
  segmentConversion: SegmentConversion[];
  leadTrend: LeadTrendData;
  campaigns: CampaignStat[]; // Nova seção
  lastRefreshed: string;
  config?: Record<string, string>;
}
