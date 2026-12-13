import { describe, expect, it } from 'vitest';
import { addBusinessDays, addCalendarDays, federalHolidays, isBusinessDay, isValidISODate } from '../src/domain/dates';

describe('dates', () => {
  it('validates ISO dates strictly', () => {
    expect(isValidISODate('2026-02-28')).toBe(true);
    expect(isValidISODate('2026-02-30')).toBe(false);
    expect(isValidISODate('2026/02/28')).toBe(false);
    expect(isValidISODate('')).toBe(false);
  });

  it('adds calendar days across month and year boundaries', () => {
    expect(addCalendarDays('2026-12-20', 15)).toBe('2027-01-04');
    expect(addCalendarDays('2028-02-20', 10)).toBe('2028-03-01');
  });

  it('knows observed federal holidays', () => {
    const h2026 = federalHolidays(2026);
    expect(h2026.has('2026-07-03')).toBe(true); // July 4 2026 is a Saturday -> observed Friday
    expect(h2026.has('2026-11-26')).toBe(true); // Thanksgiving
    expect(h2026.has('2026-12-25')).toBe(true);
    expect(federalHolidays(2027).has('2027-12-31')).toBe(true); // Jan 1 2028 is a Saturday -> observed Dec 31 2027
    expect(federalHolidays(2026).has('2026-01-19')).toBe(true); // MLK day
  });

  it('skips weekends and holidays when adding business days', () => {
    expect(isBusinessDay('2026-12-25')).toBe(false);
    // Wed Dec 23 2026 + 5 business days: Thu24, (Fri25 holiday), Mon28, Tue29, Wed30, Thu31
    expect(addBusinessDays('2026-12-23', 5)).toBe('2026-12-31');
    // Friday + 1 business day = Monday
    expect(addBusinessDays('2026-12-11', 1)).toBe('2026-12-14');
  });
});
