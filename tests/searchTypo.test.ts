import { test } from 'node:test';
import assert from 'node:assert/strict';

import { searchCorpus } from '../src/lib/corpus.js';
import {
  DEFAULT_SEARCH_OPTIONS,
  normalizeArabic,
  queryTerms,
  editDistance,
  isTypoClose,
  isKnownCorpusTerm,
  uniqueTypoCandidate,
  registerCorpusToken,
  tokenMatchesTerm,
  tokenMatchesSearchTerm,
} from '../src/lib/arabic.js';

test('typo: normalizeArabic strips diacritics and folds letters', () => {
  assert.equal(normalizeArabic('بِسْمِ'), 'بسم');
  assert.equal(normalizeArabic('ٱللَّهِ'), 'الله');
  assert.equal(normalizeArabic('أَهْلًا'), 'اهلا');
});

test('typo: queryTerms normalizes diacritics', () => {
  assert.deepEqual(queryTerms('بِسْمِ ٱللَّهِ'), ['بسم', 'الله']);
});

test('typo: diacritic differences keep search counts unchanged', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };
  const plain = searchCorpus('بسم', base);
  const diac = searchCorpus('بِسْمِ', base);
  assert.equal(diac.total, plain.total);
  assert.equal(diac.occurrences, plain.occurrences);
  assert.equal(diac.surahCount, plain.surahCount);

  const plain2 = searchCorpus('الله', base);
  const diac2 = searchCorpus('ٱللَّهِ', base);
  assert.equal(diac2.total, plain2.total);
  assert.equal(diac2.occurrences, plain2.occurrences);
});

test('typo: common misspellings return results', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };
  assert.ok(searchCorpus('الرخمن', base).total > 0);
  assert.ok(searchCorpus('صلوة', base).total > 0);
});

test('typo: exact counts unchanged for known terms', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };
  const bism = searchCorpus('بسم', base);
  assert.equal(bism.total, 4);
  assert.equal(bism.occurrences, 3);

  const rahman = searchCorpus('الرحمن', base);
  assert.equal(rahman.total, 56);
  assert.equal(rahman.occurrences, 56);
});

test('typo: misspelling is not a known corpus term', () => {
  assert.equal(isKnownCorpusTerm('الرخمن'), false);
  assert.equal(isKnownCorpusTerm('الرحمن'), true);
});

test('typo: editDistance computes Levenshtein distance', () => {
  assert.equal(editDistance('abc', 'abc'), 0);
  assert.equal(editDistance('الرحمن', 'الرخمن'), 1);
  assert.equal(editDistance('kitten', 'sitting'), 3);
});

test('typo: isTypoClose applies length, first letter and threshold rules', () => {
  assert.equal(isTypoClose('abc', 'abd'), false); // too short
  assert.equal(isTypoClose('abcd', 'xbcd'), false); // first letter differs
  assert.equal(isTypoClose('abcd', 'abcdefg'), false); // length difference too large

  const a = 'abcdefg';
  const close = 'abxdeyg';
  assert.equal(editDistance(a, close), 2);
  assert.equal(isTypoClose(a, close), true); // 7+ letters, threshold 2

  const far = 'abxyzfg';
  assert.equal(editDistance(a, far), 3);
  assert.equal(isTypoClose(a, far), false);
});

test('typo: typo fallback only when term is unknown', () => {
  // Unknown term allows a close token to match.
  assert.equal(tokenMatchesTerm('الرحمن', 'الرخمن'), true);
  // Known term does not gain typo fallback.
  assert.equal(tokenMatchesTerm('الرخمن', 'الرحمن'), false);

  assert.equal(tokenMatchesSearchTerm('الرحمن', 'الرخمن', 'exact'), true);
  assert.equal(tokenMatchesSearchTerm('الرحمن', 'الرخمن', 'contains'), true);
});

test('typo: registering a term makes it known', () => {
  assert.equal(isKnownCorpusTerm('ككككك'), false);
  registerCorpusToken('ككككك');
  assert.equal(isKnownCorpusTerm('ككككك'), true);
});


test('typo: ambiguous misspelling has no unique candidate', () => {
  assert.equal(uniqueTypoCandidate('الرخيم'), null);
  assert.equal(uniqueTypoCandidate('الرحمن'), null); // known term
});

test('typo: ambiguous misspelling does not pull unrelated words', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };
  // Ambiguous: no typo fallback, so nothing is returned.
  assert.equal(searchCorpus('الرخيم', base).total, 0);

  // Neither close word is matched through typo tolerance.
  assert.equal(tokenMatchesTerm('الرحيم', 'الرخيم'), false);
  assert.equal(tokenMatchesTerm('الرجيم', 'الرخيم'), false);
  assert.equal(tokenMatchesSearchTerm('الرجيم', 'الرخيم', 'exact'), false);
  assert.equal(tokenMatchesSearchTerm('الرجيم', 'الرخيم', 'contains'), false);
});

test('typo: unique misspelling still matches its single candidate', () => {
  assert.equal(uniqueTypoCandidate('الرخمن'), 'الرحمن');
  assert.equal(tokenMatchesTerm('الرحمن', 'الرخمن'), true);
});


test('typo: Persian/Urdu letter variants normalize to Arabic letters', () => {
  assert.equal(normalizeArabic('موسی'), 'موسي');
  assert.equal(normalizeArabic('ک'), 'ك');
  assert.equal(normalizeArabic('ہ'), 'ه');
});

test('typo: ambiguous vs unique misspellings and unchanged exact counts', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };

  // Ambiguous misspelling returns no results.
  assert.equal(searchCorpus('الرخيم', base).total, 0);

  // Unique misspelling still returns results.
  assert.ok(searchCorpus('الرخمن', base).total > 0);

  // Exact counts stay unchanged.
  const rahman = searchCorpus('الرحمن', base);
  assert.equal(rahman.total, 56);
  assert.equal(rahman.occurrences, 56);
});


test('typo: Persian/Urdu-normalized queries match Arabic equivalents with exact counts', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };

  const pairs = [
    ['موسی', 'موسى'],
    ['بسم اللّه الرحمن الرحیم', 'بسم الله الرحمن الرحيم'],
    ['الکریم', 'الكريم'],
  ];

  for (const [persian, arabic] of pairs) {
    const persianResult = searchCorpus(persian, base);
    const arabicResult = searchCorpus(arabic, base);
    assert.equal(persianResult.total, arabicResult.total);
    assert.equal(persianResult.occurrences, arabicResult.occurrences);
  }
});
