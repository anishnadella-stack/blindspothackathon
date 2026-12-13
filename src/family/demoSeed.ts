/**
 * Synthetic letters for the synthetic demo case (no real people). Built from the demo case's
 * own events so the letters, replies and timeline always agree.
 */
import type { LeadCase } from '../api';
import type { FamilyData, TrackedQuestion } from './model';

export const DEMO_REPLY_TEXT =
  'Thank you for your letter about your child’s blood test. An inspection of the unit was completed by our staff. The unit is fine. We will send you a copy of the report when it is available. Please contact our office if you have other questions.';

const q = (id: string, text: string, topic: TrackedQuestion['topic'], need: TrackedQuestion['need']): TrackedQuestion => ({
  id,
  text,
  topic,
  need,
  status: 'awaiting',
  answeredByCommId: null,
  answerQuote: null,
});

export function buildDemoFamilyData(c: LeadCase): FamilyData | null {
  if (!c.isDemo) return null;
  const sent = c.events.find((e) => e.type === 'REPORT_SENT_TO_DESIGNATED_PARTY');
  const reply = c.events.find((e) => e.type === 'COMMUNICATION_RECEIVED');
  const agency = c.parties.find((p) => p.role === 'housing_agency');
  const data: FamilyData = { version: 1, caseId: c.caseId, communications: [], checks: [], reminders: [] };
  if (!sent) return data;
  data.communications.push({
    id: 'comm_demo_report',
    direction: 'sent',
    date: sent.date,
    dateStatus: sent.status,
    counterpartRole: 'housing_agency',
    counterpartName: agency?.name ?? 'Housing agency',
    subject: 'Elevated blood lead level of a child in my unit: request for verification',
    body: `Dear ${agency?.name ?? '[housing agency]'},\n\nMy home receives HUD assistance through this program: Housing Choice Voucher. My child, who is under 6, had a blood lead test with a result of ${c.bloodLead.value ?? '[value]'} µg/dL.\n\nI am letting you know so that you can verify this result with my child’s doctor or the health department. I can provide a copy of the lab report.\n\nPlease answer the following questions in writing:\n\n1. Will you verify this result with my child’s doctor or the health department? On what date did, or will, that verification happen?\n2. Who is responsible for arranging the environmental investigation of my unit, and how can I contact them?\n3. When is the environmental investigation expected to take place?\n\nSincerely,\n[Your name]\n\n(Synthetic demo letter.)`,
    letterKind: 'REQUEST_VERIFICATION',
    questions: [
      q('q_demo_verify', 'Will you verify this result with my child’s doctor or the health department? On what date did, or will, that verification happen?', 'verification_date', 'date'),
      q('q_demo_who', 'Who is responsible for arranging the environmental investigation of my unit, and how can I contact them?', 'responsible_party', 'info'),
      q('q_demo_when', 'When is the environmental investigation expected to take place?', 'investigation_date', 'date'),
    ],
    inReplyTo: null,
    eventId: sent.id,
    documentId: null,
    createdAt: c.createdAt,
  });
  if (reply) {
    data.communications.push({
      id: 'comm_demo_reply',
      direction: 'received',
      date: reply.date,
      dateStatus: reply.status,
      counterpartRole: 'housing_agency',
      counterpartName: agency?.name ?? 'Housing agency',
      subject: 'Reply about the inspection',
      body: DEMO_REPLY_TEXT,
      letterKind: null,
      questions: [],
      inReplyTo: 'comm_demo_report',
      eventId: reply.id,
      documentId: reply.documentIds[0] ?? null,
      createdAt: c.createdAt,
    });
  }
  return data;
}
