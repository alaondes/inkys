// Agendamento de banners: datas "AAAA-MM-DD" (opcionais), no fuso do Brasil.
// O dia final vale até 23:59:59 (inclusive).
export type BannerScheduleStatus = 'always' | 'scheduled' | 'live' | 'expired';

interface Schedulable {
  startDate?: string;
  endDate?: string;
  scheduleMode?: 'always' | 'dates';
}

/** Data de hoje no Brasil (America/Sao_Paulo) no formato AAAA-MM-DD. */
export function todayInBrazil(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function getBannerStatus(b: Schedulable, today: string = todayInBrazil()): BannerScheduleStatus {
  if (b.scheduleMode === 'always') return 'always';
  const start = b.startDate || '';
  const end = b.endDate || '';
  if (!start && !end) return 'always';
  if (start && today < start) return 'scheduled';
  if (end && today > end) return 'expired';
  return 'live';
}

export function isBannerVisible(b: Schedulable, today?: string): boolean {
  const s = getBannerStatus(b, today);
  return s === 'always' || s === 'live';
}
