/** Deletion that also reaches uploaded files in IndexedDB (localStorage alone is not enough). */
import { deleteAllData, deleteCase, getCase, listCases, putCase } from './caseStore';
import { buildDemoCase, type DemoStage } from './demo';
import { clearAllFiles, deleteFile } from './fileStore';

export async function deleteCaseEverywhere(caseId: string): Promise<void> {
  const docs = getCase(caseId)?.documents ?? [];
  for (const d of docs) await deleteFile(d.id).catch(() => undefined);
  deleteCase(caseId);
}

export async function deleteEverything(): Promise<void> {
  deleteAllData();
  await clearAllFiles();
}

/** Loads a fresh copy of the fictional demo, removing earlier demo cases so it always starts clean. */
export async function loadDemo(stage: DemoStage): Promise<void> {
  for (const c of listCases().filter((x) => x.isDemo)) await deleteCaseEverywhere(c.caseId);
  putCase(buildDemoCase(stage));
}
