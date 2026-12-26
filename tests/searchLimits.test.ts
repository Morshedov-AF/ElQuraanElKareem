import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  loadInBookSearchLimit,
  saveInBookSearchLimit,
  loadAllBooksSearchLimit,
  saveAllBooksSearchLimit,
  loadPerBookSearchLimit,
  savePerBookSearchLimit,
} from '../src/lib/storage.js';
import { searchMafatihBook, searchMafatihBooks, buildMafatihIndex } from '../src/lib/mafatih.js';
import { migrateStoragePrefix, migrateCaches } from '../src/lib/migration.js';

function makeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const store = {
    length: 0,
    key: (i: number) => Array.from(data.keys())[i] ?? null,
    getItem: (key: string) => (data.has(key) ? data.get(key)! : null),
    setItem: (key: string, value: string) => {
      data.set(key, String(value));
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
  // keep length in sync
  const proxy = new Proxy(store, {
    get(target, prop) {
      if (prop === 'length') return data.size;
      return (target as any)[prop];
    },
  });
  Object.defineProperty(globalThis, 'localStorage', { value: proxy, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'sessionStorage', { value: proxy, configurable: true, writable: true });
  return data;
}

function makeCache() {
  const cachesMap = new Map<string, Map<string, ArrayBuffer>>();
  const cachesObj = {
    keys: async () => Array.from(cachesMap.keys()),
    open: async (name: string) => {
      if (!cachesMap.has(name)) cachesMap.set(name, new Map());
      const store = cachesMap.get(name)!;
      return {
        keys: async () => Array.from(store.keys()).map((u) => ({ url: u })),
        match: async (req: any) => {
          const url = typeof req === 'string' ? req : req?.url;
          const buf = store.get(url);
          if (!buf) return undefined;
          return { arrayBuffer: async () => buf };
        },
        put: async (req: any, res: any) => {
          const url = typeof req === 'string' ? req : req?.url;
          store.set(url, await res.arrayBuffer());
        },
      };
    },
    delete: async (name: string) => {
      cachesMap.delete(name);
      return true;
    },
  };
  Object.defineProperty(globalThis, 'caches', { value: cachesObj, configurable: true, writable: true });
  return cachesMap;
}

test('storage limits: in-book default and round trip', () => {
  makeStorage({});
  assert.equal(loadInBookSearchLimit(), 60);
  saveInBookSearchLimit(100);
  assert.equal(loadInBookSearchLimit(), 100);
  saveInBookSearchLimit(null);
  assert.equal(loadInBookSearchLimit(), null);
});

test('storage limits: all-books default and round trip', () => {
  makeStorage({});
  assert.equal(loadAllBooksSearchLimit(), 20);
  saveAllBooksSearchLimit(5);
  assert.equal(loadAllBooksSearchLimit(), 5);
  saveAllBooksSearchLimit(null);
  assert.equal(loadAllBooksSearchLimit(), null);
});

test('storage limits: per-book default and round trip', () => {
  makeStorage({});
  assert.equal(loadPerBookSearchLimit(), 10);
  savePerBookSearchLimit(3);
  assert.equal(loadPerBookSearchLimit(), 3);
});

test('migration: storage keys copied from sakina to elquraanelkareem', () => {
  const data = makeStorage({ 'sakina:foo': 'bar', 'sakina-baz': 'qux', 'other': 'x' });
  migrateStoragePrefix();
  assert.equal(data.get('elquraanelkareem:foo'), 'bar');
  assert.equal(data.get('elquraanelkareem-baz'), 'qux');
  assert.equal(data.get('sakina:foo'), 'bar');
});

test('migration: does not overwrite existing new key', () => {
  const data = makeStorage({ 'sakina:foo': 'old', 'elquraanelkareem:foo': 'new' });
  migrateStoragePrefix();
  assert.equal(data.get('elquraanelkareem:foo'), 'new');
});

test('migration: caches copied and old deleted', async () => {
  const cachesMap = makeCache();
  const oldCache = await (globalThis as any).caches.open('sakina-books-v1');
  const buf = new TextEncoder().encode('{"v":1}').buffer;
  await oldCache.put('http://example.com/book.json', new Response(buf));
  await migrateCaches();
  assert.equal(cachesMap.has('sakina-books-v1'), false);
  assert.equal(cachesMap.has('elquraanelkareem-books-v1'), true);
  const newCache = await (globalThis as any).caches.open('elquraanelkareem-books-v1');
  const match = await newCache.match('http://example.com/book.json');
  assert.ok(match);
});

test('searchMafatihBook: limit caps results', () => {
  const book = {
    title: 't',
    author: 'a',
    source: 'mafatih',
    startPage: 1,
    endPage: 5,
    toc: [],
    pages: {
      '1': ['الله'],
      '2': ['الله'],
      '3': ['الله'],
      '4': ['الله'],
      '5': ['الله'],
    },
  } as any;
  const index = buildMafatihIndex(book.toc);
  const limited = searchMafatihBook(book, index, 'الله', 2);
  assert.equal(limited.length, 2);
  const unlimited = searchMafatihBook(book, index, 'الله', null);
  assert.equal(unlimited.length, 5);
});

test('searchMafatihBooks: limit and unlimited', async () => {
  makeStorage({});
  makeCache();
  const book = {
    title: 't',
    author: 'a',
    source: 'mafatih',
    startPage: 1,
    endPage: 3,
    toc: [],
    pages: { '1': ['الله'], '2': ['الله'], '3': ['الله'] },
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => ({
    ok: true,
    status: 200,
    arrayBuffer: async () => new TextEncoder().encode(JSON.stringify(book)).buffer,
  })) as typeof fetch;
  // mark as refreshed to use saved? no; allow fetch
  try {
    const limited = await searchMafatihBooks('الله', 2, 1);
    assert.ok(limited.length <= 2);
    const unlimited = await searchMafatihBooks('الله', null, 1);
    assert.ok(unlimited.length >= 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});