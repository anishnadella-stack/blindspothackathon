/**
 * Minimal IndexedDB wrapper for uploaded file contents (kept separate from the case JSON
 * so large files do not hit localStorage limits). Files never leave the device.
 */
const DB_NAME = 'leadduty-files';
const STORE = 'files';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('This browser does not support local file storage.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open local file storage.'));
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Local file storage error.'));
  });
}

export const MAX_FILE_BYTES = 15 * 1024 * 1024;

export async function saveFile(docId: string, file: Blob): Promise<void> {
  if (file.size > MAX_FILE_BYTES) throw new Error('That file is larger than 15 MB. Try a smaller photo or PDF.');
  await run('readwrite', (s) => s.put(file, docId));
}

export async function getFile(docId: string): Promise<Blob | undefined> {
  return run<Blob | undefined>('readonly', (s) => s.get(docId) as IDBRequest<Blob | undefined>);
}

export async function deleteFile(docId: string): Promise<void> {
  await run('readwrite', (s) => s.delete(docId));
}

export async function clearAllFiles(): Promise<void> {
  try {
    await run('readwrite', (s) => s.clear());
  } catch {
    /* nothing stored */
  }
}

export async function listFileIds(): Promise<string[]> {
  try {
    return (await run<IDBValidKey[]>('readonly', (s) => s.getAllKeys())).map(String);
  } catch {
    return [];
  }
}

/** Removes stored files whose document no longer exists in any case (e.g. after a crash mid-delete). */
export async function pruneOrphanFiles(validDocIds: Set<string>): Promise<number> {
  let n = 0;
  for (const id of await listFileIds()) {
    if (!validDocIds.has(id)) {
      await deleteFile(id);
      n += 1;
    }
  }
  return n;
}
