/**
 * Integration scenarios A–H from the final QA brief, run against the shared engine and the
 * family module together. Synthetic data only.
 */
import { describe, expect, it } from 'vitest';
import { addDocument, addEvent, createCase, getCase, updateCase } from '../src/domain/caseStore';
import { makeEvent } from '../src/domain/caseFactory';
import { analyzeCase } from '../src/domain/engine';
import { addReminder, getFamilyData } from '../src/family/familyStore';
import { packetText, SECTIONS } from '../src/family/packet';
import { checkResponse } from '../src/family/responseChecker';

const TODAY = '2026-12-12';

function base(title = 'Scenario') {
  const c = createCase(title);
  return updateCase(c.caseId, (x) => {
    x.childUnder6 = 'yes';
    x.housing = { pathway: 'voucher', pathwaySource: 'document', formNumbersSeen: ['HUD-52641'] };
    x.property = { builtBefore1978: 'yes', possibleExemption: 'no', source: 'document' };
    x.bloodLead = { value: 5.1, unit: 'ug/dL', sampleType: 'venous', confirmation: 'confirmed', testDate: '2026-10-05', source: 'document', documentIds: [] };
    x.events.push(makeEvent('BLOOD_SAMPLE_TAKEN', { date: '2026-10-05', status: 'confirmed', source: 'document' }));
    x.events.push(makeEvent('RESULT_RECEIVED_BY_FAMILY', { date: '2026-10-08', status: 'claimed' }));
    return x;
  });
}
const ob = (id: string, caseId: string) => analyzeCase(getCase(caseId)!, TODAY).obligations.find((o) => o.ruleId === id)!;

describe('integration scenarios', () => {
  it('A: complete, documented case shows supported dates and completions', () => {
    const c = base();
    addEvent(c.caseId, 'VERIFICATION_OCCURRED', { date: '2026-11-02', status: 'confirmed', source: 'written_confirmation' });
    addEvent(c.caseId, 'INVESTIGATION_COMPLETED', { date: '2026-11-12', status: 'confirmed', source: 'document' });
    addEvent(c.caseId, 'INVESTIGATION_REPORT_RECEIVED_BY_OWNER', { date: '2026-11-14', status: 'confirmed', source: 'document' });
    addDocument(c.caseId, { kind: 'investigation_report', label: 'EI report', origin: 'reported' });
    const a = analyzeCase(getCase(c.caseId)!, TODAY);
    expect(a.eligibility.status).toBe('likely');
    expect(ob('ENVIRONMENTAL_INVESTIGATION', c.caseId).state).toBe('COMPLETION_REPORTED');
    expect(ob('ENVIRONMENTAL_INVESTIGATION', c.caseId).deadlineDate).toBe('2026-11-17');
    expect(ob('HAZARD_REDUCTION', c.caseId).deadlineDate).toBe('2026-12-14');
    expect(a.missingDocuments.map((m) => m.id)).not.toContain('investigation');
  });

  it('B: unknown notification date produces no trigger date or deadline, and says why', () => {
    const c = base();
    addEvent(c.caseId, 'REPORT_SENT_TO_DESIGNATED_PARTY', { date: '2026-10-10', status: 'claimed' });
    const inv = ob('ENVIRONMENTAL_INVESTIGATION', c.caseId);
    expect(inv.deadlineDate).toBeNull();
    expect(inv.triggerDate).toBeNull();
    expect(inv.state).toBe('AWAITING_TRIGGER');
    expect(analyzeCase(getCase(c.caseId)!, TODAY).unknowns.join(' ')).toMatch(/verification or notification/i);
  });

  it('C: verification recorded without a date is shown as uncertain, not calculated', () => {
    const c = base();
    addEvent(c.caseId, 'VERIFICATION_OCCURRED', { date: null, status: 'unknown' });
    const inv = ob('ENVIRONMENTAL_INVESTIGATION', c.caseId);
    expect(inv.state).toBe('CANNOT_CALCULATE');
    expect(inv.deadlineDate).toBeNull();
  });

  it('D: conflicting dates are flagged rather than silently chosen', () => {
    const c = base();
    addEvent(c.caseId, 'INVESTIGATION_COMPLETED', { date: '2026-11-12', status: 'claimed' });
    addEvent(c.caseId, 'INVESTIGATION_COMPLETED', { date: '2026-11-19', status: 'claimed' });
    const a = analyzeCase(getCase(c.caseId)!, TODAY);
    expect(a.issues.some((i) => i.kind === 'conflict')).toBe(true);
  });

  it('E: a missing report is listed as missing, with no claim it was never created', () => {
    const c = base();
    addEvent(c.caseId, 'VERIFICATION_OCCURRED', { date: '2026-11-02', status: 'confirmed' });
    addEvent(c.caseId, 'INVESTIGATION_COMPLETED', { date: '2026-11-12', status: 'claimed' });
    const a = analyzeCase(getCase(c.caseId)!, TODAY);
    const miss = a.missingDocuments.find((m) => m.id === 'investigation')!;
    expect(miss).toBeTruthy();
    expect(`${miss.label} ${miss.why}`).not.toMatch(/never|violat|failed/i);
  });

  it('F: an incomplete reply leaves unaddressed questions without legal conclusions', () => {
    const c = base();
    const q = (id: string, text: string, topic: 'verification_date' | 'investigation_date' | 'clearance', need: 'date' | 'document') => ({
      q: { id, text, topic, need, status: 'awaiting' as const, answeredByCommId: null, answerQuote: null },
      commId: 'c',
    });
    const out = checkResponse({
      text: 'We verified the result with the clinic on November 2, 2026.',
      responseDate: '2026-11-20',
      questions: [q('a', 'When was it verified?', 'verification_date', 'date'), q('b', 'When is the investigation?', 'investigation_date', 'date'), q('c', 'Send the clearance report', 'clearance', 'document')],
      leadCase: getCase(c.caseId)!,
    });
    expect(out.questionResults.map((r) => r.status)).toEqual(['appears_answered', 'not_addressed', 'not_addressed']);
    expect(JSON.stringify(out)).not.toMatch(/violat|illegal|insufficient|failed to/i);
  });

  it('G: a personal reminder is never presented as a statutory deadline', () => {
    const c = base();
    addReminder(c.caseId, { id: 'r', label: 'Call agency', targetDate: '2026-12-01', done: false, relatedQuestionIds: [], createdAt: '' });
    const a = analyzeCase(getCase(c.caseId)!, TODAY);
    expect(a.obligations.some((o) => o.deadlineDate === '2026-12-01')).toBe(false);
    const text = packetText(getCase(c.caseId)!, a, getFamilyData(c.caseId), new Set(SECTIONS.map((s) => s.id)));
    expect(text).toMatch(/Reminders are dates the family chose. They are not legal deadlines/);
  });

  it('H: cases do not share events, documents or family data', () => {
    const a = base('Case A');
    const b = base('Case B');
    addEvent(a.caseId, 'VERIFICATION_OCCURRED', { date: '2026-11-02', status: 'confirmed' });
    addDocument(a.caseId, { kind: 'lab_report', label: 'A only', origin: 'reported' });
    addReminder(a.caseId, { id: 'r', label: 'A reminder', targetDate: null, done: false, relatedQuestionIds: [], createdAt: '' });
    const bb = getCase(b.caseId)!;
    expect(bb.events.some((e) => e.type === 'VERIFICATION_OCCURRED')).toBe(false);
    expect(bb.documents).toHaveLength(0);
    expect(getFamilyData(b.caseId).reminders).toHaveLength(0);
    expect(analyzeCase(bb, TODAY).obligations.find((o) => o.ruleId === 'ENVIRONMENTAL_INVESTIGATION')!.deadlineDate).toBeNull();
  });
});
