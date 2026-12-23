import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { collectOfflineAssets } from '../scripts/list-offline-assets.mjs';

test('offline cache: shell cache version is v5', () => {
  const source = readFileSync('public/sw.js', 'utf8');
  assert.match(source, /SHELL_CACHE = SHELL_CACHE_PREFIX \+ 'v5'/);
});

test('offline cache: install precaches bundled tafsir JSONZ files and both books', () => {
  const source = readFileSync('public/sw.js', 'utf8');
  assert.match(source, /fetch\('\/offline-precache\.json'/);
  const assets = collectOfflineAssets();
  const expectedTafsir = readdirSync('public/tafsir', { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) =>
      readdirSync(`public/tafsir/${entry.name}`)
        .filter((file) => file.endsWith('.jsonz'))
        .map((file) => `/tafsir/${entry.name}/${file}`),
    );
  for (const url of expectedTafsir) {
    assert.equal(assets.includes(url), true, `missing ${url}`);
  }
  assert.equal(assets.includes('/tafsir/muyassar/index.jsonz'), true);
  assert.equal(assets.includes('/tafsir/muyassar/1.jsonz'), true);
  assert.equal(assets.includes('/mafatih/book.json'), true);
  assert.equal(assets.includes('/nahj/book.json'), true);
  assert.equal(assets.every((url) => url.startsWith('/')), true);
});
