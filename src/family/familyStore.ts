/**
 * Per-case storage for family-tools data, kept beside (not inside) the canonical case.
 * Key: leadduty.family.v1.<caseId>. Core's deleteCase/deleteAllData remove it too.
 */
import { useSyncExternalStore } from 'react';
import { getCase } from '../api';
import { buildDemoFamilyData } from './demoSeed';
import type { Communication, FamilyData, Reminder, ResponseCheck, TrackedQuestion } from './model';

export const FAMILY_PREFIX = 'leadduty.family.v1.';

const listeners = new Set<() => void>();
let version = 0;

function emit() {
  version += 1;
  for (const l of listeners) l();
}

export function subscribeFamily(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function familyId(prefix: string): string {
  const rand = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${rand}`;
}

function empty(caseId: string): FamilyData {
  return { version: 1, caseId, communications: [], checks: [], reminders: [] };
}

export function getFamilyData(caseId: string): FamilyData {
  const s = storage();
  const raw = s?.getItem(FAMILY_PREFIX + caseId);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as FamilyData;
      if (parsed && parsed.version === 1 && parsed.caseId === caseId) return parsed;
    } catch {
      /* fall through to empty */
    }
  }
  // Synthetic demo cases get matching synthetic letters the first time they are opened.
  const c = getCase(caseId);
  if (c?.isDemo) {
    const seeded = buildDemoFamilyData(c);
    if (seeded) {
      s?.setItem(FAMILY_PREFIX + caseId, JSON.stringify(seeded));
      return seeded;
    }
  }
  return empty(caseId);
}

export function updateFamilyData(caseId: string, fn: (d: FamilyData) => FamilyData): FamilyData {
  const next = fn(structuredClone(getFamilyData(caseId)));
  const s = storage();
  if (!s) throw new Error('This browser is not allowing Lead Duty to save data.');
  try {
    s.setItem(FAMILY_PREFIX + caseId, JSON.stringify(next));
  } catch {
    throw new Error('Could not save. The browser storage may be full.');
  }
  emit();
  return next;
}

export function addCommunication(caseId: string, comm: Communication): void {
  updateFamilyData(caseId, (d) => ({ ...d, communications: [...d.communications, comm] }));
}

export function updateCommunication(caseId: string, id: string, fields: Partial<Communication>): void {
  updateFamilyData(caseId, (d) => ({ ...d, communications: d.communications.map((c) => (c.id === id ? { ...c, ...fields } : c)) }));
}

export function removeCommunication(caseId: string, id: string): void {
  updateFamilyData(caseId, (d) => ({
    ...d,
    communications: d.communications.filter((c) => c.id !== id),
    checks: d.checks.filter((k) => k.commId !== id),
  }));
}

export function updateQuestion(caseId: string, questionId: string, fields: Partial<TrackedQuestion>): void {
  updateFamilyData(caseId, (d) => ({
    ...d,
    communications: d.communications.map((c) => ({ ...c, questions: c.questions.map((q) => (q.id === questionId ? { ...q, ...fields } : q)) })),
  }));
}

export function saveCheck(caseId: string, check: ResponseCheck): void {
  updateFamilyData(caseId, (d) => ({ ...d, checks: [...d.checks.filter((k) => k.id !== check.id), check] }));
}

export function addReminder(caseId: string, r: Reminder): void {
  updateFamilyData(caseId, (d) => ({ ...d, reminders: [...d.reminders, r] }));
}

export function updateReminder(caseId: string, id: string, fields: Partial<Reminder>): void {
  updateFamilyData(caseId, (d) => ({ ...d, reminders: d.reminders.map((r) => (r.id === id ? { ...r, ...fields } : r)) }));
}

export function removeReminder(caseId: string, id: string): void {
  updateFamilyData(caseId, (d) => ({ ...d, reminders: d.reminders.filter((r) => r.id !== id) }));
}

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Questions from sent letters. A question repeated in a later follow-up letter is shown once:
 * the latest copy (its status is the current one), with the date it was first asked.
 */
export function allQuestions(d: FamilyData): { q: TrackedQuestion; comm: Communication; firstAsked: string | null }[] {
  const sent = d.communications
    .filter((c) => c.direction === 'sent')
    .map((comm, i) => ({ comm, i }))
    .sort((a, b) => (a.comm.date ?? '0000').localeCompare(b.comm.date ?? '0000') || a.i - b.i)
    .map((x) => x.comm);
  const byText = new Map<string, { q: TrackedQuestion; comm: Communication; firstAsked: string | null }>();
  for (const comm of sent) {
    for (const q of comm.questions) {
      const k = norm(q.text);
      const prev = byText.get(k);
      byText.set(k, { q, comm, firstAsked: prev ? prev.firstAsked : comm.date });
    }
  }
  return [...byText.values()];
}

export function openQuestions(d: FamilyData) {
  return allQuestions(d).filter(({ q }) => q.status !== 'appears_answered' && q.status !== 'resolved_by_family');
}

export function useFamilyData(caseId: string): FamilyData {
  const v = useSyncExternalStore(subscribeFamily, () => version);
  // Re-read on every version bump; the read is cheap and keeps tabs in sync.
  void v;
  return getFamilyData(caseId);
}
