import { quran } from './corpus';
import { DEFAULT_SEARCH_OPTIONS, SEARCH_EXCLUSION_IDS, WORD_TYPE_IDS } from './arabic';
import type { SearchOptions } from './arabic';
import { EXTRA_MORPHOLOGY_SWITCHES } from './morphology';
import { AVAILABLE_RECITERS, DEFAULT_RECITER_ID } from './reciters';
import { DEFAULT_QURAN_FONT_ID, QURAN_FONTS } from './quranFonts';
import type { DownloadLocation, DownloadSettingUnit } from './downloads';
import { DEFAULT_TAFSIR_EDITION, TAFSIR_EDITION_IDS } from './tafsirFetch';

/** Points to one ayah. Used for bookmarks and the saved reading position. */
export interface AyahRef {
  surah: number;
  ayah: number;
}

const BOOKMARKS_KEY = 'elquraanelkareem:bookmarks';
const LAST_READ_KEY = 'elquraanelkareem:last-read';
const LEGACY_LAST_SURAH_KEY = 'elquraanelkareem:last-surah';
const FONT_LEVEL_KEY = 'elquraanelkareem:font-level';
const LINE_SPACING_KEY = 'elquraanelkareem:line-spacing';
const APP_FONT_LEVEL_KEY = 'elquraanelkareem:app-font-level';
const APP_LINE_SPACING_KEY = 'elquraanelkareem:app-line-spacing';
const TEXT_FONT_LEVEL_KEY = 'elquraanelkareem:text-font-level';
const TEXT_LINE_SPACING_KEY = 'elquraanelkareem:text-line-spacing';
const NIGHT_MODE_KEY = 'elquraanelkareem:night-mode';
const RECITER_KEY = 'elquraanelkareem:reciter';
const RIWAYAH_KEY = 'elquraanelkareem:riwayah';
const QURAN_FONT_KEY = 'elquraanelkareem:quran-font';
const DOWNLOAD_UNIT_KEY = 'elquraanelkareem:download-unit';
const DOWNLOAD_LOCATION_KEY = 'elquraanelkareem:download-location';
const MORPH_EXTRA_OFF_KEY = 'elquraanelkareem:morph-extra-off';
const SEARCH_OPTIONS_KEY = 'elquraanelkareem:search-options';
const IN_BOOK_SEARCH_LIMIT_KEY = 'elquraanelkareem:in-book-search-limit';
const ALL_BOOKS_SEARCH_LIMIT_KEY = 'elquraanelkareem:all-books-search-limit';
const PER_BOOK_SEARCH_LIMIT_KEY = 'elquraanelkareem:per-book-search-limit';
const DEFAULT_IN_BOOK_SEARCH_LIMIT = 60;
const DEFAULT_ALL_BOOKS_SEARCH_LIMIT = 20;
const DEFAULT_PER_BOOK_SEARCH_LIMIT = 10;
const NOTES_KEY = 'elquraanelkareem:bookmark-notes';
const TAFSIR_EDITION_KEY = 'elquraanelkareem:tafsir-edition';
const HIFZ_KEY = 'elquraanelkareem:hifz';
const LOCAL_UPDATED_KEY = 'elquraanelkareem:local-updated';
let suppressLocalTouch = false;

/** Multipliers for the Quran text in the reader, from smallest to largest. */
export const FONT_SCALES = [0.85, 1, 1.15, 1.3, 1.5];
/** Index in FONT_SCALES used when the reader has no saved choice. */
export const DEFAULT_FONT_LEVEL = 1;

/** Line-height values for the Quran text in the reader, from tightest to loosest. */
export const LINE_SPACING_SCALES = [1.9, 2.25, 2.6, 3.0];
/** Index in LINE_SPACING_SCALES used when the reader has no saved choice. */
export const DEFAULT_LINE_SPACING = 1;

export function isAyahRef(value: unknown): value is AyahRef {
  if (!value || typeof value !== 'object') return false;
  const { surah, ayah } = value as Partial<AyahRef>;
  if (!Number.isInteger(surah) || !Number.isInteger(ayah)) return false;
  const surahData = quran.surahs[(surah as number) - 1];
  return Boolean(surahData) && (ayah as number) >= 1 && (ayah as number) <= surahData.ayahs.length;
}

function readJson(key: string): unknown {
  try {
    const storage = (globalThis as any).localStorage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    const raw = storage ? storage.getItem(key) : null;
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.warn(err);
    // Storage can be unavailable in private mode, or hold invalid JSON.
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    const storage = (globalThis as any).localStorage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (storage) storage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn(err);
    // Ignore storage failures; the app still works for this session.
  }
  touchLocalData();
}

/** Suppress automatic local-change timestamps (used while applying remote data). */
export function setSuppressLocalTouch(value: boolean) {
  suppressLocalTouch = value;
}

/** Record that local data changed now. */
export function touchLocalData() {
  if (suppressLocalTouch) return;
  try {
    const storage = (globalThis as any).localStorage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (storage) storage.setItem(LOCAL_UPDATED_KEY, new Date().toISOString());
  } catch (err) {
    console.warn(err);
    // Ignore storage failures.
  }
}

/** Loads saved ayahs in mushaf order, dropping duplicates and invalid entries. */
export function loadBookmarks(): AyahRef[] {
  const parsed = readJson(BOOKMARKS_KEY);
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  const bookmarks: AyahRef[] = [];
  for (const item of parsed) {
    if (!isAyahRef(item)) continue;
    const key = `${item.surah}:${item.ayah}`;
    if (seen.has(key)) continue;
    seen.add(key);
    bookmarks.push({ surah: item.surah, ayah: item.ayah });
  }
  return bookmarks.sort((a, b) => a.surah - b.surah || a.ayah - b.ayah);
}

export function saveBookmarks(bookmarks: AyahRef[]) {
  writeJson(BOOKMARKS_KEY, bookmarks);
}

/** Key for per-ayah notes and hifz review items. */
export function ayahKey(surah: number, ayah: number): string {
  return `${surah}:${ayah}`;
}

/** Loads notes keyed by "surah:ayah", dropping invalid entries. */
export function loadNotes(): Record<string, string> {
  const parsed = readJson(NOTES_KEY);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const notes: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof value !== 'string' || value.trim() === '') continue;
    const [surah, ayah] = key.split(':').map(Number);
    if (isAyahRef({ surah, ayah })) notes[key] = value;
  }
  return notes;
}

export function saveNotes(notes: Record<string, string>) {
  writeJson(NOTES_KEY, notes);
}

/** Loads the chosen tafsir edition id, or the default when it is invalid. */
export function loadTafsirEdition(): string {
  const parsed = readJson(TAFSIR_EDITION_KEY);
  if (typeof parsed === 'string' && TAFSIR_EDITION_IDS.includes(parsed)) return parsed;
  return DEFAULT_TAFSIR_EDITION;
}

export function saveTafsirEdition(id: string) {
  writeJson(TAFSIR_EDITION_KEY, id);
}

/** A memorization item with its spaced-repetition step and next due time. */
export interface HifzItem {
  surah: number;
  ayah: number;
  step: number;
  due: number;
}

export function loadHifz(): HifzItem[] {
  const parsed = readJson(HIFZ_KEY);
  if (!Array.isArray(parsed)) return [];
  const items: HifzItem[] = [];
  for (const raw of parsed) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Partial<HifzItem>;
    if (!isAyahRef({ surah: item.surah, ayah: item.ayah })) continue;
    items.push({
      surah: item.surah as number,
      ayah: item.ayah as number,
      step: Number.isInteger(item.step) && (item.step as number) >= 0 ? (item.step as number) : 0,
      due: typeof item.due === 'number' && Number.isFinite(item.due) ? item.due : 0,
    });
  }
  return items;
}

export function saveHifz(items: HifzItem[]) {
  writeJson(HIFZ_KEY, items);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('elquraanelkareem:hifz-changed'));
  }
}

/** Loads the last ayah read on this device. Falls back to the older surah-only key. */
export function loadLastRead(): AyahRef | null {
  const parsed = readJson(LAST_READ_KEY);
  if (isAyahRef(parsed)) return { surah: parsed.surah, ayah: parsed.ayah };

  const legacySurah = readJson(LEGACY_LAST_SURAH_KEY);
  if (typeof legacySurah === 'number') {
    const ref = { surah: legacySurah, ayah: 1 };
    if (isAyahRef(ref)) return ref;
  }
  return null;
}

export function saveLastRead(ref: AyahRef) {
  writeJson(LAST_READ_KEY, ref);
}

/** Loads the saved reader font level, or the default when it is missing or invalid. */
export function loadFontLevel(): number {
  const parsed = readJson(FONT_LEVEL_KEY);
  if (typeof parsed === 'number' && Number.isInteger(parsed) && parsed >= 0 && parsed < FONT_SCALES.length) {
    return parsed;
  }
  return DEFAULT_FONT_LEVEL;
}

export function saveFontLevel(level: number) {
  writeJson(FONT_LEVEL_KEY, level);
}

/** Loads the saved reader line spacing, or the default when it is missing or invalid. */
export function loadLineSpacing(): number {
  const parsed = readJson(LINE_SPACING_KEY);
  if (typeof parsed === 'number' && Number.isInteger(parsed) && parsed >= 0 && parsed < LINE_SPACING_SCALES.length) {
    return parsed;
  }
  return DEFAULT_LINE_SPACING;
}

export function saveLineSpacing(level: number) {
  writeJson(LINE_SPACING_KEY, level);
}

export function loadAppFontLevel(): number {
  const parsed = readJson(APP_FONT_LEVEL_KEY);
  if (typeof parsed === 'number' && Number.isInteger(parsed) && parsed >= 0 && parsed < FONT_SCALES.length) {
    return parsed;
  }
  return DEFAULT_FONT_LEVEL;
}

export function saveAppFontLevel(level: number) {
  writeJson(APP_FONT_LEVEL_KEY, level);
}

export function loadAppLineSpacing(): number {
  const parsed = readJson(APP_LINE_SPACING_KEY);
  if (typeof parsed === 'number' && Number.isInteger(parsed) && parsed >= 0 && parsed < LINE_SPACING_SCALES.length) {
    return parsed;
  }
  return DEFAULT_LINE_SPACING;
}

export function saveAppLineSpacing(level: number) {
  writeJson(APP_LINE_SPACING_KEY, level);
}

export function loadTextFontLevel(): number {
  const parsed = readJson(TEXT_FONT_LEVEL_KEY);
  if (typeof parsed === 'number' && Number.isInteger(parsed) && parsed >= 0 && parsed < FONT_SCALES.length) {
    return parsed;
  }
  return DEFAULT_FONT_LEVEL;
}

export function saveTextFontLevel(level: number) {
  writeJson(TEXT_FONT_LEVEL_KEY, level);
}

export function loadTextLineSpacing(): number {
  const parsed = readJson(TEXT_LINE_SPACING_KEY);
  if (typeof parsed === 'number' && Number.isInteger(parsed) && parsed >= 0 && parsed < LINE_SPACING_SCALES.length) {
    return parsed;
  }
  return DEFAULT_LINE_SPACING;
}

export function saveTextLineSpacing(level: number) {
  writeJson(TEXT_LINE_SPACING_KEY, level);
}

/** Night reading mode is off unless the device saved it as on. */
export function loadNightMode(): boolean {
  return readJson(NIGHT_MODE_KEY) === true;
}

export function saveNightMode(enabled: boolean) {
  writeJson(NIGHT_MODE_KEY, enabled);
}

/** Applies the night colors to the whole page, including the browser bar color. */
export function applyNightMode(enabled: boolean) {
  if (enabled) document.documentElement.dataset.theme = 'night';
  else delete document.documentElement.dataset.theme;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = enabled ? '#0f1714' : '#f5f1e8';
}

/** Loads the saved reciter, or the default reciter when it is missing or unknown. */
export function loadReciterId(): string {
  const parsed = readJson(RECITER_KEY);
  return typeof parsed === 'string' && AVAILABLE_RECITERS.some((reciter) => reciter.id === parsed)
    ? parsed
    : DEFAULT_RECITER_ID;
}

export function saveReciterId(id: string) {
  writeJson(RECITER_KEY, id);
}

/** Loads the saved riwayah id, or null when nothing was saved yet. */
export function loadRiwayahId(): string | null {
  const parsed = readJson(RIWAYAH_KEY);
  return typeof parsed === 'string' ? parsed : null;
}

export function saveRiwayahId(id: string | null) {
  writeJson(RIWAYAH_KEY, id);
}

/** Loads the saved Quran font, or the default font when it is missing or unknown. */
export function loadQuranFontId(): string {
  const parsed = readJson(QURAN_FONT_KEY);
  return typeof parsed === 'string' && QURAN_FONTS.some((font) => font.id === parsed)
    ? parsed
    : DEFAULT_QURAN_FONT_ID;
}

export function saveQuranFontId(id: string) {
  writeJson(QURAN_FONT_KEY, id);
}

/** Returns hifz items whose due time is at or before `now`. */
export function getDueHifz(now: number = Date.now()): HifzItem[] {
  return loadHifz().filter((item) => item.due <= now);
}

/** Alias used by notification helpers. */
export function getDueHifzItems(now: number = Date.now()): HifzItem[] {
  return getDueHifz(now);
}

/** Download size choice: one juz, one hizb or one quarter. */
export function loadDownloadUnit(): DownloadSettingUnit {
  const parsed = readJson(DOWNLOAD_UNIT_KEY);
  return parsed === 'juz' || parsed === 'hizb' || parsed === 'quarter' ? parsed : 'juz';
}

export function saveDownloadUnit(unit: DownloadSettingUnit) {
  writeJson(DOWNLOAD_UNIT_KEY, unit);
}

/** Where new downloads are saved: the app cache or a chosen folder on the device. */
export function loadDownloadLocation(): DownloadLocation {
  const parsed = readJson(DOWNLOAD_LOCATION_KEY);
  return parsed === 'folder' ? 'folder' : 'app';
}

export function saveDownloadLocation(location: DownloadLocation) {
  writeJson(DOWNLOAD_LOCATION_KEY, location);
}

/** Extra morphology rules that the user switched off. All extra rules are on by default. */
export function loadDisabledExtraRules(): string[] {
  const parsed = readJson(MORPH_EXTRA_OFF_KEY);
  if (!Array.isArray(parsed)) return [];
  const valid = new Set(EXTRA_MORPHOLOGY_SWITCHES.map((item) => item.id));
  return Array.from(new Set(parsed.filter((item): item is string => typeof item === 'string' && valid.has(item))));
}

export function saveDisabledExtraRules(ids: string[]) {
  writeJson(MORPH_EXTRA_OFF_KEY, ids);
}

/** Normalizes an unknown value into a valid SearchOptions. */
export function normalizeSearchOptions(parsed: unknown): SearchOptions {
  if (!parsed || typeof parsed !== 'object') {
    return { ...DEFAULT_SEARCH_OPTIONS };
  }
  const { wordTypes, exclude } = parsed as Partial<SearchOptions>;
  const valid = new Set<string>(WORD_TYPE_IDS);
  const types = Array.isArray(wordTypes)
    ? Array.from(new Set(wordTypes.filter((item) => typeof item === 'string' && valid.has(item))))
    : [];
  const validExclude = new Set<string>(SEARCH_EXCLUSION_IDS);
  const exclusions = Array.isArray(exclude)
    ? Array.from(new Set(exclude.filter((item) => typeof item === 'string' && validExclude.has(item))))
    : [];
  const clamp = (n: unknown, min: number, max: number) =>
    typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : null;
  let surahStart = clamp((parsed as any).surahStart, 1, 114);
  let surahEnd = clamp((parsed as any).surahEnd, 1, 114);
  if (surahStart !== null && surahEnd !== null && surahStart > surahEnd) {
    const tmp = surahStart; surahStart = surahEnd; surahEnd = tmp;
  }
  let juzStart = clamp((parsed as any).juzStart, 1, 30);
  let juzEnd = clamp((parsed as any).juzEnd, 1, 30);
  if (juzStart !== null && juzEnd !== null && juzStart > juzEnd) {
    const tmp = juzStart; juzStart = juzEnd; juzEnd = tmp;
  }
  const maxWordGapRaw = (parsed as any).maxWordGap;
  const maxWordGap =
    maxWordGapRaw === null || maxWordGapRaw === undefined
      ? null
      : (typeof maxWordGapRaw === 'number' && Number.isFinite(maxWordGapRaw)
          ? Math.min(9, Math.max(0, Math.round(maxWordGapRaw)))
          : null);
  const matchMode =
    (parsed as any).matchMode === 'contains' || (parsed as any).matchMode === 'root' || (parsed as any).matchMode === 'lemma'
      ? (parsed as any).matchMode
      : 'exact';
  const revelation =
    (parsed as any).revelation === 'meccan' || (parsed as any).revelation === 'medinan'
      ? (parsed as any).revelation
      : 'all';
  return {
    matchMode,
    wordTypes: types,
    exclude: exclusions,
    revelation,
    surahStart,
    surahEnd,
    juzStart,
    juzEnd,
    orderedPhrase: (parsed as any).orderedPhrase === true,
    maxWordGap,
    includeOpeningBasmala: (parsed as any).includeOpeningBasmala === true,
  };
}

/** Search match mode, word-type filters and exclusions. Defaults to the full-word matcher. */
export function loadSearchOptions(): SearchOptions {
  return normalizeSearchOptions(readJson(SEARCH_OPTIONS_KEY));
}

export function saveSearchOptions(options: SearchOptions) {
  writeJson(SEARCH_OPTIONS_KEY, options);
}

/** Max number of results returned by an in-book search. null = unlimited. */
export function loadInBookSearchLimit(): number | null {
  const raw = readJson(IN_BOOK_SEARCH_LIMIT_KEY);
  if (raw === null) return DEFAULT_IN_BOOK_SEARCH_LIMIT;
  if (raw === 'unlimited') return null;
  const n = typeof raw === 'number' ? raw : (typeof raw === 'string' ? Number(raw) : NaN);
  if (!Number.isFinite(n)) return DEFAULT_IN_BOOK_SEARCH_LIMIT;
  if (n <= 0) return null;
  return Math.min(500, Math.max(1, Math.round(n)));
}

export function saveInBookSearchLimit(limit: number | null) {
  if (limit === null) writeJson(IN_BOOK_SEARCH_LIMIT_KEY, 0);
  else writeJson(IN_BOOK_SEARCH_LIMIT_KEY, Math.min(500, Math.max(1, Math.round(limit))));
}

/** Max number of results returned by the all-books search. null = unlimited. */
export function loadAllBooksSearchLimit(): number | null {
  const raw = readJson(ALL_BOOKS_SEARCH_LIMIT_KEY);
  if (raw === null) return DEFAULT_ALL_BOOKS_SEARCH_LIMIT;
  if (raw === 'unlimited') return null;
  const n = typeof raw === 'number' ? raw : (typeof raw === 'string' ? Number(raw) : NaN);
  if (!Number.isFinite(n)) return DEFAULT_ALL_BOOKS_SEARCH_LIMIT;
  if (n <= 0) return null;
  return Math.min(500, Math.max(1, Math.round(n)));
}

export function saveAllBooksSearchLimit(limit: number | null) {
  if (limit === null) writeJson(ALL_BOOKS_SEARCH_LIMIT_KEY, 0);
  else writeJson(ALL_BOOKS_SEARCH_LIMIT_KEY, Math.min(500, Math.max(1, Math.round(limit))));
}

export function loadPerBookSearchLimit(): number | null {
  const raw = readJson(PER_BOOK_SEARCH_LIMIT_KEY);
  if (raw === null) return DEFAULT_PER_BOOK_SEARCH_LIMIT;
  if (raw === 'unlimited') return null;
  const n = typeof raw === 'number' ? raw : (typeof raw === 'string' ? Number(raw) : NaN);
  if (!Number.isFinite(n)) return DEFAULT_PER_BOOK_SEARCH_LIMIT;
  if (n <= 0) return null;
  return Math.min(500, Math.max(1, Math.round(n)));
}

export function savePerBookSearchLimit(limit: number | null) {
  if (limit === null) writeJson(PER_BOOK_SEARCH_LIMIT_KEY, 0);
  else writeJson(PER_BOOK_SEARCH_LIMIT_KEY, Math.min(500, Math.max(1, Math.round(limit))));
}
