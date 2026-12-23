import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('offline cache: shell cache version is v2', () => {
  const source = readFileSync('public/sw.js', 'utf8');
  assert.match(source, /SHELL_CACHE = SHELL_CACHE_PREFIX \+ 'v2'/);
});