/**
 * Date-only helpers. All math is done on UTC calendar dates to avoid time-zone drift.
 *
 * Counting convention (documented, not taken from the regulation): the day after the
 * trigger is day 1. The regulation text we reviewed does not state a counting rule,
 * so the UI always shows this convention next to any calculated date.
 */
import type { ISODate } from './types';

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidISODate(value: unknown): value is ISODate {
  if (typeof value !== 'string' || !ISO_RE.test(value)) return false;
  const d = toUTC(value);
  return !Number.isNaN(d.getTime()) && fromUTC(d) === value;
}

export function toUTC(iso: ISODate): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function fromUTC(d: Date): ISODate {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayISO(now: Date = new Date()): ISODate {
  // Local calendar date of the user.
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addCalendarDays(iso: ISODate, days: number): ISODate {
  const d = toUTC(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUTC(d);
}

export function compareISO(a: ISODate, b: ISODate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function daysBetween(from: ISODate, to: ISODate): number {
  return Math.round((toUTC(to).getTime() - toUTC(from).getTime()) / 86_400_000);
}

function nthWeekday(year: number, month: number, weekday: number, n: number): Date {
  const first = new Date(Date.UTC(year, month, 1));
  const offset = (weekday - first.getUTCDay() + 7) % 7;
  return new Date(Date.UTC(year, month, 1 + offset + (n - 1) * 7));
}

function lastWeekday(year: number, month: number, weekday: number): Date {
  const last = new Date(Date.UTC(year, month + 1, 0));
  const offset = (last.getUTCDay() - weekday + 7) % 7;
  return new Date(Date.UTC(year, month, last.getUTCDate() - offset));
}

/** Weekend holidays are observed Friday (if Saturday) or Monday (if Sunday), per OPM practice. */
function observed(d: Date): Date {
  const day = d.getUTCDay();
  const o = new Date(d);
  if (day === 6) o.setUTCDate(o.getUTCDate() - 1);
  if (day === 0) o.setUTCDate(o.getUTCDate() + 1);
  return o;
}

const holidayCache = new Map<number, Set<ISODate>>();

/** Observed U.S. federal holidays (5 U.S.C. 6103) that fall in the given calendar year. */
export function federalHolidays(year: number): Set<ISODate> {
  const cached = holidayCache.get(year);
  if (cached) return cached;
  const candidates: Date[] = [];
  for (const y of [year, year + 1]) {
    candidates.push(
      observed(new Date(Date.UTC(y, 0, 1))), // New Year's Day
      nthWeekday(y, 0, 1, 3), // Birthday of Martin Luther King, Jr.
      nthWeekday(y, 1, 1, 3), // Washington's Birthday
      lastWeekday(y, 4, 1), // Memorial Day
      observed(new Date(Date.UTC(y, 5, 19))), // Juneteenth
      observed(new Date(Date.UTC(y, 6, 4))), // Independence Day
      nthWeekday(y, 8, 1, 1), // Labor Day
      nthWeekday(y, 9, 1, 2), // Columbus Day
      observed(new Date(Date.UTC(y, 10, 11))), // Veterans Day
      nthWeekday(y, 10, 4, 4), // Thanksgiving Day
      observed(new Date(Date.UTC(y, 11, 25))), // Christmas Day
    );
  }
  const set = new Set<ISODate>();
  for (const d of candidates) {
    if (d.getUTCFullYear() === year) set.add(fromUTC(d));
  }
  holidayCache.set(year, set);
  return set;
}

export function isBusinessDay(iso: ISODate): boolean {
  const d = toUTC(iso);
  const day = d.getUTCDay();
  if (day === 0 || day === 6) return false;
  return !federalHolidays(d.getUTCFullYear()).has(iso);
}

/** Adds N business days, skipping weekends and observed federal holidays. Day after trigger is day 1. */
export function addBusinessDays(iso: ISODate, days: number): ISODate {
  let current = iso;
  let remaining = days;
  while (remaining > 0) {
    current = addCalendarDays(current, 1);
    if (isBusinessDay(current)) remaining -= 1;
  }
  return current;
}

export function formatDate(iso: ISODate | null): string {
  if (!iso) return 'Unknown';
  const d = toUTC(iso);
  return d.toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
}
