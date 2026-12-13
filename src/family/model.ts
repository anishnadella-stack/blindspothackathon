/**
 * Family-tools data (Person 2 module).
 *
 * This is NOT a second case model. Facts about the case (events, documents, dates, parties)
 * stay in the canonical LeadCase owned by core. This file only describes the extra things the
 * family tools need to remember that the canonical schema has no place for:
 *  - the text of letters the family sent and replies they received,
 *  - the questions each letter asked and whether a reply seems to answer them,
 *  - Response Checker results the family reviewed,
 *  - personal reminders.
 * Every communication links to a canonical CaseEvent (COMMUNICATION_SENT / RECEIVED, or
 * REPORT_SENT_TO_DESIGNATED_PARTY) and usually a CaseDocument, so the case timeline stays
 * the single record of what happened.
 */
import type { FactStatus, ISODate, PartyRole, SuggestedRequestType } from '../api';

export type QuestionTopic =
  | 'verification'
  | 'verification_date'
  | 'investigation_status'
  | 'investigation_date'
  | 'investigation_results'
  | 'hazard_reduction'
  | 'clearance'
  | 'reporting_health_dept'
  | 'reporting_hud'
  | 'responsible_party'
  | 'other';

/** What a complete answer would contain. Used only to judge "appears answered" vs "partly". */
export type AnswerNeed = 'date' | 'document' | 'info';

export type QuestionStatus = 'awaiting' | 'appears_answered' | 'partly_answered' | 'not_addressed' | 'resolved_by_family';

export interface TrackedQuestion {
  id: string;
  text: string;
  topic: QuestionTopic;
  need: AnswerNeed;
  status: QuestionStatus;
  /** Communication (received) that last changed the status. */
  answeredByCommId: string | null;
  /** Direct quote from the reply that relates to this question, if any. */
  answerQuote: string | null;
}

export type LetterKind = SuggestedRequestType | 'FOLLOW_UP';

export interface Communication {
  id: string;
  direction: 'sent' | 'received';
  /** Date the family sent it, or the date it was received. null = unknown. */
  date: ISODate | null;
  dateStatus: FactStatus;
  counterpartRole: PartyRole | null;
  counterpartName: string;
  subject: string;
  body: string;
  letterKind: LetterKind | null;
  /** Questions asked (sent letters only). */
  questions: TrackedQuestion[];
  /** For a received reply: which sent letter it answers, if the family said so. */
  inReplyTo: string | null;
  /** Canonical links. */
  eventId: string | null;
  documentId: string | null;
  createdAt: string;
}

export type FindingKind = 'date' | 'commitment' | 'document' | 'ambiguity' | 'inconsistency' | 'next_step';

/** One thing the Response Checker noticed. `quote` is the response's own words; `interpretation` is the tool's. */
export interface Finding {
  id: string;
  kind: FindingKind;
  quote: string;
  interpretation: string;
  /** Parsed date, if any (editable by the family). */
  date: ISODate | null;
  dateNote: string | null;
  /** Event type the statement seems to describe, if any. */
  relatedEventType: string | null;
  dismissed: boolean;
  /** How sure Lead Duty is about its reading. Every finding should still be checked by the family. */
  confidence?: 'high' | 'medium' | 'low';
  /** True when the date already matches an event of the same type on the timeline. */
  matchesTimeline?: boolean;
}

export interface QuestionResult {
  questionId: string;
  commId: string;
  questionText: string;
  status: Exclude<QuestionStatus, 'awaiting' | 'resolved_by_family'>;
  quote: string | null;
  interpretation: string;
  confidence?: 'high' | 'medium' | 'low';
}

export interface ResponseCheck {
  id: string;
  commId: string;
  checkedAt: string;
  summary: string[];
  findings: Finding[];
  questionResults: QuestionResult[];
  /** True once the family reviewed and saved the results. */
  reviewed: boolean;
}

export interface Reminder {
  id: string;
  label: string;
  /** Chosen by the family. Never a legal deadline. */
  targetDate: ISODate | null;
  done: boolean;
  relatedQuestionIds: string[];
  createdAt: string;
}

export interface FamilyData {
  version: 1;
  caseId: string;
  communications: Communication[];
  checks: ResponseCheck[];
  reminders: Reminder[];
}
