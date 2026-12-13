import { describe, expect, it } from 'vitest';
import { createEmptyCase, makeDocument, makeEvent } from '../src/domain/caseFactory';
import { buildDemoCase } from '../src/domain/demo';
import { analyzeCase } from '../src/domain/engine';
import type { LeadCase, Obligation } from '../src/domain/types';

const TODAY = '2026-12-12';

function coveredVoucherCase(): LeadCase {
  const c = createEmptyCase('test');
  c.childUnder6 = 'yes';
  c.housing.pathway = 'voucher';
  c.property.builtBefore1978 = 'yes';
  c.property.possibleExemption = 'no';
  c.bloodLead = { ...c.bloodLead, value: 6.2, unit: 'ug/dL', sampleType: 'venous', confirmation: 'confirmed', testDate: '2026-10-01' };
  c.events.push(makeEvent('BLOOD_SAMPLE_TAKEN', { date: '2026-10-01', status: 'confirmed', source: 'document' }));
  return c;
}

const ob = (c: LeadCase, id: string): Obligation => {
  const o = analyzeCase(c, TODAY).obligations.find((x) => x.ruleId === id);
  if (!o) throw new Error(`missing ${id}`);
  return o;
};

describe('eligibility', () => {
  it('is likely when all facts support coverage', () => {
    expect(analyzeCase(coveredVoucherCase(), TODAY).eligibility.status).toBe('likely');
  });
  it('cannot assess without a housing pathway', () => {
    const c = coveredVoucherCase();
    c.housing.pathway = 'unknown';
    const a = analyzeCase(c, TODAY);
    expect(a.eligibility.status).toBe('cannot_assess');
    expect(a.obligations.every((o) => o.state === 'NOT_ESTABLISHED')).toBe(true);
    expect(a.obligations.every((o) => o.deadlineDate === null)).toBe(true);
  });
  it('is unlikely below the 3.5 threshold and produces no deadlines', () => {
    const c = coveredVoucherCase();
    c.bloodLead.value = 3.2;
    const a = analyzeCase(c, TODAY);
    expect(a.eligibility.status).toBe('unlikely');
    expect(a.obligations.every((o) => o.deadlineDate === null)).toBe(true);
  });
  it('treats a screening result as uncertain, not covered', () => {
    const c = coveredVoucherCase();
    c.bloodLead.confirmation = 'screening';
    expect(analyzeCase(c, TODAY).eligibility.status).toBe('possible');
  });
  it('treats a HUD form number as a clue, never as proof', () => {
    const c = coveredVoucherCase();
    c.housing.pathway = 'unknown';
    c.housing.formNumbersSeen = ['hud 52641'];
    const a = analyzeCase(c, TODAY);
    expect(a.eligibility.status).toBe('cannot_assess');
    expect(a.eligibility.clues[0]).toContain('not proof');
  });
  it('flags a form number that does not match the selected pathway', () => {
    const c = coveredVoucherCase();
    c.housing.formNumbersSeen = ['HUD-50059'];
    expect(analyzeCase(c, TODAY).eligibility.status).toBe('possible');
  });
  it('does not convert umol/L', () => {
    const c = coveredVoucherCase();
    c.bloodLead.unit = 'umol/L';
    c.bloodLead.value = 0.3;
    const a = analyzeCase(c, TODAY);
    expect(a.eligibility.status).toBe('possible');
    expect(a.eligibility.uncertainties.join(' ')).toContain('does not convert');
  });
});

describe('duty engine: triggers', () => {
  it('never starts the 15-day clock from the blood test date alone', () => {
    const o = ob(coveredVoucherCase(), 'ENVIRONMENTAL_INVESTIGATION');
    expect(o.state).toBe('AWAITING_TRIGGER');
    expect(o.deadlineDate).toBeNull();
  });

  it('a family report creates a verification duty but does not start the 15-day clock', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('REPORT_SENT_TO_DESIGNATED_PARTY', { date: '2026-11-01', status: 'confirmed' }));
    c.events.push(makeEvent('REPORT_RECEIVED_BY_DESIGNATED_PARTY', { date: '2026-11-03', status: 'confirmed', source: 'document' }));
    const verify = ob(c, 'VERIFY_REPORT');
    expect(verify.state).toBe('CANNOT_CALCULATE');
    expect(verify.deadlineDate).toBeNull();
    expect(verify.explanation).toContain('immediately');
    const inv = ob(c, 'ENVIRONMENTAL_INVESTIGATION');
    expect(inv.state).toBe('AWAITING_TRIGGER');
    expect(inv.deadlineDate).toBeNull();
  });

  it('calculates the 15-day deadline only from a confirmed verification date', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('VERIFICATION_OCCURRED', { date: '2026-12-01', status: 'confirmed', source: 'written_confirmation' }));
    const inv = ob(c, 'ENVIRONMENTAL_INVESTIGATION');
    expect(inv.state).toBe('DEADLINE_CALCULATED');
    expect(inv.deadlineDate).toBe('2026-12-16');
    expect(inv.deadlineIsEstimate).toBe(false);
    expect(inv.citation).toBe('24 CFR 35.1225(a)');
    expect(inv.triggerSource).toBe('written_confirmation');
  });

  it('uses direct notification by a provider as the trigger too', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('NOTIFICATION_BY_PROVIDER_OR_HEALTH_DEPT', { date: '2026-12-02', status: 'confirmed' }));
    expect(ob(c, 'ENVIRONMENTAL_INVESTIGATION').deadlineDate).toBe('2026-12-17');
  });

  it('labels a deadline from a claimed date as an estimate', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('VERIFICATION_OCCURRED', { date: '2026-12-01', status: 'claimed' }));
    const inv = ob(c, 'ENVIRONMENTAL_INVESTIGATION');
    expect(inv.state).toBe('TRIGGER_CLAIMED');
    expect(inv.deadlineIsEstimate).toBe(true);
  });

  it('cannot calculate when the trigger event has no date', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('VERIFICATION_OCCURRED', { date: null, status: 'unknown' }));
    const inv = ob(c, 'ENVIRONMENTAL_INVESTIGATION');
    expect(inv.state).toBe('CANNOT_CALCULATE');
    expect(inv.deadlineDate).toBeNull();
  });

  it('reports a passed date as "no record of completion", never as a violation', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('VERIFICATION_OCCURRED', { date: '2026-11-01', status: 'confirmed' }));
    const inv = ob(c, 'ENVIRONMENTAL_INVESTIGATION');
    expect(inv.state).toBe('DEADLINE_PASSED_NO_RECORD');
    expect(inv.explanation.toLowerCase()).not.toContain('violat');
    expect(inv.explanation).toContain('does not prove');
  });

  it('records completion and notes a late completion without declaring a violation', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('VERIFICATION_OCCURRED', { date: '2026-11-01', status: 'confirmed' }));
    c.events.push(makeEvent('INVESTIGATION_COMPLETED', { date: '2026-11-25', status: 'confirmed' }));
    const inv = ob(c, 'ENVIRONMENTAL_INVESTIGATION');
    expect(inv.state).toBe('COMPLETION_REPORTED');
    expect(inv.explanation).toContain('does not show that anyone broke a rule');
  });

  it('starts the 30-day hazard reduction period only from the report-received date', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('VERIFICATION_OCCURRED', { date: '2026-11-20', status: 'confirmed' }));
    c.events.push(makeEvent('INVESTIGATION_COMPLETED', { date: '2026-11-28', status: 'confirmed' }));
    expect(ob(c, 'HAZARD_REDUCTION').state).toBe('AWAITING_TRIGGER');
    c.events.push(makeEvent('INVESTIGATION_REPORT_RECEIVED_BY_OWNER', { date: '2026-12-01', status: 'confirmed' }));
    const hr = ob(c, 'HAZARD_REDUCTION');
    expect(hr.state).toBe('DEADLINE_CALCULATED');
    expect(hr.deadlineDate).toBe('2026-12-31');
    expect(hr.responsibleParty).toBe('Property owner');
  });

  it('marks hazard reduction not applicable when the investigation found no hazards', () => {
    const c = coveredVoucherCase();
    c.investigationFindings = 'no_hazards';
    expect(ob(c, 'HAZARD_REDUCTION').state).toBe('NOT_APPLICABLE_LIKELY');
  });

  it('counts the health-department report in business days', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('OWNER_NOTIFIED_BY_MEDICAL_PROFESSIONAL', { date: '2026-12-09', status: 'confirmed' }));
    // Wed Dec 9 + 5 business days = Wed Dec 16
    expect(ob(c, 'REPORT_TO_HEALTH_DEPT').deadlineDate).toBe('2026-12-16');
  });

  it('never calculates a date for rules whose trigger was not verified', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('VERIFICATION_OCCURRED', { date: '2026-12-01', status: 'confirmed' }));
    const hud = ob(c, 'REPORT_TO_HUD');
    expect(hud.ruleVerified).toBe(false);
    expect(hud.deadlineDate).toBeNull();
  });

  it('calculates resident notice 15 calendar days after the report is received (24 CFR 35.125(a))', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('INVESTIGATION_REPORT_RECEIVED_BY_OWNER', { date: '2026-12-01', status: 'confirmed' }));
    const rn = ob(c, 'RESIDENT_NOTICE');
    expect(rn.deadlineDate).toBe('2026-12-16');
    expect(rn.citation).toBe('24 CFR 35.1225(d) and 24 CFR 35.125(a)');
    expect(rn.sourceUrl).toContain('section-35.125');
  });

  it('derives HUD documentation 10 business days after a calculated deadline', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('VERIFICATION_OCCURRED', { date: '2026-12-01', status: 'confirmed' }));
    const doc = ob(c, 'DOCUMENTATION_ENVIRONMENTAL_INVESTIGATION');
    // deadline Wed Dec 16; +10 business days skipping Dec 25 -> Thu Dec 31
    expect(doc.deadlineDate).toBe('2026-12-31');
    expect(doc.citation).toBe('24 CFR 35.1225(e)(3)');
  });

  it('uses the public housing section and party for public housing', () => {
    const c = coveredVoucherCase();
    c.housing.pathway = 'public_housing';
    c.events.push(makeEvent('VERIFICATION_OCCURRED', { date: '2026-12-01', status: 'confirmed' }));
    const inv = ob(c, 'ENVIRONMENTAL_INVESTIGATION');
    expect(inv.citation).toBe('24 CFR 35.1130(a)');
    expect(inv.responsibleParty).toBe('Public housing agency');
  });
});

describe('duty engine: issues, unknowns, requests', () => {
  it('flags conflicting dates for the same event', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('VERIFICATION_OCCURRED', { date: '2026-12-01', status: 'confirmed' }));
    c.events.push(makeEvent('VERIFICATION_OCCURRED', { date: '2026-12-04', status: 'claimed' }));
    const a = analyzeCase(c, TODAY);
    expect(a.issues.some((i) => i.kind === 'conflict' && i.message.includes('different dates'))).toBe(true);
    // earliest confirmed wins
    expect(a.qualifyingNotification.date).toBe('2026-12-01');
  });

  it('prefers a confirmed date over an earlier claimed date', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('VERIFICATION_OCCURRED', { date: '2026-11-25', status: 'claimed' }));
    c.events.push(makeEvent('VERIFICATION_OCCURRED', { date: '2026-12-01', status: 'confirmed' }));
    expect(analyzeCase(c, TODAY).qualifyingNotification.date).toBe('2026-12-01');
  });

  it('flags events dated before the blood sample and report received before sent', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('VERIFICATION_OCCURRED', { date: '2026-09-01', status: 'confirmed' }));
    c.events.push(makeEvent('REPORT_SENT_TO_DESIGNATED_PARTY', { date: '2026-11-05', status: 'claimed' }));
    c.events.push(makeEvent('REPORT_RECEIVED_BY_DESIGNATED_PARTY', { date: '2026-11-02', status: 'claimed' }));
    const msgs = analyzeCase(c, TODAY).issues.map((i) => i.message).join('\n');
    expect(msgs).toContain('before the blood sample');
    expect(msgs).toContain('received before it was sent');
  });

  it('flags future dates', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('INVESTIGATION_COMPLETED', { date: '2027-01-05', status: 'claimed' }));
    expect(analyzeCase(c, TODAY).issues.some((i) => i.message.includes('future'))).toBe(true);
  });

  it('lists the verification date as unknown when missing', () => {
    expect(analyzeCase(coveredVoucherCase(), TODAY).unknowns.join(' ')).toContain('verification or notification');
  });

  it('suggests reporting and verification at the start', () => {
    const types = analyzeCase(coveredVoucherCase(), TODAY).suggestedRequests.map((r) => r.type);
    expect(types).toContain('REQUEST_VERIFICATION');
  });

  it('suggests results and repair records when an investigation has no report on file', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('VERIFICATION_OCCURRED', { date: '2026-11-20', status: 'confirmed' }));
    c.events.push(makeEvent('INVESTIGATION_COMPLETED', { date: '2026-11-28', status: 'claimed' }));
    const a = analyzeCase(c, TODAY);
    const types = a.suggestedRequests.map((r) => r.type);
    expect(types).toContain('REQUEST_INVESTIGATION_RESULTS');
    expect(types).toContain('REQUEST_HAZARD_REDUCTION_RECORDS');
    expect(a.missingDocuments.map((m) => m.id)).toContain('investigation');
  });

  it('does not list the investigation report as missing once uploaded', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('INVESTIGATION_COMPLETED', { date: '2026-11-28', status: 'claimed' }));
    c.documents.push(makeDocument({ kind: 'investigation_report', label: 'report', origin: 'uploaded' }));
    expect(analyzeCase(c, TODAY).missingDocuments.map((m) => m.id)).not.toContain('investigation');
  });

  it('suggests a HUD assistance request only when a calculated date has passed', () => {
    const c = coveredVoucherCase();
    c.events.push(makeEvent('VERIFICATION_OCCURRED', { date: '2026-11-01', status: 'confirmed' }));
    expect(analyzeCase(c, TODAY).suggestedRequests.map((r) => r.type)).toContain('REQUEST_ASSISTANCE_HUD');
  });

  it('handles the multi-event demo follow-up case end to end', () => {
    const c = buildDemoCase('followup', TODAY);
    const a = analyzeCase(c, TODAY);
    expect(a.eligibility.status).toBe('likely');
    const inv = a.obligations.find((o) => o.ruleId === 'ENVIRONMENTAL_INVESTIGATION')!;
    expect(inv.state).toBe('COMPLETION_REPORTED');
    expect(inv.triggerDate).toBe('2026-11-12');
    const hr = a.obligations.find((o) => o.ruleId === 'HAZARD_REDUCTION')!;
    expect(hr.state).toBe('AWAITING_TRIGGER');
    expect(a.suggestedRequests.map((r) => r.type)).toContain('REQUEST_INVESTIGATION_RESULTS');
  });

  it('demo start stage shows the 15-day period as awaiting verification', () => {
    const a = analyzeCase(buildDemoCase('start', TODAY), TODAY);
    const inv = a.obligations.find((o) => o.ruleId === 'ENVIRONMENTAL_INVESTIGATION')!;
    expect(inv.state).toBe('AWAITING_TRIGGER');
    expect(inv.deadlineDate).toBeNull();
    expect(a.suggestedRequests.map((r) => r.type)).toContain('REQUEST_VERIFICATION_DATE');
  });
});
