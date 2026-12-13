/**
 * Synthetic demo cases. ALL people, places and documents here are fictional.
 * Dates are relative to "today" so the demo always looks current.
 */
import { addCalendarDays, todayISO } from './dates';
import { createEmptyCase, makeDocument, makeEvent } from './caseFactory';
import type { LeadCase } from './types';

export type DemoStage = 'start' | 'followup';

export function buildDemoCase(stage: DemoStage = 'followup', today = todayISO()): LeadCase {
  const d = (offset: number) => addCalendarDays(today, offset);
  const c = createEmptyCase(stage === 'start' ? 'Demo: Maria’s case (just starting)' : 'Demo: Maria’s case (follow-up stage)');
  c.isDemo = true;
  c.childUnder6 = 'yes';
  c.housing = { pathway: 'voucher', pathwaySource: 'document', formNumbersSeen: ['HUD-52641'] };
  c.property = { builtBefore1978: 'yes', possibleExemption: 'no', source: 'user_reported' };
  c.disclaimersAcknowledged = true;

  const lab = makeDocument({
    kind: 'lab_report',
    label: 'Blood lead lab report (synthetic)',
    origin: 'reported',
    extracted: {
      value: { value: '6.2', confirmed: true },
      unit: { value: 'µg/dL', confirmed: true },
      sampleType: { value: 'venous', confirmed: true },
      testDate: { value: d(-40), confirmed: true },
    },
    note: 'Synthetic document for demonstration only.',
  });
  const housing = makeDocument({
    kind: 'housing_document',
    label: 'Voucher HAP contract, first page (synthetic)',
    origin: 'reported',
    extracted: { formNumber: { value: 'HUD-52641', confirmed: true } },
    note: 'Form number is a clue to the program, not proof of coverage.',
  });
  c.bloodLead = {
    value: 6.2,
    unit: 'ug/dL',
    sampleType: 'venous',
    confirmation: 'confirmed',
    testDate: d(-40),
    source: 'document',
    documentIds: [lab.id],
  };
  c.parties = [
    { role: 'housing_agency', name: 'Riverside Housing Authority (fictional)', contact: '100 Example Ave, Springfield' },
    { role: 'owner', name: 'Oak Street Rentals LLC (fictional)', contact: '' },
  ];

  const sample = makeEvent('BLOOD_SAMPLE_TAKEN', { date: d(-40), source: 'document', status: 'confirmed', datePrecision: 'exact', documentIds: [lab.id] });
  const received = makeEvent('RESULT_RECEIVED_BY_FAMILY', { date: d(-37), source: 'user_reported', status: 'claimed', datePrecision: 'exact' });
  const sent = makeEvent('REPORT_SENT_TO_DESIGNATED_PARTY', { date: d(-34), source: 'user_reported', status: 'claimed', datePrecision: 'exact', note: 'Letter reporting the result and asking for verification.' });
  lab.linkedEventIds = [sample.id];
  c.documents = [lab, housing];
  c.events = [sample, received, sent];

  if (stage === 'start') return c;

  const receipt = makeDocument({ kind: 'other', label: 'Certified-mail return receipt (synthetic)', origin: 'reported' });
  const confirmEmail = makeDocument({ kind: 'response_received', label: 'Housing agency email confirming verification date (synthetic)', origin: 'reported' });
  const reply = makeDocument({
    kind: 'response_received',
    label: 'Housing agency reply about the inspection (synthetic)',
    origin: 'reported',
    note: '"An inspection of the unit was completed. The unit is fine." No report attached.',
  });
  const delivered = makeEvent('REPORT_RECEIVED_BY_DESIGNATED_PARTY', { date: d(-32), source: 'document', status: 'confirmed', datePrecision: 'exact', documentIds: [receipt.id] });
  const verified = makeEvent('VERIFICATION_OCCURRED', { date: d(-30), source: 'written_confirmation', status: 'confirmed', datePrecision: 'exact', documentIds: [confirmEmail.id], note: 'Agency email states the doctor’s office confirmed the result on this date.' });
  const investigated = makeEvent('INVESTIGATION_COMPLETED', { date: d(-21), source: 'user_reported', status: 'claimed', datePrecision: 'approximate', documentIds: [reply.id], note: 'The family remembers inspectors visiting around this date. The agency reply says an "inspection" was completed but gives no date, and does not say it was a full environmental investigation.' });
  const replyEvt = makeEvent('COMMUNICATION_RECEIVED', { date: d(-12), source: 'document', status: 'confirmed', datePrecision: 'exact', documentIds: [reply.id], note: 'Reply from housing agency.' });
  receipt.linkedEventIds = [delivered.id];
  confirmEmail.linkedEventIds = [verified.id];
  reply.linkedEventIds = [investigated.id, replyEvt.id];
  c.documents.push(receipt, confirmEmail, reply);
  c.events.push(delivered, verified, investigated, replyEvt);
  return c;
}
