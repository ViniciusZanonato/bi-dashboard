export interface MarketingProject {
  id: string;
  name: string;
  logoSrc: string;
  sector: string;
  goalLeads?: number;
  dateStart?: string;
  dateEnd?: string;
  campaignKeys?: string[];
  labelMatchers: string[];
  campaignMatchers: string[];
  adsetMatchers: string[];
  courseMatchers: string[];
  includeVestibularWithoutStartday?: boolean;
  active?: boolean;
  sortOrder?: number;
}

export const MARKETING_PROJECTS: MarketingProject[] = [
  {
    id: 'startday',
    name: 'STARTDAY',
    logoSrc: '/logos/startday.png',
    sector: 'Vestibular',
    labelMatchers: ['STARTDAY', 'START DAY'],
    campaignMatchers: ['startday', 'start day'],
    adsetMatchers: ['startday', 'start day'],
    courseMatchers: ['startday', 'start day'],
  },
  {
    id: 'vestibular',
    name: 'Vestibular',
    logoSrc: '/logos/vestibular.png',
    sector: 'Vestibular',
    labelMatchers: [],
    campaignMatchers: ['vestibular', 'processo seletivo', 'graduacao', 'graduação'],
    adsetMatchers: ['vestibular', 'processo seletivo', 'graduacao', 'graduação'],
    courseMatchers: ['administracao', 'administração', 'sistemas de informacao', 'sistemas de informação', 'direito', 'pedagogia'],
    includeVestibularWithoutStartday: true,
  },
  {
    id: 'mba-business',
    name: 'MBA Business',
    logoSrc: '/logos/mba-business.png',
    sector: 'Extensao',
    labelMatchers: ['MBA BUSINESS', 'MBA', 'BUSINESS'],
    campaignMatchers: ['mba', 'business'],
    adsetMatchers: ['mba', 'business'],
    courseMatchers: ['mba', 'business', 'mba_business'],
  },
];

export interface MarketingCampaignOption {
  key: string;
  label: string;
  campaignId: string;
  source: 'meta';
  rows: number;
}

export interface TvMarketingProjectFormValue {
  id?: string;
  name: string;
  sector: string;
  logoUrl: string;
  goalLeads: number;
  dateStart: string;
  dateEnd: string;
  campaignKeys: string[];
  campaignMatchers: string[];
  active: boolean;
  sortOrder: number;
}

export function normalizeMarketingProjectKey(value: unknown): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function projectInitials(projectName: string): string {
  return projectName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
