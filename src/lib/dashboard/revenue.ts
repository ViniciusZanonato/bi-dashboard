export const OFFICIAL_REVENUE_FIELD = 'valor_negociado';

type RevenueLead = {
  valor_negociado?: unknown;
  valor_venda?: unknown;
};

export function parseRevenueMoney(value: unknown): number {
  const raw = String(value ?? '').trim();
  if (!raw) return 0;

  const numeric = raw.replace(/[^\d,.-]/g, '');
  if (!numeric) return 0;

  const hasComma = numeric.includes(',');
  const hasDot = numeric.includes('.');
  let normalized = numeric;

  if (hasComma && hasDot) {
    normalized =
      numeric.lastIndexOf(',') > numeric.lastIndexOf('.')
        ? numeric.replace(/\./g, '').replace(',', '.')
        : numeric.replace(/,/g, '');
  } else if (hasComma) {
    normalized = numeric.replace(/\./g, '').replace(',', '.');
  } else {
    normalized = numeric.replace(/,/g, '');
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function getOfficialRevenueValue(lead: RevenueLead | null | undefined): number {
  return parseRevenueMoney(lead?.valor_negociado);
}

export function sumOfficialRevenue(rows: RevenueLead[]): number {
  return rows.reduce((sum, row) => sum + getOfficialRevenueValue(row), 0);
}
