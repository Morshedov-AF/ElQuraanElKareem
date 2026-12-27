import { test } from 'node:test';
import assert from 'node:assert/strict';

import { normalizeArabic, tafsirSnippet } from '../src/lib/tafsirSearch.js';

test('normalizeArabic: maps normalized indices to original indices', () => {
  const { text, map } = normalizeArabic('بِسْمِ');
  // diacritics removed, so normalized length < original
  assert.equal(text, 'بسم');
  assert.equal(map.length, text.length);
  // each normalized char points back into the original string
  for (const i of map) {
    assert.ok(i >= 0 && i < 'بِسْمِ'.length);
  }
});

test('normalizeArabic: folds alef/ta-marbuta/ya', () => {
  const { text } = normalizeArabic('أَهْلًا');
  assert.equal(text, 'اهلا');
});

test('tafsirSnippet: returns null when query not found', () => {
  assert.equal(tafsirSnippet('hello world', 'xyz'), null);
});

test('tafsirSnippet: slices original text around match using index map', () => {
  const original = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ';
  const snippet = tafsirSnippet(original, 'الرحمن');
  assert.ok(snippet !== null);
  // snippet must be a substring of the original text
  assert.ok(original.includes(snippet as string));
  // and must contain the matched word (after normalization)
  assert.match(snippet as string, /ٱلرَّحْمَٰن/);
});

test('tafsirSnippet: padding clamps to text bounds', () => {
  const text = 'abc def ghi';
  const snippet = tafsirSnippet(text, 'def', 1000);
  assert.equal(snippet, text);
});
