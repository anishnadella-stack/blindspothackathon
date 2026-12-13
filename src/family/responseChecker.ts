/**
 * Response Checker: reads a reply the family received and points out what it says.
 *
 * Pure and rule-based (no AI, no network). It separates:
 *   - `quote`: the reply's own words, and
 *   - `interpretation`: what Lead Duty thinks the words might mean, always phrased as tentative.
 * It never says a reply is legally sufficient or insufficient and never says anyone violated
 * a rule. Inconsistencies are reported as "the reply says X; your timeline records Y".
 * Every result is editable by the family before it is saved.
 */
import { EVENT_CATALOG, formatDate, type CaseEventType, type ISODate, type LeadCase } from '../api';
import type { Finding, QuestionResult, QuestionTopic, TrackedQuestion } from './model';

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function validDate(y: number, m: number, d: number): ISODate | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

export interface FoundDate {
  raw: string;
  iso: ISODate | null;
  yearAssumed: boolean;
}

/** Finds dates written as "November 3, 2026", "Nov. 3", "11/3/2026", "2026-11-03" or "3 November 2026". */
export function extractDates(sentence: string, defaultYear: number): FoundDate[] {
  const out: FoundDate[] = [];
  const seen = new Set<string>();
  const push = (raw: string, iso: ISODate | null, yearAssumed: boolean) => {
    if (seen.has(raw)) return;
    seen.add(raw);
    out.push({ raw, iso, yearAssumed });
  };
  const monthName = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
  for (const m of sentence.matchAll(new RegExp(`\\b${monthName}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`, 'gi'))) {
    const mon = MONTHS[m[1].slice(0, 3).toLowerCase()];
    const y = m[3] ? Number(m[3]) : defaultYear;
    push(m[0], validDate(y, mon, Number(m[2])), !m[3]);
  }
  for (const m of sentence.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${monthName}\\.?(?:,?\\s+(\\d{4}))?`, 'gi'))) {
    const mon = MONTHS[m[2].slice(0, 3).toLowerCase()];
    const y = m[3] ? Number(m[3]) : defaultYear;
    push(m[0], validDate(y, mon, Number(m[1])), !m[3]);
  }
  for (const m of sentence.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/g)) {
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    push(m[0], validDate(y, Number(m[1]), Number(m[2])), false);
  }
  for (const m of sentence.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    push(m[0], validDate(Number(m[1]), Number(m[2]), Number(m[3])), false);
  }
  return out;
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?;])\s+(?=[A-Za-z0-9"“(])/))
    .map((s) => s.trim())
    .filter((s) => s.length > 2 && /[a-z]/i.test(s));
}

const TOPIC_PATTERNS: Record<QuestionTopic, RegExp> = {
  verification: /\bverif|\bconfirm(?:ed|ation)? (?:the |your |this )?(?:result|level|test)|contacted (?:the |your )?(?:doctor|clinic|health|provider|physician)/i,
  verification_date: /\bverif|\bconfirm(?:ed|ation)? (?:the |your |this )?(?:result|level|test)|contacted (?:the |your )?(?:doctor|clinic|health|provider|physician)/i,
  investigation_status: /investigat|inspect|risk assess|assessment|evaluat|\btest(?:ed|ing)? (?:the |your )?(?:unit|home|apartment|paint|dust|soil)/i,
  investigation_date: /investigat|inspect|risk assess|assessment|evaluat|\btest(?:ed|ing)? (?:the |your )?(?:unit|home|apartment|paint|dust|soil)/i,
  investigation_results: /\breport\b|\bresults?\b|\bfindings?\b|\bfound\b|\bhazards?\b|\bthe unit is\b|\bpassed\b/i,
  hazard_reduction: /repair|abat|hazard (?:reduction|control)|interim control|remediat|repaint|\bfix(?:ed)?\b|\bwork\b/i,
  clearance: /clearance/i,
  reporting_health_dept: /health department|health dept|department of health|reported to (?:the )?(?:local |county |city )?health/i,
  reporting_hud: /\bHUD\b|field office/i,
  responsible_party: /responsib|will (?:arrange|schedule|contact)|contractor|our (?:office|staff|inspector)|\bthe owner\b|\blandlord\b|property manag|contact (?:me|us|our)/i,
  other: /$^/,
};

const FUTURE = /\b(will|shall|plan(?:s|ned)? to|(?:is|are|has been|have been) scheduled|going to|expect(?:s|ed)? to|intend(?:s|ed)? to|we'll|i'll|upcoming|by (?:next|the end of))\b/i;
const PAST = /\b(was|were|has been|have been|had been|completed|conducted|performed|done|finished|inspected|verified|confirmed|reported|received|repaired|sent|took place|occurred|visited|tested|sampled)\b/i;
const NOT_DONE = /\b(not (?:yet )?(?:been )?(?:completed|done|scheduled|performed|verified|received)|has not|have not|hasn't|haven't|no (?:record|report) (?:of|is)|pending|still waiting|awaiting)\b/i;

const AMBIGUOUS: { re: RegExp; why: string }[] = [
  { re: /\binspect(?:ion|ed)\b/i, why: 'An “inspection” is not necessarily an environmental investigation (a risk assessment that looks for the source of lead). You may want to ask what kind of inspection it was and who did it.' },
  { re: /\b(?:the )?(?:unit|home|apartment) (?:is|was) (?:fine|ok|okay|good|safe|clean)\b|\bno (?:problems?|issues?)\b/i, why: 'This does not say what was tested or what the results were. Only a written report can show whether lead hazards were found.' },
  { re: /\bpassed\b/i, why: '“Passed” could refer to many kinds of inspections. It does not by itself show that the unit was checked for lead hazards.' },
  { re: /\bsoon\b|\bas soon as possible\b|\basap\b|\bin a timely (?:manner|fashion)\b|\bshortly\b|\bin the near future\b|\bat (?:a|some) later (?:date|time)\b/i, why: 'No specific date is given.' },
  { re: /\blooking into\b|\bbeing (?:handled|addressed|reviewed)\b|\btaking (?:appropriate|necessary) (?:steps|action)\b|\bwill be addressed\b/i, why: 'This does not say what is being done or when.' },
  { re: /\b(?:taken|followed|completed|done|met) (?:all|every|the) (?:required|necessary|appropriate|applicable|needed) (?:steps|actions|requirements|procedures)\b|\beverything (?:that is |that was )?(?:required|necessary)\b|\bhandled (?:appropriately|properly|accordingly)\b|\bas required\b/i, why: 'This says steps were taken but does not say which steps, when, or by whom. You could ask for the dates and the written records of each step.' },
  { re: /\bvisual(?:ly)? (?:inspect|assess|check|look)/i, why: 'A visual check looks at the condition of paint. It is not an environmental investigation and does not test for lead.' },
  { re: /\bHQS\b|housing quality standards?/i, why: 'A Housing Quality Standards (HQS) inspection is a routine voucher inspection. It is not the same as an environmental investigation for a child with an elevated blood lead level.' },
  { re: /\bin compliance\b|\bcomplies?\b|\bcomplied\b|\bmeets? (?:all )?(?:the )?requirements\b/i, why: 'This is the writer’s own conclusion. Lead Duty cannot check it; ask which records support it.' },
  { re: /\bpaint\b.*\b(?:peeling|chipping|cracked|deteriorat)|\b(?:peeling|chipping|cracked|deteriorat)\w*\b.*\bpaint\b/i, why: 'The condition of paint alone does not show whether lead is present. Only testing can.' },
];

const RELATIVE = /\b(today|yesterday|tomorrow|this week|next (?:week|month|monday|tuesday|wednesday|thursday|friday)|last (?:week|month)|within (?:\d+|a few|several) (?:business |calendar |working )?(?:days|weeks)|in (?:\d+|a few|several) (?:days|weeks))\b/i;
const DOCUMENT_WORDS = /\b(report|clearance|results|certificate|invoice|letter|records?|copy|documentation|photos?)\b/i;
const ATTACHED = /\b(attached|enclosed|included with this|see the attached)\b/i;
const WILL_SEND = /\bwill (?:send|mail|email|provide|forward|share)\b/i;
const NEXT_STEP = /\b(please (?:call|contact|let us know|provide|send|schedule|allow|keep)|you (?:should|must|need to|may)|contact (?:us|our|me)|call (?:us|our|me)|access to (?:the|your) unit)\b/i;

function eventTypeFor(sentence: string): CaseEventType | null {
  if (TOPIC_PATTERNS.clearance.test(sentence)) return 'HAZARD_REDUCTION_COMPLETED';
  if (/received (?:your|the) (?:letter|report|notice|email|message)/i.test(sentence)) return 'REPORT_RECEIVED_BY_DESIGNATED_PARTY';
  if (TOPIC_PATTERNS.verification.test(sentence)) return 'VERIFICATION_OCCURRED';
  if (TOPIC_PATTERNS.investigation_date.test(sentence)) return 'INVESTIGATION_COMPLETED';
  if (TOPIC_PATTERNS.hazard_reduction.test(sentence)) return 'HAZARD_REDUCTION_COMPLETED';
  if (TOPIC_PATTERNS.reporting_health_dept.test(sentence)) return 'REPORTED_TO_HEALTH_DEPT';
  if (/reported to HUD|notified HUD/i.test(sentence)) return 'REPORTED_TO_HUD';
  return null;
}

export interface CheckInput {
  text: string;
  /** Date the reply was received or dated; used for "future" checks and missing years. */
  responseDate: ISODate;
  questions: { q: TrackedQuestion; commId: string }[];
  leadCase: LeadCase;
}

export interface CheckOutput {
  summary: string[];
  findings: Finding[];
  questionResults: QuestionResult[];
}

let seq = 0;
function fid() {
  seq += 1;
  return `f_${Date.now().toString(36)}_${seq}`;
}

export function checkResponse({ text, responseDate, questions, leadCase }: CheckInput): CheckOutput {
  const sentences = splitSentences(text);
  const year = Number(responseDate.slice(0, 4));
  const findings: Finding[] = [];
  const recorded = (t: CaseEventType) => leadCase.events.filter((e) => e.type === t && e.date).map((e) => e.date as string);
  const sampleDate = leadCase.events.find((e) => e.type === 'BLOOD_SAMPLE_TAKEN' && e.date)?.date ?? leadCase.bloodLead.testDate;

  for (const s of sentences) {
    const dates = extractDates(s, year);
    const evType = eventTypeFor(s);
    const isFuture = FUTURE.test(s);
    const isPast = !isFuture && PAST.test(s) && !NOT_DONE.test(s);

    for (const d of dates) {
      const label = evType ? EVENT_CATALOG[evType].label.toLowerCase() : null;
      findings.push({
        id: fid(),
        kind: 'date',
        quote: s,
        interpretation: d.iso
          ? `Mentions ${formatDate(d.iso)}${label ? `, apparently about: ${label}` : ''}${isFuture ? ' (described as a future step)' : ''}.`
          : `Mentions “${d.raw}”, which Lead Duty could not read as a date.`,
        date: d.iso,
        dateNote: d.yearAssumed ? `No year was written; Lead Duty assumed ${year}.` : null,
        relatedEventType: evType,
        dismissed: false,
        confidence: d.iso ? (d.yearAssumed ? 'medium' : 'high') : 'low',
        matchesTimeline: !!(d.iso && evType && recorded(evType).includes(d.iso)),
      });

      if (!d.iso) continue;
      if (evType && isPast) {
        const rec = recorded(evType);
        if (rec.length && !rec.includes(d.iso)) {
          findings.push({
            id: fid(),
            kind: 'inconsistency',
            quote: s,
            interpretation: `The reply gives ${formatDate(d.iso)} for “${EVENT_CATALOG[evType].label}”. Your timeline records ${rec.map((x) => formatDate(x)).join(' and ')}. One of these may be a mistake; you may want to ask which date is correct.`,
            date: d.iso,
            dateNote: null,
            relatedEventType: evType,
            dismissed: false,
          });
        }
        if (d.iso > responseDate) {
          findings.push({
            id: fid(),
            kind: 'inconsistency',
            quote: s,
            interpretation: `This describes something as already done, but the date (${formatDate(d.iso)}) is after the reply’s date (${formatDate(responseDate)}).`,
            date: d.iso,
            dateNote: null,
            relatedEventType: evType,
            dismissed: false,
          });
        }
      }
      if (sampleDate && d.iso < sampleDate && evType && evType !== 'REPORT_RECEIVED_BY_DESIGNATED_PARTY') {
        findings.push({
          id: fid(),
          kind: 'inconsistency',
          quote: s,
          interpretation: `This date (${formatDate(d.iso)}) is before your child’s blood test (${formatDate(sampleDate)}), so it may refer to something else, such as an earlier inspection.`,
          date: d.iso,
          dateNote: null,
          relatedEventType: evType,
          dismissed: false,
        });
      }
    }

    const rel = s.match(RELATIVE);
    if (rel && !dates.length) {
      findings.push({
        id: fid(),
        kind: 'date',
        quote: s,
        interpretation: `Uses a relative time (“${rel[0]}”), so the actual date depends on when the reply was written. You could ask for a specific date.`,
        date: null,
        dateNote: null,
        relatedEventType: evType,
        dismissed: false,
        confidence: 'low',
      });
    }

    if (isFuture) {
      findings.push({
        id: fid(),
        kind: 'commitment',
        quote: s,
        interpretation: dates.some((d) => d.iso)
          ? 'This appears to promise a future action with a date. You could set a personal reminder to check whether it happened.'
          : 'This appears to promise a future action, but gives no date. You could ask for one.',
        date: dates.find((d) => d.iso)?.iso ?? null,
        dateNote: null,
        relatedEventType: evType,
        dismissed: false,
      });
    }

    if (DOCUMENT_WORDS.test(s) && (ATTACHED.test(s) || WILL_SEND.test(s) || /\bcopy\b/i.test(s))) {
      findings.push({
        id: fid(),
        kind: 'document',
        quote: s,
        interpretation: ATTACHED.test(s)
          ? 'The reply says a document is attached or enclosed. Check that you received it and add it under Documents.'
          : 'The reply mentions a document that has not been provided yet.',
        date: null,
        dateNote: null,
        relatedEventType: null,
        dismissed: false,
      });
    }

    if (NEXT_STEP.test(s)) {
      findings.push({ id: fid(), kind: 'next_step', quote: s, interpretation: 'The reply asks you to do something or tells you whom to contact.', date: null, dateNote: null, relatedEventType: null, dismissed: false });
    }

    for (const a of AMBIGUOUS) {
      if (a.re.test(s)) findings.push({ id: fid(), kind: 'ambiguity', quote: s, interpretation: a.why, date: null, dateNote: null, relatedEventType: evType, dismissed: false });
    }
  }

  const questionResults: QuestionResult[] = questions.map(({ q, commId }) => {
    const re = TOPIC_PATTERNS[q.topic];
    const matches = q.topic === 'other' ? sentences.filter((s) => sharesWords(s, q.text)) : sentences.filter((s) => re.test(s));
    if (matches.length === 0) {
      return { questionId: q.id, commId, questionText: q.text, status: 'not_addressed', quote: null, interpretation: 'This point does not appear to be addressed in the reply.' };
    }
    const best = matches.find((s) => satisfies(s, q, year)) ?? matches[0];
    const full = satisfies(best, q, year);
    const vague = AMBIGUOUS.some((a) => a.re.test(best));
    let interpretation: string;
    if (full && !vague) interpretation = 'This seems to answer the question. Check that the answer is what you asked for.';
    else if (q.need === 'date' && extractDates(best, year).length === 0) interpretation = 'The reply mentions this topic but gives no date.';
    else if (q.need === 'document') interpretation = WILL_SEND.test(best) ? 'The reply says the document will be sent later; it does not appear to be included yet.' : 'The reply mentions this topic but does not appear to include the document you asked for.';
    else interpretation = 'The reply mentions this topic, but the wording is general. It may not fully answer the question.';
    return { questionId: q.id, commId, questionText: q.text, status: full && !vague ? 'appears_answered' : 'partly_answered', quote: best, interpretation };
  });

  const counts = (k: Finding['kind']) => findings.filter((f) => f.kind === k).length;
  const summary: string[] = [];
  const said: string[] = [];
  for (const s of sentences) {
    const ev = eventTypeFor(s);
    if (!ev) continue;
    const ds = extractDates(s, year).filter((d) => d.iso);
    const when = ds.length ? ` (${ds.map((d) => formatDate(d.iso)).join(', ')})` : ' (no date given)';
    // Use the reply's own word when it only says "inspection".
    const what =
      ev === 'INVESTIGATION_COMPLETED' && /inspect/i.test(s) && !/investigat/i.test(s)
        ? 'an inspection (the reply does not say it was an environmental investigation)'
        : EVENT_CATALOG[ev].label.toLowerCase();
    if (FUTURE.test(s)) said.push(`Says this will happen: ${what}${when}.`);
    else if (NOT_DONE.test(s)) said.push(`Says this has not happened yet: ${what}.`);
    else if (PAST.test(s)) said.push(`Says this happened: ${what}${when}.`);
  }
  summary.push(...[...new Set(said)]);
  if (counts('commitment')) summary.push(`Promises ${counts('commitment')} future action${counts('commitment') > 1 ? 's' : ''}.`);
  if (counts('document')) summary.push('Mentions documents (attached or to be sent).');
  if (questions.length) {
    const ans = questionResults.filter((r) => r.status === 'appears_answered').length;
    const part = questionResults.filter((r) => r.status === 'partly_answered').length;
    const none = questionResults.filter((r) => r.status === 'not_addressed').length;
    summary.push(`Of your ${questions.length} open question${questions.length > 1 ? 's' : ''}: ${ans} appear${ans === 1 ? 's' : ''} answered, ${part} partly answered, ${none} not addressed.`);
  }
  if (counts('inconsistency')) summary.push(`${counts('inconsistency')} date${counts('inconsistency') > 1 ? 's do' : ' does'} not match your timeline or the reply’s own date.`);
  if (counts('ambiguity')) summary.push(`${counts('ambiguity')} statement${counts('ambiguity') > 1 ? 's use' : ' uses'} general wording that may need clarifying.`);

  if (summary.length === 0) summary.push('Lead Duty did not find dates, promises, documents or answers to your questions in this reply.');
  const DEFAULT_CONF: Record<Finding['kind'], 'high' | 'medium' | 'low'> = { date: 'medium', commitment: 'medium', document: 'medium', next_step: 'medium', ambiguity: 'high', inconsistency: 'medium' };
  for (const f of findings) {
    if (!f.confidence) f.confidence = f.kind === 'document' && ATTACHED.test(f.quote) ? 'high' : DEFAULT_CONF[f.kind];
  }
  for (const r of questionResults) r.confidence = r.status === 'partly_answered' ? 'low' : 'medium';
  return { summary, findings, questionResults };
}

function satisfies(s: string, q: TrackedQuestion, year: number): boolean {
  if (NOT_DONE.test(s) && q.need !== 'info') return false;
  if (q.need === 'date') return extractDates(s, year).some((d) => d.iso);
  if (q.need === 'document') return ATTACHED.test(s);
  return s.split(/\s+/).length >= 5;
}

function sharesWords(s: string, q: string): boolean {
  const words = (x: string) => new Set(x.toLowerCase().match(/[a-z]{5,}/g) ?? []);
  const a = words(s);
  let n = 0;
  for (const w of words(q)) if (a.has(w)) n += 1;
  return n >= 2;
}
