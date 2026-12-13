/**
 * PUBLIC INTERFACE FOR FAMILY TOOLS (Person 2).
 *
 * Import ONLY from this file. Do not import from src/domain/* directly and do not
 * re-implement deadline logic. Everything here is stable for the hackathon; changes
 * are documented in PERSON_2_HANDOFF.md.
 */
export type {
  CaseAnalysis,
  CaseDocument,
  CaseEvent,
  CaseEventType,
  CaseIssue,
  DocumentKind,
  EligibilityAssessment,
  FactSource,
  FactStatus,
  HousingPathway,
  ISODate,
  LeadCase,
  MissingDocument,
  Obligation,
  ObligationState,
  Party,
  PartyRole,
  SuggestedRequest,
  SuggestedRequestType,
} from '../domain/types';

export {
  addDocument,
  addEvent,
  getActiveCase,
  getCase,
  linkDocumentToEvent,
  removeEvent,
  subscribe,
  updateCase,
  updateDocument,
  updateEvent,
} from '../domain/caseStore';

export { saveFile, getFile } from '../domain/fileStore';
export { analyzeCase } from '../domain/engine';
export { EVENT_CATALOG } from '../domain/eventCatalog';
export { PATHWAYS, RULE_SET_VERSION } from '../domain/rules/lshr';
export { formatDate, todayISO } from '../domain/dates';
export { useActiveCase, useCaseAnalysis } from '../ui/hooks';
export { registerFamilyTool, openFamilyTool, takePendingPayload, type FamilyToolRegistration, type FamilyToolProps } from '../family/registry';

// Plain-language labels shared with family tools.
export { DOC_KIND_LABELS, OBLIGATION_STATE_LABELS, PATHWAY_LABELS, REQUEST_LABELS, SOURCE_LABELS, STATUS_LABELS } from '../ui/labels';
