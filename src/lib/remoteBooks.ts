// Downloads book files (tafsir, Mafatih, Nahj) from the public GitHub books repo.
// Read order: memory -> phone storage (Android) or Cache Storage (web) -> GitHub.
// Each downloaded file is checked before it is kept for offline use.
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';

/** Public GitHub repo that holds the books. */
export const BOOKS_REPO = 'Morshedov-AF/ElQuraanElKareem';
export const BOOKS_BRANCH = 'main';
export const BOOKS_REMOTE_BASE =
  `https://raw.githubusercontent.com/${BOOKS_REPO}/${BOOKS_BRANCH}/books`;
/** Backup host for the same repo, used when raw GitHub fails. */
const BOOKS_REMOTE_FALLBACK = `https://cdn.jsdelivr.net/gh/${BOOKS_REPO}@${BOOKS_BRANCH}/books`;
const BOOK_BASES = [BOOKS_REMOTE_BASE, BOOKS_REMOTE_FALLBACK];

const WEB_CACHE = 'elquraanelkareem-books-v1';
const NATIVE_DIR = 'books';
const VERSION_STORAGE_KEY = 'elquraanelkareem:books:version';
const REFRESHED_STORAGE_KEY = 'elquraanelkareem:books:refreshed';

type BookCacheReset = () => void;
const cacheResets = new Set<BookCacheReset>();

/** Lets a module clear its in-memory book cache when saved books are removed. */
export function registerBookCacheReset(reset: BookCacheReset): void {
  cacheResets.add(reset);
}

export type RemoteBookErrorCode = 'OFFLINE' | 'HTTP' | 'INVALID';

/** Error with a clear cause so the UI can show the right Arabic message. */
export class RemoteBookError extends Error {
  code: RemoteBookErrorCode;
  status?: number;

  constructor(code: RemoteBookErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'RemoteBookError';
    this.code = code;
    this.status = status;
  }
}

const isNative = () => Capacitor.isNativePlatform();
const memory = new Map<string, ArrayBuffer>();
const pending = new Map<string, Promise<ArrayBuffer>>();

function bookUrl(relPath: string): string {
  return `${BOOKS_REMOTE_BASE}/${relPath}`;
}

function isAbortError(error: unknown): boolean {
  return (error as { name?: string })?.name === 'AbortError';
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(bytes.length, i + chunk)));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function gunzip(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

async function parseJsonBytes(buffer: ArrayBuffer): Promise<unknown> {
  const text = new TextDecoder().decode(buffer);
  return JSON.parse(text);
}

/** Checks that a downloaded file unpacks and holds valid JSON. */
async function verifyBookFile(relPath: string, buffer: ArrayBuffer): Promise<void> {
  try {
    if (relPath.endsWith('.jsonz')) {
      const raw = await gunzip(buffer);
      const json = await parseJsonBytes(raw);
      if (json === null || typeof json !== 'object') throw new Error('BAD_JSON');
      if (relPath.includes('/tafsir/') && !relPath.endsWith('/index.jsonz')) {
        if (!Array.isArray((json as { blocks?: unknown }).blocks)) throw new Error('BAD_TAFSIR');
      }
      return;
    }
    const json = await parseJsonBytes(buffer);
    if (json === null || typeof json !== 'object') throw new Error('BAD_JSON');
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new RemoteBookError('INVALID', `Invalid book file: ${relPath}`);
  }
}

async function readNative(relPath: string): Promise<ArrayBuffer | null> {
  try {
    const result = await Filesystem.readFile({
      path: `${NATIVE_DIR}/${relPath}`,
      directory: Directory.Data,
    });
    if (typeof result.data !== 'string') return null;
    const bytes = base64ToBytes(result.data);
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  } catch (err) {
    console.warn(err);
    return null;
  }
}

async function writeNative(relPath: string, buffer: ArrayBuffer): Promise<void> {
  try {
    await Filesystem.writeFile({
      path: `${NATIVE_DIR}/${relPath}`,
      data: bytesToBase64(new Uint8Array(buffer)),
      directory: Directory.Data,
      recursive: true,
    });
  } catch (err) {
    console.warn(err);
    // Saving is best effort; the file still works for this session.
  }
}

async function readWeb(url: string): Promise<ArrayBuffer | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(WEB_CACHE);
    const response = await cache.match(url);
    if (!response) return null;
    return await response.arrayBuffer();
  } catch (err) {
    console.warn(err);
    return null;
  }
}

async function writeWeb(url: string, buffer: ArrayBuffer): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(WEB_CACHE);
    await cache.put(
      url,
      new Response(buffer, { headers: { 'Content-Type': 'application/octet-stream' } }),
    );
  } catch (err) {
    console.warn(err);
    // Saving is best effort; the file still works for this session.
  }
}

async function readSaved(relPath: string): Promise<ArrayBuffer | null> {
  let buffer: ArrayBuffer | null = null;
  if (isNative()) buffer = await readNative(relPath);
  else buffer = await readWeb(bookUrl(relPath));
  if (!buffer) return null;
  try {
    await verifyBookFile(relPath, buffer);
    return buffer;
  } catch (err) {
    console.warn(err);
    return null;
  }
}

async function saveFile(relPath: string, buffer: ArrayBuffer): Promise<void> {
  if (isNative()) await writeNative(relPath, buffer);
  else await writeWeb(bookUrl(relPath), buffer);
}

async function fetchFromNetwork(relPath: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  let lastStatus: number | undefined;
  let hadNetworkError = false;
  let lastInvalid = false;

  for (const base of BOOK_BASES) {
    if (signal?.aborted) {
      throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
    }
    try {
      const response = await fetch(`${base}/${relPath}`, {
        signal,
        cache: 'no-store',
      });
      if (!response.ok) {
        lastStatus = response.status;
        continue;
      }
      const buffer = await response.arrayBuffer();
      try {
        await verifyBookFile(relPath, buffer);
      } catch (err) {
        console.warn(err);
        lastInvalid = true;
        continue;
      }
      return buffer;
    } catch (error) {
      if (isAbortError(error)) throw error;
      hadNetworkError = true;
    }
  }

  if (lastStatus !== undefined) {
    throw new RemoteBookError('HTTP', `HTTP ${lastStatus} for ${relPath}`, lastStatus);
  }
  if (lastInvalid) {
    throw new RemoteBookError('INVALID', `Invalid book file: ${relPath}`);
  }
  if (hadNetworkError) {
    throw new RemoteBookError('OFFLINE', `Cannot download ${relPath}`);
  }
  throw new RemoteBookError('OFFLINE', `Cannot download ${relPath}`);
}

/**
 * Returns one book file. It reads the saved copy first, then downloads from
 * GitHub and saves the checked file for offline use.
 */
export async function loadBookFile(relPath: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  const cached = memory.get(relPath);
  if (cached) return cached;

  const inFlight = pending.get(relPath);
  if (inFlight) return inFlight;

  const task = (async () => {
    // Refresh a saved copy at most once per new GitHub version. Keep the old
    // copy working when the network is unavailable.
    if (fileNeedsRefresh(relPath)) {
      try {
        const downloaded = await fetchFromNetwork(relPath, signal);
        await saveFile(relPath, downloaded);
        markFileRefreshed(relPath);
        memory.set(relPath, downloaded);
        return downloaded;
      } catch (error) {
        const saved = await readSaved(relPath);
        if (saved) {
          memory.set(relPath, saved);
          return saved;
        }
        throw error;
      }
    }
    const saved = await readSaved(relPath);
    if (saved) {
      memory.set(relPath, saved);
      return saved;
    }
    const downloaded = await fetchFromNetwork(relPath, signal);
    await saveFile(relPath, downloaded);
    markFileRefreshed(relPath);
    memory.set(relPath, downloaded);
    return downloaded;
  })();

  pending.set(relPath, task);
  try {
    return await task;
  } finally {
    pending.delete(relPath);
  }
}

/** Downloads a group of book files and reports progress. */
export async function downloadBookFiles(
  relPaths: string[],
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  const total = relPaths.length;
  let done = 0;
  onProgress?.(done, total);
  if (total === 0) return;

  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });

  const queue = [...relPaths];
  let failed = false;
  const worker = async () => {
    while (!failed && queue.length > 0) {
      const relPath = queue.shift()!;
      try {
        await loadBookFile(relPath, controller.signal);
        done += 1;
        onProgress?.(done, total);
      } catch (error) {
        failed = true;
        controller.abort();
        throw error;
      }
    }
  };

  try {
    await Promise.all(Array.from({ length: Math.min(3, total) }, () => worker()));
  } finally {
    signal?.removeEventListener('abort', abort);
  }
  if (signal?.aborted) {
    throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
  }
}

/** Removes all saved book files from the phone or the browser. */
async function clearSavedBooks(): Promise<void> {
  memory.clear();
  pending.clear();
  for (const reset of cacheResets) {
    try {
      reset();
    } catch (err) {
      console.warn(err);
      // Ignore a reset failure; the storage is still cleared below.
    }
  }
  if (isNative()) {
    try {
      await Filesystem.rmdir({ path: NATIVE_DIR, directory: Directory.Data, recursive: true });
    } catch (err) {
      console.warn(err);
      // No saved books yet.
    }
    return;
  }
  if (typeof caches === 'undefined') return;
  try {
    await caches.delete(WEB_CACHE);
  } catch (err) {
    console.warn(err);
    // Ignore cache failures.
  }
}

function readSavedVersion(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(VERSION_STORAGE_KEY);
  } catch (err) {
    console.warn(err);
    return null;
  }
}

function saveVersion(version: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(VERSION_STORAGE_KEY, version);
  } catch (err) {
    console.warn(err);
    // Ignore storage failures.
  }
}

function readRefreshedSet(): Set<string> {
  try {
    if (typeof localStorage === 'undefined') return new Set();
    const raw = localStorage.getItem(REFRESHED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is string => typeof v === 'string'));
  } catch (err) {
    console.warn(err);
    return new Set();
  }
}

function writeRefreshedSet(set: Set<string>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(REFRESHED_STORAGE_KEY, JSON.stringify([...set]));
  } catch (err) {
    console.warn(err);
    // Ignore storage failures.
  }
}

function fileNeedsRefresh(relPath: string): boolean {
  return !readRefreshedSet().has(relPath);
}

function markFileRefreshed(relPath: string): void {
  const set = readRefreshedSet();
  set.add(relPath);
  writeRefreshedSet(set);
}

function parseVersion(data: unknown): string | null {
  if (typeof data === 'string' && data.trim() !== '') return data.trim();
  if (data && typeof data === 'object') {
    const value = (data as { version?: unknown }).version;
    if (typeof value === 'string' && value.trim() !== '') return value.trim();
  }
  return null;
}

async function fetchRemoteVersion(signal?: AbortSignal): Promise<string | null> {
  for (const base of [BOOKS_REMOTE_BASE, BOOKS_REMOTE_FALLBACK]) {
    try {
      const response = await fetch(`${base}/version.json`, { signal, cache: 'no-store' });
      if (!response.ok) continue;
      const data: unknown = await response.json().catch(() => null);
      const version = parseVersion(data);
      if (version) return version;
    } catch (error) {
      if (isAbortError(error)) throw error;
    }
  }
  return null;
}

/**
 * Reads `version.json` from the GitHub books repo. When the version changed,
 * old saved books are removed so the app downloads fresh copies on next open.
 */
export async function checkBooksVersion(signal?: AbortSignal): Promise<boolean> {
  let remote: string | null = null;
  try {
    remote = await fetchRemoteVersion(signal);
  } catch (err) {
    console.warn(err);
    return false;
  }
  if (!remote) return false;
  const saved = readSavedVersion();
  if (saved === remote) {
    return false;
  }
  // Keep old saved copies for offline use; reset the refreshed set so each
  // saved file refreshes once on the next connection.
  memory.clear();
  pending.clear();
  for (const reset of cacheResets) {
    try {
      reset();
    } catch (err) {
      console.warn(err);
      // Ignore a reset failure.
    }
  }
  saveVersion(remote);
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(REFRESHED_STORAGE_KEY);
  } catch (err) {
    console.warn(err);
    // Ignore storage failures.
  }
  return true;
}

/**
 * Manual refresh: removes old saved books and the saved version. The app should
 * reload after this so books download fresh copies on next open.
 */
export async function refreshSavedBooks(): Promise<void> {
  await clearSavedBooks();
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(VERSION_STORAGE_KEY);
      localStorage.removeItem(REFRESHED_STORAGE_KEY);
    }
  } catch (err) {
    console.warn(err);
    // Ignore storage failures.
  }
}

/** Arabic message for a book load error. */
export function describeBookError(error: unknown): string {
  if (error instanceof RemoteBookError) {
    if (error.code === 'OFFLINE') {
      return 'هذا الكتاب يحتاج إلى اتصال بالإنترنت للتنزيل أول مرة.';
    }
    if (error.code === 'HTTP' && error.status) {
      return `تعذّر جلب البيانات (HTTP ${error.status}).`;
    }
    return 'ملف الكتاب غير صالح.';
  }
  if (isAbortError(error)) return 'TIMEOUT';
  return 'تعذّر الاتصال بالإنترنت أو الخدمة.';
}
