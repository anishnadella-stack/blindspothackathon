/**
 * Lead Duty canonical case-data model (owned by Person 1 / core engine).
 *
 * Design rules:
 *  - Every regulatory event keeps its own date. Dates are never collapsed.
 *  - Every fact records where it came from (source) and how sure we are (status).
 *  - Unknown is a first-class value. Nothing here is ever filled in by guessing.
 *  - No child names, birth dates or addresses are stored in the case record.
 *
 * See DATA_SCHEMA.md for the human-readable contract.
 */

/** ISO calendar date, "YYYY-MM-DD". Always a date-only value (no time zone math). */
export type ISODate = string;

export type TriState = 'yes' | 'no' | 'unknown';

/** Where a piece of information came from. */
export type FactSource =
  | 'user_reported' // the family told us, no document
  | 'document' // read from a document the family uploaded or has
  | 'written_confirmation' // a party (agency, owner, provider, health dept) confirmed in writing
  | 'system_derived'; // computed by Lead Duty from other facts

/** How established a fact is. */
export type FactStatus = 'confirmed' | 'claimed' | 'unknown';

export type HousingPathway = 'voucher' | 'public_housing' | 'multifamily' | 'unknown';

export type EligibilityStatus = 'likely' | 'possible' | 'unlikely' | 'cannot_assess';

export type SampleType = 'capillary' | 'venous' | 'unknown';
export type ConfirmationStatus = 'confirmed' | 'screening' | 'unknown';
export type BloodLeadUnit = 'ug/dL' | 'umol/L' | 'unknown';

export interface BloodLeadResult {
  value: number | null;
  unit: BloodLeadUnit;
  sampleType: SampleType;
  confirmation: ConfirmationStatus;
  testDate: ISODate | null;
  source: FactSource;
  documentIds: string[];
}

export interface PropertyFacts {
  /** Built before 1978 (target housing condition). */
  builtBefore1978: TriState;
  /** Zero-bedroom unit or housing only for elderly/disabled residents (possible exemptions; unverified rule detail). */
  possibleExemption: TriState;
  source: FactSource;
}

export interface HousingFacts {
  pathway: HousingPathway;
  pathwaySource: FactSource;
  /** HUD form numbers the family saw on paperwork. Clues only, never proof. */
  formNumbersSeen: string[];
}

/** Roles only. Names/addresses are optional and only used when the family writes a letter. */
export type PartyRole =
  | 'designated_party'
  | 'owner'
  | 'housing_agency'
  | 'health_department'
  | 'medical_provider'
  | 'hud_field_office';

export interface Party {
  role: PartyRole;
  name: string;
  contact: string;
}

export type CaseEventType =
  | 'BLOOD_SAMPLE_TAKEN'
  | 'RESULT_RECEIVED_BY_FAMILY'
  | 'RESULT_CONFIRMED'
  | 'REPORT_SENT_TO_DESIGNATED_PARTY'
  | 'REPORT_RECEIVED_BY_DESIGNATED_PARTY'
  | 'VERIFICATION_REQUESTED'
  | 'VERIFICATION_OCCURRED'
  | 'VERIFICATION_DENIED'
  | 'NOTIFICATION_BY_PROVIDER_OR_HEALTH_DEPT'
  | 'OWNER_NOTIFIED_BY_MEDICAL_PROFESSIONAL'
  | 'INVESTIGATION_COMPLETED'
  | 'INVESTIGATION_REPORT_RECEIVED_BY_OWNER'
  | 'RESULTS_PROVIDED_TO_FAMILY'
  | 'HAZARD_REDUCTION_COMPLETED'
  | 'REPORTED_TO_HEALTH_DEPT'
  | 'REPORTED_TO_HUD'
  | 'DOCUMENTATION_SENT_TO_HUD'
  | 'COMMUNICATION_SENT'
  | 'COMMUNICATION_RECEIVED'
  | 'OTHER';

export type DatePrecision = 'exact' | 'approximate' | 'unknown';

export interface CaseEvent {
  id: string;
  type: CaseEventType;
  /** Null when the family knows the event happened but not when. */
  date: ISODate | null;
  datePrecision: DatePrecision;
  source: FactSource;
  status: FactStatus;
  documentIds: string[];
  note: string;
  createdAt: string;
  /** Optional free-form attributes for family-tool events (e.g. follow-up linkage). */
  meta?: Record<string, string>;
}

export type DocumentKind =
  | 'lab_report'
  | 'housing_document'
  | 'letter_sent'
  | 'response_received'
  | 'investigation_report'
  | 'clearance_report'
  | 'photo'
  | 'other';

export interface CaseDocument {
  id: string;
  kind: DocumentKind;
  label: string;
  addedAt: string;
  /** 'uploaded' = a file is stored on this device. 'reported' = the family says it exists but did not upload it. */
  origin: 'uploaded' | 'reported';
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  linkedEventIds: string[];
  /** Values the family typed in from this document, each explicitly confirmed. */
  extracted: Record<string, { value: string; confirmed: boolean }>;
  note: string;
}

export type InvestigationFindings = 'hazards_found' | 'no_hazards' | 'unknown';

export interface LeadCase {
  schemaVersion: 1;
  caseId: string;
  title: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
  childUnder6: TriState;
  housing: HousingFacts;
  property: PropertyFacts;
  bloodLead: BloodLeadResult;
  investigationFindings: InvestigationFindings;
  parties: Party[];
  events: CaseEvent[];
  documents: CaseDocument[];
  disclaimersAcknowledged: boolean;
}

/* ------------------------------ Derived output ----------------------------- */

export type ObligationState =
  | 'NOT_ESTABLISHED'
  | 'NOT_APPLICABLE_LIKELY'
  | 'AWAITING_TRIGGER'
  | 'TRIGGER_CLAIMED'
  | 'DEADLINE_CALCULATED'
  | 'CANNOT_CALCULATE'
  | 'COMPLETION_REPORTED'
  | 'DEADLINE_PASSED_NO_RECORD';

export type DeadlineKind = 'calendar_days' | 'business_days' | 'immediately' | 'not_specified';

export interface Obligation {
  ruleId: string;
  title: string;
  responsibleParty: string;
  citation: string;
  sourceUrl: string;
  ruleVerified: boolean;
  triggerDescription: string;
  triggerEventType: CaseEventType | 'QUALIFYING_NOTIFICATION' | null;
  triggerDate: ISODate | null;
  triggerSource: FactSource | null;
  triggerStatus: FactStatus | null;
  deadlineKind: DeadlineKind;
  deadlineDays: number | null;
  /** Only set when state is DEADLINE_CALCULATED, TRIGGER_CLAIMED (estimate), COMPLETION_REPORTED or DEADLINE_PASSED_NO_RECORD. */
  deadlineDate: ISODate | null;
  deadlineIsEstimate: boolean;
  completionEventId: string | null;
  completionDate: ISODate | null;
  state: ObligationState;
  /** Plain-language explanation of the state, including what is missing. */
  explanation: string;
  /** What the family can do to fill the gap. */
  nextStep: string;
  countingNote: string;
}

export interface EligibilityAssessment {
  pathway: HousingPathway;
  status: EligibilityStatus;
  reasons: string[];
  uncertainties: string[];
  blockers: string[];
  clues: string[];
}

export type IssueSeverity = 'info' | 'warning';

export interface CaseIssue {
  id: string;
  severity: IssueSeverity;
  kind: 'conflict' | 'unknown' | 'caution';
  message: string;
  relatedEventIds: string[];
}

export type SuggestedRequestType =
  | 'REQUEST_VERIFICATION'
  | 'REQUEST_VERIFICATION_DATE'
  | 'REQUEST_INVESTIGATION_STATUS'
  | 'REQUEST_INVESTIGATION_RESULTS'
  | 'REQUEST_HAZARD_REDUCTION_RECORDS'
  | 'REQUEST_REPORTING_CONFIRMATION'
  | 'REQUEST_ASSISTANCE_HUD';

export interface SuggestedRequest {
  type: SuggestedRequestType;
  recipientRole: PartyRole;
  reason: string;
  relatedRuleId: string | null;
}

export interface MissingDocument {
  id: string;
  label: string;
  why: string;
  relatedEventType: CaseEventType | null;
}

export interface CaseAnalysis {
  asOf: ISODate;
  eligibility: EligibilityAssessment;
  obligations: Obligation[];
  issues: CaseIssue[];
  unknowns: string[];
  suggestedRequests: SuggestedRequest[];
  missingDocuments: MissingDocument[];
  qualifyingNotification: {
    date: ISODate | null;
    status: FactStatus | null;
    source: FactSource | null;
    eventId: string | null;
  };
}
