import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  checkBooksVersion,
  refreshSavedBooks,
} from '../src/lib/remoteBooks.js';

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

function makeCacheSpy() {
  const deleted: string[] = [];
  Object.defineProperty(globalThis, 'caches', {
    value: {
      delete: async (name: string) => {
        deleted.push(name);
        return true;
      },
    },
    configurable: true,
    writable: true,
  });
  return deleted;
}

test('books version: version.json exists in the books repo', () => {
  assert.equal(existsSync('books-repo/books/version.json'), true);
  const parsed = JSON.parse(readFileSync('books-repo/books/version.json', 'utf8'));
  assert.equal(typeof parsed.version, 'string');
  assert.ok(parsed.version.length > 0);
});

test('books version: new version keeps saved books, resets refreshed set, stores the new version', async () => {
  const storage = makeStorage({ 'elquraanelkareem:books:version': 'old', 'elquraanelkareem:books:refreshed': JSON.stringify(['a.json']) });
  const deleted = makeCacheSpy();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => ({
    ok: true,
    status: 200,
    json: async () => ({ version: 'new' }),
  })) as typeof fetch;
  try {
    const changed = await checkBooksVersion();
    assert.equal(changed, true);
    assert.deepEqual(deleted, []);
    assert.equal(storage.get('elquraanelkareem:books:version'), 'new');
    assert.equal(storage.get('elquraanelkareem:books:refreshed'), undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('books version: same version keeps saved books and refreshed set', async () => {
  const storage = makeStorage({ 'elquraanelkareem:books:version': 'same', 'elquraanelkareem:books:refreshed': JSON.stringify(['a.json']) });
  const deleted = makeCacheSpy();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => ({
    ok: true,
    status: 200,
    json: async () => ({ version: 'same' }),
  })) as typeof fetch;
  try {
    const changed = await checkBooksVersion();
    assert.equal(changed, false);
    assert.deepEqual(deleted, []);
    assert.equal(storage.get('elquraanelkareem:books:version'), 'same');
    assert.equal(storage.get('elquraanelkareem:books:refreshed'), JSON.stringify(['a.json']));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('books version: missing version.json does not clear saved books', async () => {
  const storage = makeStorage({ 'elquraanelkareem:books:version': 'same' });
  const deleted = makeCacheSpy();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => ({
    ok: false,
    status: 404,
    json: async () => ({}),
  })) as typeof fetch;
  try {
    const changed = await checkBooksVersion();
    assert.equal(changed, false);
    assert.deepEqual(deleted, []);
    assert.equal(storage.get('elquraanelkareem:books:version'), 'same');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('refreshSavedBooks: clears saved books and the saved version and refreshed set', async () => {
  const storage = makeStorage({ 'elquraanelkareem:books:version': 'old', 'elquraanelkareem:books:refreshed': JSON.stringify(['a.json']) });
  const deleted = makeCacheSpy();
  await refreshSavedBooks();
  assert.deepEqual(deleted, ['elquraanelkareem-books-v1']);
  assert.equal(storage.get('elquraanelkareem:books:version'), undefined);
  assert.equal(storage.get('elquraanelkareem:books:refreshed'), undefined);
});