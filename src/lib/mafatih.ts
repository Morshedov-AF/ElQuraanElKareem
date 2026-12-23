export interface MafatihChapterRow {
  type: 'chapter';
  title: string;
}

export interface MafatihEntryRow {
  type: 'entry';
  title: string;
  page: number;
}

export type MafatihTocRow = MafatihChapterRow | MafatihEntryRow;

/** One entry of the table of contents with the chapter that holds it. */
export interface MafatihIndexEntry {
  id: number;
  title: string;
  page: number;
  chapter: string;
}

export interface MafatihChapterGroup {
  title: string;
  entries: MafatihIndexEntry[];
}

export interface MafatihBook {
  title: string;
  author: string;
  source: string;
  version?: string;
  updateNotes?: string;
  startPage: number;
  endPage: number;
  toc: MafatihTocRow[];
  pages: Record<string, string[]>;
}

export type MafatihBookSource = 'mafatih' | 'nahj';

const BASE_URL = import.meta.env?.BASE_URL ?? '/';
const BOOK_URLS: Record<MafatihBookSource, string> = {
  mafatih: `${BASE_URL}mafatih/book.json`,
  nahj: `${BASE_URL}nahj/book.json`,
};
const cachedBooks: Partial<Record<MafatihBookSource, MafatihBook>> = {};
const pendingBooks: Partial<Record<MafatihBookSource, Promise<MafatihBook>>> = {};

const BOOK_CACHE = 'sakina-books';

/** Loads a bundled book once and keeps it for the session. */
export async function fetchMafatihBook(
  source: MafatihBookSource = 'mafatih',
  signal?: AbortSignal,
): Promise<MafatihBook> {
  const cached = cachedBooks[source];
  if (cached) return cached;
  if (!pendingBooks[source]) {
    const url = BOOK_URLS[source];
    const clearPending = () => {
      pendingBooks[source] = undefined;
    };
    signal?.addEventListener('abort', clearPending, { once: true });
    pendingBooks[source] = (async () => {
      try {
        const response = await fetch(url, { signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const clone = response.clone();
        const book = (await response.json()) as MafatihBook;
        cachedBooks[source] = book;
        try {
          const cache = await caches.open(BOOK_CACHE);
          await cache.put(url, clone);
        } catch {
          // Caching is optional; the book still works this session.
        }
        return book;
      } catch (error) {
        if (signal?.aborted) throw error;
        try {
          const cache = await caches.open(BOOK_CACHE);
          const cachedResponse = await cache.match(url);
          if (cachedResponse) {
            const book = (await cachedResponse.json()) as MafatihBook;
            cachedBooks[source] = book;
            return book;
          }
        } catch {
          // Ignore cache errors and rethrow the original error.
        }
        throw error;
      }
    })().finally(() => {
      signal?.removeEventListener('abort', clearPending);
      pendingBooks[source] = undefined;
    });
  }
  const book = await pendingBooks[source]!;
  if (signal?.aborted) throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
  return book;
}

/** Groups the table of contents under its top-level chapter headers. */
export function buildMafatihIndex(toc: MafatihTocRow[]): MafatihChapterGroup[] {
  const groups: MafatihChapterGroup[] = [];
  let current: MafatihChapterGroup | null = null;
  let id = 0;
  for (const row of toc) {
    if (row.type === 'chapter') {
      current = { title: row.title, entries: [] };
      groups.push(current);
      continue;
    }
    if (!current) {
      current = { title: 'المقدمات والسور', entries: [] };
      groups.push(current);
    }
    id += 1;
    current.entries.push({ id, title: row.title, page: row.page, chapter: current.title });
  }
  return groups;
}

/** Search hit inside the book: a table-of-contents title or a book page text. */
export interface MafatihSearchResult {
  page: number;
  title: string;
  chapter: string;
  kind: 'title' | 'text';
  snippet?: string;
}

/** Removes diacritics and folds letter variants for Arabic text search. */
export function normalizeArabic(text: string): { text: string; map: number[] } {
  let out = '';
  const map: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/.test(ch)) continue;
    let folded = ch;
    if ('أإآٱ'.includes(ch)) folded = 'ا';
    else if (ch === 'ى') folded = 'ي';
    else if (ch === 'ة') folded = 'ه';
    else if (ch === 'ؤ') folded = 'و';
    else if (ch === 'ئ') folded = 'ي';
    else if (ch === 'ک') folded = 'ك';
    else if (ch === 'ی') folded = 'ي';
    folded = folded.toLowerCase();
    for (const c of folded) {
      out += c;
      map.push(i);
    }
  }
  return { text: out, map };
}

/** Makes a short text window around the first match of the folded query. */
function makeSnippet(text: string, folded: string): string | undefined {
  const norm = normalizeArabic(text);
  const at = norm.text.indexOf(folded);
  if (at < 0) return undefined;
  const start = norm.map[Math.max(0, at - 45)] ?? 0;
  const end = norm.map[Math.min(norm.text.length - 1, at + folded.length + 75)] ?? text.length - 1;
  const slice = text.slice(start, end + 1).trim();
  const prefix = start > 0 ? '… ' : '';
  const suffix = end < text.length - 1 ? ' …' : '';
  return `${prefix}${slice}${suffix}`;
}

/** Returns original-text ranges that match the query, ignoring diacritics/letter variants. */
export function getHighlightRanges(text: string, query: string): [number, number][] {
  const q = normalizeArabic(query.trim()).text.replace(/\s+/g, ' ').trim();
  if (q.length < 2) return [];
  const norm = normalizeArabic(text);
  let collapsed = '';
  const map: number[] = [];
  let prevSpace = false;
  for (let i = 0; i < norm.text.length; i += 1) {
    const ch = norm.text[i];
    if (/\s/.test(ch)) {
      if (prevSpace) continue;
      collapsed += ' ';
      map.push(norm.map[i]);
      prevSpace = true;
    } else {
      collapsed += ch;
      map.push(norm.map[i]);
      prevSpace = false;
    }
  }
  const ranges: [number, number][] = [];
  let idx = 0;
  while (true) {
    const found = collapsed.indexOf(q, idx);
    if (found === -1) break;
    const startOrig = map[found];
    const endOrig = map[found + q.length - 1];
    ranges.push([startOrig, endOrig + 1]);
    idx = found + Math.max(1, q.length);
  }
  const merged: [number, number][] = [];
  for (const r of ranges.sort((a, b) => a[0] - b[0])) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([r[0], r[1]]);
  }
  return merged;
}

/** Finds TOC titles and page texts that match the query. */
export function searchMafatihBook(
  book: MafatihBook,
  index: MafatihChapterGroup[],
  query: string,
  limit = 60,
): MafatihSearchResult[] {
  const folded = normalizeArabic(query.trim()).text.replace(/\s+/g, ' ');
  if (folded.length < 2) return [];
  const results: MafatihSearchResult[] = [];

  for (const group of index) {
    for (const entry of group.entries) {
      if (results.length >= limit) return results;
      if (normalizeArabic(entry.title).text.replace(/\s+/g, ' ').includes(folded)) {
        results.push({
          page: entry.page,
          title: entry.title,
          chapter: group.title,
          kind: 'title',
        });
      }
    }
  }

  for (let p = book.startPage; p <= book.endPage; p += 1) {
    if (results.length >= limit) break;
    const paragraphs = book.pages[String(p)];
    if (!paragraphs || paragraphs.length === 0) continue;
    const full = paragraphs.join(' ');
    const snippet = makeSnippet(full, folded);
    if (!snippet) continue;
    const located = locateMafatihPage(book.toc, p);
    results.push({
      page: p,
      title: located.title,
      chapter: located.chapter,
      kind: 'text',
      snippet,
    });
  }
  return results;
}

/** A search hit that also names the book it came from. */
export interface CrossMafatihSearchResult extends MafatihSearchResult {
  source: MafatihBookSource;
  bookTitle: string;
}

/** Searches both bundled books and labels each hit with its book. */
export async function searchMafatihBooks(
  query: string,
  limit = 60,
): Promise<CrossMafatihSearchResult[]> {
  const folded = normalizeArabic(query.trim()).text.replace(/\s+/g, ' ');
  if (folded.length < 2) return [];
  const results: CrossMafatihSearchResult[] = [];
  const perBook = Math.max(10, Math.floor(limit / 2));
  for (const source of ['mafatih', 'nahj'] as MafatihBookSource[]) {
    if (results.length >= limit) break;
    const book = await fetchMafatihBook(source);
    const index = buildMafatihIndex(book.toc);
    const found = searchMafatihBook(book, index, query, perBook);
    for (const item of found) {
      if (results.length >= limit) break;
      results.push({ ...item, source, bookTitle: book.title });
    }
  }
  return results;
}

/** Finds the page's subheader and the chapter that holds it. */
export function locateMafatihPage(
  toc: MafatihTocRow[],
  page: number,
): { chapter: string; title: string } {
  let chapter = '';
  let title = '';
  for (const row of toc) {
    if (row.type === 'chapter') {
      chapter = row.title;
      continue;
    }
    if (row.page > page) break;
    title = row.title;
  }
  return { chapter: chapter || 'مفاتيح الجنان', title: title || 'مفاتيح الجنان' };
}
