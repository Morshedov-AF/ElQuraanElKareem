import meta from '../data/mushaf-meta.json';
import { quran } from './corpus';
import type { RawAyah, RawSurah } from '../types';
import { toArabicDigits } from './arabic';

/** [Madani page 1..604, juz 1..30, hizb quarter 1..240] in global ayah order. */
type MushafRow = [page: number, juz: number, quarter: number];

const rows = meta as MushafRow[];

export interface MushafPage {
  /** Page number in the Madani mushaf (1..604). */
  page: number;
  ayahs: RawAyah[];
  juzs: number[];
  /** Hizb quarter numbers (1..240) that appear on this page. */
  quarters: number[];
}

/** Splits one surah into the mushaf pages its ayahs are printed on. */
export function buildSurahPages(surah: RawSurah): MushafPage[] {
  const pages: MushafPage[] = [];
  for (const ayah of surah.ayahs) {
    const [page, juz, quarter] = rows[ayah.id - 1];
    let entry = pages[pages.length - 1];
    if (!entry || entry.page !== page) {
      entry = { page, ayahs: [], juzs: [], quarters: [] };
      pages.push(entry);
    }
    entry.ayahs.push(ayah);
    if (!entry.juzs.includes(juz)) entry.juzs.push(juz);
    if (!entry.quarters.includes(quarter)) entry.quarters.push(quarter);
  }
  return pages;
}

/** Example: «جزء ١» or «جزء ١، ٢» when a page crosses a juz border. */
/** Returns the global ayah id (1..6236) of the first ayah printed on a Madani page. */
export function firstAyahOnMushafPage(page: number): number | null {
  if (page < 1 || page > 604) return null;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i][0] === page && (i === 0 || rows[i - 1][0] !== page)) return i + 1;
  }
  return null;
}

/** Maps a global ayah id to its surah number and ayah number. */
export function surahAyahForGlobal(globalAyah: number): { surah: number; ayah: number } | null {
  let count = 0;
  for (const surah of quran.surahs) {
    if (globalAyah <= count + surah.ayahs.length) {
      return { surah: surah.number, ayah: globalAyah - count };
    }
    count += surah.ayahs.length;
  }
  return null;
}

export function juzText(juzs: number[]): string {
  return `جزء ${toArabicDigits(juzs.join('، '))}`;
}

/** Example: «حزب ٢ * ربع ١، ٢» when a page covers two quarters of one hizb. */
export function quarterText(quarters: number[]): string {
  const hizbs = new Map<number, number[]>();
  for (const quarter of quarters) {
    const hizb = Math.ceil(quarter / 4);
    const rub = ((quarter - 1) % 4) + 1;
    const rubs = hizbs.get(hizb) ?? [];
    rubs.push(rub);
    hizbs.set(hizb, rubs);
  }
  return Array.from(hizbs, ([hizb, rubs]) => `حزب ${toArabicDigits(hizb)} * ربع ${toArabicDigits(rubs.join('، '))}`).join(
    ' — ',
  );
}
