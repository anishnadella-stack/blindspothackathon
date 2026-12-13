import type { CaseDocument, CaseEvent, CaseEventType, LeadCase } from './types';

export function newId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rand}`;
}

export function createEmptyCase(title = 'My case'): LeadCase {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    caseId: newId('case'),
    title,
    isDemo: false,
    createdAt: now,
    updatedAt: now,
    childUnder6: 'unknown',
    housing: { pathway: 'unknown', pathwaySource: 'user_reported', formNumbersSeen: [] },
    property: { builtBefore1978: 'unknown', possibleExemption: 'unknown', source: 'user_reported' },
    bloodLead: {
      value: null,
      unit: 'ug/dL',
      sampleType: 'unknown',
      confirmation: 'unknown',
      testDate: null,
      source: 'user_reported',
      documentIds: [],
    },
    investigationFindings: 'unknown',
    parties: [],
    events: [],
    documents: [],
    disclaimersAcknowledged: false,
  };
}

export function makeEvent(type: CaseEventType, partial: Partial<CaseEvent> = {}): CaseEvent {
  return {
    id: newId('evt'),
    type,
    date: null,
    datePrecision: partial.date ? 'exact' : 'unknown',
    source: 'user_reported',
    status: partial.date ? 'claimed' : 'unknown',
    documentIds: [],
    note: '',
    createdAt: new Date().toISOString(),
    ...partial,
  };
}

export function makeDocument(partial: Partial<CaseDocument> & Pick<CaseDocument, 'kind' | 'label'>): CaseDocument {
  return {
    id: newId('doc'),
    addedAt: new Date().toISOString(),
    origin: 'reported',
    fileName: null,
    mimeType: null,
    sizeBytes: null,
    linkedEventIds: [],
    extracted: {},
    note: '',
    ...partial,
  };
}
