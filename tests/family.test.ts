import { describe, expect, it } from 'vitest';
import { addEvent, createCase, deleteAllData, deleteCase, getCase, putCase, updateCase } from '../src/domain/caseStore';
import { makeEvent } from '../src/domain/caseFactory';
import { buildDemoCase } from '../src/domain/demo';
import { analyzeCase } from '../src/domain/engine';
import { addCommunication, addReminder, FAMILY_PREFIX, getFamilyData, openQuestions } from '../src/family/familyStore';
import type { TrackedQuestion } from '../src/family/model';
import { packetText, SECTIONS } from '../src/family/packet';
import { checkResponse, extractDates } from '../src/family/responseChecker';
import { DEMO_REPLY_TEXT } from '../src/family/demoSeed';
import { buildLetterDraft } from '../src/family/templates';
import type { LeadCase } from '../src/domain/types';

const TODAY = '2026-12-12';

function covered(): LeadCase {
  const c = createCase('Family test');
  return updateCase(c.caseId, (x) => {
    x.childUnder6 = 'yes';
    x.housing.pathway = 'voucher';
    x.property.builtBefore1978 = 'yes';
    x.property.possibleExemption = 'no';
    x.bloodLead = { ...x.bloodLead, value: 6.2, unit: 'ug/dL', sampleType: 'venous', confirmation: 'confirmed', testDate: '2026-10-01' };
    x.parties = [{ role: 'housing_agency', name: 'Riverside Housing Authority', contact: '' }];
    x.events.push(makeEvent('BLOOD_SAMPLE_TAKEN', { date: '2026-10-01', status: 'confirmed' }));
    return x;
  });
}

const Q = (id: string, text: string, topic: TrackedQuestion['topic'], need: TrackedQuestion['need']): TrackedQuestion => ({ id, text, topic, need, status: 'awaiting', answeredByCommId: null, answerQuote: null });
const QUESTIONS = [
  Q('q1', 'On what date was the result verified?', 'verification_date', 'date'),
  Q('q2', 'When is the environmental investigation expected?', 'investigation_date', 'date'),
  Q('q3', 'Please send a copy of the investigation report.', 'investigation_results', 'document'),
].map((q) => ({ q, commId: 'c1' }));

const BANNED = /violat|illegal|breach|negligen|liable|failed to comply|unlawful|sufficient|insufficient/i;

describe('letters', () => {
  it('builds a verification letter only from case facts, with questions and no legal conclusions', () => {
    const c = covered();
    const d = buildLetterDraft(c, analyzeCase(c, TODAY), 'REQUEST_VERIFICATION');
    expect(d.body).toContain('Riverside Housing Authority');
    expect(d.body).toContain('6.2 µg/dL');
    expect(d.body).toContain('24 CFR 35.1225');
    expect(d.questions.length).toBeGreaterThan(0);
    expect(d.body).not.toMatch(BANNED);
    expect(d.body).not.toMatch(/deadline|missed|overdue|clock/i);
    expect(d.missingFacts).toEqual(['Doctor, clinic or health department contact (optional, Case facts).']);
  });

  it('uses placeholders and lists missing facts when the case is incomplete', () => {
    const c = createCase('Sparse');
    const d = buildLetterDraft(c, analyzeCase(c, TODAY), 'REQUEST_VERIFICATION');
    expect(d.body).toContain('[result value and units]');
    expect(d.body).toContain('[date of the blood test]');
    expect(d.missingFacts.join(' ')).toMatch(/result value/i);
    expect(d.missingFacts.join(' ')).toMatch(/type of housing assistance/i);
    expect(d.cautions.join(' ')).toMatch(/cannot yet tell|not .*confirmed/i);
  });

  it('builds a follow-up letter carrying the unanswered questions and their dates', () => {
    const c = covered();
    const d = buildLetterDraft(c, analyzeCase(c, TODAY), 'FOLLOW_UP', [{ text: 'When is the environmental investigation expected?', askedOn: '2026-11-01', topic: 'investigation_date', need: 'date' }]);
    expect(d.body).toContain('November 1, 2026');
    expect(d.body).toContain('1. When is the environmental investigation expected?');
    expect(d.questions[0].topic).toBe('investigation_date');
  });
});

describe('response checker', () => {
  it('extracts dates in several formats', () => {
    const ds = extractDates('Done on November 3, 2026, again 11/20/2026, then 2026-12-01 and Dec. 5.', 2026);
    expect(ds.map((d) => d.iso)).toEqual(['2026-11-03', '2026-12-05', '2026-11-20', '2026-12-01']);
    expect(ds.find((d) => d.iso === '2026-12-05')!.yearAssumed).toBe(true);
  });

  it('complete response: all questions appear answered', () => {
    const c = covered();
    const text =
      'We verified the result with the clinic on November 2, 2026. The environmental investigation is scheduled for November 10, 2026. A copy of the investigation report is attached.';
    const out = checkResponse({ text, responseDate: '2026-11-05', questions: QUESTIONS, leadCase: c });
    expect(out.questionResults.map((r) => r.status)).toEqual(['appears_answered', 'appears_answered', 'appears_answered']);
    expect(out.questionResults[0].quote).toContain('November 2, 2026');
  });

  it('incomplete response: unanswered questions are "not addressed", with no legal judgment', () => {
    const c = covered();
    const out = checkResponse({ text: 'Thank you for your letter. We are looking into it.', responseDate: '2026-11-05', questions: QUESTIONS, leadCase: c });
    expect(out.questionResults.every((r) => r.status === 'not_addressed')).toBe(true);
    expect(out.questionResults[0].interpretation).toBe('This point does not appear to be addressed in the reply.');
    expect(out.findings.some((f) => f.kind === 'ambiguity')).toBe(true);
    const all = [...out.summary, ...out.findings.map((f) => f.interpretation), ...out.questionResults.map((r) => r.interpretation)].join(' ');
    expect(all).not.toMatch(BANNED);
  });

  it('conflicting date: flags a mismatch with the timeline instead of choosing one', () => {
    const c = covered();
    addEvent(c.caseId, 'INVESTIGATION_COMPLETED', { date: '2026-11-20', status: 'claimed' });
    const out = checkResponse({ text: 'The environmental investigation was completed on November 18, 2026.', responseDate: '2026-11-25', questions: [], leadCase: getCase(c.caseId)! });
    const inc = out.findings.filter((f) => f.kind === 'inconsistency');
    expect(inc).toHaveLength(1);
    expect(inc[0].interpretation).toContain('November 18, 2026');
    expect(inc[0].interpretation).toContain('November 20, 2026');
    expect(getCase(c.caseId)!.events.find((e) => e.type === 'INVESTIGATION_COMPLETED')!.date).toBe('2026-11-20');
  });

  it('flags a "completed" date that is after the reply itself', () => {
    const c = covered();
    const out = checkResponse({ text: 'The inspection was completed on December 20, 2026.', responseDate: '2026-12-01', questions: [], leadCase: c });
    expect(out.findings.some((f) => f.kind === 'inconsistency' && f.interpretation.includes('after the reply'))).toBe(true);
  });

  it('future action: recorded as a commitment with its date, not as something that happened', () => {
    const c = covered();
    const out = checkResponse({ text: 'Our contractor will complete the repairs by January 15, 2027.', responseDate: '2026-12-10', questions: [], leadCase: c });
    const com = out.findings.find((f) => f.kind === 'commitment');
    expect(com?.date).toBe('2027-01-15');
    expect(out.findings.some((f) => f.kind === 'inconsistency')).toBe(false);
    expect(out.summary.join(' ')).toMatch(/will happen/);
  });

  it('ambiguous language: the demo reply is read as partial, with "inspection" and "fine" flagged', () => {
    const c = covered();
    const out = checkResponse({ text: DEMO_REPLY_TEXT, responseDate: '2026-12-01', questions: QUESTIONS, leadCase: c });
    const byId = Object.fromEntries(out.questionResults.map((r) => [r.questionId, r.status]));
    expect(byId.q1).toBe('not_addressed');
    expect(byId.q2).toBe('partly_answered');
    expect(byId.q3).toBe('partly_answered');
    const amb = out.findings.filter((f) => f.kind === 'ambiguity').map((f) => f.interpretation).join(' ');
    expect(amb).toMatch(/not necessarily an environmental investigation/);
    expect(amb).toMatch(/does not say what was tested/);
    expect(out.findings.some((f) => f.kind === 'document')).toBe(true);
  });

  it('keeps quotes (the reply’s words) separate from interpretations (the tool’s words)', () => {
    const c = covered();
    const out = checkResponse({ text: DEMO_REPLY_TEXT, responseDate: '2026-12-01', questions: QUESTIONS, leadCase: c });
    for (const f of out.findings) {
      expect(DEMO_REPLY_TEXT).toContain(f.quote);
      expect(DEMO_REPLY_TEXT).not.toContain(f.interpretation);
    }
  });

  it('does not treat paint condition as evidence of lead', () => {
    const c = covered();
    const out = checkResponse({ text: 'We saw peeling paint in the kitchen.', responseDate: '2026-12-01', questions: [], leadCase: c });
    expect(out.findings.some((f) => f.kind === 'ambiguity' && /only testing can/i.test(f.interpretation))).toBe(true);
  });
});

describe('family store and packet', () => {
  it('seeds the synthetic demo with a sent letter (3 open questions) and the reply', () => {
    const c = buildDemoCase('followup', TODAY);
    putCase(c);
    const fam = getFamilyData(c.caseId);
    expect(fam.communications.map((m) => m.direction)).toEqual(['sent', 'received']);
    expect(openQuestions(fam)).toHaveLength(3);
    expect(fam.communications[1].eventId).toBe(c.events.find((e) => e.type === 'COMMUNICATION_RECEIVED')!.id);
  });

  it('keeps family data separate between cases and removes it with the case', () => {
    const a = createCase('A');
    const b = createCase('B');
    addReminder(a.caseId, { id: 'r1', label: 'Call agency', targetDate: '2026-12-20', done: false, relatedQuestionIds: [], createdAt: '' });
    expect(getFamilyData(a.caseId).reminders).toHaveLength(1);
    expect(getFamilyData(b.caseId).reminders).toHaveLength(0);
    deleteCase(a.caseId);
    expect(window.localStorage.getItem(FAMILY_PREFIX + a.caseId)).toBeNull();
    addReminder(b.caseId, { id: 'r2', label: 'x', targetDate: null, done: false, relatedQuestionIds: [], createdAt: '' });
    deleteAllData();
    expect(window.localStorage.getItem(FAMILY_PREFIX + b.caseId)).toBeNull();
  });

  it('packet uses only recorded facts and labels reminders as not legal deadlines', () => {
    const c = covered();
    addReminder(c.caseId, { id: 'r1', label: 'Call the agency', targetDate: '2026-12-20', done: false, relatedQuestionIds: [], createdAt: '' });
    addCommunication(c.caseId, {
      id: 'c1', direction: 'sent', date: '2026-11-01', dateStatus: 'claimed', counterpartRole: 'housing_agency', counterpartName: 'Riverside Housing Authority',
      subject: 'Request', body: 'Body text', letterKind: 'REQUEST_VERIFICATION', questions: [QUESTIONS[0].q], inReplyTo: null, eventId: null, documentId: null, createdAt: '',
    });
    const cc = getCase(c.caseId)!;
    const text = packetText(cc, analyzeCase(cc, TODAY), getFamilyData(c.caseId), new Set(SECTIONS.map((s) => s.id)));
    expect(text).toContain('not legal deadlines');
    expect(text).toContain("family's target date December 20, 2026");
    expect(text).toContain('On what date was the result verified?');
    expect(text).toContain('It is not a legal finding');
    expect(text).not.toMatch(/\bviolated\b(?! a law\.)/);
    // No investigation event was recorded, so none may appear in the packet timeline.
    expect(text).not.toMatch(/Environmental investigation completed \|/);
  });
});

describe('follow-up de-duplication', () => {
  it('shows a question repeated in a follow-up once, with its first-asked date and current status', () => {
    const c = covered();
    const base = { dateStatus: 'claimed' as const, counterpartRole: 'housing_agency' as const, counterpartName: 'X', body: '', inReplyTo: null, eventId: null, documentId: null, createdAt: '' };
    addCommunication(c.caseId, { ...base, id: 'a', direction: 'sent', date: '2026-11-01', subject: 'First', letterKind: 'REQUEST_VERIFICATION', questions: [{ ...QUESTIONS[1].q, id: 'qa', status: 'partly_answered' }] });
    addCommunication(c.caseId, { ...base, id: 'b', direction: 'sent', date: '2026-12-01', subject: 'Follow-up', letterKind: 'FOLLOW_UP', questions: [{ ...QUESTIONS[1].q, id: 'qb', status: 'awaiting' }] });
    const open = openQuestions(getFamilyData(c.caseId));
    expect(open).toHaveLength(1);
    expect(open[0].q.id).toBe('qb');
    expect(open[0].firstAsked).toBe('2026-11-01');
  });
});

describe('checker improvements (final audit)', () => {
  it('flags "we have taken all required steps" as general wording', () => {
    const c = covered();
    const out = checkResponse({ text: 'We have taken all required steps.', responseDate: '2026-12-01', questions: [], leadCase: c });
    expect(out.findings.some((f) => f.kind === 'ambiguity' && /does not say which steps/.test(f.interpretation))).toBe(true);
  });

  it('marks a date that already matches the timeline so it is not offered again', () => {
    const c = covered();
    addEvent(c.caseId, 'VERIFICATION_OCCURRED', { date: '2026-11-13', status: 'confirmed' });
    const out = checkResponse({ text: 'We verified the result with the clinic on November 13, 2026.', responseDate: '2026-12-01', questions: [], leadCase: getCase(c.caseId)! });
    const d = out.findings.find((f) => f.kind === 'date')!;
    expect(d.matchesTimeline).toBe(true);
    expect(out.findings.some((f) => f.kind === 'inconsistency')).toBe(false);
  });

  it('gives every finding a confidence level and flags relative dates as low confidence', () => {
    const c = covered();
    const out = checkResponse({ text: 'An HQS inspection was done on the 5th of November. We will send the report next week.', responseDate: '2026-12-01', questions: [], leadCase: c });
    expect(out.findings.every((f) => f.confidence)).toBe(true);
    expect(out.findings.find((f) => f.kind === 'date' && f.date === '2026-11-05')).toBeTruthy();
    expect(out.findings.some((f) => f.kind === 'date' && f.confidence === 'low' && /next week/.test(f.interpretation))).toBe(true);
    expect(out.findings.some((f) => /Housing Quality Standards/.test(f.interpretation))).toBe(true);
    expect(out.summary.join(' ')).not.toMatch(/sentence/);
  });

  it('packet leaves the blood lead value out unless chosen', () => {
    const c = covered();
    const a = analyzeCase(getCase(c.caseId)!, TODAY);
    const without = packetText(getCase(c.caseId)!, a, getFamilyData(c.caseId), new Set(['summary']));
    expect(without).not.toContain('6.2');
    const withIt = packetText(getCase(c.caseId)!, a, getFamilyData(c.caseId), new Set(['summary', 'result']));
    expect(withIt).toContain('6.2');
  });
});
