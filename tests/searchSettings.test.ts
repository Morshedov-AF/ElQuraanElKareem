import { test } from 'node:test';
import assert from 'node:assert/strict';

import { searchCorpus } from '../src/lib/corpus.js';
import { DEFAULT_SEARCH_OPTIONS } from '../src/lib/arabic.js';
import { normalizeSearchOptions } from '../src/lib/storage.js';

test('scope: revelation filter splits all results into meccan and medinan', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };
  const all = searchCorpus('الله', base);
  const meccan = searchCorpus('الله', { ...base, revelation: 'meccan' });
  const medinan = searchCorpus('الله', { ...base, revelation: 'medinan' });
  assert.ok(meccan.total > 0);
  assert.ok(medinan.total > 0);
  assert.ok(meccan.total < all.total);
  assert.ok(medinan.total < all.total);
  assert.equal(meccan.total + medinan.total, all.total);
});

test('scope: surah range restricts results to that surah', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };
  const one = searchCorpus('الله', { ...base, surahStart: 1, surahEnd: 1 });
  assert.ok(one.total > 0);
  assert.ok(one.results.every((r) => r.ayah.surahNumber === 1));
});

test('scope: juz range restricts results to that juz', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };
  const j1 = searchCorpus('الله', { ...base, juzStart: 1, juzEnd: 1 });
  assert.ok(j1.total > 0);
  assert.ok(j1.results.every((r) => r.ayah.juzNumber === 1));
});

test('scope: revelation and surah range intersect', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };
  // Surah 2 is medinan; filtering meccan should empty it.
  const r = searchCorpus('الله', { ...base, revelation: 'meccan', surahStart: 2, surahEnd: 2 });
  assert.equal(r.total, 0);
});

test('scope: surah and juz ranges intersect', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };
  const a = searchCorpus('الله', { ...base, surahStart: 1, surahEnd: 1 });
  const b = searchCorpus('الله', { ...base, surahStart: 1, surahEnd: 1, juzStart: 30, juzEnd: 30 });
  assert.equal(b.total, 0);
  assert.ok(a.total > 0);
});

test('scope: normalize clamps surah and juz values', () => {
  const r = normalizeSearchOptions({ surahStart: 0, surahEnd: 200, juzStart: 0, juzEnd: 50 });
  assert.equal(r.surahStart, 1);
  assert.equal(r.surahEnd, 114);
  assert.equal(r.juzStart, 1);
  assert.equal(r.juzEnd, 30);
});

test('scope: normalize swaps inverted ranges', () => {
  const r = normalizeSearchOptions({ surahStart: 5, surahEnd: 2, juzStart: 10, juzEnd: 3 });
  assert.equal(r.surahStart, 2);
  assert.equal(r.surahEnd, 5);
  assert.equal(r.juzStart, 3);
  assert.equal(r.juzEnd, 10);
});

test('proximity: orderedPhrase does not increase result count', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };
  const phrase = 'الله أكبر';
  const unordered = searchCorpus(phrase, base);
  const ordered = searchCorpus(phrase, { ...base, orderedPhrase: true });
  assert.ok(ordered.total <= unordered.total);
});

test('proximity: maxWordGap 0..9 are monotonic non-decreasing', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };
  const phrase = 'الله أكبر';
  let prev = 0;
  for (let g = 0; g <= 9; g += 1) {
    const r = searchCorpus(phrase, { ...base, orderedPhrase: true, maxWordGap: g });
    assert.ok(r.total >= prev, `gap ${g} smaller than previous`);
    prev = r.total;
  }
});

test('proximity: maxWordGap null equals unlimited (>= gap 9)', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };
  const phrase = 'الله أكبر';
  const nine = searchCorpus(phrase, { ...base, orderedPhrase: true, maxWordGap: 9 });
  const unlimited = searchCorpus(phrase, { ...base, orderedPhrase: true, maxWordGap: null });
  assert.ok(unlimited.total >= nine.total);
});

test('proximity: normalize clamps maxWordGap into 0..9', () => {
  assert.equal(normalizeSearchOptions({ maxWordGap: -5 }).maxWordGap, 0);
  assert.equal(normalizeSearchOptions({ maxWordGap: 4.6 }).maxWordGap, 5);
  assert.equal(normalizeSearchOptions({ maxWordGap: 99 }).maxWordGap, 9);
  assert.equal(normalizeSearchOptions({ maxWordGap: null }).maxWordGap, null);
});

test('basmala: including the opening basmala adds one occurrence', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };
  const off = searchCorpus('بسم', { ...base, includeOpeningBasmala: false });
  const on = searchCorpus('بسم', { ...base, includeOpeningBasmala: true });
  assert.equal(on.occurrences, off.occurrences + 1);
  assert.equal(off.occurrences, 3);
});

test('basmala: touchesBasmalah is true for بسم', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };
  const r = searchCorpus('بسم', base);
  assert.equal(r.touchesBasmalah, true);
});

test('basmala: normalize treats only true as enabled', () => {
  assert.equal(normalizeSearchOptions({ includeOpeningBasmala: 1 }).includeOpeningBasmala, false);
  assert.equal(normalizeSearchOptions({ includeOpeningBasmala: true }).includeOpeningBasmala, true);
});

test('root/lemma: fallback notice is returned', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };
  const root = searchCorpus('الله', { ...base, matchMode: 'root' });
  const lemma = searchCorpus('الله', { ...base, matchMode: 'lemma' });
  assert.equal(typeof root.modeNotice, 'string');
  assert.equal(typeof lemma.modeNotice, 'string');
  assert.ok((root.modeNotice as string).length > 0);
});

test('root/lemma: exact mode has no notice', () => {
  const base = { ...DEFAULT_SEARCH_OPTIONS };
  const r = searchCorpus('الله', { ...base, matchMode: 'exact' });
  assert.equal(r.modeNotice, null);
});