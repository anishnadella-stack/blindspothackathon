/**
 * Duty Engine: turns a case's recorded events into obligations.
 *
 * Non-negotiable behaviours (tested in tests/engine.test.ts):
 *  - A deadline date is produced ONLY from a recorded trigger event with a date.
 *  - The blood test date, result date or date a letter was sent NEVER start a clock.
 *  - A family's report creates a duty to verify; it does not start the 15-day period.
 *  - Claimed (unconfirmed) trigger dates produce estimates that are labelled as such.
 *  - A passed date with no completion record is "no record of completion", never a violation.
 *  - Rules whose trigger wording was not verified never produce a date.
 */
import { addBusinessDays, addCalendarDays, compareISO, formatDate, isValidISODate, todayISO } from './dates';
import { assessEligibility } from './eligibility';
import { EVENT_CATALOG } from './eventCatalog';
import { CORE_RULES, DOCUMENTATION_DAYS, PATHWAYS, type RuleDefinition } from './rules/lshr';
import type {
  CaseAnalysis,
  CaseEvent,
  CaseEventType,
  CaseIssue,
  EligibilityAssessment,
  FactSource,
  FactStatus,
  ISODate,
  LeadCase,
  MissingDocument,
  Obligation,
  SuggestedRequest,
} from './types';

interface ResolvedTrigger {
  eventId: string | null;
  date: ISODate | null;
  status: FactStatus | null;
  source: FactSource | null;
  exists: boolean;
}

const NONE: ResolvedTrigger = { eventId: null, date: null, status: null, source: null, exists: false };

function eventsOf(c: LeadCase, types: CaseEventType[]): CaseEvent[] {
  return c.events.filter((e) => types.includes(e.type));
}

/** Prefer the earliest confirmed dated event; then earliest claimed dated event; then an undated event. */
export function resolveEvent(c: LeadCase, types: CaseEventType[]): ResolvedTrigger {
  const all = eventsOf(c, types);
  if (all.length === 0) return NONE;
  const dated = all.filter((e) => e.date && isValidISODate(e.date) && e.status !== 'unknown');
  const pick = (status: FactStatus) =>
    dated.filter((e) => e.status === status).sort((a, b) => compareISO(a.date as string, b.date as string))[0];
  const best = pick('confirmed') ?? pick('claimed');
  if (best) return { eventId: best.id, date: best.date, status: best.status, source: best.source, exists: true };
  const any = all[0];
  return { eventId: any.id, date: null, status: 'unknown', source: any.source, exists: true };
}

export function resolveQualifyingNotification(c: LeadCase): ResolvedTrigger {
  return resolveEvent(c, ['VERIFICATION_OCCURRED', 'NOTIFICATION_BY_PROVIDER_OR_HEALTH_DEPT']);
}

function familyReported(c: LeadCase): boolean {
  return eventsOf(c, ['REPORT_SENT_TO_DESIGNATED_PARTY', 'REPORT_RECEIVED_BY_DESIGNATED_PARTY']).length > 0;
}

function countingNote(kind: Obligation['deadlineKind']): string {
  if (kind === 'calendar_days') return 'Counted in calendar days; the day after the trigger is day 1. The rule text we reviewed does not state a counting method, so treat the date as approximate.';
  if (kind === 'business_days') return 'Counted in business days, skipping weekends and federal holidays; the day after the trigger is day 1.';
  if (kind === 'immediately') return 'The rule says "immediately" and gives no number of days, so Lead Duty shows no date.';
  return 'The rule text we reviewed does not set a time period here, so Lead Duty shows no date.';
}

function addDays(kind: Obligation['deadlineKind'], from: ISODate, days: number): ISODate {
  return kind === 'business_days' ? addBusinessDays(from, days) : addCalendarDays(from, days);
}

function baseObligation(rule: RuleDefinition, c: LeadCase): Obligation {
  const p = c.housing.pathway === 'unknown' ? null : PATHWAYS[c.housing.pathway];
  return {
    ruleId: rule.ruleId,
    title: rule.title,
    responsibleParty: p ? p[rule.partyKey] : 'Depends on the housing type',
    citation: `${p ? `${p.section}${rule.paragraph}` : `24 CFR part 35 ${rule.paragraph}`}${rule.timingSource ? ` and ${rule.timingSource.citation}` : ''}`,
    sourceUrl: rule.timingSource ? rule.timingSource.url : p ? p.sectionUrl : 'https://www.ecfr.gov/current/title-24/subtitle-A/part-35',
    ruleVerified: rule.triggerVerified,
    triggerDescription: rule.triggerDescription,
    triggerEventType: rule.trigger,
    triggerDate: null,
    triggerSource: null,
    triggerStatus: null,
    deadlineKind: rule.deadlineKind,
    deadlineDays: rule.deadlineDays,
    deadlineDate: null,
    deadlineIsEstimate: false,
    completionEventId: null,
    completionDate: null,
    state: 'NOT_ESTABLISHED',
    explanation: '',
    nextStep: '',
    countingNote: countingNote(rule.deadlineKind),
  };
}

function triggerLabel(rule: RuleDefinition): string {
  return rule.trigger === 'QUALIFYING_NOTIFICATION' ? 'verification or direct notification' : EVENT_CATALOG[rule.trigger].label.toLowerCase();
}

function howToFind(rule: RuleDefinition): string {
  return rule.trigger === 'QUALIFYING_NOTIFICATION'
    ? EVENT_CATALOG.VERIFICATION_OCCURRED.howToFind
    : EVENT_CATALOG[rule.trigger].howToFind;
}

function evaluateRule(rule: RuleDefinition, c: LeadCase, elig: EligibilityAssessment, asOf: ISODate): Obligation {
  const o = baseObligation(rule, c);

  if (elig.status === 'cannot_assess') {
    o.state = 'NOT_ESTABLISHED';
    o.explanation = 'Lead Duty cannot tell yet whether this rule applies, because the type of housing assistance is not known.';
    o.nextStep = 'Answer the housing questions on the Case facts page.';
    return o;
  }
  if (elig.status === 'unlikely') {
    o.state = 'NOT_APPLICABLE_LIKELY';
    o.explanation = `Based on what you entered, this rule likely does not apply: ${elig.blockers.join(' ')}`;
    o.nextStep = 'If any of those facts are wrong, correct them on the Case facts page.';
    return o;
  }
  if (rule.appliesWhen === 'family_reported' && !familyReported(c)) {
    o.state = 'NOT_ESTABLISHED';
    o.explanation = 'This duty starts only if the family (or another non-medical person) reports the result to the responsible party.';
    o.nextStep = 'If no doctor or health department has notified the housing agency/owner, you can report the result and ask them to verify it.';
    return o;
  }
  if (rule.appliesWhen === 'hazards_not_ruled_out' && c.investigationFindings === 'no_hazards') {
    o.state = 'NOT_APPLICABLE_LIKELY';
    o.explanation = 'You recorded that the investigation found no lead hazards, so there may be nothing to reduce. Keep a copy of the report.';
    o.nextStep = 'Ask for the written investigation report if you do not have it.';
    return o;
  }

  const completion = resolveEvent(c, rule.completion);
  if (completion.exists) {
    o.completionEventId = completion.eventId;
    o.completionDate = completion.date;
  }

  const trigger = rule.trigger === 'QUALIFYING_NOTIFICATION' ? resolveQualifyingNotification(c) : resolveEvent(c, [rule.trigger]);
  o.triggerDate = trigger.date;
  o.triggerSource = trigger.source;
  o.triggerStatus = trigger.status;

  const completionText = () =>
    `Completion recorded${completion.date ? ` on ${formatDate(completion.date)}` : ' (date unknown)'}${completion.status === 'claimed' ? ' as reported, not yet documented' : ''}.`;

  if (!rule.triggerVerified || rule.deadlineKind === 'immediately' || rule.deadlineKind === 'not_specified') {
    if (completion.exists) {
      o.state = 'COMPLETION_REPORTED';
      o.explanation = completionText();
      o.nextStep = 'Keep written proof of this step with your records.';
    } else {
      o.state = trigger.exists ? 'CANNOT_CALCULATE' : 'AWAITING_TRIGGER';
      const why = !rule.triggerVerified
        ? 'Lead Duty does not calculate a date for this duty because the exact starting event was not confirmed in our rule review.'
        : rule.deadlineKind === 'immediately'
          ? 'The rule says this must happen "immediately" and does not give a number of days.'
          : 'The rule text we reviewed does not set a number of days for this duty.';
      o.explanation = `${why} ${trigger.exists ? '' : `It begins after: ${triggerLabel(rule)}.`}`.trim();
      o.nextStep = 'You can ask in writing whether and when this step happened.';
    }
    return o;
  }

  if (!trigger.exists) {
    if (completion.exists) {
      o.state = 'COMPLETION_REPORTED';
      o.explanation = `${completionText()} The starting event (${triggerLabel(rule)}) has not been recorded, so no deadline was calculated.`;
      o.nextStep = 'Keep written proof of this step with your records.';
      return o;
    }
    o.state = 'AWAITING_TRIGGER';
    o.explanation =
      rule.trigger === 'QUALIFYING_NOTIFICATION'
        ? 'Awaiting verification or notification. The 15-day period starts only when a doctor or health department notifies the responsible party, or verifies the family’s report. Sending a report does not start it.'
        : `The ${rule.deadlineDays}-${rule.deadlineKind === 'business_days' ? 'business-day' : 'day'} period starts after: ${triggerLabel(rule)}. That has not been recorded yet.`;
    o.nextStep = `Find out the date: ${howToFind(rule)}`;
    return o;
  }

  if (!trigger.date) {
    o.state = 'CANNOT_CALCULATE';
    o.explanation = `The starting event (${triggerLabel(rule)}) is recorded, but without a date, so the deadline cannot be calculated from the information provided.`;
    o.nextStep = `Find out the date: ${howToFind(rule)}`;
    if (completion.exists) {
      o.state = 'COMPLETION_REPORTED';
      o.explanation = `${completionText()} ${o.explanation}`;
    }
    return o;
  }

  const deadline = addDays(rule.deadlineKind, trigger.date, rule.deadlineDays as number);
  o.deadlineDate = deadline;
  o.deadlineIsEstimate = trigger.status !== 'confirmed';
  const basis = `Starts from ${triggerLabel(rule)} on ${formatDate(trigger.date)} (${trigger.status === 'confirmed' ? 'confirmed' : 'reported, not yet confirmed in writing'}).`;

  if (completion.exists) {
    o.state = 'COMPLETION_REPORTED';
    const late = completion.date && compareISO(completion.date, deadline) > 0;
    o.explanation = `${completionText()} ${basis}${late ? ' The recorded completion date is after the calculated date. This alone does not show that anyone broke a rule; dates and counting methods should be checked.' : ''}`;
    o.nextStep = 'Ask for written proof of completion if you do not have it.';
    return o;
  }

  if (compareISO(asOf, deadline) > 0) {
    o.state = 'DEADLINE_PASSED_NO_RECORD';
    o.explanation = `${basis} The ${o.deadlineIsEstimate ? 'estimated ' : ''}date has passed and you have no record that this step was completed. A missing record does not prove the step did not happen.`;
    o.nextStep = 'Ask in writing whether and when this step was completed, and for any documents.';
    return o;
  }

  o.state = o.deadlineIsEstimate ? 'TRIGGER_CLAIMED' : 'DEADLINE_CALCULATED';
  o.explanation = o.deadlineIsEstimate
    ? `${basis} Because the starting date is not confirmed in writing, this date is an estimate.`
    : basis;
  o.nextStep = o.deadlineIsEstimate ? 'Ask the responsible party to confirm the starting date in writing.' : 'No action needed yet. Keep records of any replies.';
  return o;
}

function documentationObligation(base: Obligation, c: LeadCase, asOf: ISODate): Obligation {
  const p = c.housing.pathway === 'unknown' ? null : PATHWAYS[c.housing.pathway];
  const o: Obligation = {
    ...base,
    ruleId: `DOCUMENTATION_${base.ruleId}`,
    title: `Send HUD documentation: ${base.title.toLowerCase()}`,
    responsibleParty: p ? p.reportingParty : 'Depends on the housing type',
    citation: p ? `${p.section}(e)(3)` : '24 CFR part 35 (e)(3)',
    triggerDescription: `The deadline for "${base.title}".`,
    triggerEventType: null,
    triggerDate: base.deadlineDate,
    triggerSource: base.deadlineDate ? 'system_derived' : null,
    triggerStatus: base.deadlineDate ? (base.deadlineIsEstimate ? 'claimed' : 'confirmed') : null,
    deadlineKind: 'business_days',
    deadlineDays: DOCUMENTATION_DAYS,
    deadlineDate: null,
    deadlineIsEstimate: base.deadlineIsEstimate,
    completionEventId: null,
    completionDate: null,
    countingNote: countingNote('business_days'),
    explanation: '',
    nextStep: '',
  };
  if (base.state === 'NOT_ESTABLISHED' || base.state === 'NOT_APPLICABLE_LIKELY') {
    o.state = base.state;
    o.explanation = 'Depends on the related duty, which is not established for this case.';
    return o;
  }
  const completion = resolveEvent(c, ['DOCUMENTATION_SENT_TO_HUD']);
  if (!base.deadlineDate) {
    o.state = completion.exists ? 'COMPLETION_REPORTED' : 'AWAITING_TRIGGER';
    o.explanation = completion.exists
      ? 'Documentation to HUD recorded.'
      : `Due 10 business days after the deadline for "${base.title}", which cannot be calculated yet.`;
    o.nextStep = 'This becomes calculable once the related deadline is known.';
    return o;
  }
  o.deadlineDate = addBusinessDays(base.deadlineDate, DOCUMENTATION_DAYS);
  if (completion.exists) {
    o.state = 'COMPLETION_REPORTED';
    o.completionEventId = completion.eventId;
    o.completionDate = completion.date;
    o.explanation = 'Documentation to HUD recorded.';
    o.nextStep = 'Ask for a copy or confirmation if you do not have one.';
  } else if (compareISO(asOf, o.deadlineDate) > 0) {
    o.state = 'DEADLINE_PASSED_NO_RECORD';
    o.explanation = `Due 10 business days after the deadline for "${base.title}". The ${o.deadlineIsEstimate ? 'estimated ' : ''}date has passed and you have no record of this documentation. A missing record does not prove it was not sent.`;
    o.nextStep = 'Ask the responsible party to confirm whether documentation was sent to HUD.';
  } else {
    o.state = o.deadlineIsEstimate ? 'TRIGGER_CLAIMED' : 'DEADLINE_CALCULATED';
    o.explanation = `Due 10 business days after the deadline for "${base.title}".${o.deadlineIsEstimate ? ' Estimate, because the related deadline is an estimate.' : ''}`;
    o.nextStep = 'No action needed yet.';
  }
  return o;
}

export function computeObligations(c: LeadCase, asOf: ISODate, elig = assessEligibility(c)): Obligation[] {
  const out: Obligation[] = [];
  for (const rule of CORE_RULES) {
    const o = evaluateRule(rule, c, elig, asOf);
    out.push(o);
    if (rule.documentationAfter) out.push(documentationObligation(o, c, asOf));
  }
  return out;
}

/* --------------------------------- Issues --------------------------------- */

const TRIGGER_TYPES: CaseEventType[] = [
  'REPORT_RECEIVED_BY_DESIGNATED_PARTY',
  'VERIFICATION_OCCURRED',
  'NOTIFICATION_BY_PROVIDER_OR_HEALTH_DEPT',
  'OWNER_NOTIFIED_BY_MEDICAL_PROFESSIONAL',
  'INVESTIGATION_COMPLETED',
  'INVESTIGATION_REPORT_RECEIVED_BY_OWNER',
  'HAZARD_REDUCTION_COMPLETED',
];

function firstDate(c: LeadCase, type: CaseEventType): { date: ISODate; id: string } | null {
  const ev = c.events
    .filter((e) => e.type === type && e.date && isValidISODate(e.date))
    .sort((a, b) => compareISO(a.date as string, b.date as string))[0];
  return ev ? { date: ev.date as string, id: ev.id } : null;
}

export function detectIssues(c: LeadCase, asOf: ISODate): CaseIssue[] {
  const issues: CaseIssue[] = [];
  const add = (i: Omit<CaseIssue, 'id'>) => issues.push({ ...i, id: `issue-${issues.length + 1}` });

  for (const type of TRIGGER_TYPES) {
    const dated = c.events.filter((e) => e.type === type && e.date);
    const distinct = new Set(dated.map((e) => e.date));
    if (distinct.size > 1) {
      add({
        severity: 'warning',
        kind: 'conflict',
        message: `"${EVENT_CATALOG[type].label}" is recorded with different dates (${[...distinct].sort().map((x) => formatDate(x)).join(', ')}). Lead Duty uses the earliest confirmed date. Check which is correct.`,
        relatedEventIds: dated.map((e) => e.id),
      });
    }
  }

  for (const e of c.events) {
    if (e.date && !isValidISODate(e.date)) {
      add({ severity: 'warning', kind: 'conflict', message: `An event has an invalid date ("${e.date}").`, relatedEventIds: [e.id] });
    } else if (e.date && compareISO(e.date, asOf) > 0) {
      add({ severity: 'warning', kind: 'conflict', message: `"${EVENT_CATALOG[e.type].label}" is dated in the future (${formatDate(e.date)}).`, relatedEventIds: [e.id] });
    }
  }

  const sample = firstDate(c, 'BLOOD_SAMPLE_TAKEN')?.date ?? (c.bloodLead.testDate && isValidISODate(c.bloodLead.testDate) ? c.bloodLead.testDate : null);
  if (sample) {
    for (const type of ['VERIFICATION_OCCURRED', 'NOTIFICATION_BY_PROVIDER_OR_HEALTH_DEPT', 'REPORT_SENT_TO_DESIGNATED_PARTY'] as CaseEventType[]) {
      const ev = firstDate(c, type);
      if (ev && compareISO(ev.date, sample) < 0) {
        add({ severity: 'warning', kind: 'conflict', message: `"${EVENT_CATALOG[type].label}" (${formatDate(ev.date)}) is dated before the blood sample (${formatDate(sample)}).`, relatedEventIds: [ev.id] });
      }
    }
  }

  const pairs: [CaseEventType, CaseEventType, string][] = [
    ['REPORT_SENT_TO_DESIGNATED_PARTY', 'REPORT_RECEIVED_BY_DESIGNATED_PARTY', 'The report is recorded as received before it was sent.'],
    ['INVESTIGATION_COMPLETED', 'INVESTIGATION_REPORT_RECEIVED_BY_OWNER', 'The investigation report is recorded as received before the investigation was completed.'],
  ];
  for (const [before, after, msg] of pairs) {
    const a = firstDate(c, before);
    const b = firstDate(c, after);
    if (a && b && compareISO(b.date, a.date) < 0) add({ severity: 'warning', kind: 'conflict', message: msg, relatedEventIds: [a.id, b.id] });
  }

  const hr = firstDate(c, 'HAZARD_REDUCTION_COMPLETED');
  const rr = firstDate(c, 'INVESTIGATION_REPORT_RECEIVED_BY_OWNER');
  if (hr && rr && compareISO(hr.date, rr.date) < 0) {
    add({ severity: 'info', kind: 'conflict', message: 'Hazard reduction is recorded before the investigation report was received. This can reflect earlier work, but check the dates.', relatedEventIds: [hr.id, rr.id] });
  }

  if (c.events.some((e) => e.type === 'VERIFICATION_OCCURRED') && c.events.some((e) => e.type === 'VERIFICATION_DENIED')) {
    add({ severity: 'warning', kind: 'conflict', message: 'Both "verified" and "verification declined" are recorded. Check which is correct.', relatedEventIds: c.events.filter((e) => e.type.startsWith('VERIFICATION_')).map((e) => e.id) });
  }

  if (c.bloodLead.confirmation === 'screening') {
    add({ severity: 'info', kind: 'caution', message: 'The result is marked as a screening result. The rule refers to a confirmed level. Ask the child’s doctor.', relatedEventIds: [] });
  }
  const qn = resolveQualifyingNotification(c);
  if (qn.exists && qn.status === 'claimed') {
    add({ severity: 'info', kind: 'caution', message: 'The verification/notification date is reported but not confirmed in writing, so dates calculated from it are estimates.', relatedEventIds: qn.eventId ? [qn.eventId] : [] });
  }
  return issues;
}

/* ----------------------------- Unknowns / gaps ----------------------------- */

export function listUnknowns(c: LeadCase): string[] {
  const u: string[] = [];
  if (c.housing.pathway === 'unknown') u.push('Type of housing assistance');
  if (c.childUnder6 === 'unknown') u.push('Whether the child is under 6');
  if (c.property.builtBefore1978 === 'unknown') u.push('Whether the building was built before 1978');
  if (c.property.possibleExemption === 'unknown') u.push('Whether a possible exemption applies');
  if (c.bloodLead.value === null) u.push('Blood lead value');
  if (c.bloodLead.unit === 'unknown') u.push('Blood lead units');
  if (c.bloodLead.sampleType === 'unknown') u.push('Sample type (capillary or venous)');
  if (c.bloodLead.confirmation === 'unknown') u.push('Whether the result is confirmed');
  if (!c.bloodLead.testDate) u.push('Blood test date');
  const qn = resolveQualifyingNotification(c);
  if (!qn.exists || !qn.date) u.push('Date of verification or notification (starts the 15-day investigation period)');
  else if (qn.status !== 'confirmed') u.push('Written confirmation of the verification/notification date');
  if (c.events.some((e) => e.type === 'INVESTIGATION_COMPLETED') && !resolveEvent(c, ['INVESTIGATION_REPORT_RECEIVED_BY_OWNER']).date)
    u.push('Date the owner received the investigation report (starts the 30-day hazard reduction period)');
  if (c.investigationFindings === 'unknown' && c.events.some((e) => e.type === 'INVESTIGATION_COMPLETED')) u.push('What the investigation found');
  return u;
}

export function suggestRequests(c: LeadCase, obligations: Obligation[], elig: EligibilityAssessment): SuggestedRequest[] {
  if (elig.status === 'unlikely') return [];
  const has = (t: CaseEventType) => c.events.some((e) => e.type === t);
  const hasDoc = (k: string) => c.documents.some((d) => d.kind === k);
  const qn = resolveQualifyingNotification(c);
  const out: SuggestedRequest[] = [];
  if (!familyReported(c) && !qn.exists) {
    out.push({ type: 'REQUEST_VERIFICATION', recipientRole: 'designated_party', reason: 'No verification or notification is recorded. Reporting the result and asking for verification creates a duty to verify.', relatedRuleId: 'VERIFY_REPORT' });
  }
  if (familyReported(c) && (!qn.exists || qn.status !== 'confirmed')) {
    out.push({ type: 'REQUEST_VERIFICATION_DATE', recipientRole: 'designated_party', reason: 'The date verification occurred is not confirmed in writing. That date starts the 15-day investigation period.', relatedRuleId: 'ENVIRONMENTAL_INVESTIGATION' });
  }
  if (qn.exists && !has('INVESTIGATION_COMPLETED')) {
    out.push({ type: 'REQUEST_INVESTIGATION_STATUS', recipientRole: 'designated_party', reason: 'No environmental investigation is recorded yet.', relatedRuleId: 'ENVIRONMENTAL_INVESTIGATION' });
  }
  if (has('INVESTIGATION_COMPLETED') && (!has('RESULTS_PROVIDED_TO_FAMILY') || !hasDoc('investigation_report'))) {
    out.push({ type: 'REQUEST_INVESTIGATION_RESULTS', recipientRole: 'designated_party', reason: 'An investigation is recorded, but you do not have the results or report on file.', relatedRuleId: 'RESIDENT_NOTICE' });
  }
  if (has('INVESTIGATION_COMPLETED') && c.investigationFindings !== 'no_hazards' && (!has('HAZARD_REDUCTION_COMPLETED') || !hasDoc('clearance_report'))) {
    out.push({ type: 'REQUEST_HAZARD_REDUCTION_RECORDS', recipientRole: 'owner', reason: 'No completed hazard reduction or clearance report is on file.', relatedRuleId: 'HAZARD_REDUCTION' });
  }
  if (qn.exists && (!has('REPORTED_TO_HUD') || !has('REPORTED_TO_HEALTH_DEPT'))) {
    out.push({ type: 'REQUEST_REPORTING_CONFIRMATION', recipientRole: 'owner', reason: 'You have no record that the case was reported to the health department and HUD.', relatedRuleId: 'REPORT_TO_HUD' });
  }
  if (obligations.some((o) => o.state === 'DEADLINE_PASSED_NO_RECORD')) {
    out.push({ type: 'REQUEST_ASSISTANCE_HUD', recipientRole: 'hud_field_office', reason: 'At least one calculated date has passed with no record of completion. You can ask HUD for help getting information. This is a request for help, not a finding that anyone broke a rule.', relatedRuleId: null });
  }
  return out;
}

export function listMissingDocuments(c: LeadCase): MissingDocument[] {
  const out: MissingDocument[] = [];
  const has = (t: CaseEventType) => c.events.some((e) => e.type === t);
  const hasDoc = (k: string) => c.documents.some((d) => d.kind === k);
  const linkedDoc = (t: CaseEventType) => c.events.some((e) => e.type === t && e.documentIds.length > 0);
  if (!hasDoc('lab_report')) out.push({ id: 'lab', label: 'Blood lead lab report', why: 'Shows the value, units, sample type and test date.', relatedEventType: 'BLOOD_SAMPLE_TAKEN' });
  if (!hasDoc('housing_document')) out.push({ id: 'housing', label: 'Housing assistance document (lease, voucher contract or agency letter)', why: 'Supports which housing program applies.', relatedEventType: null });
  if (has('REPORT_SENT_TO_DESIGNATED_PARTY') && !linkedDoc('REPORT_RECEIVED_BY_DESIGNATED_PARTY'))
    out.push({ id: 'delivery', label: 'Proof your report was received (return receipt or acknowledgment)', why: 'Shows when the duty to verify began.', relatedEventType: 'REPORT_RECEIVED_BY_DESIGNATED_PARTY' });
  if (familyReported(c) && !linkedDoc('VERIFICATION_OCCURRED'))
    out.push({ id: 'verification', label: 'Written confirmation of the verification date', why: 'Verification starts the 15-day investigation period.', relatedEventType: 'VERIFICATION_OCCURRED' });
  if (has('INVESTIGATION_COMPLETED') && !hasDoc('investigation_report'))
    out.push({ id: 'investigation', label: 'Environmental investigation report', why: 'Shows what was tested and what was found.', relatedEventType: 'INVESTIGATION_COMPLETED' });
  if (has('HAZARD_REDUCTION_COMPLETED') && !hasDoc('clearance_report'))
    out.push({ id: 'clearance', label: 'Clearance report', why: 'Hazard reduction is complete when clearance is achieved and documented.', relatedEventType: 'HAZARD_REDUCTION_COMPLETED' });
  return out;
}

export function analyzeCase(c: LeadCase, asOf: ISODate = todayISO()): CaseAnalysis {
  const eligibility = assessEligibility(c);
  const obligations = computeObligations(c, asOf, eligibility);
  const qn = resolveQualifyingNotification(c);
  return {
    asOf,
    eligibility,
    obligations,
    issues: detectIssues(c, asOf),
    unknowns: listUnknowns(c),
    suggestedRequests: suggestRequests(c, obligations, eligibility),
    missingDocuments: listMissingDocuments(c),
    qualifyingNotification: { date: qn.date, status: qn.status, source: qn.source, eventId: qn.eventId },
  };
}
