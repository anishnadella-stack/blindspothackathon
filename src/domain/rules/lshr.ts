/**
 * Lead Safe Housing Rule (24 CFR part 35) obligations used by the Duty Engine.
 *
 * IMPORTANT: This table is the single place where regulatory time periods live.
 * Every entry records its citation and whether the trigger wording was verified
 * against the eCFR text during the hackathon review (2026-12-12). Entries with
 * triggerVerified=false are shown to families as information only and NEVER produce
 * a calculated date.
 *
 * Summary of what was verified (eCFR, read 2026-12-12):
 *  - Voucher (tenant-based) pathway: 24 CFR 35.1225 (a) 15 calendar days after notification
 *    by a public health department or other medical health care provider; (b) a report from a
 *    non-medical source must be verified "immediately" with the public health department or other
 *    medical health care provider, and successful verification constitutes notification;
 *    (c) owner completes hazard reduction within 30 calendar days of receiving the investigation report;
 *    (e) reporting within 5 business days; documentation to HUD within 10 business days of each deadline.
 *  - Public housing: 24 CFR 35.1130 has the same structure (PHA responsible).
 *  - Project-based multifamily: 24 CFR 35.730 has the same structure (owner responsible).
 */
import type { CaseEventType, DeadlineKind, HousingPathway } from '../types';

export const RULE_SET_VERSION =
  '24 CFR part 35 as read on eCFR 2026-12-12; HUD EBLL threshold 3.5 µg/dL (90 FR 5975, Jan. 17, 2025)';

export const HUD_EBLL_THRESHOLD_UG_DL = 3.5;

export interface PathwayInfo {
  pathway: Exclude<HousingPathway, 'unknown'>;
  label: string;
  section: string;
  sectionUrl: string;
  investigatingParty: string;
  hazardReductionParty: string;
  reportingParty: string;
  deniedVerificationGoesTo: string;
}

export const PATHWAYS: Record<Exclude<HousingPathway, 'unknown'>, PathwayInfo> = {
  voucher: {
    pathway: 'voucher',
    label: 'Housing Choice Voucher (tenant-based rental assistance)',
    section: '24 CFR 35.1225',
    sectionUrl: 'https://www.ecfr.gov/current/title-24/subtitle-A/part-35/subpart-M/section-35.1225',
    investigatingParty: 'Designated party (often the housing agency; confirm for your case)',
    hazardReductionParty: 'Property owner',
    reportingParty: 'Property owner',
    deniedVerificationGoesTo: 'HUD rental assistance program manager',
  },
  public_housing: {
    pathway: 'public_housing',
    label: 'Public housing',
    section: '24 CFR 35.1130',
    sectionUrl: 'https://www.ecfr.gov/current/title-24/subtitle-A/part-35/subpart-L/section-35.1130',
    investigatingParty: 'Public housing agency',
    hazardReductionParty: 'Public housing agency',
    reportingParty: 'Public housing agency',
    deniedVerificationGoesTo: 'HUD field office',
  },
  multifamily: {
    pathway: 'multifamily',
    label: 'HUD-assisted multifamily building (project-based assistance)',
    section: '24 CFR 35.730',
    sectionUrl: 'https://www.ecfr.gov/current/title-24/subtitle-A/part-35/subpart-H/section-35.730',
    investigatingParty: 'Property owner',
    hazardReductionParty: 'Property owner',
    reportingParty: 'Property owner',
    deniedVerificationGoesTo: 'HUD rental assistance program manager',
  },
};

export type PartyKey = 'investigatingParty' | 'hazardReductionParty' | 'reportingParty';

export interface RuleDefinition {
  ruleId: string;
  title: string;
  paragraph: string;
  partyKey: PartyKey;
  /** 'QUALIFYING_NOTIFICATION' = earliest of verification or direct notification (computed). */
  trigger: CaseEventType | 'QUALIFYING_NOTIFICATION';
  triggerDescription: string;
  triggerVerified: boolean;
  deadlineKind: DeadlineKind;
  deadlineDays: number | null;
  completion: CaseEventType[];
  plainLanguage: string;
  /** If set, the rule only applies when this condition holds (see engine). */
  appliesWhen?: 'family_reported' | 'hazards_not_ruled_out';
  /** Derived documentation duties: 10 business days after this rule's deadline. */
  documentationAfter?: boolean;
  /** A second regulation the timing comes from (e.g. 24 CFR 35.125 for resident notice). */
  timingSource?: { citation: string; url: string };
}

export const CORE_RULES: RuleDefinition[] = [
  {
    ruleId: 'VERIFY_REPORT',
    title: 'Verify the family’s report',
    paragraph: '(b)',
    partyKey: 'investigatingParty',
    trigger: 'REPORT_RECEIVED_BY_DESIGNATED_PARTY',
    triggerDescription: 'The responsible party receives information about a possible elevated blood lead level from someone other than a medical health care provider (for example, the family).',
    triggerVerified: true,
    deadlineKind: 'immediately',
    deadlineDays: null,
    completion: ['VERIFICATION_OCCURRED', 'VERIFICATION_DENIED'],
    plainLanguage:
      'The rule requires the responsible party to verify the information "immediately" with the public health department or another medical health care provider. It does not give a number of days. If verification succeeds, that verification counts as notification.',
    appliesWhen: 'family_reported',
  },
  {
    ruleId: 'ENVIRONMENTAL_INVESTIGATION',
    title: 'Environmental investigation',
    paragraph: '(a)',
    partyKey: 'investigatingParty',
    trigger: 'QUALIFYING_NOTIFICATION',
    triggerDescription: 'Notification by a public health department or other medical health care provider, or successful verification of a family’s report (verification counts as notification).',
    triggerVerified: true,
    deadlineKind: 'calendar_days',
    deadlineDays: 15,
    completion: ['INVESTIGATION_COMPLETED'],
    plainLanguage:
      'An environmental investigation of the unit (and common areas serving it) is due within 15 calendar days after notification. The investigation report then goes to the owner.',
    documentationAfter: true,
  },
  {
    ruleId: 'HAZARD_REDUCTION',
    title: 'Reduce identified lead hazards (through clearance)',
    paragraph: '(c)',
    partyKey: 'hazardReductionParty',
    trigger: 'INVESTIGATION_REPORT_RECEIVED_BY_OWNER',
    triggerDescription: 'The owner (or agency) receives the environmental investigation report or the health department’s evaluation.',
    triggerVerified: true,
    deadlineKind: 'calendar_days',
    deadlineDays: 30,
    completion: ['HAZARD_REDUCTION_COMPLETED'],
    plainLanguage:
      'Identified lead-based paint hazards must be reduced within 30 calendar days after the report is received. Hazard reduction is complete when clearance is achieved and documented.',
    appliesWhen: 'hazards_not_ruled_out',
    documentationAfter: true,
  },
  {
    ruleId: 'REPORT_TO_HEALTH_DEPT',
    title: 'Report the case to the public health department',
    paragraph: '(e)(1)',
    partyKey: 'reportingParty',
    trigger: 'OWNER_NOTIFIED_BY_MEDICAL_PROFESSIONAL',
    triggerDescription: 'The owner (or agency) is notified of the case by a medical professional.',
    triggerVerified: true,
    deadlineKind: 'business_days',
    deadlineDays: 5,
    completion: ['REPORTED_TO_HEALTH_DEPT'],
    plainLanguage:
      'The child’s name and address are reported to the public health department within 5 business days of the owner being notified by a medical professional. Check the rule text for exactly which notifications this covers.',
  },
  {
    ruleId: 'REPORT_TO_HUD',
    title: 'Report the confirmed case to HUD',
    paragraph: '(e)(2)',
    partyKey: 'reportingParty',
    trigger: 'QUALIFYING_NOTIFICATION',
    triggerDescription: 'A confirmed case. The exact event that starts this 5-business-day period was not confirmed in our review, so Lead Duty does not calculate a date for it.',
    triggerVerified: false,
    deadlineKind: 'business_days',
    deadlineDays: 5,
    completion: ['REPORTED_TO_HUD'],
    plainLanguage:
      'Each confirmed case is reported to the HUD field office and HUD’s Office of Lead Hazard Control and Healthy Homes within 5 business days. You can ask for written confirmation that this happened.',
  },
  {
    ruleId: 'RESIDENT_NOTICE',
    title: 'Notify residents of the evaluation results',
    paragraph: '(d)',
    partyKey: 'hazardReductionParty',
    trigger: 'INVESTIGATION_REPORT_RECEIVED_BY_OWNER',
    triggerDescription:
      'The date the designated party received the evaluation (investigation) report. 24 CFR 35.125(a) requires notice to occupants within 15 calendar days of that date. Lead Duty uses the recorded date the owner or agency received the report.',
    triggerVerified: true,
    deadlineKind: 'calendar_days',
    deadlineDays: 15,
    completion: ['RESULTS_PROVIDED_TO_FAMILY'],
    plainLanguage:
      'Residents are to receive a notice of the evaluation results within 15 calendar days after the designated party receives the report (24 CFR 35.125(a)). A separate notice is due within 15 calendar days after hazard reduction is completed (24 CFR 35.125(b)); Lead Duty does not calculate that second notice. Who the "designated party" is for a voucher unit is not defined in 35.1225, so check with the housing agency.',
    documentationAfter: true,
    timingSource: { citation: '24 CFR 35.125(a)', url: 'https://www.ecfr.gov/current/title-24/subtitle-A/part-35/subpart-A/section-35.125' },
  },
];

/** Other assisted units (paragraph f): shown as information only in this version. */
export const OTHER_UNITS_NOTE =
  'If hazards are found, the rule also requires risk assessments and hazard control in other assisted units where a child under 6 lives or is expected to live (30 or 60 days for assessment, 30 or 90 days for control, depending on the number of units). Lead Duty does not calculate these because families rarely know the unit counts.';

export const DOCUMENTATION_DAYS = 10;
