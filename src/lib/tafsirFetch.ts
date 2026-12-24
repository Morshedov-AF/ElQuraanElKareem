import {
  describeBookError,
  downloadBookFiles,
  loadBookFile,
  registerBookCacheReset,
  RemoteBookError,
} from './remoteBooks';

export type TafsirSource = 'local' | 'remote';
export type TafsirGroup = 'general' | 'shia';

export interface TafsirEdition {
  id: string;
  label: string;
  group: TafsirGroup;
  source: TafsirSource;
  /** Folder name under books/tafsir in the GitHub books repo. */
  folder?: string;
}

/**
 * Tafsir books: all books are downloaded from the GitHub books repo on first
 * use and saved for offline reading. Each book has one JSON file per surah
 * under books/tafsir/<folder>/<surah>.jsonz.
 */
export const TAFSIR_EDITIONS: TafsirEdition[] = [
  { id: 'ar.jalalayn', label: 'تفسير الجلالين', group: 'general', source: 'remote', folder: 'jalalayn' },
  { id: 'ar.muyassar', label: 'التفسير الميسّر', group: 'general', source: 'remote', folder: 'muyassar' },
  { id: 'ar.qurtubi', label: 'الجامع لأحكام القرآن — القرطبي', group: 'general', source: 'remote', folder: 'qurtubi' },
  { id: 'shia.mizan', label: 'الميزان في تفسير القرآن — الطباطبائي', group: 'shia', source: 'remote', folder: 'mizan' },
  { id: 'shia.majma', label: 'مجمع البيان — الطبرسي', group: 'shia', source: 'remote', folder: 'majma' },
  { id: 'shia.tibyan', label: 'التبيان — الطوسي', group: 'shia', source: 'remote', folder: 'tibyan' },
  { id: 'shia.burhan', label: 'تفسير البرهان — البحراني', group: 'shia', source: 'remote', folder: 'burhan' },
  { id: 'shia.safi', label: 'تفسير الصافي — الفيض الكاشاني', group: 'shia', source: 'remote', folder: 'safi' },
];
export const TAFSIR_EDITION_IDS = TAFSIR_EDITIONS.map((edition) => edition.id);
export const DEFAULT_TAFSIR_EDITION = 'ar.muyassar';

export interface FetchResult {
  text: string | null;
  ok: boolean;
  error: string | null;
}

/** Tafsir text blocks of one surah, with each ayah mapped to its block. */
export interface TafsirSurah {
  blocks: string[];
  ayahs: Record<string, number>;
}

/** English translations used in the ayah modal, also loaded from the books repo. */
export const TRANSLATION_EDITIONS: { id: string; label: string; folder: string }[] = [
  { id: 'en.sahih', label: 'Sahih International', folder: 'en-sahih' },
  { id: 'en.pickthall', label: 'Pickthall', folder: 'en-pickthall' },
  { id: 'en.yusufali', label: 'Yusuf Ali', folder: 'en-yusufali' },
];

/** Parsed surah files, kept for the session to avoid refetching. */
const surahCache = new Map<string, TafsirSurah>();

/** Parsed combined search indexes, kept for the session to avoid refetching. */
const tafsirIndexCache = new Map<string, { surah: number; text: string }[]>();

registerBookCacheReset(() => {
  surahCache.clear();
  tafsirIndexCache.clear();
});

const SURAH_COUNT = 114;

/** Decompresses a gzip JSON file. */
async function readGzipJson(buffer: ArrayBuffer): Promise<unknown> {
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  const text = await new Response(stream).text();
  return JSON.parse(text);
}

function normalizeSurah(json: unknown): TafsirSurah | null {
  if (!json || typeof json !== 'object' || !Array.isArray((json as TafsirSurah).blocks)) return null;
  const raw = json as Partial<TafsirSurah>;
  return {
    blocks: raw.blocks as string[],
    ayahs: raw.ayahs && typeof raw.ayahs === 'object' ? (raw.ayahs as Record<string, number>) : {},
  };
}

/** Finds the books-repo folder for a tafsir or translation edition id. */
function folderForEdition(edition: string): string | undefined {
  const tafsir = TAFSIR_EDITIONS.find((item) => item.id === edition);
  if (tafsir?.folder) return tafsir.folder;
  return TRANSLATION_EDITIONS.find((item) => item.id === edition)?.folder;
}

/** Fetches one tafsir or translation surah from saved storage or the GitHub books repo. */
async function fetchRemoteSurah(
  folder: string,
  surah: number,
  signal?: AbortSignal,
): Promise<TafsirSurah | null> {
  const key = `remote/${folder}/${surah}`;
  const cached = surahCache.get(key);
  if (cached) return cached;

  const buffer = await loadBookFile(`tafsir/${folder}/${surah}.jsonz`, signal);
  const json = await readGzipJson(buffer).catch(() => null);
  const data = normalizeSurah(json);
  if (!data) return null;
  surahCache.set(key, data);
  return data;
}

/** Fetches the combined search index of one tafsir book from the books repo. */
export async function fetchTafsirIndex(
  edition: string,
  signal?: AbortSignal,
): Promise<{ surah: number; text: string }[] | null> {
  const meta = TAFSIR_EDITIONS.find((item) => item.id === edition);
  if (!meta?.folder) return null;
  const folder = meta.folder;
  const cached = tafsirIndexCache.get(folder);
  if (cached) return cached;
  try {
    const buffer = await loadBookFile(`tafsir/${folder}/index.jsonz`, signal);
    const json: unknown = await readGzipJson(buffer).catch(() => null);
    if (!Array.isArray(json)) return null;
    const data = json as { surah: number; text: string }[];
    tafsirIndexCache.set(folder, data);
    return data;
  } catch (err) {
    console.warn(err);
    return null;
  }
}

/** Fetches the JSON file of one surah for a tafsir book. */
export async function fetchTafsirSurah(
  edition: string,
  surah: number,
  signal?: AbortSignal,
): Promise<TafsirSurah | null> {
  const folder = folderForEdition(edition);
  if (!folder) return null;
  return fetchRemoteSurah(folder, surah, signal);
}

/** Downloads every surah file and the search index of one tafsir book. */
export async function downloadTafsirBook(
  edition: string,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  const meta = TAFSIR_EDITIONS.find((item) => item.id === edition);
  if (!meta?.folder) return;
  const paths = [`tafsir/${meta.folder}/index.jsonz`];
  for (let surah = 1; surah <= SURAH_COUNT; surah += 1) {
    paths.push(`tafsir/${meta.folder}/${surah}.jsonz`);
  }
  await downloadBookFiles(paths, onProgress, signal);
}

export async function fetchEdition(
  surah: number,
  ayah: number,
  edition: string,
  signal: AbortSignal,
): Promise<FetchResult> {
  const folder = folderForEdition(edition);

  if (folder) {
    try {
      const data = await fetchRemoteSurah(folder, surah, signal);
      if (!data) return { text: null, ok: false, error: 'لا توجد بيانات متاحة.' };
      const index = data.ayahs[String(ayah)];
      const text = typeof index === 'number' ? data.blocks[index] : undefined;
      if (typeof text !== 'string' || text.trim() === '') {
        return { text: null, ok: false, error: 'لا توجد بيانات متاحة.' };
      }
      return { text, ok: true, error: null };
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return { text: null, ok: false, error: 'TIMEOUT' };
      }
      if (err instanceof RemoteBookError) {
        return { text: null, ok: false, error: describeBookError(err) };
      }
      return { text: null, ok: false, error: 'تعذّر الاتصال بالإنترنت أو الخدمة.' };
    }
  }

  // Editions outside the bundled books.
  const url = `https://api.alquran.cloud/v1/ayah/${surah}:${ayah}/${edition}`;
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) {
      return { text: null, ok: false, error: `تعذّر جلب البيانات (HTTP ${res.status}).` };
    }
    const json = await res.json().catch(() => null);
    const text = json?.data?.text;
    if (typeof text !== 'string' || text.trim() === '') {
      return { text: null, ok: false, error: 'لا توجد بيانات متاحة.' };
    }
    return { text, ok: true, error: null };
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      return { text: null, ok: false, error: 'TIMEOUT' };
    }
    return { text: null, ok: false, error: 'تعذّر الاتصال بالإنترنت أو الخدمة.' };
  }
}
