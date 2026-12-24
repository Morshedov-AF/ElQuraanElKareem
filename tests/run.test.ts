import { test } from 'node:test';
import assert from 'node:assert/strict';

import { toOfflinePolicy } from '../src/lib/offlinePolicy.js';
import { validateImport } from '../src/lib/importValidation.js';
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { fetchEdition, TAFSIR_EDITION_IDS, TAFSIR_EDITIONS } from '../src/lib/tafsirFetch.js';

test('toOfflinePolicy: online keeps auto', () => {
  assert.equal(toOfflinePolicy('auto', true), 'auto');
});
test('toOfflinePolicy: offline converts auto', () => {
  assert.equal(toOfflinePolicy('auto', false), 'offline');
});
test('toOfflinePolicy: offline converts online', () => {
  assert.equal(toOfflinePolicy('online', false), 'offline');
});

test('validateImport: malformed returns empty', () => {
  const r = validateImport(null);
  assert.deepEqual(r.bookmarks, []);
  assert.equal(r.lastRead, null);
});
test('validateImport: invalid dropped, valid kept', () => {
  const r = validateImport({ bookmarks: [{ surah: 999, ayah: 1 }, { surah: 1, ayah: 1 }] });
  assert.equal(r.bookmarks.length, 1);
});
test('validateImport: array-form supported', () => {
  const r = validateImport({ bookmarks: [[1, 2]] });
  assert.equal(r.bookmarks.length, 1);
});
test('validateImport: valid lastRead adopted', () => {
  const r = validateImport({ lastRead: { surah: 1, ayah: 1 } });
  assert.deepEqual(r.lastRead, { surah: 1, ayah: 1 });
});
test('validateImport: invalid lastRead ignored', () => {
  const r = validateImport({ lastRead: { surah: 999, ayah: 1 } });
  assert.equal(r.lastRead, null);
});

test('fetchEdition: English translation returns ayah text from the books repo', async () => {
  const orig = globalThis.fetch;
  let calledUrl = '';
  const gz = gzipSync(Buffer.from(JSON.stringify({ blocks: ['The Opening'], ayahs: { '1': 0 } })));
  globalThis.fetch = async (url) => {
    calledUrl = String(url);
    return { ok: true, status: 200, arrayBuffer: async () => gz };
  };
  try {
    const r = await fetchEdition(10, 1, 'en.sahih', new AbortController().signal);
    assert.equal(r.ok, true);
    assert.equal(r.text, 'The Opening');
    assert.match(calledUrl, /\/books\/tafsir\/en-sahih\/10\.jsonz$/);
  } finally { globalThis.fetch = orig; }
});
test('fetchEdition: remote success', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ data: { text: 'hi' } }) });
  try {
    const r = await fetchEdition(1, 1, 'en.asad', new AbortController().signal);
    assert.equal(r.ok, true);
    assert.equal(r.text, 'hi');
  } finally { globalThis.fetch = orig; }
});
test('fetchEdition: HTTP error', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
  try {
    const r = await fetchEdition(1, 1, 'en.asad', new AbortController().signal);
    assert.equal(r.ok, false);
    assert.match(r.error, /404/);
  } finally { globalThis.fetch = orig; }
});
test('fetchEdition: network error', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('net'); };
  try {
    const r = await fetchEdition(1, 1, 'en.asad', new AbortController().signal);
    assert.equal(r.ok, false);
    assert.match(r.error, /تعذّر الاتصال/);
  } finally { globalThis.fetch = orig; }
});
test('fetchEdition: timeout', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async (_u, opts) => new Promise((_res, rej) => {
    opts.signal.addEventListener('abort', () => { const e = new Error('a'); e.name = 'AbortError'; rej(e); });
  });
  const ac = new AbortController();
  setTimeout(() => ac.abort(), 10);
  try {
    const r = await fetchEdition(1, 1, 'en.pickthall', ac.signal);
    assert.equal(r.ok, false);
    assert.equal(r.error, 'TIMEOUT');
  } finally { globalThis.fetch = orig; }
});
test('TAFSIR_EDITIONS: lists the 8 Arabic books only', () => {
  assert.equal(TAFSIR_EDITIONS.length, 8);
  assert.equal(TAFSIR_EDITIONS.filter((item) => item.group === 'general').length, 3);
  assert.equal(TAFSIR_EDITIONS.filter((item) => item.group === 'shia').length, 5);
  assert.equal(TAFSIR_EDITIONS.every((item) => item.source === 'remote' && Boolean(item.folder)), true);
  for (const id of ['shia.mizan', 'shia.majma', 'shia.tibyan', 'shia.burhan', 'shia.safi', 'ar.jalalayn', 'ar.muyassar', 'ar.qurtubi']) {
    assert.equal(TAFSIR_EDITION_IDS.includes(id), true);
  }
  for (const id of ['shia.amthal', 'shia.tasnim', 'ar.waseet', 'ar.baghawi']) {
    assert.equal(TAFSIR_EDITION_IDS.includes(id), false);
  }
});

test('tafsir data: every Arabic book and translation is staged for GitHub and out of public', () => {
  for (const folder of TAFSIR_EDITIONS.map((edition) => edition.folder)) {
    const dir = `books-repo/books/tafsir/${folder}`;
    const files = readdirSync(dir).filter((name) => /^\d+\.jsonz$/.test(name));
    assert.equal(files.length, 114, `${folder} surah files`);
    const first = JSON.parse(gunzipSync(readFileSync(`${dir}/1.jsonz`)).toString('utf8'));
    assert.equal(Array.isArray(first.blocks), true);
    assert.equal(typeof first.blocks[first.ayahs['1']], 'string');
  }
  for (const folder of ['en-sahih', 'en-pickthall', 'en-yusufali']) {
    const dir = `books-repo/books/tafsir/${folder}`;
    const files = readdirSync(dir).filter((name) => /^\d+\.jsonz$/.test(name));
    assert.equal(files.length, 114, `${folder} surah files`);
    const first = JSON.parse(gunzipSync(readFileSync(`${dir}/1.jsonz`)).toString('utf8'));
    assert.equal(Array.isArray(first.blocks), true);
    assert.equal(typeof first.blocks[first.ayahs['1']], 'string');
  }
});

test('fetchEdition: Arabic book returns ayah text from the books repo', async () => {
  const orig = globalThis.fetch;
  let calledUrl = '';
  const gz = gzipSync(Buffer.from(JSON.stringify({ blocks: ['نص التفسير'], ayahs: { '1': 0 } })));
  globalThis.fetch = async (url) => {
    calledUrl = String(url);
    return { ok: true, status: 200, arrayBuffer: async () => gz };
  };
  try {
    const r = await fetchEdition(7, 1, 'shia.mizan', new AbortController().signal);
    assert.equal(r.ok, true);
    assert.equal(r.text, 'نص التفسير');
    assert.match(calledUrl, /\/tafsir\/mizan\/7\.jsonz$/);
  } finally { globalThis.fetch = orig; }
});

test('fetchEdition: Arabic book missing ayah gives no data', async () => {
  const orig = globalThis.fetch;
  const gz = gzipSync(Buffer.from(JSON.stringify({ blocks: ['x'], ayahs: { '1': 0 } })));
  globalThis.fetch = async () => ({ ok: true, status: 200, arrayBuffer: async () => gz });
  try {
    const r = await fetchEdition(6, 2, 'shia.safi', new AbortController().signal);
    assert.equal(r.ok, false);
    assert.match(r.error, /لا توجد بيانات/);
  } finally { globalThis.fetch = orig; }
});

test('fetchEdition: Arabic book HTTP error', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
  try {
    const r = await fetchEdition(9, 1, 'ar.jalalayn', new AbortController().signal);
    assert.equal(r.ok, false);
    assert.match(r.error, /404/);
  } finally { globalThis.fetch = orig; }
});

test('fetchEdition: missing data', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ data: {} }) });
  try {
    const r = await fetchEdition(1, 1, 'en.asad', new AbortController().signal);
    assert.equal(r.ok, false);
    assert.match(r.error, /لا توجد بيانات/);
  } finally { globalThis.fetch = orig; }
});
