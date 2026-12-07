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

/** "2026-12-31" -> "31/12" */
export function formatShortDate(d?: string): string {
  if (!d) return '';
  const [, m, day] = d.split('-');
  return `${day}/${m}`;
}

/** Data final anterior à inicial (o banner nunca apareceria). */
export function hasInvalidRange(b: Schedulable): boolean {
  if (b.scheduleMode === 'always') return false;
  return !!(b.startDate && b.endDate && b.endDate < b.startDate);
}

/** Texto curto do estado, ex.: "Começa em 20/12", "Terminou em 06/12". */
export function getBannerStatusLabel(b: Schedulable, today?: string): string {
  const st = getBannerStatus(b, today);
  if (st === 'always') return 'Sempre no ar';
  if (st === 'scheduled') return `Agendado · começa em ${formatShortDate(b.startDate)}`;
  if (st === 'expired') return `Expirado · terminou em ${formatShortDate(b.endDate)}`;
  return b.endDate ? `No ar · até ${formatShortDate(b.endDate)}` : 'No ar';
}
