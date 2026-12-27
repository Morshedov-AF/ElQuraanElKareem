/**
 * Saves recitation files in a folder that the user picks on the device
 * (File System Access API). The folder handle stays in IndexedDB so the app
 * can read the files again for offline playback.
 */

export type FolderPermissionMode = 'read' | 'readwrite';

export type AudioFolderHandle = FileSystemDirectoryHandle & {
  queryPermission?: (descriptor: { mode: FolderPermissionMode }) => Promise<PermissionState>;
  requestPermission?: (descriptor: { mode: FolderPermissionMode }) => Promise<PermissionState>;
};

interface WritableFileHandle extends FileSystemFileHandle {
  createWritable(): Promise<FileSystemWritableFileStream>;
}

/** Every recitation file is stored under this folder inside the chosen folder. */
export const AUDIO_FOLDER_NAME = 'Quraan-Kareem';

const DB_NAME = 'elquraanelkareem-files';
const DB_STORE = 'handles';
const HANDLE_KEY = 'audio-folder';

type PickerWindow = Window & {
  showDirectoryPicker?: (options?: { id?: string; mode?: FolderPermissionMode }) => Promise<AudioFolderHandle>;
};

export function folderSupported(): boolean {
  return typeof (window as PickerWindow).showDirectoryPicker === 'function';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(DB_STORE)) request.result.createObjectStore(DB_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB unavailable'));
  });
}

async function handleKey(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest): Promise<unknown> {
  try {
    const db = await openDb();
    return await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(DB_STORE, mode);
      const request = action(tx.objectStore(DB_STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => db.close();
      tx.onabort = () => db.close();
    });
  } catch (err) {
    console.warn(err);
    return undefined;
  }
}

export async function loadAudioFolder(): Promise<AudioFolderHandle | null> {
  const value = await handleKey('readonly', (store) => store.get(HANDLE_KEY));
  return (value as AudioFolderHandle | undefined) ?? null;
}

async function saveAudioFolder(handle: AudioFolderHandle | null): Promise<void> {
  await handleKey('readwrite', (store) => (handle ? store.put(handle, HANDLE_KEY) : store.delete(HANDLE_KEY)));
}

/** Opens the browser folder picker. Returns null when the user closes it without a choice. */
export async function chooseAudioFolder(): Promise<AudioFolderHandle | null> {
  const picker = (window as PickerWindow).showDirectoryPicker;
  if (!picker) throw new Error('اختيار مجلد غير متاح في هذا المتصفح.');
  try {
    const handle = await picker({ id: 'elquraanelkareem-audio', mode: 'readwrite' });
    await saveAudioFolder(handle);
    return handle;
  } catch (error) {
    if ((error as { name?: string } | null)?.name === 'AbortError') return null;
    throw error;
  }
}

/** Returns the saved folder after checking (and maybe asking for) permission. */
export async function ensureFolderPermission(
  mode: FolderPermissionMode,
  request = true,
): Promise<AudioFolderHandle> {
  const handle = await loadAudioFolder();
  if (!handle) throw new Error('لم يُحدَّد مجلد لحفظ الملفات. اختر المجلد من الإعدادات.');
  if (typeof handle.queryPermission !== 'function') return handle;
  if (mode === 'read' && (await handle.queryPermission({ mode: 'readwrite' })) === 'granted') return handle;
  const current = await handle.queryPermission({ mode });
  if (current !== 'granted') {
    if (!request) throw new Error('تعذّر الوصول إلى مجلد التنزيل.');
    const asked = await handle.requestPermission?.({ mode });
    if (asked !== 'granted') {
      throw new Error('تعذّر الوصول إلى مجلد التنزيل. اختر المجلد مرة أخرى من الإعدادات.');
    }
  }
  return handle;
}

function pad3(value: number): string {
  return String(value).padStart(3, '0');
}

function audioFileName(surah: number, ayah: number): string {
  return `${pad3(surah)}${pad3(ayah)}.mp3`;
}

async function reciterDirectory(
  handle: AudioFolderHandle,
  reciterId: string,
  create: boolean,
): Promise<FileSystemDirectoryHandle> {
  const root = await handle.getDirectoryHandle(AUDIO_FOLDER_NAME, { create });
  return root.getDirectoryHandle(reciterId, { create });
}

export async function audioFileExists(
  handle: AudioFolderHandle,
  reciterId: string,
  surah: number,
  ayah: number,
): Promise<boolean> {
  try {
    const dir = await reciterDirectory(handle, reciterId, false);
    const file = await dir.getFileHandle(audioFileName(surah, ayah));
    const data = await file.getFile();
    return data.size > 0;
  } catch (err) {
    console.warn(err);
    return false;
  }
}

export async function writeAudioFile(
  handle: AudioFolderHandle,
  reciterId: string,
  surah: number,
  ayah: number,
  blob: Blob,
): Promise<void> {
  const dir = await reciterDirectory(handle, reciterId, true);
  const file = (await dir.getFileHandle(audioFileName(surah, ayah), { create: true })) as WritableFileHandle;
  const writable = await file.createWritable();
  try {
    await writable.write(blob);
  } finally {
    await writable.close();
  }
}

export async function readAudioFile(
  handle: AudioFolderHandle,
  reciterId: string,
  surah: number,
  ayah: number,
): Promise<Blob | null> {
  try {
    const dir = await reciterDirectory(handle, reciterId, false);
    const file = await dir.getFileHandle(audioFileName(surah, ayah));
    const data = await file.getFile();
    return data.size > 0 ? data : null;
  } catch (err) {
    console.warn(err);
    return null;
  }
}

export async function removeAudioFile(
  handle: AudioFolderHandle,
  reciterId: string,
  surah: number,
  ayah: number,
): Promise<void> {
  try {
    const dir = await reciterDirectory(handle, reciterId, false);
    await dir.removeEntry(audioFileName(surah, ayah));
  } catch (err) {
    console.warn(err);
    // The file is already gone.
  }
}
