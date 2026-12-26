import { test } from 'node:test';
import assert from 'node:assert/strict';

import { loadBookFile, refreshSavedBooks } from '../src/lib/remoteBooks.js';

function makeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const store = {
    getItem: (key: string) => (data.has(key) ? data.get(key)! : null),
    setItem: (key: string, value: string) => {
      data.set(key, String(value));
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  });
  return data;
}

function makeCache() {
  const store = new Map<string, ArrayBuffer>();
  const cache = {
    match: async (url: string) => {
      const buf = store.get(url);
      if (!buf) return undefined;
      return { arrayBuffer: async () => buf };
    },
    put: async (url: string, res: Response) => {
      store.set(url, await res.arrayBuffer());
    },
    delete: async () => true,
  };
  Object.defineProperty(globalThis, 'caches', {
    value: { open: async () => cache },
    configurable: true,
    writable: true,
  });
  return { store, cache };
}

const BOOK_URL = 'https://raw.githubusercontent.com/Morshedov-AF/ElQuraanElKareem/main/books/mafatih/book.json';
const REL = 'mafatih/book.json';

test('loadBookFile: stale refresh downloads and saves new copy, marks refreshed', async () => {
  const storage = makeStorage({});
  const { store } = makeCache();
  await refreshSavedBooks();
  storage.set('elquraanelkareem:books:version', 'new');
  const oldBuf = new TextEncoder().encode(JSON.stringify({ v: 'old' })).buffer;
  store.set(BOOK_URL, oldBuf);
  storage.set('elquraanelkareem:books:refreshed', JSON.stringify([]));

  const newData = new TextEncoder().encode(JSON.stringify({ v: 'new' }));
  const originalFetch = globalThis.fetch;
  let fetched = 0;
  globalThis.fetch = (async () => {
    fetched += 1;
    return { ok: true, status: 200, arrayBuffer: async () => newData.buffer };
  }) as typeof fetch;

  try {
    const result = await loadBookFile(REL);
    const text = new TextDecoder().decode(result);
    assert.equal(JSON.parse(text).v, 'new');
    assert.equal(fetched, 1);
    // saved to cache
    const saved = store.get(BOOK_URL);
    assert.ok(saved);
    assert.equal(JSON.parse(new TextDecoder().decode(saved)).v, 'new');
    // marked refreshed
    const refreshed = JSON.parse(storage.get('elquraanelkareem:books:refreshed')!);
    assert.ok(refreshed.includes(REL));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('loadBookFile: stale refresh network failure falls back to old saved copy', async () => {
  const storage = makeStorage({});
  const { store } = makeCache();
  await refreshSavedBooks();
  storage.set('elquraanelkareem:books:version', 'new');
  const oldBuf = new TextEncoder().encode(JSON.stringify({ v: 'old' })).buffer;
  store.set(BOOK_URL, oldBuf);
  storage.set('elquraanelkareem:books:refreshed', JSON.stringify([]));

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error('net');
  }) as typeof fetch;

  try {
    const result = await loadBookFile(REL);
    const text = new TextDecoder().decode(result);
    assert.equal(JSON.parse(text).v, 'old');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('loadBookFile: already refreshed uses saved copy without fetch', async () => {
  const storage = makeStorage({});
  const { store } = makeCache();
  await refreshSavedBooks();
  storage.set('elquraanelkareem:books:version', 'new');
  const oldBuf = new TextEncoder().encode(JSON.stringify({ v: 'saved' })).buffer;
  store.set(BOOK_URL, oldBuf);
  storage.set('elquraanelkareem:books:refreshed', JSON.stringify([REL]));

  const originalFetch = globalThis.fetch;
  let fetched = 0;
  globalThis.fetch = (async () => {
    fetched += 1;
    return { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(0) };
  }) as typeof fetch;

  try {
    const result = await loadBookFile(REL);
    const text = new TextDecoder().decode(result);
    assert.equal(JSON.parse(text).v, 'saved');
    assert.equal(fetched, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});