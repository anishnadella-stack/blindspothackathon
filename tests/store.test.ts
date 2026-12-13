import { describe, expect, it } from 'vitest';
import {
  addDocument,
  addEvent,
  createCase,
  deleteAllData,
  exportCaseJSON,
  getActiveCase,
  getCase,
  importCaseJSON,
  linkDocumentToEvent,
  listCases,
  removeDocument,
  removeEvent,
  subscribe,
  updateCase,
} from '../src/domain/caseStore';
import { validateBloodLeadValue, validateEventInput } from '../src/domain/validation';

describe('case store', () => {
  it('creates, persists and activates a case', () => {
    const c = createCase('Test');
    expect(getActiveCase()?.caseId).toBe(c.caseId);
    expect(listCases()).toHaveLength(1);
  });

  it('adds events and documents and links them both ways', () => {
    const c = createCase();
    const ev = addEvent(c.caseId, 'VERIFICATION_OCCURRED', { date: '2026-12-01', status: 'confirmed' });
    const doc = addDocument(c.caseId, { kind: 'response_received', label: 'email' });
    linkDocumentToEvent(c.caseId, doc.id, ev.id);
    const stored = getCase(c.caseId)!;
    expect(stored.events[0].documentIds).toContain(doc.id);
    expect(stored.documents[0].linkedEventIds).toContain(ev.id);
    removeDocument(c.caseId, doc.id);
    expect(getCase(c.caseId)!.events[0].documentIds).toHaveLength(0);
    removeEvent(c.caseId, ev.id);
    expect(getCase(c.caseId)!.events).toHaveLength(0);
  });

  it('notifies subscribers on change', () => {
    const c = createCase();
    let calls = 0;
    const unsub = subscribe(() => calls++);
    updateCase(c.caseId, (x) => ({ ...x, title: 'Renamed' }));
    unsub();
    expect(calls).toBeGreaterThan(0);
    expect(getCase(c.caseId)!.title).toBe('Renamed');
  });

  it('exports and re-imports a case', () => {
    const c = createCase('Round trip');
    addEvent(c.caseId, 'BLOOD_SAMPLE_TAKEN', { date: '2026-10-01', status: 'confirmed' });
    const json = exportCaseJSON(c.caseId);
    deleteAllData();
    expect(listCases()).toHaveLength(0);
    const imported = importCaseJSON(json);
    expect(imported.events).toHaveLength(1);
  });

  it('rejects imports that are not Lead Duty cases', () => {
    expect(() => importCaseJSON('{"hello":1}')).toThrow(/not a Lead Duty case/);
    expect(() => importCaseJSON('not json')).toThrow(/not valid JSON/);
  });
});

describe('validation', () => {
  it('rejects future and invalid dates and confirmed-without-date', () => {
    expect(validateEventInput({ date: '2027-01-01', status: 'claimed', datePrecision: 'exact' }, '2026-12-12').ok).toBe(false);
    expect(validateEventInput({ date: '2026-02-31', status: 'claimed', datePrecision: 'exact' }, '2026-12-12').ok).toBe(false);
    expect(validateEventInput({ date: null, status: 'confirmed', datePrecision: 'unknown' }, '2026-12-12').ok).toBe(false);
    expect(validateEventInput({ date: null, status: 'unknown', datePrecision: 'unknown' }, '2026-12-12').ok).toBe(true);
  });
  it('validates blood lead values', () => {
    expect(validateBloodLeadValue('6.25').value).toBe(6.3);
    expect(validateBloodLeadValue('-1').error).not.toBeNull();
    expect(validateBloodLeadValue('abc').error).not.toBeNull();
    expect(validateBloodLeadValue('').value).toBeNull();
  });
});
