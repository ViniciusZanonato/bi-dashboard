export const DASHBOARD_REQUEST_SETORES = ['extensao', 'vestibular', 'all'] as const;

export type DashboardRequestSetor = (typeof DASHBOARD_REQUEST_SETORES)[number];
export type DashboardSupportedSetor = Exclude<DashboardRequestSetor, 'all'>;

export const DASHBOARD_SETOR_ALL_ERROR =
  'setor=all desabilitado: contrato agregado ainda nao validado. Use `extensao` ou `vestibular`.';

export function parseDashboardRequestSetor(raw: string | null | undefined): DashboardRequestSetor {
  const normalized = String(raw || 'extensao').trim().toLowerCase();
  if (normalized === 'vestibular' || normalized === 'all') return normalized;
  return 'extensao';
}

export function ensureSupportedDashboardSetor(setor: DashboardRequestSetor | string): DashboardSupportedSetor {
  if (setor === 'extensao' || setor === 'vestibular') return setor;
  if (setor === 'all') throw new Error(DASHBOARD_SETOR_ALL_ERROR);
  throw new Error(`Setor de dashboard invalido: ${setor}`);
}
