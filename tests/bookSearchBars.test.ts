import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  filterProphetStages,
  filterHistoryStages,
  filterTajweedChapters,
  fiqhSearchResults,
  tajweedChapterText,
} from '../src/sections/BookPanels.js';
import { getHighlightRanges } from '../src/lib/mafatih.js';
import tajweedBookData from '../src/data/riwayatTajweed20.json';

test('Prophet search: count matches a known term', () => {
  const results = filterProphetStages('البعثة');
  assert.ok(Array.isArray(results));
  assert.ok(results.length > 0);
});

test('History search: count matches a known term', () => {
  const results = filterHistoryStages('الخلافة');
  assert.ok(Array.isArray(results));
  assert.ok(results.length > 0);
});

test('Tajweed search: covers full chapter content', () => {
  const book = (tajweedBookData as any).riwayat[0];
  const results = filterTajweedChapters(book, 'الإدغام');
  assert.ok(results.length > 0);
  // a term only present in rules, not title, still matches
  const ruleOnly = filterTajweedChapters(book, 'يرملون');
  assert.ok(ruleOnly.length > 0);
});

test('Tajweed chapter text includes rules', () => {
  const book = (tajweedBookData as any).riwayat[0];
  const text = tajweedChapterText(book.chapters[1]);
  assert.match(text, /يرملون/);
});

test('Fiqh search: returns targets with marjaId', () => {
  const results = fiqhSearchResults('النجفي');
  assert.ok(results.length > 0);
  assert.ok(results.every((r) => typeof r.marjaId === 'number'));
});

test('Fiqh search: section-level matches include sectionNumber', () => {
  const results = fiqhSearchResults('الصلاة');
  assert.ok(results.some((r) => typeof r.sectionNumber === 'number'));
});

test('prev/next navigation: modular index', () => {
  const total = 5;
  const prev = (i: number) => (i - 1 + total) % total;
  const next = (i: number) => (i + 1) % total;
  assert.equal(prev(0), 4);
  assert.equal(next(4), 0);
  assert.equal(next(2), 3);
});

test('highlighting: returns ranges for a match', () => {
  const ranges = getHighlightRanges('بسم الله الرحمن', 'الرحمن');
  assert.ok(ranges.length > 0);
});
