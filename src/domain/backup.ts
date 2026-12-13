/**
 * Complete Case Backup: one versioned JSON file holding a case, every module's data stored
 * beside it (letters, replies, Response Checker results, questions, reminders) and, if the
 * family chooses, the uploaded files themselves (base64). Nothing is sent anywhere; the file
 * is created and read in the browser.
 *
 * Restoring never overwrites an existing case unless the family explicitly chooses "replace".
 * "Keep both" gives the restored case, its documents and its events new ids so nothing collides.
 */
import { getCase, listCases, putCase, StorageError } from './caseStore';
import { newId } from './caseFactory';
import { deleteFile, getFile, saveFile } from './fileStore';
import type { LeadCase } from './types';
import { parseImportedCase } from './validation';

export const BACKUP_FORMAT = 'lead-duty-complete-backup';
export const BACKUP_VERSION = 1;
const PREFIX = 'leadduty.';
const CORE_PREFIX = 'leadduty.case.v1.';

export interface BackupFile {
  documentId: string;
  name: string | null;
  type: string;
  size: number;
  base64: string;
}

export interface CaseBackup {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  createdAt: string;
  case: LeadCase;
  /** Module data keyed by the storage key with the case id removed, e.g. "family.v1". */
  moduleData: Record<string, unknown>;
  files: BackupFile[];
  /** Files that were selected but could not be read (listed so nothing disappears silently). */
  missingFiles: string[];
}

function storage(): Storage {
  if (typeof window === 'undefined' || !window.localStorage) throw new StorageError('This browser is not allowing Lead Duty to use storage.');
  return window.localStorage;
}

function moduleKeys(caseId: string): string[] {
  const s = storage();
  const out: string[] = [];
  for (let i = 0; i < s.length; i += 1) {
    const k = s.key(i);
    if (k && k.startsWith(PREFIX) && !k.startsWith(CORE_PREFIX) && k.endsWith('.' + caseId)) out.push(k);
  }
  return out;
}

async function blobToBase64(b: Blob): Promise<string> {
  if (typeof (b as Blob).arrayBuffer === 'function') {
    const bytes = new Uint8Array(await b.arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const url = String(r.result);
      resolve(url.slice(url.indexOf(',') + 1));
    };
    r.onerror = () => reject(r.error ?? new Error('Could not read a stored file.'));
    r.readAsDataURL(b);
  });
}

function base64ToBlob(b64: string, type: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

export async function createBackup(caseId: string, includeFiles: boolean): Promise<CaseBackup> {
  const c = getCase(caseId);
  if (!c) throw new StorageError('Case not found on this device.');
  const s = storage();
  const moduleData: Record<string, unknown> = {};
  for (const k of moduleKeys(caseId)) {
    const name = k.slice(PREFIX.length, k.length - caseId.length - 1);
    try {
      moduleData[name] = JSON.parse(s.getItem(k) ?? 'null');
    } catch {
      /* skip unreadable module data rather than failing the whole backup */
    }
  }
  const files: BackupFile[] = [];
  const missingFiles: string[] = [];
  if (includeFiles) {
    for (const d of c.documents.filter((x) => x.origin === 'uploaded')) {
      const blob = await getFile(d.id).catch(() => undefined);
      if (!blob) {
        missingFiles.push(d.label);
        continue;
      }
      files.push({ documentId: d.id, name: d.fileName, type: blob.type || d.mimeType || 'application/octet-stream', size: blob.size, base64: await blobToBase64(blob) });
    }
  }
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: new Date().toISOString(), case: c, moduleData, files, missingFiles };
}

export type ParsedImport = { kind: 'backup'; backup: CaseBackup } | { kind: 'case'; backup: CaseBackup };

/** Validates a backup or a plain case export. Throws a StorageError with a plain-language reason. */
export function parseBackup(json: string): ParsedImport {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new StorageError('That file is not valid JSON. It may be damaged or cut off.');
  }
  if (raw && typeof raw === 'object' && (raw as { format?: unknown }).format === BACKUP_FORMAT) {
    const b = raw as Partial<CaseBackup>;
    if (b.version !== BACKUP_VERSION) throw new StorageError(`This backup was made by a different version of Lead Duty (format version ${String(b.version)}).`);
    const c = parseImportedCase(b.case);
    if (!c) throw new StorageError('The backup does not contain a complete case.');
    if (!b.moduleData || typeof b.moduleData !== 'object' || Array.isArray(b.moduleData)) throw new StorageError('The backup is incomplete (letters and replies section is missing or damaged).');
    if (!Array.isArray(b.files)) throw new StorageError('The backup is incomplete (files section is missing or damaged).');
    for (const f of b.files) {
      if (!f || typeof f.documentId !== 'string' || typeof f.base64 !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(f.base64)) throw new StorageError('A file inside the backup is damaged.');
      if (!c.documents.some((d) => d.id === f.documentId)) throw new StorageError('A file inside the backup does not belong to any document in the case.');
    }
    return { kind: 'backup', backup: { ...(b as CaseBackup), case: c, missingFiles: Array.isArray(b.missingFiles) ? b.missingFiles : [] } };
  }
  const c = parseImportedCase(raw);
  if (!c) throw new StorageError('That file is not a Lead Duty case export or backup.');
  return { kind: 'case', backup: { format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: '', case: c, moduleData: {}, files: [], missingFiles: [] } };
}

export function hasConflict(b: CaseBackup): boolean {
  return listCases().some((x) => x.caseId === b.case.caseId);
}

/** Gives the case, its events and its documents fresh ids everywhere they appear. */
function remapIds(b: CaseBackup): CaseBackup {
  const map = new Map<string, string>();
  map.set(b.case.caseId, newId('case'));
  for (const e of b.case.events) map.set(e.id, newId('evt'));
  for (const d of b.case.documents) map.set(d.id, newId('doc'));
  let text = JSON.stringify({ case: b.case, moduleData: b.moduleData });
  for (const [from, to] of map) text = text.split(`"${from}"`).join(`"${to}"`);
  const out = JSON.parse(text) as { case: LeadCase; moduleData: Record<string, unknown> };
  out.case.title = `${out.case.title} (restored copy)`;
  return { ...b, case: out.case, moduleData: out.moduleData, files: b.files.map((f) => ({ ...f, documentId: map.get(f.documentId) ?? f.documentId })) };
}

export interface RestoreResult {
  caseId: string;
  title: string;
  filesRestored: number;
  filesFailed: number;
  modulesRestored: string[];
}

/**
 * Restores a backup. mode:
 *  - 'new'     : no case with this id exists on the device (default).
 *  - 'copy'    : keep the existing case and restore this one with new ids.
 *  - 'replace' : delete the existing case (and its files and module data) first.
 */
export async function restoreBackup(b: CaseBackup, mode: 'new' | 'copy' | 'replace' = 'new'): Promise<RestoreResult> {
  const exists = hasConflict(b);
  if (exists && mode === 'new') throw new StorageError('A case with the same id is already on this device. Choose “keep both” or “replace”.');
  let data = b;
  if (exists && mode === 'copy') data = remapIds(b);
  const s = storage();
  if (exists && mode === 'replace') {
    const old = getCase(b.case.caseId);
    for (const d of old?.documents ?? []) await deleteFile(d.id).catch(() => undefined);
    for (const k of moduleKeys(b.case.caseId)) s.removeItem(k);
  }
  const caseId = data.case.caseId;
  putCase({ ...data.case, updatedAt: new Date().toISOString() });
  const modulesRestored: string[] = [];
  for (const [name, value] of Object.entries(data.moduleData)) {
    if (!/^[a-z0-9.-]+$/i.test(name)) continue;
    const v = value && typeof value === 'object' && 'caseId' in (value as object) ? { ...(value as object), caseId } : value;
    s.setItem(`${PREFIX}${name}.${caseId}`, JSON.stringify(v));
    modulesRestored.push(name);
  }
  const restoredIds = new Set<string>();
  let filesFailed = 0;
  for (const f of data.files) {
    try {
      await saveFile(f.documentId, base64ToBlob(f.base64, f.type));
      restoredIds.add(f.documentId);
    } catch {
      filesFailed += 1;
    }
  }
  const filesRestored = restoredIds.size;
  // Documents whose file was not restored are marked so the app does not promise a file.
  const cNow = getCase(caseId)!;
  if (cNow.documents.some((d) => d.origin === 'uploaded' && !restoredIds.has(d.id))) {
    putCase({
      ...cNow,
      documents: cNow.documents.map((d) =>
        d.origin === 'uploaded' && !restoredIds.has(d.id) ? { ...d, origin: 'reported' as const, note: `${d.note} (file not included in the backup)`.trim() } : d,
      ),
    });
  }
  return { caseId, title: data.case.title, filesRestored, filesFailed, modulesRestored };
}
