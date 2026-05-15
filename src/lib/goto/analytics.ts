export type GoToDirectionKey = 'inbound' | 'outbound' | 'internal';

export interface GoToRankedCaller {
  name: string;
  calls: number;
  answered: number;
  totalDuration: number;
  avgDuration: number;
  attendanceRate: number;
  directionCounts: Record<GoToDirectionKey, number>;
}

export function emptyGoToDirectionStats(): Record<GoToDirectionKey, number> {
  return { inbound: 0, outbound: 0, internal: 0 };
}

export function parseTimeToMinutes(value?: string | null): number | null {
  const text = String(value || '').trim();
  if (!text) return null;
  const match = text.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function isDateWithinDailyTimeWindow(date: Date | null, startHour?: string | null, endHour?: string | null): boolean {
  const start = parseTimeToMinutes(startHour);
  const end = parseTimeToMinutes(endHour);
  if (start === null && end === null) return true;
  if (!date || Number.isNaN(date.getTime())) return false;

  const minutes = date.getHours() * 60 + date.getMinutes();
  const resolvedStart = start ?? 0;
  const resolvedEnd = end ?? 23 * 60 + 59;

  if (resolvedStart <= resolvedEnd) return minutes >= resolvedStart && minutes <= resolvedEnd;
  return minutes >= resolvedStart || minutes <= resolvedEnd;
}

export function filterCallsByDailyTimeWindow<T>(
  calls: T[],
  getDate: (call: T) => Date | null,
  startHour?: string | null,
  endHour?: string | null
): T[] {
  if (parseTimeToMinutes(startHour) === null && parseTimeToMinutes(endHour) === null) return calls;
  return calls.filter((call) => isDateWithinDailyTimeWindow(getDate(call), startHour, endHour));
}

export function buildGoToCallRanking<T>(
  calls: T[],
  options: {
    getName: (call: T) => string;
    getDuration: (call: T) => number;
    getAnswered: (call: T) => boolean;
    getDirection: (call: T) => GoToDirectionKey | null;
  }
): GoToRankedCaller[] {
  const byName = new Map<string, GoToRankedCaller>();

  calls.forEach((call) => {
    const name = options.getName(call).trim() || 'Sem identificacao';
    const current = byName.get(name) || {
      name,
      calls: 0,
      answered: 0,
      totalDuration: 0,
      avgDuration: 0,
      attendanceRate: 0,
      directionCounts: emptyGoToDirectionStats(),
    };
    const direction = options.getDirection(call);
    current.calls += 1;
    current.answered += options.getAnswered(call) ? 1 : 0;
    current.totalDuration += Math.max(0, Math.floor(options.getDuration(call) || 0));
    if (direction) current.directionCounts[direction] += 1;
    byName.set(name, current);
  });

  return Array.from(byName.values())
    .map((row) => ({
      ...row,
      avgDuration: row.calls > 0 ? Math.floor(row.totalDuration / row.calls) : 0,
      attendanceRate: row.calls > 0 ? Math.round((row.answered / row.calls) * 100) : 0,
    }))
    .sort((a, b) => b.calls - a.calls || b.totalDuration - a.totalDuration || a.name.localeCompare(b.name));
}
