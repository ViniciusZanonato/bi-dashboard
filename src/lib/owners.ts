export function normalizeOwnerKey(value: unknown): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function splitOwnerNames(value: unknown): string[] {
  return String(value || '')
    .split(/[,;|/]+|\s+&\s+/)
    .map((name) => name.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
}

export function uniqueOwnerNames(values: unknown[]): string[] {
  const owners = new Map<string, string>();

  for (const value of values) {
    for (const name of splitOwnerNames(value)) {
      const key = normalizeOwnerKey(name);
      if (!key || key === 'sem responsavel' || key === 'sem consultor') continue;
      if (!owners.has(key)) owners.set(key, name);
    }
  }

  return Array.from(owners.values());
}
