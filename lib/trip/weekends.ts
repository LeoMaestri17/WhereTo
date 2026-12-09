import { WINDOWS, type TripWindow } from './catalogue';

/**
 * The weekends the date control offers: the next eight, Friday to Sunday.
 *
 * Computed from today rather than committed, because a list written down in December is wrong
 * by January. Two of them are pre-priced (WINDOWS, from the warm run) and load instantly; the
 * rest are priced on demand by /api/price, within the quota rules there.
 *
 * "Today" is Los Angeles today. The cohort lives there, and a UTC date flips to tomorrow at four
 * in the afternoon, which would drop this Friday from the list on Thursday evening.
 */

export const WEEKENDS_OFFERED = 8;

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** "2026-12-09", in Los Angeles. */
export function todayInLA(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function weekday(iso: string): number {
  return new Date(`${iso}T12:00:00Z`).getUTCDay();
}

/** "11-13 December", or "31 January-2 February" across a month end. */
function labelFor(friday: string, sunday: string): string {
  const [, fm, fd] = friday.split('-').map(Number);
  const [, sm, sd] = sunday.split('-').map(Number);
  return fm === sm ? `${fd}-${sd} ${MONTHS[sm - 1]}` : `${fd} ${MONTHS[fm - 1]}-${sd} ${MONTHS[sm - 1]}`;
}

/** The weekend that starts on this Friday. Pre-priced weekends keep their committed record. */
export function windowFor(friday: string): TripWindow {
  const committed = WINDOWS.find((w) => w.id === friday);
  if (committed) return committed;
  const sunday = addDays(friday, 2);
  return { id: friday, outbound: friday, return: sunday, nights: 2, label: labelFor(friday, sunday) };
}

/**
 * The next eight Fridays. A Friday that is today still counts — you can leave this afternoon —
 * but on a Saturday or Sunday the weekend is already under way and the list starts at the next.
 */
export function upcomingWindows(now = new Date()): TripWindow[] {
  const today = todayInLA(now);
  const day = weekday(today);
  const first = addDays(today, (5 - day + 7) % 7);
  return Array.from({ length: WEEKENDS_OFFERED }, (_, i) => windowFor(addDays(first, i * 7)));
}

export function isPrePriced(windowId: string): boolean {
  return WINDOWS.some((w) => w.id === windowId);
}

/** A Friday in the offered list, or a pre-priced weekend. Anything else is not a weekend we sell. */
export function isOfferedWindow(windowId: string, now = new Date()): boolean {
  return isPrePriced(windowId) || upcomingWindows(now).some((w) => w.id === windowId);
}

/** The pre-priced weekend closest in time, which is what a refused live lookup falls back to. */
export function nearestPrePriced(windowId: string): TripWindow {
  const t = Date.parse(windowId);
  return WINDOWS.reduce((best, w) =>
    Math.abs(Date.parse(w.id) - t) < Math.abs(Date.parse(best.id) - t) ? w : best,
  );
}
