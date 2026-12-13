import type { SuggestedRequestType, DocumentKind, FactSource, FactStatus, HousingPathway, ObligationState } from '../domain/types';

export const SOURCE_LABELS: Record<FactSource, string> = {
  user_reported: 'Reported by family',
  document: 'From a document',
  written_confirmation: 'Confirmed in writing',
  system_derived: 'Calculated by Lead Duty',
};

export const STATUS_LABELS: Record<FactStatus, string> = {
  confirmed: 'Confirmed',
  claimed: 'Not yet confirmed',
  unknown: 'Date unknown',
};

export const PATHWAY_LABELS: Record<HousingPathway, string> = {
  voucher: 'Housing Choice Voucher',
  public_housing: 'Public housing',
  multifamily: 'HUD-assisted building (project-based)',
  unknown: 'Not sure',
};

export const DOC_KIND_LABELS: Record<DocumentKind, string> = {
  lab_report: 'Lab report',
  housing_document: 'Housing document (lease, voucher contract, agency letter)',
  letter_sent: 'Letter you sent',
  response_received: 'Reply you received',
  investigation_report: 'Environmental investigation report',
  clearance_report: 'Clearance report',
  photo: 'Photo',
  other: 'Other',
};

export const OBLIGATION_STATE_LABELS: Record<ObligationState, { label: string; tone: 'neutral' | 'info' | 'ok' | 'warn' | 'muted' }> = {
  NOT_ESTABLISHED: { label: 'Not established', tone: 'muted' },
  NOT_APPLICABLE_LIKELY: { label: 'Likely not applicable', tone: 'muted' },
  AWAITING_TRIGGER: { label: 'Waiting for starting event', tone: 'neutral' },
  TRIGGER_CLAIMED: { label: 'Estimated date (not confirmed)', tone: 'info' },
  DEADLINE_CALCULATED: { label: 'Date calculated', tone: 'info' },
  CANNOT_CALCULATE: { label: 'Cannot be calculated', tone: 'neutral' },
  COMPLETION_REPORTED: { label: 'Completion recorded', tone: 'ok' },
  DEADLINE_PASSED_NO_RECORD: { label: 'Date passed, no record of completion', tone: 'warn' },
};

export const REQUEST_LABELS: Record<SuggestedRequestType, string> = {
  REQUEST_VERIFICATION: 'Report the result and ask for verification',
  REQUEST_VERIFICATION_DATE: 'Ask for the date verification occurred',
  REQUEST_INVESTIGATION_STATUS: 'Ask whether the environmental investigation happened',
  REQUEST_INVESTIGATION_RESULTS: 'Ask for the investigation results and report',
  REQUEST_HAZARD_REDUCTION_RECORDS: 'Ask for proof of repairs and the clearance report',
  REQUEST_REPORTING_CONFIRMATION: 'Ask for confirmation of reports to the health department and HUD',
  REQUEST_ASSISTANCE_HUD: 'Ask the HUD field office for help getting information',
};
