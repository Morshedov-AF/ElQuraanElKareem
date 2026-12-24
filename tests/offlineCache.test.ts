import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { collectOfflineAssets } from '../scripts/list-offline-assets.mjs';

const REMOTE_TAFSIR_FOLDERS = [
  'burhan',
  'jalalayn',
  'majma',
  'mizan',
  'muyassar',
  'qurtubi',
  'safi',
  'tibyan',
];
const REMOTE_TRANSLATION_FOLDERS = ['en-sahih', 'en-pickthall', 'en-yusufali'];

test('offline cache: shell cache version is v7', () => {
  const source = readFileSync('public/sw.js', 'utf8');
  assert.match(source, /SHELL_CACHE = SHELL_CACHE_PREFIX \+ 'v7'/);
});

test('offline cache: install precaches no book files', () => {
  const source = readFileSync('public/sw.js', 'utf8');
  assert.match(source, /fetch\('\/offline-precache\.json'/);
  const assets = collectOfflineAssets();
  assert.deepEqual(assets, []);
  assert.equal(existsSync('public/tafsir'), false);
  assert.equal(existsSync('public/mafatih'), false);
  assert.equal(existsSync('public/nahj'), false);
});

test('remote books: the staged books repo has every book file and its search index', () => {
  for (const folder of REMOTE_TAFSIR_FOLDERS) {
    for (const file of ['1.jsonz', '114.jsonz', 'index.jsonz']) {
      assert.equal(
        existsSync(`books-repo/books/tafsir/${folder}/${file}`),
        true,
        `missing books-repo/books/tafsir/${folder}/${file}`,
      );
    }
    assert.equal(existsSync(`public/tafsir/${folder}`), false, `${folder} is still in public`);
  }
  for (const folder of REMOTE_TRANSLATION_FOLDERS) {
    assert.equal(
      existsSync(`books-repo/books/tafsir/${folder}/index.jsonz`),
      true,
      `missing books-repo/books/tafsir/${folder}/index.jsonz`,
    );
    assert.equal(existsSync(`public/tafsir/${folder}`), false, `${folder} is still in public`);
  }
  assert.equal(existsSync('books-repo/books/mafatih/book.json'), true);
  assert.equal(existsSync('books-repo/books/nahj/book.json'), true);
  assert.equal(existsSync('public/mafatih/book.json'), false);
  assert.equal(existsSync('public/nahj/book.json'), false);
});
