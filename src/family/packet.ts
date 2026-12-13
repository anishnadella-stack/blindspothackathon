import { DOC_KIND_LABELS, EVENT_CATALOG, formatDate, OBLIGATION_STATE_LABELS, PATHWAY_LABELS, SOURCE_LABELS, STATUS_LABELS, type CaseAnalysis, type LeadCase } from '../api';
import { allQuestions } from './familyStore';
import type { FamilyData } from './model';

export type Section = 'result' | 'summary' | 'timeline' | 'steps' | 'documents' | 'letters' | 'checks' | 'questions' | 'followups';
export const SECTIONS: { id: Section; label: string }[] = [
  { id: 'summary', label: 'Case summary' },
  { id: 'result', label: 'Include the blood lead result value (health information; off unless you choose it)' },
  { id: 'timeline', label: 'Timeline of events' },
  { id: 'steps', label: 'Rule steps and dates' },
  { id: 'documents', label: 'Documents on file' },
  { id: 'letters', label: 'Letters sent and replies received (full text)' },
  { id: 'checks', label: 'Response Checker results' },
  { id: 'questions', label: 'Unanswered questions' },
  { id: 'followups', label: 'Follow-up history and reminders' },
];

const Q_TEXT: Record<string, string> = {
  awaiting: 'waiting for a reply',
  appears_answered: 'appears answered',
  partly_answered: 'partly answered',
  not_addressed: 'not addressed in the reply',
  resolved_by_family: 'resolved (marked by the family)',
};

function unit(u: string) {
  return u === 'ug/dL' ? 'µg/dL' : u === 'umol/L' ? 'µmol/L' : '';
}

/** Plain-text version of the packet. Uses only stored case and family data. */
export function packetText(c: LeadCase, a: CaseAnalysis, fam: FamilyData, include: Set<Section>): string {
  const L: string[] = [];
  const h = (t: string) => L.push('', t.toUpperCase(), '-'.repeat(t.length));
  L.push(`LEAD DUTY CASE PACKET: ${c.title}`, `Prepared ${formatDate(a.asOf)} by the family using Lead Duty, a self-help organizer.`);
  if (c.isDemo) L.push('DEMO: all people, places and documents are made up.');
  L.push('This packet lists what the family has recorded and where each fact came from. It is not a legal finding and is not a finding that anyone broke a rule.');
  const events = [...c.events].sort((x, y) => (x.date ?? '9999').localeCompare(y.date ?? '9999'));
  if (include.has('summary')) {
    h('Case summary');
    L.push(`Housing assistance: ${PATHWAY_LABELS[c.housing.pathway]} (${SOURCE_LABELS[c.housing.pathwaySource]})`);
    L.push(`Child under 6 when tested: ${c.childUnder6}`);
    L.push(`Built before 1978: ${c.property.builtBefore1978}`);
    L.push(
      include.has('result')
        ? `Blood lead result: ${c.bloodLead.value ?? 'not entered'} ${unit(c.bloodLead.unit)}, ${c.bloodLead.sampleType}, ${c.bloodLead.confirmation}; drawn ${formatDate(c.bloodLead.testDate)}`
        : `Blood lead result: on file (value left out of this packet); drawn ${formatDate(c.bloodLead.testDate)}`,
    );
    L.push(`Does the rule possibly apply? ${a.eligibility.status.replace('_', ' ')}`);
    if (a.unknowns.length) L.push('Still unknown:', ...a.unknowns.map((u) => `- ${u}`));
  }
  if (include.has('timeline')) {
    h('Timeline of events');
    for (const e of events) L.push(`${e.date ? formatDate(e.date) : 'Date unknown'} | ${EVENT_CATALOG[e.type].label} | ${STATUS_LABELS[e.status]} | ${SOURCE_LABELS[e.source]}${e.note ? ` | ${e.note}` : ''}`);
    if (!events.length) L.push('No events recorded.');
  }
  if (include.has('steps')) {
    h('Rule steps and dates');
    for (const o of a.obligations) L.push(`${o.title} (${o.citation}): ${OBLIGATION_STATE_LABELS[o.state].label}${o.deadlineDate ? `, ${formatDate(o.deadlineDate)}${o.deadlineIsEstimate ? ' (estimate)' : ''}` : ''}`);
    L.push('"Date passed, no record of completion" means the family has no record of the step. It does not prove the step did not happen.');
  }
  if (include.has('documents')) {
    h('Documents on file');
    for (const d of c.documents) L.push(`- ${d.label} (${DOC_KIND_LABELS[d.kind]})${d.origin === 'reported' ? ', paper copy or not uploaded' : ''}`);
    if (a.missingDocuments.length) L.push('Records the family does not have yet:', ...a.missingDocuments.map((m) => `- ${m.label}`));
  }
  if (include.has('letters')) {
    h('Letters sent and replies received');
    for (const m of [...fam.communications].sort((x, y) => (x.date ?? '9999').localeCompare(y.date ?? '9999'))) {
      L.push('', `${m.direction === 'sent' ? 'SENT to' : 'RECEIVED from'} ${m.counterpartName}, ${m.date ? formatDate(m.date) : 'date unknown'} (${STATUS_LABELS[m.dateStatus]})`, `Subject: ${m.subject}`, m.body);
    }
    if (!fam.communications.length) L.push('None recorded.');
  }
  if (include.has('checks')) {
    h('Response Checker results');
    const reviewed = fam.checks.filter((k) => k.reviewed);
    for (const k of reviewed) {
      const comm = fam.communications.find((m) => m.id === k.commId);
      L.push('', `Reply: ${comm?.subject ?? 'reply'} (${comm?.date ? formatDate(comm.date) : 'date unknown'}). Reviewed by the family.`);
      L.push(...k.summary.map((s) => `- ${s}`));
      for (const f of k.findings.filter((x) => !x.dismissed && x.kind !== 'date')) L.push(`- Quote: "${f.quote}" / Reading: ${f.interpretation}`);
    }
    if (!reviewed.length) L.push('No replies checked yet.');
  }
  if (include.has('questions')) {
    h('Unanswered questions');
    const open = allQuestions(fam).filter(({ q }) => q.status !== 'appears_answered' && q.status !== 'resolved_by_family');
    for (const { q, comm, firstAsked } of open) L.push(`- ${q.text} (first asked ${firstAsked ? formatDate(firstAsked) : 'date unknown'}${firstAsked !== comm.date ? `, asked again ${comm.date ? formatDate(comm.date) : 'date unknown'}` : ''}; ${Q_TEXT[q.status]})`);
    if (!open.length) L.push('None.');
  }
  if (include.has('followups')) {
    h('Follow-up history and reminders');
    L.push('Reminders are dates the family chose. They are not legal deadlines.');
    for (const r of fam.reminders) L.push(`- ${r.done ? '[done] ' : ''}${r.label}${r.targetDate ? ` (family's target date ${formatDate(r.targetDate)})` : ''}`);
    if (!fam.reminders.length) L.push('No reminders.');
  }
  return L.join('\n') + '\n';
}

