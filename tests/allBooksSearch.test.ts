import { test } from 'node:test';
import assert from 'node:assert/strict';

import { makeAllBooksSnippet, searchLocalBooks } from '../src/sections/TafsirSection.js';
import { normalizeArabic } from '../src/lib/tafsirSearch.js';

test('makeAllBooksSnippet: slices original text around match', () => {
  const original = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ';
  const folded = normalizeArabic('الرحمن').text;
  const snippet = makeAllBooksSnippet(original, folded);
  assert.ok(snippet !== undefined);
  assert.ok(original.includes(snippet as string));
});

test('makeAllBooksSnippet: returns undefined for no match', () => {
  assert.equal(makeAllBooksSnippet('hello world', 'xyz'), undefined);
});

test('searchLocalBooks: returns tajweed results for a known term', () => {
  const folded = normalizeArabic('الإدغام').text;
  const results = searchLocalBooks(folded);
  assert.ok(Array.isArray(results));
  assert.ok(results.length > 0);
  assert.ok(results.some((r: any) => r.tab === 'tajweed'));
});

test('searchLocalBooks: results include navigation payloads', () => {
  const folded = normalizeArabic('الصلاة').text;
  const results = searchLocalBooks(folded);
  if (results.length > 0) {
    const r = results[0];
    assert.ok(typeof r.type === 'string');
    assert.ok(typeof r.bookTitle === 'string');
    assert.ok(typeof r.title === 'string');
  }
});

test('dedupe: duplicate keys removed', () => {
  const items = [
    { type: 'tab', bookTitle: 'x', title: 'y', snippet: 'z' },
    { type: 'tab', bookTitle: 'x', title: 'y', snippet: 'z' },
  ];
  const seen = new Set<string>();
  const deduped = items.filter((item) => {
    const key = `${item.type}|${item.bookTitle}|${item.title}|${item.snippet}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  assert.equal(deduped.length, 1);
});

import { tafsirIndexCache } from '../src/sections/TafsirSection.js';

test('tafsirIndexCache: is a Map and can be cleared', () => {
  tafsirIndexCache.set('x', { foo: 1 });
  assert.equal(tafsirIndexCache.size, 1);
  tafsirIndexCache.clear();
  assert.equal(tafsirIndexCache.size, 0);
});

test('searchLocalBooks: empty query returns no results', () => {
  const results = searchLocalBooks('');
  assert.deepEqual(results, []);
});

test('searchLocalBooks: short query returns no results', () => {
  const results = searchLocalBooks('ا');
  assert.deepEqual(results, []);
});

test('makeAllBooksSnippet: empty original returns undefined', () => {
  assert.equal(makeAllBooksSnippet('', 'abc'), undefined);
});
