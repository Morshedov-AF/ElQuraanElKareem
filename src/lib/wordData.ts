// Fetches word-by-word translations from quran.com and caches them per surah.
// Returns a map: ayahNumber -> array of { text, translation }.

export interface WordInfo {
  text: string;
  translation: string;
}

const CACHE_PREFIX = 'elquraanelkareem-words-';

function cacheKey(surah: number): string {
  return `${CACHE_PREFIX}${surah}`;
}

export function loadCachedWords(surah: number): Record<number, WordInfo[]> | null {
  try {
    const raw = localStorage.getItem(cacheKey(surah));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (err) {
    console.warn(err);
    return null;
  }
}

export function saveCachedWords(surah: number, data: Record<number, WordInfo[]>): void {
  try {
    localStorage.setItem(cacheKey(surah), JSON.stringify(data));
  } catch (err) {
    console.warn(err);
    // ignore quota errors
  }
}

export async function fetchWords(surah: number): Promise<Record<number, WordInfo[]>> {
  const cached = loadCachedWords(surah);
  if (cached) return cached;

  const result: Record<number, WordInfo[]> = {};
  let page = 1;
  let totalPages = 1;
  do {
    const url = `https://api.quran.com/api/v4/verses/by_chapter/${surah}?words=true&word_fields=text_uthmani,translation&per_page=50&page=${page}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    totalPages = json.pagination?.total_pages ?? 1;
    for (const v of json.verses ?? []) {
      const ayah = v.verse_number as number;
      const words: WordInfo[] = (v.words ?? [])
        .filter((w: any) => w.char_type_name === 'word')
        .map((w: any) => ({
          text: w.text_uthmani ?? w.text ?? '',
          translation: w.translation?.text ?? '',
        }));
      result[ayah] = words;
    }
    page++;
  } while (page <= totalPages);

  saveCachedWords(surah, result);
  return result;
}
