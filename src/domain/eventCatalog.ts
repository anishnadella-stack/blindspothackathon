import type { CaseEventType } from './types';

export interface EventTypeInfo {
  type: CaseEventType;
  label: string;
  help: string;
  /** How a family could find out the date of this event. */
  howToFind: string;
  group: 'blood_test' | 'report' | 'verification' | 'investigation' | 'repair' | 'reporting' | 'communication';
}

export const EVENT_CATALOG: Record<CaseEventType, EventTypeInfo> = {
  BLOOD_SAMPLE_TAKEN: {
    type: 'BLOOD_SAMPLE_TAKEN',
    label: 'Blood sample taken',
    help: 'The date the child’s blood was drawn. This date alone never starts a housing-rule deadline.',
    howToFind: 'Printed on the lab report as the collection date.',
    group: 'blood_test',
  },
  RESULT_RECEIVED_BY_FAMILY: {
    type: 'RESULT_RECEIVED_BY_FAMILY',
    label: 'Family received the result',
    help: 'When you learned the result. Useful for your timeline; not a regulatory trigger.',
    howToFind: 'Your own records (portal message, call, letter).',
    group: 'blood_test',
  },
  RESULT_CONFIRMED: {
    type: 'RESULT_CONFIRMED',
    label: 'Result confirmed by doctor or health department',
    help: 'A confirmatory test or a statement from the child’s doctor or health department that the level is confirmed.',
    howToFind: 'Ask the child’s doctor whether the result is a confirmed (often venous) result.',
    group: 'blood_test',
  },
  REPORT_SENT_TO_DESIGNATED_PARTY: {
    type: 'REPORT_SENT_TO_DESIGNATED_PARTY',
    label: 'Family reported the result to the housing agency/owner',
    help: 'Reporting a possible elevated level creates a duty for the responsible party to verify it. Sending a report does not by itself start the 15-day investigation clock.',
    howToFind: 'The date on your letter, email or certified-mail receipt.',
    group: 'report',
  },
  REPORT_RECEIVED_BY_DESIGNATED_PARTY: {
    type: 'REPORT_RECEIVED_BY_DESIGNATED_PARTY',
    label: 'Housing agency/owner received the family’s report',
    help: 'Proof of delivery, such as a certified-mail return receipt or a written acknowledgment.',
    howToFind: 'Certified-mail tracking, return receipt, or a reply acknowledging your report.',
    group: 'report',
  },
  VERIFICATION_REQUESTED: {
    type: 'VERIFICATION_REQUESTED',
    label: 'Responsible party asked doctor/health department to verify',
    help: 'Only record this if the responsible party told you it asked.',
    howToFind: 'Ask the housing agency or owner in writing.',
    group: 'verification',
  },
  VERIFICATION_OCCURRED: {
    type: 'VERIFICATION_OCCURRED',
    label: 'Doctor or health department verified the level',
    help: 'Under the rule, successful verification counts as notification, which starts the 15-day environmental investigation period.',
    howToFind: 'Ask the housing agency or owner for the date verification occurred, in writing.',
    group: 'verification',
  },
  VERIFICATION_DENIED: {
    type: 'VERIFICATION_DENIED',
    label: 'Doctor or health department declined to verify',
    help: 'If verification is refused, the rule sends the matter to a HUD office to try to verify.',
    howToFind: 'Ask the housing agency or owner whether verification was refused.',
    group: 'verification',
  },
  NOTIFICATION_BY_PROVIDER_OR_HEALTH_DEPT: {
    type: 'NOTIFICATION_BY_PROVIDER_OR_HEALTH_DEPT',
    label: 'Doctor or health department notified the housing agency/owner directly',
    help: 'Direct notification from a health department or medical provider starts the 15-day investigation period.',
    howToFind: 'Ask the health department or the housing agency for the notification date.',
    group: 'verification',
  },
  OWNER_NOTIFIED_BY_MEDICAL_PROFESSIONAL: {
    type: 'OWNER_NOTIFIED_BY_MEDICAL_PROFESSIONAL',
    label: 'Owner notified by a medical professional',
    help: 'Starts the owner’s 5-business-day period to report the case to the public health department.',
    howToFind: 'Ask the owner or housing agency.',
    group: 'verification',
  },
  INVESTIGATION_COMPLETED: {
    type: 'INVESTIGATION_COMPLETED',
    label: 'Environmental investigation completed',
    help: 'An environmental investigation looks for the source of lead exposure. It is more than a visual walk-through.',
    howToFind: 'The investigation report, or a written statement from the housing agency/owner.',
    group: 'investigation',
  },
  INVESTIGATION_REPORT_RECEIVED_BY_OWNER: {
    type: 'INVESTIGATION_REPORT_RECEIVED_BY_OWNER',
    label: 'Owner received the investigation report',
    help: 'Starts the 30-day period to reduce identified lead hazards.',
    howToFind: 'Ask the owner or housing agency for the date the report was received.',
    group: 'investigation',
  },
  RESULTS_PROVIDED_TO_FAMILY: {
    type: 'RESULTS_PROVIDED_TO_FAMILY',
    label: 'Family received the investigation results',
    help: 'When you received the results or the report.',
    howToFind: 'Your own records.',
    group: 'investigation',
  },
  HAZARD_REDUCTION_COMPLETED: {
    type: 'HAZARD_REDUCTION_COMPLETED',
    label: 'Hazard reduction completed (clearance achieved)',
    help: 'Under the rule, hazard reduction is complete when clearance is achieved and documented.',
    howToFind: 'Ask for the clearance report.',
    group: 'repair',
  },
  REPORTED_TO_HEALTH_DEPT: {
    type: 'REPORTED_TO_HEALTH_DEPT',
    label: 'Owner reported the case to the health department',
    help: 'One of the owner’s reporting duties.',
    howToFind: 'Ask the owner for confirmation.',
    group: 'reporting',
  },
  REPORTED_TO_HUD: {
    type: 'REPORTED_TO_HUD',
    label: 'Case reported to HUD',
    help: 'Confirmed cases are reported to the HUD field office and HUD’s Office of Lead Hazard Control and Healthy Homes.',
    howToFind: 'Ask the owner or housing agency for confirmation.',
    group: 'reporting',
  },
  DOCUMENTATION_SENT_TO_HUD: {
    type: 'DOCUMENTATION_SENT_TO_HUD',
    label: 'Documentation of completed work sent to HUD',
    help: 'Proof that investigation and hazard reduction steps were completed.',
    howToFind: 'Ask the owner or housing agency for confirmation.',
    group: 'reporting',
  },
  COMMUNICATION_SENT: {
    type: 'COMMUNICATION_SENT',
    label: 'Family sent a letter or request',
    help: 'Any letter, email or request you sent.',
    howToFind: 'Your copy of the message.',
    group: 'communication',
  },
  COMMUNICATION_RECEIVED: {
    type: 'COMMUNICATION_RECEIVED',
    label: 'Family received a reply',
    help: 'Any reply from the housing agency, owner, health department or HUD.',
    howToFind: 'The reply itself.',
    group: 'communication',
  },
  OTHER: {
    type: 'OTHER',
    label: 'Other event',
    help: 'Anything else worth keeping on the timeline.',
    howToFind: '',
    group: 'communication',
  },
};

export const EVENT_TYPES_IN_ORDER: CaseEventType[] = Object.keys(EVENT_CATALOG) as CaseEventType[];
