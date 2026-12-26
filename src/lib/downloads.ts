import meta from '../data/mushaf-meta.json';
import { quran } from './corpus';
import { formatNumber } from './arabic';
import { ayahAudioUrls } from './reciters';
import type { Reciter } from './reciters';
import {
  audioFileExists,
  ensureFolderPermission,
  loadAudioFolder,
  removeAudioFile,
  writeAudioFile,
} from './audioFolder';

/** [Madani page 1..604, juz 1..30, hizb quarter 1..240] in global ayah order. */
type MushafRow = [page: number, juz: number, quarter: number];
const rows = meta as MushafRow[];

/** Units made by the download buttons. 'surah' and 'ayah' are older saved items. */
export type DownloadUnit = 'surah' | 'juz' | 'hizb' | 'quarter' | 'ayah';
/** Units the user can pick in the settings. */
export type DownloadSettingUnit = 'juz' | 'hizb' | 'quarter';
/** Where new files are saved: the app cache or a folder on the device. */
export type DownloadLocation = 'app' | 'folder';

export const DOWNLOAD_UNIT_LABELS: Record<DownloadSettingUnit, string> = {
  juz: 'جزء',
  hizb: 'حزب',
  quarter: 'ربع',
};

export interface DownloadPick {
  surah: number;
  ayah: number;
  juz: number;
  hizb: number;
  quarter: number;
}

export interface DownloadItem {
  key: string;
  reciterId: string;
  unit: DownloadUnit;
  ref: string;
  label: string;
  /** Every URL this download may have stored. */
  urls: string[];
  bytes: number;
  createdAt: number;
  /** Folder that holds the files. Older items have no location and live in the app cache. */
  location?: DownloadLocation;
  /** Name of the chosen device folder for folder downloads. */
  folderLabel?: string;
}

interface DownloadEntry {
  url: string;
  fallback?: string;
  surah: number;
  ayah: number;
}

export interface DownloadTarget {
  key: string;
  ref: string;
  label: string;
  entries: DownloadEntry[];
}

const DOWNLOADS_KEY = 'elquraanelkareem:downloads';
export const AUDIO_CACHE_PREFIX = 'elquraanelkareem-audio-';

export function audioCacheName(reciterId: string): string {
  return `${AUDIO_CACHE_PREFIX}${reciterId}`;
}

export function downloadKey(reciterId: string, ref: string): string {
  return `${reciterId}|${ref}`;
}

function ayahPosition(surah: number, ayah: number): { juz: number; hizb: number; quarter: number } {
  const surahData = quran.surahs[surah - 1];
  const ayahData = surahData?.ayahs[ayah - 1];
  if (!ayahData) return { juz: 1, hizb: 1, quarter: 1 };
  const [, juz, quarter] = rows[ayahData.id - 1];
  return { juz, hizb: Math.ceil(quarter / 4), quarter };
}

/** Every ayah in one juz, hizb or quarter, in mushaf order. */
function ayahsInUnit(unit: DownloadSettingUnit, number: number): { surah: number; ayah: number }[] {
  const result: { surah: number; ayah: number }[] = [];
  for (const surah of quran.surahs) {
    for (const ayah of surah.ayahs) {
      const [, juz, quarter] = rows[ayah.id - 1];
      const hizb = Math.ceil(quarter / 4);
      const inUnit =
        (unit === 'juz' && juz === number) ||
        (unit === 'hizb' && hizb === number) ||
        (unit === 'quarter' && quarter === number);
      if (inUnit) result.push({ surah: surah.number, ayah: ayah.n });
    }
  }
  return result;
}

/** Describes what a download choice covers: one juz, one hizb or one quarter. */
export function getDownloadTarget(
  reciter: Reciter,
  unit: DownloadSettingUnit,
  pick: DownloadPick,
): DownloadTarget {
  let ref: string;
  let label: string;
  let number: number;
  if (unit === 'juz') {
    number = pick.juz;
    ref = `juz:${number}`;
    label = `الجزء ${formatNumber(number)}`;
  } else if (unit === 'hizb') {
    number = pick.hizb;
    ref = `hizb:${number}`;
    label = `الحزب ${formatNumber(number)}`;
  } else {
    number = pick.quarter;
    ref = `quarter:${number}`;
    label = `الربع ${formatNumber(number)}`;
  }

  const entries: DownloadEntry[] = ayahsInUnit(unit, number).map(({ surah, ayah }) => ({
    ...ayahAudioUrls(reciter, surah, ayah),
    surah,
    ayah,
  }));
  return { key: downloadKey(reciter.id, ref), ref, label, entries };
}

/** The juz, hizb or quarter that holds this ayah. */
export function unitRefForAyah(
  unit: DownloadSettingUnit,
  surah: number,
  ayah: number,
): { ref: string; label: string; pick: DownloadPick } {
  const at = ayahPosition(surah, ayah);
  const pick: DownloadPick = { surah, ayah, juz: at.juz, hizb: at.hizb, quarter: at.quarter };
  if (unit === 'juz') return { ref: `juz:${at.juz}`, label: `الجزء ${formatNumber(at.juz)}`, pick };
  if (unit === 'hizb') return { ref: `hizb:${at.hizb}`, label: `الحزب ${formatNumber(at.hizb)}`, pick };
  return { ref: `quarter:${at.quarter}`, label: `الربع ${formatNumber(at.quarter)}`, pick };
}

export function getUnitTargetForAyah(
  reciter: Reciter,
  unit: DownloadSettingUnit,
  surah: number,
  ayah: number,
): DownloadTarget {
  const info = unitRefForAyah(unit, surah, ayah);
  return getDownloadTarget(reciter, unit, info.pick);
}

function isDownloadUnit(value: unknown): value is DownloadUnit {
  return (
    value === 'surah' || value === 'juz' || value === 'hizb' || value === 'quarter' || value === 'ayah'
  );
}

function isDownloadItem(value: unknown): value is DownloadItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<DownloadItem>;
  return (
    typeof item.key === 'string' &&
    typeof item.reciterId === 'string' &&
    isDownloadUnit(item.unit) &&
    typeof item.ref === 'string' &&
    typeof item.label === 'string' &&
    Array.isArray(item.urls) &&
    item.urls.every((url) => typeof url === 'string') &&
    typeof item.bytes === 'number' &&
    typeof item.createdAt === 'number' &&
    (item.location === undefined || item.location === 'app' || item.location === 'folder') &&
    (item.folderLabel === undefined || typeof item.folderLabel === 'string')
  );
}

function itemCoversAyah(item: DownloadItem, surah: number, ayah: number): boolean {
  const at = ayahPosition(surah, ayah);
  switch (item.unit) {
    case 'juz':
      return item.ref === `juz:${at.juz}`;
    case 'hizb':
      return item.ref === `hizb:${at.hizb}`;
    case 'quarter':
      return item.ref === `quarter:${at.quarter}`;
    case 'surah':
      return item.ref === `surah:${surah}`;
    case 'ayah':
      return item.ref === `ayah:${surah}:${ayah}`;
    default:
      return false;
  }
}

/** The saved download that holds this ayah for the reciter, or null. */
export function findDownloadCovering(reciterId: string, surah: number, ayah: number): DownloadItem | null {
  return (
    loadDownloads().find((item) => item.reciterId === reciterId && itemCoversAyah(item, surah, ayah)) ?? null
  );
}

/** An existing download that already holds every file of the target, or null. */
export function findDownloadCoveringTarget(
  reciterId: string,
  target: DownloadTarget,
  items: DownloadItem[] = loadDownloads(),
): DownloadItem | null {
  return (
    items.find(
      (item) =>
        item.reciterId === reciterId &&
        target.entries.every((entry) => itemCoversAyah(item, entry.surah, entry.ayah)),
    ) ?? null
  );
}

/** Reciter ids that have saved audio covering at least one ayah of this surah. */
export function downloadedRecitersForSurah(surahNumber: number): string[] {
  const surah = quran.surahs[surahNumber - 1];
  if (!surah) return [];
  const juzs = new Set<number>();
  const hizbs = new Set<number>();
  const quarters = new Set<number>();
  for (const ayah of surah.ayahs) {
    const [, juz, quarter] = rows[ayah.id - 1];
    juzs.add(juz);
    quarters.add(quarter);
    hizbs.add(Math.ceil(quarter / 4));
  }
  const ids = new Set<string>();
  for (const item of loadDownloads()) {
    const number = Number(item.ref.split(':')[1]);
    if (item.unit === 'surah' && number === surahNumber) ids.add(item.reciterId);
    else if (item.unit === 'juz' && juzs.has(number)) ids.add(item.reciterId);
    else if (item.unit === 'hizb' && hizbs.has(number)) ids.add(item.reciterId);
    else if (item.unit === 'quarter' && quarters.has(number)) ids.add(item.reciterId);
    else if (item.unit === 'ayah' && item.ref.startsWith(`ayah:${surahNumber}:`)) ids.add(item.reciterId);
  }
  return Array.from(ids);
}

export function loadDownloads(): DownloadItem[] {
  try {
    const raw = window.localStorage.getItem(DOWNLOADS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isDownloadItem).sort((a, b) => b.createdAt - a.createdAt);
  } catch (err) {
    console.warn(err);
    return [];
  }
}

function saveDownloads(items: DownloadItem[]) {
  try {
    window.localStorage.setItem(DOWNLOADS_KEY, JSON.stringify(items));
  } catch (err) {
    console.warn(err);
    // The list is only metadata; the audio files still work when storage fails.
  }
}

/** Drops the list entries of folder downloads that belong to a folder that is no longer used. */
export function discardOtherFolderDownloads(folderLabel: string): DownloadItem[] {
  const items = loadDownloads();
  const kept = items.filter(
    (item) => item.location !== 'folder' || item.folderLabel === folderLabel,
  );
  if (kept.length !== items.length) saveDownloads(kept);
  return kept;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 ك.ب';
  if (bytes < 1024 * 1024) return `${formatNumber(Math.max(1, Math.round(bytes / 1024)))} ك.ب`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}

function errorName(error: unknown): string | undefined {
  return (error as { name?: string } | null)?.name;
}

function targetUrls(target: DownloadTarget): string[] {
  return Array.from(
    new Set(target.entries.flatMap((entry) => (entry.fallback ? [entry.url, entry.fallback] : [entry.url]))),
  );
}

/**
 * Saves the audio files of one target in the app cache, then records the
 * download in local storage. Calls onProgress after each ayah.
 */
export interface DownloadResult {
  item: DownloadItem;
  /** Files that were already on the device and were not downloaded again. */
  skipped: number;
}

async function downloadToAppCache(
  reciter: Reciter,
  target: DownloadTarget,
  signal: AbortSignal,
  onProgress: (done: number, total: number) => void,
): Promise<DownloadResult> {
  if (typeof caches === 'undefined') {
    throw new Error('التنزيل غير متاح في هذا المتصفح.');
  }
  const cache = await caches.open(audioCacheName(reciter.id));
  const added: string[] = [];
  let bytes = 0;
  let done = 0;
  let skipped = 0;
  onProgress(0, target.entries.length);

  for (const entry of target.entries) {
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    if (await cache.match(entry.url)) {
      skipped += 1;
      done += 1;
      onProgress(done, target.entries.length);
      continue;
    }

    let saved = false;
    const candidates = entry.fallback ? [entry.url, entry.fallback] : [entry.url];
    let lastError: unknown = null;
    for (const url of candidates) {
      if (await cache.match(url)) {
        saved = true;
        skipped += 1;
        break;
      }
      try {
        const response = await fetch(url, { signal });
        if (!response.ok) {
          lastError = new Error(`HTTP ${response.status}`);
          continue;
        }
        const size = Number(response.headers.get('content-length')) || (await response.clone().blob()).size;
        await cache.put(url, response);
        added.push(url);
        bytes += size;
        saved = true;
        break;
      } catch (error) {
        if (errorName(error) === 'AbortError') throw error;
        lastError = error;
      }
    }

    if (!saved) {
      // Remove files saved during this attempt so a failed download leaves nothing behind.
      await Promise.all(added.map((url) => cache.delete(url)));
      if (errorName(lastError) === 'QuotaExceededError') {
        throw new Error('المساحة على الجهاز لا تكفي لهذا التنزيل.');
      }
      throw new Error('تعذّر تنزيل التلاوة. تحقق من اتصالك بالإنترنت ثم أعد المحاولة.');
    }

    done += 1;
    onProgress(done, target.entries.length);
  }

  const item: DownloadItem = {
    key: target.key,
    reciterId: reciter.id,
    unit: target.ref.split(':')[0] as DownloadUnit,
    ref: target.ref,
    label: target.label,
    urls: targetUrls(target),
    bytes,
    createdAt: Date.now(),
    location: 'app',
  };

  const existing = loadDownloads();
  const previous = existing.find((entry) => entry.key === item.key);
  item.bytes += previous?.bytes ?? 0;
  saveDownloads([item, ...existing.filter((entry) => entry.key !== item.key)]);
  return { item, skipped };
}

/** Saves the audio files as mp3 files inside the chosen device folder. */
async function downloadToFolder(
  reciter: Reciter,
  target: DownloadTarget,
  signal: AbortSignal,
  onProgress: (done: number, total: number) => void,
): Promise<DownloadResult> {
  const handle = await ensureFolderPermission('readwrite');
  const written: { surah: number; ayah: number }[] = [];
  let bytes = 0;
  let done = 0;
  let skipped = 0;
  onProgress(0, target.entries.length);

  const cleanup = () =>
    Promise.all(written.map((entry) => removeAudioFile(handle, reciter.id, entry.surah, entry.ayah)));

  for (const entry of target.entries) {
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    if (await audioFileExists(handle, reciter.id, entry.surah, entry.ayah)) {
      skipped += 1;
      done += 1;
      onProgress(done, target.entries.length);
      continue;
    }

    const candidates = entry.fallback ? [entry.url, entry.fallback] : [entry.url];
    let blob: Blob | null = null;
    let lastError: unknown = null;
    for (const url of candidates) {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      try {
        const response = await fetch(url, { signal });
        if (!response.ok) {
          lastError = new Error(`HTTP ${response.status}`);
          continue;
        }
        blob = await response.blob();
        break;
      } catch (error) {
        if (errorName(error) === 'AbortError') throw error;
        lastError = error;
      }
    }

    if (!blob) {
      await cleanup();
      if (errorName(lastError) === 'QuotaExceededError') {
        throw new Error('المساحة على الجهاز لا تكفي لهذا التنزيل.');
      }
      if (errorName(lastError) === 'NotAllowedError') {
        throw new Error('تعذّر الحفظ في المجلد. اختر مجلدًا آخر من الإعدادات.');
      }
      throw new Error('تعذّر تنزيل التلاوة. تحقق من اتصالك بالإنترنت ثم أعد المحاولة.');
    }

    try {
      await writeAudioFile(handle, reciter.id, entry.surah, entry.ayah, blob);
    } catch (error) {
      await cleanup();
      if (errorName(error) === 'QuotaExceededError' || errorName(error) === 'NoModificationAllowedError') {
        throw new Error('المساحة على الجهاز لا تكفي لهذا التنزيل.');
      }
      throw new Error('تعذّر الحفظ في المجلد. اختر مجلدًا آخر من الإعدادات.');
    }

    written.push({ surah: entry.surah, ayah: entry.ayah });
    bytes += blob.size;
    done += 1;
    onProgress(done, target.entries.length);
  }

  const item: DownloadItem = {
    key: target.key,
    reciterId: reciter.id,
    unit: target.ref.split(':')[0] as DownloadUnit,
    ref: target.ref,
    label: target.label,
    urls: targetUrls(target),
    bytes,
    createdAt: Date.now(),
    location: 'folder',
    folderLabel: handle.name,
  };

  const existing = loadDownloads();
  const previous = existing.find((entry) => entry.key === item.key);
  item.bytes += previous?.bytes ?? 0;
  saveDownloads([item, ...existing.filter((entry) => entry.key !== item.key)]);
  return { item, skipped };
}

/**
 * Downloads the audio files of one target and records the download.
 * When a saved download already holds every file, nothing is downloaded and
 * the saved download is returned with all files counted as skipped.
 */
export async function downloadTarget(
  reciter: Reciter,
  target: DownloadTarget,
  signal: AbortSignal,
  onProgress: (done: number, total: number) => void,
  location: DownloadLocation = 'app',
): Promise<DownloadResult> {
  const covering = findDownloadCoveringTarget(reciter.id, target);
  if (covering) return { item: covering, skipped: target.entries.length };
  if (location === 'folder') return downloadToFolder(reciter, target, signal, onProgress);
  return downloadToAppCache(reciter, target, signal, onProgress);
}

/** Ayah positions for the file names inside the saved URLs. */
function filesFromUrls(urls: string[]): { surah: number; ayah: number }[] {
  const seen = new Set<string>();
  const files: { surah: number; ayah: number }[] = [];
  for (const url of urls) {
    const match = /\/(\d{3})(\d{3})\.mp3(?:$|\?)/.exec(url);
    if (!match) continue;
    const key = `${match[1]}${match[2]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    files.push({ surah: Number(match[1]), ayah: Number(match[2]) });
  }
  return files;
}

/** Removes one download from the device. Files still used by other downloads stay. */
export async function deleteDownload(item: DownloadItem): Promise<DownloadItem[]> {
  const remaining = loadDownloads().filter((existing) => existing.key !== item.key);
  saveDownloads(remaining);

  if (item.location === 'folder') {
    try {
      const handle = await ensureFolderPermission('readwrite', false);
      await Promise.all(
        filesFromUrls(item.urls).map((file) => removeAudioFile(handle, item.reciterId, file.surah, file.ayah)),
      );
    } catch (err) {
      console.warn(err);
      // The folder is not reachable now; the list entry is removed and the files stay on the device.
    }
    return remaining;
  }

  if (typeof caches !== 'undefined') {
    const stillUsed = new Set(remaining.flatMap((existing) => existing.urls));
    const cache = await caches.open(audioCacheName(item.reciterId));
    await Promise.all(item.urls.filter((url) => !stillUsed.has(url)).map((url) => cache.delete(url)));
  }
  return remaining;
}

/** True when the saved folder is available on this device. */
export async function hasSavedFolder(): Promise<boolean> {
  return (await loadAudioFolder()) !== null;
}
