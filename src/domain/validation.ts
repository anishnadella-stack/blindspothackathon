import { isValidISODate } from './dates';
import type { CaseEvent, LeadCase } from './types';

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

export function validateEventInput(e: Pick<CaseEvent, 'date' | 'status' | 'datePrecision'>, today: string): ValidationResult {
  const errors: string[] = [];
  if (e.date !== null && e.date !== '') {
    if (!isValidISODate(e.date)) errors.push('Enter a real date (YYYY-MM-DD).');
    else if (e.date > today) errors.push('The date cannot be in the future.');
  }
  if ((e.date === null || e.date === '') && e.status === 'confirmed') {
    errors.push('A confirmed event needs a date. Choose "date unknown" or add the date.');
  }
  return { ok: errors.length === 0, errors };
}

export function validateBloodLeadValue(raw: string): { value: number | null; error: string | null } {
  if (raw.trim() === '') return { value: null, error: null };
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return { value: null, error: 'Enter a number of 0 or more.' };
  if (n > 200) return { value: null, error: 'That value looks too high. Check the lab report.' };
  return { value: Math.round(n * 10) / 10, error: null };
}

/** Light structural check for imported JSON. Returns null when the object is not a Lead Duty case. */
export function parseImportedCase(raw: unknown): LeadCase | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Partial<LeadCase>;
  if (c.schemaVersion !== 1 || typeof c.caseId !== 'string' || !Array.isArray(c.events) || !Array.isArray(c.documents)) return null;
  if (!c.housing || !c.property || !c.bloodLead) return null;
  return c as LeadCase;
}
