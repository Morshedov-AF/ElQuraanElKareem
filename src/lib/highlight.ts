import {
  normalizeArabic,
  exclusionTypeMask,
  rawWordTypeMask,
  tokenMatchesSearchTerm,
  wordTypeMask,
} from './arabic';
import type { SearchExclusionId, SearchMatchMode, WordTypeId } from './arabic';

interface WordToken {
  normalized: string;
  /** Word form without weak letters, to align Uthmani and imla'i spelling. */
  skeleton: string;
}

export interface HighlightPart {
  text: string;
  hit: boolean;
}

function toToken(raw: string): WordToken {
  // In Uthmani script «وٰ» (waw with a small alef) writes the long alef of
  // words such as «الصلاة». Map it to alef before removing the marks.
  const normalized = normalizeArabic(raw.replace(/وٰ/g, 'ا'));
  return { normalized, skeleton: normalized.replace(/[اوي]/g, '') };
}

/** High score for two words that are the same word in different Arabic scripts. */
function matchScore(uthmani: WordToken, simple: WordToken): number {
  if (uthmani.normalized === simple.normalized) return 3;
  if (uthmani.skeleton && simple.skeleton && uthmani.skeleton === simple.skeleton) return 2;
  const shorter = Math.min(uthmani.normalized.length, simple.normalized.length);
  if (
    shorter >= 3 &&
    (uthmani.normalized.includes(simple.normalized) || simple.normalized.includes(uthmani.normalized))
  ) {
    return 1;
  }
  return 0;
}

/** Maps each simple-text word index to its word index in the Uthmani text. */
function alignWords(uthmani: WordToken[], simple: WordToken[]): Map<number, number> {
  const rows = uthmani.length;
  const cols = simple.length;
  const score = Array.from({ length: rows + 1 }, () => new Int16Array(cols + 1));
  const step = Array.from({ length: rows + 1 }, () => new Int8Array(cols + 1));

  for (let i = 1; i <= rows; i += 1) {
    score[i][0] = -i;
    step[i][0] = 1;
  }
  for (let j = 1; j <= cols; j += 1) {
    score[0][j] = -j;
    step[0][j] = 2;
  }

  for (let i = 1; i <= rows; i += 1) {
    for (let j = 1; j <= cols; j += 1) {
      const pair = score[i - 1][j - 1] + matchScore(uthmani[i - 1], simple[j - 1]);
      const skipUthmani = score[i - 1][j] - 1;
      const skipSimple = score[i][j - 1] - 1;
      if (pair >= skipUthmani && pair >= skipSimple) {
        score[i][j] = pair;
        step[i][j] = 0;
      } else if (skipUthmani >= skipSimple) {
        score[i][j] = skipUthmani;
        step[i][j] = 1;
      } else {
        score[i][j] = skipSimple;
        step[i][j] = 2;
      }
    }
  }

  const mapping = new Map<number, number>();
  let i = rows;
  let j = cols;
  while (i > 0 || j > 0) {
    const direction = i === 0 ? 2 : j === 0 ? 1 : step[i][j];
    if (direction === 0) {
      mapping.set(j - 1, i - 1);
      i -= 1;
      j -= 1;
    } else if (direction === 1) {
      i -= 1;
    } else {
      j -= 1;
    }
  }
  return mapping;
}

/**
 * Splits a verse into text parts and marks the Uthmani words that match the
 * search terms or the selected word types. Search matches the imla'i text,
 * so both scripts are aligned word by word before the mark is placed.
 */
export interface HighlightOptions {
  matchMode?: SearchMatchMode;
  wordTypes?: WordTypeId[];
  exclude?: SearchExclusionId[];
}

export function highlightMatches(
  text: string,
  simple: string,
  terms: string[],
  options: HighlightOptions = {},
): HighlightPart[] {
  const selectedMask = wordTypeMask(options.wordTypes ?? []);
  const excludedMask = exclusionTypeMask(options.exclude ?? []);
  const matchMode = options.matchMode === 'contains' ? 'contains' : 'exact';
  if (terms.length === 0 && selectedMask === 0) return [{ text, hit: false }];

  const uthmaniParts = text.split(/(\s+)/);
  const uthmaniTokens: WordToken[] = [];
  const wordAtPart = new Map<number, number>();

  uthmaniParts.forEach((part, partIndex) => {
    if (!part.trim()) return;
    const token = toToken(part);
    if (!token.normalized) return;
    wordAtPart.set(partIndex, uthmaniTokens.length);
    uthmaniTokens.push(token);
  });

  const simpleEntries = simple
    .trim()
    .split(/\s+/)
    .map((raw) => ({ token: toToken(raw), mask: rawWordTypeMask(raw) }))
    .filter((entry) => entry.token.normalized.length > 0);
  const simpleWords = simpleEntries.map((entry) => entry.token);
  const mapping = alignWords(uthmaniTokens, simpleWords);

  const hitWords = new Set<number>();
  simpleEntries.forEach((entry, simpleIndex) => {
    const word = entry.token;
    if (selectedMask !== 0 && (entry.mask & selectedMask) === 0) return;
    if (excludedMask !== 0 && (entry.mask & excludedMask) !== 0) return;
    if (
      terms.length > 0 &&
      !terms.some((term) => tokenMatchesSearchTerm(word.normalized, term, matchMode))
    ) {
      return;
    }
    let uthmaniIndex = mapping.get(simpleIndex);
    if (uthmaniIndex === undefined && word.normalized === 'يا') {
      // In Uthmani script «يا» is joined to the next word, such as «يَـٰٓأَيُّهَا».
      uthmaniIndex = mapping.get(simpleIndex + 1);
    }
    if (uthmaniIndex !== undefined) hitWords.add(uthmaniIndex);
  });

  return uthmaniParts.map((part, partIndex) => {
    const wordIndex = wordAtPart.get(partIndex);
    return { text: part, hit: wordIndex !== undefined && hitWords.has(wordIndex) };
  });
}
