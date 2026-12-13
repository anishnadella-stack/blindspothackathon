/**
 * Letter drafting. Pure functions: the draft is built ONLY from facts already in the
 * canonical case. Unknown facts become [bracketed placeholders] and are listed so the family
 * can fill them in. Letters ask for information; they never state that anyone broke the law,
 * never claim a deadline was missed, and never say a letter starts a regulatory clock.
 */
import { EVENT_CATALOG, formatDate, PATHWAYS, REQUEST_LABELS, type CaseAnalysis, type LeadCase, type PartyRole } from '../api';
import { familyId } from './familyStore';
import type { AnswerNeed, Communication, LetterKind, QuestionTopic, TrackedQuestion } from './model';

export interface QuestionSpec {
  text: string;
  topic: QuestionTopic;
  need: AnswerNeed;
}

export interface LetterDraft {
  kind: LetterKind;
  recipientRole: PartyRole;
  recipientName: string;
  subject: string;
  body: string;
  questions: QuestionSpec[];
  /** Facts the draft needed but the case does not have yet. */
  missingFacts: string[];
  /** Cautions the family should read before sending. */
  cautions: string[];
}

export const LETTER_LABELS: Record<LetterKind, string> = { ...REQUEST_LABELS, FOLLOW_UP: 'Follow up on questions that have not been answered' };

const ROLE_LABELS: Record<PartyRole, string> = {
  designated_party: 'housing agency or property owner',
  owner: 'property owner',
  housing_agency: 'housing agency',
  health_department: 'health department',
  medical_provider: 'doctor or clinic',
  hud_field_office: 'HUD field office',
};

const QUESTIONS: Record<Exclude<LetterKind, 'FOLLOW_UP'>, QuestionSpec[]> = {
  REQUEST_VERIFICATION: [
    { text: 'Will you verify this result with my child’s doctor or the health department? On what date did, or will, that verification happen?', topic: 'verification_date', need: 'date' },
    { text: 'Who is responsible for arranging the environmental investigation of my unit, and how can I contact them?', topic: 'responsible_party', need: 'info' },
    { text: 'When is the environmental investigation expected to take place?', topic: 'investigation_date', need: 'date' },
  ],
  REQUEST_VERIFICATION_DATE: [
    { text: 'On what date was my child’s result verified with the doctor or health department?', topic: 'verification_date', need: 'date' },
    { text: 'Who verified it (which office or person)?', topic: 'verification', need: 'info' },
    { text: 'When is the environmental investigation expected to take place?', topic: 'investigation_date', need: 'date' },
  ],
  REQUEST_INVESTIGATION_STATUS: [
    { text: 'Has an environmental investigation of my unit been done? If so, on what date and by whom?', topic: 'investigation_date', need: 'date' },
    { text: 'If it has not been done yet, when is it scheduled?', topic: 'investigation_status', need: 'date' },
  ],
  REQUEST_INVESTIGATION_RESULTS: [
    { text: 'Please send me a copy of the written report of the environmental investigation of my unit.', topic: 'investigation_results', need: 'document' },
    { text: 'On what date was the investigation completed, and who performed it?', topic: 'investigation_date', need: 'date' },
    { text: 'Did the investigation find lead-based paint hazards? If so, where?', topic: 'investigation_results', need: 'info' },
  ],
  REQUEST_HAZARD_REDUCTION_RECORDS: [
    { text: 'What work was done, or is planned, to reduce the lead hazards in my unit, and on what dates?', topic: 'hazard_reduction', need: 'date' },
    { text: 'Please send me a copy of the clearance report when the work is complete.', topic: 'clearance', need: 'document' },
  ],
  REQUEST_REPORTING_CONFIRMATION: [
    { text: 'Has this case been reported to the local health department? On what date?', topic: 'reporting_health_dept', need: 'date' },
    { text: 'Has this case been reported to HUD? On what date?', topic: 'reporting_hud', need: 'date' },
  ],
  REQUEST_ASSISTANCE_HUD: [
    { text: 'Can your office help me find out whether the environmental investigation of my unit has been done, and get a copy of the results?', topic: 'investigation_results', need: 'info' },
    { text: 'Who at your office, or at the housing agency, should I contact about this case?', topic: 'responsible_party', need: 'info' },
  ],
};

function unitLabel(u: string): string {
  return u === 'ug/dL' ? 'µg/dL' : u === 'umol/L' ? 'µmol/L' : '';
}

function partyFor(c: LeadCase, role: PartyRole) {
  if (role === 'designated_party') return c.parties.find((p) => p.role === 'housing_agency') ?? c.parties.find((p) => p.role === 'owner');
  return c.parties.find((p) => p.role === role);
}

function earliestDated(c: LeadCase, type: keyof typeof EVENT_CATALOG) {
  return c.events
    .filter((e) => e.type === type && e.date)
    .sort((a, b) => (a.date! < b.date! ? -1 : 1))[0];
}

export function buildLetterDraft(c: LeadCase, a: CaseAnalysis, kind: LetterKind, followUpQuestions: { text: string; askedOn: string | null; topic: QuestionTopic; need: AnswerNeed }[] = []): LetterDraft {
  const missing: string[] = [];
  const cautions: string[] = [];
  const recipientRole: PartyRole =
    kind === 'FOLLOW_UP' ? 'designated_party' : (a.suggestedRequests.find((r) => r.type === kind)?.recipientRole ?? (kind === 'REQUEST_ASSISTANCE_HUD' ? 'hud_field_office' : kind === 'REQUEST_HAZARD_REDUCTION_RECORDS' || kind === 'REQUEST_REPORTING_CONFIRMATION' ? 'owner' : 'designated_party'));
  const party = partyFor(c, recipientRole);
  const recipientName = party?.name || `[name of ${ROLE_LABELS[recipientRole]}]`;
  if (!party?.name) missing.push(`Name of the ${ROLE_LABELS[recipientRole]} (add it under Case facts, or type it into the letter).`);

  const pathway = c.housing.pathway !== 'unknown' ? PATHWAYS[c.housing.pathway] : null;
  const housingLine = pathway ? `My home receives HUD assistance through this program: ${pathway.label}.` : 'My home receives HUD assistance through this program: [type of assistance, for example a Housing Choice Voucher].';
  if (!pathway) missing.push('Type of housing assistance (Case facts).');

  const bl = c.bloodLead;
  const valueText = bl.value !== null ? `${bl.value} ${unitLabel(bl.unit)}`.trim() : '[result value and units]';
  if (bl.value === null) missing.push('Blood lead result value (Case facts).');
  const testDateText = bl.testDate ? formatDate(bl.testDate) : '[date of the blood test]';
  if (!bl.testDate) missing.push('Date of the blood test (Case facts).');
  if (c.childUnder6 !== 'yes') {
    if (c.childUnder6 === 'unknown') missing.push('Whether the child was under 6 when tested (Case facts).');
    else cautions.push('You recorded that the child was not under 6. The Lead Safe Housing Rule steps listed in this app apply to children under 6.');
  }
  if (bl.confirmation !== 'confirmed') cautions.push('Your case does not show this result as confirmed. The letter describes it as the result you were given. You may want to ask the doctor whether a confirming test is needed.');
  if (a.eligibility.status === 'unlikely') cautions.push('Lead Duty found reasons the rule may not apply to this case (see Overview). You can still ask for information.');
  if (a.eligibility.status === 'cannot_assess') cautions.push('Lead Duty cannot yet tell whether the rule applies (see Overview). The letter only asks for information.');

  const section = pathway ? ` (${pathway.section})` : '';
  const provider = c.parties.find((p) => p.role === 'medical_provider' || p.role === 'health_department');
  const sentReport = earliestDated(c, 'REPORT_SENT_TO_DESIGNATED_PARTY');
  const investigated = earliestDated(c, 'INVESTIGATION_COMPLETED');

  let subject = '';
  let opening = '';
  let questions: QuestionSpec[] = [];

  switch (kind) {
    case 'REQUEST_VERIFICATION':
      subject = 'Elevated blood lead level of a child in my unit: request for verification';
      opening = `${housingLine} My child, who is under 6, had a blood lead test on ${testDateText}. The result I was given was ${valueText}.\n\nI am letting you know so that you can verify this result with my child’s doctor or the health department, as the Lead Safe Housing Rule${section} describes.${provider?.name ? ` You can reach ${provider.name}${provider.contact ? ` at ${provider.contact}` : ''}.` : ' [Name and phone number of the doctor, clinic or health department.]'} I can provide a copy of the lab report.`;
      if (!provider?.name) missing.push('Doctor, clinic or health department contact (optional, Case facts).');
      break;
    case 'REQUEST_VERIFICATION_DATE':
      subject = 'Request for the date my child’s blood lead result was verified';
      opening = `${housingLine} ${sentReport?.date ? `On ${formatDate(sentReport.date)} I reported` : 'I reported'} that my child, who is under 6, had a blood lead result of ${valueText} (test date ${testDateText}). I have not received written confirmation of when that result was verified with my child’s doctor or the health department.`;
      if (!sentReport?.date) missing.push('Date you sent your report (Timeline). Optional.');
      break;
    case 'REQUEST_INVESTIGATION_STATUS':
      subject = 'Request for the status of the environmental investigation of my unit';
      opening = `${housingLine} My child, who is under 6, had a blood lead result of ${valueText} (test date ${testDateText}). I do not have a record that an environmental investigation of my unit has been done, and I am asking about its status.`;
      break;
    case 'REQUEST_INVESTIGATION_RESULTS':
      subject = 'Request for the results of the environmental investigation of my unit';
      opening = `${housingLine} ${investigated?.date ? `My records show an inspection or investigation of my unit on ${formatDate(investigated.date)}` : 'I was told an inspection or investigation of my unit took place'}, but I do not have the written results. My child, who is under 6, had a blood lead result of ${valueText} (test date ${testDateText}).`;
      break;
    case 'REQUEST_HAZARD_REDUCTION_RECORDS':
      subject = 'Request for records of lead hazard reduction in my unit';
      opening = `${housingLine} After my child’s elevated blood lead result (test date ${testDateText}), I am asking for records of any work done to reduce lead hazards in my unit. I do not have a record of this work or a clearance report.`;
      break;
    case 'REQUEST_REPORTING_CONFIRMATION':
      subject = 'Request for confirmation that my child’s case was reported';
      opening = `${housingLine} My child, who is under 6, had a blood lead result of ${valueText} (test date ${testDateText}). I am asking whether this case has been reported to the health department and to HUD.`;
      break;
    case 'REQUEST_ASSISTANCE_HUD':
      subject = 'Request for help getting information about a child’s elevated blood lead case';
      opening = `${housingLine} My child, who is under 6, had a blood lead result of ${valueText} (test date ${testDateText}). I have asked the housing agency or owner about the steps in the Lead Safe Housing Rule${section}, but I do not have the information I need. I am asking your office for help getting it. I am not making a complaint against anyone in this letter.`;
      break;
    case 'FOLLOW_UP': {
      subject = 'Follow-up: questions about the lead case in my unit';
      const dates = [...new Set(followUpQuestions.map((q) => q.askedOn).filter((d): d is string => !!d))];
      opening = `${housingLine} I am following up on my earlier letter${dates.length ? `${dates.length > 1 ? 's' : ''} dated ${dates.map((d) => formatDate(d)).join(' and ')}` : ''}. As far as I can tell, I have not yet received an answer to the questions below. If you already answered them, please send me a copy.`;
      questions = followUpQuestions.map((q) => ({ text: q.text, topic: q.topic, need: q.need }));
      if (questions.length === 0) missing.push('Pick at least one unanswered question to follow up on.');
      break;
    }
  }
  if (kind !== 'FOLLOW_UP') questions = QUESTIONS[kind];

  const numbered = questions.map((q, i) => `${i + 1}. ${q.text}`).join('\n');
  const body = `Dear ${recipientName},\n\n${opening}\n\nPlease answer the following questions in writing:\n\n${numbered}\n\nIf any of these steps is handled by someone else, please tell me who. Thank you for your help.\n\nSincerely,\n[Your name]\n[Unit address]\n[Phone or email]`;

  return { kind, recipientRole, recipientName, subject, body, questions, missingFacts: missing, cautions };
}

/** Questions as edited by the family: one per numbered line in the final text box. */
export function toTrackedQuestions(specs: QuestionSpec[]): TrackedQuestion[] {
  return specs
    .filter((s) => s.text.trim())
    .map((s) => ({ id: familyId('q'), text: s.text.trim(), topic: s.topic, need: s.need, status: 'awaiting', answeredByCommId: null, answerQuote: null }));
}

export function letterAsText(comm: Pick<Communication, 'subject' | 'body'>): string {
  return `Subject: ${comm.subject}\n\n${comm.body}\n`;
}

/** Guess a topic for a question the family typed themselves. */
export function guessTopic(text: string): { topic: QuestionTopic; need: AnswerNeed } {
  const t = text.toLowerCase();
  const need: AnswerNeed = /\bcopy\b|\bsend me\b|\breport\b/.test(t) ? 'document' : /\bwhen\b|\bdate\b|\bwhat day\b/.test(t) ? 'date' : 'info';
  if (/verif/.test(t)) return { topic: /date|when/.test(t) ? 'verification_date' : 'verification', need };
  if (/clearance/.test(t)) return { topic: 'clearance', need };
  if (/repair|hazard reduction|abatement|work done/.test(t)) return { topic: 'hazard_reduction', need };
  if (/health department/.test(t)) return { topic: 'reporting_health_dept', need };
  if (/\bhud\b/.test(t)) return { topic: 'reporting_hud', need };
  if (/result|report|found|finding/.test(t)) return { topic: 'investigation_results', need };
  if (/investigat|inspect/.test(t)) return { topic: /when|date|schedul/.test(t) ? 'investigation_date' : 'investigation_status', need };
  if (/who|responsible|contact/.test(t)) return { topic: 'responsible_party', need };
  return { topic: 'other', need };
}

const TOPIC_COVERED_BY: Partial<Record<QuestionTopic, keyof typeof EVENT_CATALOG>> = {
  verification: 'VERIFICATION_OCCURRED',
  verification_date: 'VERIFICATION_OCCURRED',
  investigation_date: 'INVESTIGATION_COMPLETED',
  investigation_status: 'INVESTIGATION_COMPLETED',
  hazard_reduction: 'HAZARD_REDUCTION_COMPLETED',
  reporting_health_dept: 'REPORTED_TO_HEALTH_DEPT',
  reporting_hud: 'REPORTED_TO_HUD',
};

/** A confirmed, dated timeline event that may already answer a question (so a follow-up may not need it). */
export function timelineAnswer(c: LeadCase, topic: QuestionTopic): string | null {
  const t = TOPIC_COVERED_BY[topic];
  if (!t) return null;
  const e = c.events.find((x) => x.type === t && x.status === 'confirmed' && x.date);
  return e ? `Your timeline already has a confirmed date for “${EVENT_CATALOG[t].label}” (${formatDate(e.date)}).` : null;
}
