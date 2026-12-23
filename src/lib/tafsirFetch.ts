export type TafsirSource = 'local' | 'alquran';
export type TafsirGroup = 'general' | 'shia';

export interface TafsirEdition {
  id: string;
  label: string;
  group: TafsirGroup;
  source: TafsirSource;
  /** Folder name under /tafsir for local books. */
  folder?: string;
}

/**
 * Tafsir books bundled with the app. Each book has one JSON file per surah
 * under /tafsir/<folder>/<surah>.jsonz, compressed (local data,
 * fetched once at build time by scripts/fetch-tafsir.mjs).
 */
export const TAFSIR_EDITIONS: TafsirEdition[] = [
  { id: 'ar.jalalayn', label: 'تفسير الجلالين', group: 'general', source: 'local', folder: 'jalalayn' },
  { id: 'ar.muyassar', label: 'التفسير الميسّر', group: 'general', source: 'local', folder: 'muyassar' },
  { id: 'ar.qurtubi', label: 'الجامع لأحكام القرآن — القرطبي', group: 'general', source: 'local', folder: 'qurtubi' },
  { id: 'shia.mizan', label: 'الميزان في تفسير القرآن — الطباطبائي', group: 'shia', source: 'local', folder: 'mizan' },
  { id: 'shia.majma', label: 'مجمع البيان — الطبرسي', group: 'shia', source: 'local', folder: 'majma' },
  { id: 'shia.tibyan', label: 'التبيان — الطوسي', group: 'shia', source: 'local', folder: 'tibyan' },
  { id: 'shia.burhan', label: 'تفسير البرهان — البحراني', group: 'shia', source: 'local', folder: 'burhan' },
  { id: 'shia.safi', label: 'تفسير الصافي — الفيض الكاشاني', group: 'shia', source: 'local', folder: 'safi' },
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

const LOCAL_TAFSIR_BASE = `${import.meta.env?.BASE_URL ?? '/'}tafsir`;

/** Local folders for non-tafsir texts used in the ayah modal (English translation). */
const LOCAL_TRANSLATION_FOLDERS: Record<string, string> = {
  'en.sahih': 'en-sahih',
  'en.pickthall': 'en-pickthall',
  'en.yusufali': 'en-yusufali',
};

export const TRANSLATION_EDITIONS: { id: string; label: string }[] = [
  { id: 'en.sahih', label: 'Sahih International' },
  { id: 'en.pickthall', label: 'Pickthall' },
  { id: 'en.yusufali', label: 'Yusuf Ali' },
];

/** Parsed local surah files, kept for the session to avoid refetching. */
const surahCache = new Map<string, TafsirSurah>();

/** Parsed combined search indexes, kept for the session to avoid refetching. */
const tafsirIndexCache = new Map<string, { surah: number; text: string }[]>();

/** Decompresses a gzip JSON file (served from /tafsir). */
async function readGzipJson(buffer: ArrayBuffer): Promise<unknown> {
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  const text = await new Response(stream).text();
  return JSON.parse(text);
}

/** Fetches a local surah file from /tafsir/<folder>/<surah>.jsonz. */
async function fetchLocalSurah(
  folder: string,
  surah: number,
  signal?: AbortSignal,
): Promise<TafsirSurah | null> {
  const key = `${folder}/${surah}`;
  const cached = surahCache.get(key);
  if (cached) return cached;

  const res = await fetch(`${LOCAL_TAFSIR_BASE}/${folder}/${surah}.jsonz`, signal ? { signal } : undefined);
  if (!res.ok) {
    throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
  }
  const json = await readGzipJson(await res.arrayBuffer()).catch(() => null);
  if (!json || typeof json !== 'object' || !Array.isArray((json as TafsirSurah).blocks)) return null;
  const raw = json as Partial<TafsirSurah>;
  const data: TafsirSurah = {
    blocks: raw.blocks as string[],
    ayahs: raw.ayahs && typeof raw.ayahs === 'object' ? (raw.ayahs as Record<string, number>) : {},
  };
  surahCache.set(key, data);
  return data;
}

/** Fetches the combined search index of one bundled tafsir book. */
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
    const res = await fetch(`${LOCAL_TAFSIR_BASE}/${folder}/index.jsonz`, signal ? { signal } : undefined);
    if (!res.ok) return null;
    const json = await readGzipJson(await res.arrayBuffer()).catch(() => null);
    if (!Array.isArray(json)) return null;
    const data = json as { surah: number; text: string }[];
    // Cache under a synthetic key in surahCache's map is not ideal; use a dedicated map instead.
    tafsirIndexCache.set(folder, data);
    return data;
  } catch {
    return null;
  }
}

/** Fetches the local JSON file of one surah for a bundled tafsir book. */
export async function fetchTafsirSurah(
  edition: string,
  surah: number,
  signal?: AbortSignal,
): Promise<TafsirSurah | null> {
  const meta = TAFSIR_EDITIONS.find((item) => item.id === edition);
  if (!meta?.folder) return null;
  return fetchLocalSurah(meta.folder, surah, signal);
}

export async function fetchEdition(
  surah: number,
  ayah: number,
  edition: string,
  signal: AbortSignal,
): Promise<FetchResult> {
  const meta = TAFSIR_EDITIONS.find((item) => item.id === edition);
  const localFolder = meta?.source === 'local' ? meta.folder : LOCAL_TRANSLATION_FOLDERS[edition];

  if (localFolder) {
    try {
      const data = await fetchLocalSurah(localFolder, surah, signal);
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
      const status = (err as { status?: number })?.status;
      if (typeof status === 'number') {
        return { text: null, ok: false, error: `تعذّر جلب البيانات (HTTP ${status}).` };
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
