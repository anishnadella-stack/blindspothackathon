/**
 * Case store: the ONLY way UI and family tools should read or change a case.
 *
 * Storage: browser localStorage (case JSON) + IndexedDB (uploaded file contents, see fileStore.ts).
 * Nothing is sent to a server.
 */
import { createEmptyCase, makeDocument, makeEvent } from './caseFactory';
import type { CaseDocument, CaseEvent, CaseEventType, LeadCase } from './types';
import { parseImportedCase } from './validation';

const INDEX_KEY = 'leadduty.cases.v1';
const CASE_PREFIX = 'leadduty.case.v1.';
const ACTIVE_KEY = 'leadduty.activeCase.v1';

type Listener = (c: LeadCase | null) => void;
const listeners = new Set<Listener>();

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function readIndex(): string[] {
  const raw = storage()?.getItem(INDEX_KEY);
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeIndex(ids: string[]) {
  storage()?.setItem(INDEX_KEY, JSON.stringify([...new Set(ids)]));
}

export class StorageError extends Error {}

function persist(c: LeadCase) {
  const s = storage();
  if (!s) throw new StorageError('This browser is not allowing Lead Duty to save data.');
  try {
    s.setItem(CASE_PREFIX + c.caseId, JSON.stringify(c));
    writeIndex([...readIndex(), c.caseId]);
  } catch (err) {
    throw new StorageError(`Could not save the case: ${(err as Error).message}`);
  }
}

export function listCases(): LeadCase[] {
  return readIndex()
    .map((id) => getCase(id))
    .filter((c): c is LeadCase => c !== null)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export function getCase(caseId: string): LeadCase | null {
  const raw = storage()?.getItem(CASE_PREFIX + caseId);
  if (!raw) return null;
  try {
    return parseImportedCase(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function getActiveCaseId(): string | null {
  return storage()?.getItem(ACTIVE_KEY) ?? null;
}

export function getActiveCase(): LeadCase | null {
  const id = getActiveCaseId();
  return id ? getCase(id) : null;
}

export function setActiveCase(caseId: string | null) {
  const s = storage();
  if (!s) return;
  if (caseId) s.setItem(ACTIVE_KEY, caseId);
  else s.removeItem(ACTIVE_KEY);
  notify();
}

export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  const active = getActiveCase();
  listeners.forEach((fn) => fn(active));
}

export function saveCase(c: LeadCase): LeadCase {
  const updated = { ...c, updatedAt: new Date().toISOString() };
  persist(updated);
  notify();
  return updated;
}

export function createCase(title?: string): LeadCase {
  const c = createEmptyCase(title);
  persist(c);
  setActiveCase(c.caseId);
  return c;
}

/** Applies a pure update function to a stored case and saves it. */
export function updateCase(caseId: string, fn: (c: LeadCase) => LeadCase): LeadCase {
  const current = getCase(caseId);
  if (!current) throw new StorageError('Case not found on this device.');
  return saveCase(fn(structuredClone(current)));
}

export function addEvent(caseId: string, type: CaseEventType, fields: Partial<CaseEvent> = {}): CaseEvent {
  const ev = makeEvent(type, fields);
  updateCase(caseId, (c) => ({ ...c, events: [...c.events, ev] }));
  return ev;
}

export function updateEvent(caseId: string, eventId: string, fields: Partial<CaseEvent>): void {
  updateCase(caseId, (c) => ({ ...c, events: c.events.map((e) => (e.id === eventId ? { ...e, ...fields, id: e.id } : e)) }));
}

export function removeEvent(caseId: string, eventId: string): void {
  updateCase(caseId, (c) => ({
    ...c,
    events: c.events.filter((e) => e.id !== eventId),
    documents: c.documents.map((d) => ({ ...d, linkedEventIds: d.linkedEventIds.filter((id) => id !== eventId) })),
  }));
}

export function addDocument(caseId: string, doc: Partial<CaseDocument> & Pick<CaseDocument, 'kind' | 'label'>): CaseDocument {
  const d = makeDocument(doc);
  updateCase(caseId, (c) => ({ ...c, documents: [...c.documents, d] }));
  return d;
}

export function updateDocument(caseId: string, docId: string, fields: Partial<CaseDocument>): void {
  updateCase(caseId, (c) => ({ ...c, documents: c.documents.map((d) => (d.id === docId ? { ...d, ...fields, id: d.id } : d)) }));
}

export function removeDocument(caseId: string, docId: string): void {
  updateCase(caseId, (c) => ({
    ...c,
    documents: c.documents.filter((d) => d.id !== docId),
    events: c.events.map((e) => ({ ...e, documentIds: e.documentIds.filter((id) => id !== docId) })),
    bloodLead: { ...c.bloodLead, documentIds: c.bloodLead.documentIds.filter((id) => id !== docId) },
  }));
}

/** Link a document to an event (both directions). */
export function linkDocumentToEvent(caseId: string, docId: string, eventId: string): void {
  updateCase(caseId, (c) => ({
    ...c,
    documents: c.documents.map((d) => (d.id === docId ? { ...d, linkedEventIds: [...new Set([...d.linkedEventIds, eventId])] } : d)),
    events: c.events.map((e) => (e.id === eventId ? { ...e, documentIds: [...new Set([...e.documentIds, docId])] } : e)),
  }));
}

export function unlinkDocumentFromEvent(caseId: string, docId: string, eventId: string): void {
  updateCase(caseId, (c) => ({
    ...c,
    documents: c.documents.map((d) => (d.id === docId ? { ...d, linkedEventIds: d.linkedEventIds.filter((x) => x !== eventId) } : d)),
    events: c.events.map((e) => (e.id === eventId ? { ...e, documentIds: e.documentIds.filter((x) => x !== docId) } : e)),
  }));
}

function leadDutyKeys(s: Storage): string[] {
  const keys: string[] = [];
  for (let i = 0; i < s.length; i += 1) {
    const k = s.key(i);
    if (k && k.startsWith('leadduty.')) keys.push(k);
  }
  return keys;
}

export function deleteCase(caseId: string): void {
  const s = storage();
  if (!s) return;
  s.removeItem(CASE_PREFIX + caseId);
  // Module data stored beside the case (e.g. family tools: leadduty.family.v1.<caseId>).
  for (const k of leadDutyKeys(s)) if (k.endsWith('.' + caseId)) s.removeItem(k);
  writeIndex(readIndex().filter((id) => id !== caseId));
  if (getActiveCaseId() === caseId) s.removeItem(ACTIVE_KEY);
  notify();
}

export function deleteAllData(): void {
  const s = storage();
  if (!s) return;
  for (const id of readIndex()) s.removeItem(CASE_PREFIX + id);
  for (const k of leadDutyKeys(s)) s.removeItem(k);
  s.removeItem(INDEX_KEY);
  s.removeItem(ACTIVE_KEY);
  notify();
}

export function exportCaseJSON(caseId: string): string {
  const c = getCase(caseId);
  if (!c) throw new StorageError('Case not found on this device.');
  return JSON.stringify(c, null, 2);
}

export function importCaseJSON(json: string): LeadCase {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new StorageError('That file is not valid JSON.');
  }
  const c = parseImportedCase(parsed);
  if (!c) throw new StorageError('That file is not a Lead Duty case export.');
  persist(c);
  setActiveCase(c.caseId);
  return c;
}

/** Store an arbitrary prebuilt case (used by the demo loader). */
export function putCase(c: LeadCase): LeadCase {
  persist(c);
  setActiveCase(c.caseId);
  return c;
}
