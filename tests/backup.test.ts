import { describe, expect, it } from 'vitest';
import { BACKUP_FORMAT, createBackup, hasConflict, parseBackup, restoreBackup } from '../src/domain/backup';
import { addDocument, addEvent, createCase, getCase, linkDocumentToEvent, listCases } from '../src/domain/caseStore';
import { deleteCaseEverywhere, deleteEverything } from '../src/domain/deletion';
import { getFile, listFileIds, saveFile } from '../src/domain/fileStore';
import { addReminder, FAMILY_PREFIX, getFamilyData } from '../src/family/familyStore';

async function makeCase() {
  const c = createCase('Backup test');
  const ev = addEvent(c.caseId, 'VERIFICATION_OCCURRED', { date: '2026-11-02', status: 'confirmed' });
  const doc = addDocument(c.caseId, { kind: 'lab_report', label: 'Lab', origin: 'uploaded', fileName: 'lab.pdf', mimeType: 'application/pdf', sizeBytes: 5 });
  linkDocumentToEvent(c.caseId, doc.id, ev.id);
  await saveFile(doc.id, new Blob(['%PDF-'], { type: 'application/pdf' }));
  addReminder(c.caseId, { id: 'r1', label: 'Call', targetDate: '2026-12-20', done: false, relatedQuestionIds: [], createdAt: '' });
  return { caseId: c.caseId, docId: doc.id, evId: ev.id };
}

describe('complete case backup', () => {
  it('exports case, family data and files, and restores them on a clean device', async () => {
    const { caseId, docId } = await makeCase();
    const b = await createBackup(caseId, true);
    expect(b.format).toBe(BACKUP_FORMAT);
    expect(b.files).toHaveLength(1);
    expect(b.moduleData['family.v1']).toBeTruthy();
    const json = JSON.stringify(b);
    await deleteEverything();
    expect(listCases()).toHaveLength(0);
    expect(await listFileIds()).toHaveLength(0);

    const parsed = parseBackup(json);
    expect(parsed.kind).toBe('backup');
    const r = await restoreBackup(parsed.backup);
    expect(r.filesRestored).toBe(1);
    expect(getCase(caseId)!.events).toHaveLength(1);
    expect(getFamilyData(caseId).reminders[0].label).toBe('Call');
    const blob = await getFile(docId);
    expect(await blob!.text()).toBe('%PDF-');
  });

  it('without files: uploaded documents are marked as not included', async () => {
    const { caseId } = await makeCase();
    const b = await createBackup(caseId, false);
    await deleteEverything();
    await restoreBackup(parseBackup(JSON.stringify(b)).backup);
    expect(getCase(caseId)!.documents[0].origin).toBe('reported');
    expect(getCase(caseId)!.documents[0].note).toMatch(/not included/);
  });

  it('rejects corrupted or incomplete backups with a plain reason', () => {
    expect(() => parseBackup('{"format":"lead-duty-complete-backup",')).toThrow(/not valid JSON/);
    expect(() => parseBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 99 }))).toThrow(/different version/);
    expect(() => parseBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 1, case: { hello: 1 } }))).toThrow(/complete case/);
    expect(() => parseBackup('{"x":1}')).toThrow(/not a Lead Duty/);
  });

  it('rejects a damaged file inside an otherwise valid backup', async () => {
    const { caseId } = await makeCase();
    const b = await createBackup(caseId, true);
    b.files[0].base64 = '***not base64***';
    expect(() => parseBackup(JSON.stringify(b))).toThrow(/damaged/);
  });

  it('never overwrites silently: duplicate ids need "copy" or "replace"', async () => {
    const { caseId, docId } = await makeCase();
    const b = await createBackup(caseId, true);
    expect(hasConflict(b)).toBe(true);
    await expect(restoreBackup(b, 'new')).rejects.toThrow(/same id/);

    const r = await restoreBackup(b, 'copy');
    expect(r.caseId).not.toBe(caseId);
    const copy = getCase(r.caseId)!;
    expect(copy.title).toMatch(/restored copy/);
    expect(copy.documents[0].id).not.toBe(docId);
    expect(copy.events[0].documentIds[0]).toBe(copy.documents[0].id);
    expect(await getFile(copy.documents[0].id)).toBeTruthy();
    expect(getFamilyData(r.caseId).caseId).toBe(r.caseId);
    // the original is untouched
    expect(getCase(caseId)!.documents[0].id).toBe(docId);
    expect(listCases()).toHaveLength(2);
  });

  it('replace swaps the existing case for the backup', async () => {
    const { caseId } = await makeCase();
    const b = await createBackup(caseId, true);
    addEvent(caseId, 'INVESTIGATION_COMPLETED', { date: '2026-11-20', status: 'claimed' });
    await restoreBackup(b, 'replace');
    expect(getCase(caseId)!.events).toHaveLength(1);
    expect(listCases()).toHaveLength(1);
  });

  it('accepts an old basic case export too', () => {
    const c = createCase('Old');
    const parsed = parseBackup(JSON.stringify(getCase(c.caseId)));
    expect(parsed.kind).toBe('case');
  });
});

describe('deletion leaves nothing behind', () => {
  it('deleting one case removes its files and family data but not other cases', async () => {
    const a = await makeCase();
    const b = await makeCase();
    await deleteCaseEverywhere(a.caseId);
    expect(getCase(a.caseId)).toBeNull();
    expect(window.localStorage.getItem(FAMILY_PREFIX + a.caseId)).toBeNull();
    expect(await getFile(a.docId)).toBeUndefined();
    expect(await getFile(b.docId)).toBeTruthy();
    await deleteEverything();
    const left = Object.keys(window.localStorage).filter((k) => k.startsWith('leadduty.'));
    expect(left).toEqual([]);
    expect(await listFileIds()).toEqual([]);
  });
});
