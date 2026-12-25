import rawData from '../data/quran.json';
import type { QuranData } from '../types';
import {
  ALLAH_FORMS,
  DEFAULT_SEARCH_OPTIONS,
  exclusionTypeMask,
  isPronounQueryTerm,
  normalizeArabic,
  queryTerms,
  registerCorpusToken,
  rawWordTypeMask,
  registerWordSurface,
  termWordForms,
  tokenMatchesSearchTerm,
  tokenizeArabic,
  tokenMatchesTerm,
  tokenWordForms,
  wordTypeMask,
} from './arabic';
import type { SearchMatchMode, SearchOptions } from './arabic';

export const quran = rawData as unknown as QuranData;

export interface CorpusAyah {
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  text: string;
  /** Imla'i script, used to align search highlights with the Uthmani text. */
  simple: string;
  tokens: string[];
  /** Word-type bit mask for each token, parallel to tokens. */
  tokenTypeMasks: number[];
  /** Juz number (1-30) for this ayah. */
  juzNumber: number;
}

export interface WordAyahOccurrence {
  ayah: CorpusAyah;
  /** How many times the word appears inside this single ayah. */
  count: number;
}

export interface WordSurahCount {
  surahNumber: number;
  surahName: string;
  count: number;
}

export interface WordFormCount {
  word: string;
  count: number;
}

export interface WordInfo {
  /** The normalized form of the word. */
  word: string;
  count: number;
  ayahs: WordAyahOccurrence[];
  surahs: WordSurahCount[];
  /** The written forms that make up this count, such as «الرحمن» and «للرحمن». */
  forms: WordFormCount[];
}

export interface Corpus {
  ayahs: CorpusAyah[];
  wordIndex: Map<string, WordInfo>;
  rankedWords: WordInfo[];
  totalWords: number;
  uniqueWords: number;
  /** Bit mask of word types for each normalized token (OR of all occurrences). */
  tokenTypeMask: Map<string, number>;
}

interface WordAccumulator {
  word: string;
  count: number;
  ayahMap: Map<string, WordAyahOccurrence>;
  surahCounts: Map<number, number>;
}

function buildCorpus(): Corpus {
  const surahs = quran.surahs;
  const JUZ_STARTS: Array<[number, number]> = [
    [1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148], [5, 82], [6, 111],
    [7, 88], [8, 41], [9, 93], [11, 6], [12, 53], [15, 1], [17, 1], [18, 75],
    [21, 1], [23, 1], [25, 21], [27, 56], [29, 46], [33, 31], [36, 28], [39, 32],
    [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1],
  ];
  const juzStartIds = JUZ_STARTS.map(([s, a]) => {
    const surah = surahs[s - 1];
    const ayah = surah ? surah.ayahs.find((x) => x.n === a) : undefined;
    return ayah ? ayah.id : 0;
  });
  const juzForGlobalId = (id: number): number => {
    let juz = 1;
    for (let i = 0; i < juzStartIds.length; i += 1) {
      if (id >= juzStartIds[i]) juz = i + 1;
      else break;
    }
    return juz;
  };
  const ayahs: CorpusAyah[] = [];
  const wordIndex = new Map<string, WordInfo>();
  const accumulators = new Map<string, WordAccumulator>();
  // Register every written word first, so word-type checks can use all stems.
  for (const surah of surahs) {
    for (const ayah of surah.ayahs) {
      for (const part of ayah.simple.split(/\s+/)) {
        registerWordSurface(part);
        registerCorpusToken(part);
      }
    }
  }
  for (const surah of surahs) {
    for (const ayah of surah.ayahs) {
      const key = `${surah.number}:${ayah.n}`;
      const rawWords = ayah.simple.split(/\s+/).filter((part) => normalizeArabic(part).length > 0);
      const entry: CorpusAyah = {
        surahNumber: surah.number,
        surahName: surah.name,
        ayahNumber: ayah.n,
        text: ayah.text,
        simple: ayah.simple,
        tokens: tokenizeArabic(ayah.simple),
        tokenTypeMasks: rawWords.map((part) => rawWordTypeMask(part)),
        juzNumber: juzForGlobalId(ayah.id),
      };
      ayahs.push(entry);

      for (const token of entry.tokens) {
        let acc = accumulators.get(token);
        if (!acc) {
          acc = { word: token, count: 0, ayahMap: new Map(), surahCounts: new Map() };
          accumulators.set(token, acc);
        }
        acc.count += 1;
        acc.surahCounts.set(surah.number, (acc.surahCounts.get(surah.number) ?? 0) + 1);
        const occurrence = acc.ayahMap.get(key);
        if (occurrence) occurrence.count += 1;
        else acc.ayahMap.set(key, { ayah: entry, count: 1 });
      }
    }
  }

  let totalWords = 0;
  for (const [word, acc] of accumulators) {
    totalWords += acc.count;
    const surahsForWord: WordSurahCount[] = Array.from(acc.surahCounts.entries())
      .map(([surahNumber, count]) => ({
        surahNumber,
        surahName: surahs[surahNumber - 1].name,
        count,
      }))
      .sort((a, b) => b.count - a.count || a.surahNumber - b.surahNumber);
    wordIndex.set(word, {
      word,
      count: acc.count,
      ayahs: Array.from(acc.ayahMap.values()),
      surahs: surahsForWord,
      forms: [{ word, count: acc.count }],
    });
  }

  const rankedWords = Array.from(wordIndex.values()).sort(
    (a, b) => b.count - a.count || a.word.localeCompare(b.word, 'ar'),
  );

  const tokenTypeMask = new Map<string, number>();
  for (const ayah of ayahs) {
    ayah.tokens.forEach((token, index) => {
      const mask = ayah.tokenTypeMasks[index] ?? 0;
      tokenTypeMask.set(token, (tokenTypeMask.get(token) ?? 0) | mask);
    });
  }

  return {
    ayahs,
    wordIndex,
    rankedWords,
    totalWords,
    uniqueWords: wordIndex.size,
    tokenTypeMask,
  };
}

export const corpus: Corpus = buildCorpus();

/**
 * Word statistics that use the same matching rule as search. The count, the
 * ayahs and the surahs agree with the search summary for the same word.
 */
export function searchWordInfo(rawTerm: string, options: SearchOptions = DEFAULT_SEARCH_OPTIONS): WordInfo | null {
  const terms = queryTerms(rawTerm);
  if (terms.length !== 1) return null;
  const term = terms[0];
  const selectedMask = wordTypeMask(options.wordTypes ?? []);
  const excludedMask = exclusionTypeMask(options.exclude ?? []);
  // Precedence: exclusion wins over inclusion (both must pass).
  const typeAllows = (mask: number) =>
    (selectedMask === 0 || (mask & selectedMask) !== 0) &&
    (excludedMask === 0 || (mask & excludedMask) === 0);

  const ayahs: WordAyahOccurrence[] = [];
  const formCounts = new Map<string, number>();
  const surahCounts = new Map<number, number>();
  let total = 0;

  for (const ayah of corpus.ayahs) {
    let count = 0;
    for (const token of ayah.tokens) {
      if (!tokenMatchesTerm(token, term)) continue;
      const mask = corpus.tokenTypeMask.get(token) ?? 0;
      if (!typeAllows(mask)) continue;
      count += 1;
      formCounts.set(token, (formCounts.get(token) ?? 0) + 1);
    }
    if (count === 0) continue;
    total += count;
    ayahs.push({ ayah, count });
    surahCounts.set(ayah.surahNumber, (surahCounts.get(ayah.surahNumber) ?? 0) + count);
  }

  if (total === 0) return null;

  const surahs: WordSurahCount[] = Array.from(surahCounts.entries())
    .map(([surahNumber, count]) => ({
      surahNumber,
      surahName: quran.surahs[surahNumber - 1].name,
      count,
    }))
    .sort((a, b) => b.count - a.count || a.surahNumber - b.surahNumber);
  const forms: WordFormCount[] = Array.from(formCounts.entries())
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, 'ar'));

  return { word: term, count: total, ayahs, surahs, forms };
}

export interface TermCountSummary {
  /** The normalized single-word term. */
  word: string;
  occurrences: number;
  ayahs: number;
  surahs: number;
}

/**
 * Counts occurrences, ayahs and surahs for single-word terms with the same
 * matcher as search and word statistics. It reads the word index, so it is
 * fast enough to compare several rule settings in one screen.
 */
export function countTermsInCorpus(
  rawTerms: string[],
  options?:
    | SearchOptions
    | number
    | {
        selectedMask?: number;
        excludedMask?: number;
        includeOpeningBasmala?: boolean;
        matchMode?: 'exact' | 'contains' | 'root' | 'lemma';
      },
  excludedMaskArg?: number,
): TermCountSummary[] {
  let selectedMask = 0;
  let excludedMask = 0;
  let includeOpeningBasmala = false;
  let matchMode: 'exact' | 'contains' = 'exact';
  if (typeof options === 'number') {
    selectedMask = options;
    excludedMask = excludedMaskArg ?? 0;
  } else if (options) {
    if ('wordTypes' in options || 'matchMode' in options) {
      const searchOptions = options as SearchOptions;
      selectedMask = wordTypeMask(searchOptions.wordTypes ?? []);
      excludedMask = exclusionTypeMask(searchOptions.exclude ?? []);
      includeOpeningBasmala = searchOptions.includeOpeningBasmala === true;
      matchMode = searchOptions.matchMode === 'contains' ? 'contains' : 'exact';
    } else {
      const bitmaskOptions = options as {
        selectedMask?: number;
        excludedMask?: number;
        includeOpeningBasmala?: boolean;
        matchMode?: 'exact' | 'contains' | 'root' | 'lemma';
      };
      selectedMask = bitmaskOptions.selectedMask ?? 0;
      excludedMask = bitmaskOptions.excludedMask ?? 0;
      includeOpeningBasmala = bitmaskOptions.includeOpeningBasmala === true;
      matchMode = bitmaskOptions.matchMode === 'contains' ? 'contains' : 'exact';
    }
  }
  // Precedence: exclusion wins over inclusion (both must pass).
  const typeAllows = (mask: number) =>
    (selectedMask === 0 || (mask & selectedMask) !== 0) &&
    (excludedMask === 0 || (mask & excludedMask) === 0);

  const accumulators = rawTerms.map((raw) => {
    const terms = queryTerms(raw);
    return {
      term: terms.length === 1 ? terms[0] : normalizeArabic(raw),
      occurrences: 0,
      ayahKeys: new Set<string>(),
      surahs: new Set<number>(),
    };
  });

  for (const ayah of corpus.ayahs) {
    const basmalaAyah = ayah.surahNumber === 1 && ayah.ayahNumber === 1;
    if (!includeOpeningBasmala && basmalaAyah) continue;
    for (let index = 0; index < ayah.tokens.length; index += 1) {
      const token = ayah.tokens[index];
      const mask = ayah.tokenTypeMasks[index] ?? 0;
      if (!typeAllows(mask)) continue;
      for (const acc of accumulators) {
        if (!tokenMatchesSearchTerm(token, acc.term, matchMode)) continue;
        acc.occurrences += 1;
        acc.ayahKeys.add(`${ayah.surahNumber}:${ayah.ayahNumber}`);
        acc.surahs.add(ayah.surahNumber);
      }
    }
  }

  return accumulators.map((acc) => ({
    word: acc.term,
    occurrences: acc.occurrences,
    ayahs: acc.ayahKeys.size,
    surahs: acc.surahs.size,
  }));
}

export interface FrequentWord {
  /** Normalized word shown in the table. */
  word: string;
  /** Occurrences counted with the same matcher as search. */
  count: number;
}

/**
 * Most frequent words using the same matcher as search. A written form that is
 * only an affixed shape of a shorter written word is folded into that word, so
 * the count in a row equals the search count for its word.
 */
export function buildFrequentWords(options: SearchOptions = DEFAULT_SEARCH_OPTIONS): FrequentWord[] {
  const selectedMask = wordTypeMask(options.wordTypes ?? []);
  const excludedMask = exclusionTypeMask(options.exclude ?? []);
  // Precedence: exclusion wins over inclusion (both must pass).
  const typeAllows = (mask: number) =>
    (selectedMask === 0 || (mask & selectedMask) !== 0) &&
    (excludedMask === 0 || (mask & excludedMask) === 0);
  const wordIndex = corpus.wordIndex;
  const headWords = new Set<string>();
  for (const word of wordIndex.keys()) {
    const wordMask = corpus.tokenTypeMask.get(word) ?? 0;
    if (!typeAllows(wordMask)) continue;
    // Forms of «الله» with attached particles belong with «الله».
    if (word === 'الله') {
      headWords.add(word);
      continue;
    }
    if (ALLAH_FORMS.has(word)) continue;
    let isVariant = false;
    for (const form of tokenWordForms(word)) {
      if (form === word || !wordIndex.has(form)) continue;
      if (form.length < word.length || (form.length === word.length && form < word)) {
        isVariant = true;
        break;
      }
    }
    if (!isVariant) headWords.add(word);
  }

  const countByHead = new Map<string, number>();
  /** Occurrences matched because the head word itself is one of the token's forms. */
  const directByHead = new Map<string, number>();
  for (const head of headWords) {
    countByHead.set(head, 0);
    directByHead.set(head, 0);
  }

  // Inverted map: a form in a head's query forms -> heads that can match it.
  const headsByForm = new Map<string, string[]>();
  for (const head of headWords) {
    if (head === 'الله') continue;
    for (const form of termWordForms(head)) {
      const list = headsByForm.get(form) ?? [];
      list.push(head);
      headsByForm.set(form, list);
    }
  }
  // A pronoun suffix query like «هم» matches words that end with it even when
  // that suffix is not one of their word forms.
  const pronounHeads = Array.from(headWords).filter(
    (head) => head !== 'الله' && isPronounQueryTerm(head),
  );

  for (const info of wordIndex.values()) {
    // «اللهم» does not match any other query term.
    if (info.word === 'اللهم') continue;
    if (!typeAllows(corpus.tokenTypeMask.get(info.word) ?? 0)) continue;
    if (ALLAH_FORMS.has(info.word)) {
      countByHead.set('الله', (countByHead.get('الله') ?? 0) + info.count);
      directByHead.set('الله', (directByHead.get('الله') ?? 0) + info.count);
    }
    const forms = tokenWordForms(info.word);
    const matched = new Set<string>();
    for (const form of forms) {
      for (const head of headsByForm.get(form) ?? []) matched.add(head);
    }
    for (const head of matched) {
      countByHead.set(head, (countByHead.get(head) ?? 0) + info.count);
      if (forms.has(head)) directByHead.set(head, (directByHead.get(head) ?? 0) + info.count);
    }
    for (const head of pronounHeads) {
      if (matched.has(head)) continue;
      if (tokenMatchesTerm(info.word, head)) {
        countByHead.set(head, (countByHead.get(head) ?? 0) + info.count);
      }
    }
  }

  const keepWords = new Set<string>(['الله', ...pronounHeads]);
  return Array.from(countByHead.entries())
    // A head is kept when most of its matches are its own forms. This drops
    // query side effects of prefix and suffix stripping, such as «بعلها»
    // matching «على» through «عل», or «ذله» matching «ذلك» through «ذل».
    .filter(([word, count]) => {
      if (count === 0) return false;
      if (keepWords.has(word)) return true;
      const direct = directByHead.get(word) ?? 0;
      return direct * 2 >= count;
    })
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, 'ar'));
}

export interface CorpusTotals {
  totalWords: number;
  uniqueWords: number;
}

/** Word totals after the word-type filters and exclusions of the search options. */
export function countCorpusTotals(options: SearchOptions = DEFAULT_SEARCH_OPTIONS): CorpusTotals {
  const selectedMask = wordTypeMask(options.wordTypes ?? []);
  const excludedMask = exclusionTypeMask(options.exclude ?? []);
  if (selectedMask === 0 && excludedMask === 0) {
    return { totalWords: corpus.totalWords, uniqueWords: corpus.uniqueWords };
  }
  // Precedence: exclusion wins over inclusion (both must pass).
  const typeAllows = (mask: number) =>
    (selectedMask === 0 || (mask & selectedMask) !== 0) &&
    (excludedMask === 0 || (mask & excludedMask) === 0);
  let totalWords = 0;
  let uniqueWords = 0;
  for (const info of corpus.wordIndex.values()) {
    if (!typeAllows(corpus.tokenTypeMask.get(info.word) ?? 0)) continue;
    totalWords += info.count;
    uniqueWords += 1;
  }
  return { totalWords, uniqueWords };
}

export interface SearchResult {
  ayah: CorpusAyah;
}

export interface SearchResponse {
  normalizedQuery: string;
  terms: string[];
  exactWord: WordInfo | null;
  total: number;
  /** How many times the searched word occurs in the matched ayahs. */
  occurrences: number;
  /** How many surahs hold the matched ayahs. */
  surahCount: number;
  /** True when at least one query term occurs in the basmalah. */
  touchesBasmalah: boolean;
  /** Optional notice when a matching mode falls back (e.g. root data absent). */
  modeNotice: string | null;
  results: SearchResult[];
}

/** Normalized words of «بسم الله الرحمن الرحيم». */
const BISMILLAH_TOKENS = tokenizeArabic('بسم الله الرحمن الرحيم');

/**
 * Finds every ayah where all query terms occur. In exact mode it uses the
 * morphology rules for attached prefixes and suffixes, so «من» matches «ومن»
 * and «منهم», but not «الرحمن». In contains mode any part of a word matches.
 * Word-type filters restrict the matching words. With no query and one or
 * more selected types, it lists all ayahs that hold a word of those types.
 */
export function searchCorpus(
  rawQuery: string,
  options: SearchOptions = DEFAULT_SEARCH_OPTIONS,
): SearchResponse {
  const terms = queryTerms(rawQuery);
  const normalizedQuery = terms.join(' ');
  const selectedMask = wordTypeMask(options.wordTypes ?? []);
  const excludedMask = exclusionTypeMask(options.exclude ?? []);
  const matchMode: SearchMatchMode =
    options.matchMode === 'contains' || options.matchMode === 'root' || options.matchMode === 'lemma'
      ? options.matchMode
      : 'exact';
  const effectiveMode: 'exact' | 'contains' =
    matchMode === 'contains' ? 'contains' : 'exact';
  const categoryOnly = terms.length === 0 && selectedMask !== 0;

  const modeNotice =
    matchMode === 'root' || matchMode === 'lemma'
      ? 'بيانات الجذور واللّمّات غير متوفرة في هذه النسخة؛ تم استخدام المطابقة الصرفية.'
      : null;

  if (terms.length === 0 && !categoryOnly) {
    return {
      normalizedQuery,
      terms,
      exactWord: null,
      total: 0,
      occurrences: 0,
      surahCount: 0,
      touchesBasmalah: false,
      results: [],
      modeNotice,
    };
  }

  // Precedence: exclusion wins over inclusion (both must pass).
  const typeAllows = (mask: number) =>
    (selectedMask === 0 || (mask & selectedMask) !== 0) &&
    (excludedMask === 0 || (mask & excludedMask) === 0);

  const tokenHit = (token: string, mask: number, term: string) =>
    typeAllows(mask) && tokenMatchesSearchTerm(token, term, effectiveMode);

  const inScope = (ayah: CorpusAyah): boolean => {
    const surah = quran.surahs[ayah.surahNumber - 1];
    if (options.revelation === 'meccan' && surah?.revelation !== 'مكية') return false;
    if (options.revelation === 'medinan' && surah?.revelation !== 'مدنية') return false;
    if (options.surahStart !== null && ayah.surahNumber < options.surahStart) return false;
    if (options.surahEnd !== null && ayah.surahNumber > options.surahEnd) return false;
    if (options.juzStart !== null && ayah.juzNumber < options.juzStart) return false;
    if (options.juzEnd !== null && ayah.juzNumber > options.juzEnd) return false;
    return true;
  };

  const touchesBasmalah =
    !categoryOnly &&
    terms.some((term) =>
      BISMILLAH_TOKENS.some((word) => tokenMatchesSearchTerm(word, term, effectiveMode)),
    );

  // Proximity check for multi-word ordered phrases.
  const positionsOf = (ayah: CorpusAyah, term: string): number[] => {
    const out: number[] = [];
    ayah.tokens.forEach((token, index) => {
      const mask = ayah.tokenTypeMasks[index] ?? 0;
      if (tokenHit(token, mask, term)) out.push(index);
    });
    return out;
  };

  const orderedPhraseMatches = (ayah: CorpusAyah): boolean => {
    if (terms.length <= 1) return true;
    const termPositions = terms.map((term) => positionsOf(ayah, term));
    if (termPositions.some((positions) => positions.length === 0)) return false;
    const maxGap = options.maxWordGap; // null = unlimited
    // Backtracking search for an increasing sequence of positions.
    const search = (termIndex: number, prevPos: number): boolean => {
      if (termIndex === terms.length) return true;
      for (const pos of termPositions[termIndex]) {
        if (termIndex > 0) {
          if (pos <= prevPos) continue;
          if (maxGap !== null && pos - prevPos - 1 > maxGap) continue;
        }
        if (search(termIndex + 1, pos)) return true;
      }
      return false;
    };
    return search(0, -1);
  };

  const results: SearchResult[] = [];
  const surahs = new Set<number>();
  let occurrences = 0;
  for (const ayah of corpus.ayahs) {
    if (!inScope(ayah)) continue;
    const masks = ayah.tokenTypeMasks;
    if (categoryOnly) {
      if (!masks.some((mask) => typeAllows(mask))) continue;
      results.push({ ayah });
      surahs.add(ayah.surahNumber);
      const basmalaAyah = ayah.surahNumber === 1 && ayah.ayahNumber === 1;
      for (const mask of masks) {
        if (!options.includeOpeningBasmala && basmalaAyah) continue;
        if (typeAllows(mask)) occurrences += 1;
      }
      continue;
    }
    const allPresent = terms.every((term) =>
      ayah.tokens.some((token, index) => tokenHit(token, masks[index], term)),
    );
    if (!allPresent) continue;
    if (options.orderedPhrase && terms.length > 1 && !orderedPhraseMatches(ayah)) continue;

    results.push({ ayah });
    surahs.add(ayah.surahNumber);
    const basmalaAyah = ayah.surahNumber === 1 && ayah.ayahNumber === 1;
    for (let index = 0; index < ayah.tokens.length; index += 1) {
      if (!options.includeOpeningBasmala && basmalaAyah) continue;
      if (terms.some((term) => tokenHit(ayah.tokens[index], masks[index], term))) occurrences += 1;
    }
  }

  const exactWord =
    terms.length === 1 && matchMode === 'exact' && selectedMask === 0 && excludedMask === 0
      ? corpus.wordIndex.get(terms[0]) ?? null
      : null;

  return {
    normalizedQuery,
    terms,
    exactWord,
    total: results.length,
    occurrences,
    surahCount: surahs.size,
    touchesBasmalah,
    results,
    modeNotice,
  };
}
