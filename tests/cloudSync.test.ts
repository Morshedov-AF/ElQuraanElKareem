import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

const storageState = {
  bookmarks: [{ surah: 1, ayah: 2 }],
  notes: { '1:2': 'note' },
  hifz: [{ surah: 1, ayah: 2, step: 1, nextReview: 0 }],
  lastRead: { surah: 1, ayah: 2 },
  fontLevel: 2,
  nightMode: true,
};

const saved: Record<string, any> = {
  bookmarks: null,
  notes: null,
  hifz: null,
  lastRead: null,
  fontLevel: null,
  nightMode: null,
};

mock.module('../src/lib/storage.js', {
  exports: {
    loadBookmarks: () => storageState.bookmarks,
    saveBookmarks: (v: any) => {
      saved.bookmarks = v;
    },
    loadNotes: () => storageState.notes,
    saveNotes: (v: any) => {
      saved.notes = v;
    },
    loadHifz: () => storageState.hifz,
    saveHifz: (v: any) => {
      saved.hifz = v;
    },
    loadLastRead: () => storageState.lastRead,
    saveLastRead: (v: any) => {
      saved.lastRead = v;
    },
    loadFontLevel: () => storageState.fontLevel,
    saveFontLevel: (v: any) => {
      saved.fontLevel = v;
    },
    loadNightMode: () => storageState.nightMode,
    saveNightMode: (v: any) => {
      saved.nightMode = v;
    },
    loadLineSpacing: () => 1,
    saveLineSpacing: () => {},
    loadReciterId: () => 'default',
    saveReciterId: () => {},
    loadRiwayahId: () => null,
    saveRiwayahId: () => {},
    loadQuranFontId: () => 'default',
    saveQuranFontId: () => {},
    loadDownloadUnit: () => 'juz',
    saveDownloadUnit: () => {},
    loadDownloadLocation: () => 'app',
    saveDownloadLocation: () => {},
    loadDisabledExtraRules: () => [],
    saveDisabledExtraRules: () => {},
    loadSearchOptions: () => ({ matchMode: 'exact', wordTypes: [], exclude: [] }),
    normalizeSearchOptions: (v: any) => v,
    saveSearchOptions: () => {},
    loadTafsirEdition: () => 'default',
    saveTafsirEdition: () => {},
  },
});

let upsertPayload: any = null;
let upsertError: any = null;
let selectResult: any = null;
let selectError: any = null;

let resendError: any = null;
let resendEmail: string | null = null;

const fakeSupabase = {
  auth: {
    getUser: async () => ({ data: { user: { id: 'user-1', email: 'a@b.com' } } }),
    resend: async ({ type, email }: any) => {
      resendEmail = email;
      return { error: resendError };
    },
  },
  from: (_table: string) => ({
    upsert: async (row: any) => {
      upsertPayload = row;
      return { error: upsertError };
    },
    select: (_cols: string) => ({
      eq: (_col: string, _val: any) => ({
        maybeSingle: async () => ({ data: selectResult, error: selectError }),
      }),
    }),
  }),
};

mock.module('../src/lib/supabase.js', {
  exports: {
    supabase: fakeSupabase,
    isCloudConfigured: () => true,
  },
});

test('cloudSync: push sends full payload with user_id', async () => {
  upsertPayload = null;
  upsertError = null;
  const { cloudPush } = await import('../src/lib/cloudSync.js');
  await cloudPush();
  assert.ok(upsertPayload);
  assert.equal(upsertPayload.user_id, 'user-1');
  assert.deepEqual(upsertPayload.payload.bookmarks, storageState.bookmarks);
  assert.deepEqual(upsertPayload.payload.notes, storageState.notes);
  assert.equal(upsertPayload.payload.fontLevel, storageState.fontLevel);
  assert.equal(upsertPayload.payload.nightMode, storageState.nightMode);
  assert.equal(typeof upsertPayload.updated_at, 'string');
});

test('cloudSync: push throws on supabase error', async () => {
  upsertPayload = null;
  upsertError = new Error('boom');
  const { cloudPush } = await import('../src/lib/cloudSync.js');
  await assert.rejects(cloudPush(), /boom/);
});

test('cloudSync: pull applies payload to storage', async () => {
  for (const k of Object.keys(saved)) saved[k] = null;
  selectResult = {
    payload: {
      bookmarks: [{ surah: 9, ayah: 9 }],
      notes: { '9:9': 'x' },
      hifz: [],
      lastRead: { surah: 9, ayah: 9 },
      fontLevel: 4,
      nightMode: false,
    },
  };
  selectError = null;
  const { cloudPull } = await import('../src/lib/cloudSync.js');
  await cloudPull();
  assert.deepEqual(saved.bookmarks, [{ surah: 9, ayah: 9 }]);
  assert.deepEqual(saved.notes, { '9:9': 'x' });
  assert.equal(saved.fontLevel, 4);
  assert.equal(saved.nightMode, false);
  assert.deepEqual(saved.lastRead, { surah: 9, ayah: 9 });
});

test('cloudSync: pull with no payload does nothing', async () => {
  for (const k of Object.keys(saved)) saved[k] = null;
  selectResult = null;
  selectError = null;
  const { cloudPull } = await import('../src/lib/cloudSync.js');
  await cloudPull();
  assert.equal(saved.bookmarks, null);
  assert.equal(saved.notes, null);
});

test('cloudSync: pull throws on supabase error', async () => {
  selectResult = null;
  selectError = new Error('nope');
  const { cloudPull } = await import('../src/lib/cloudSync.js');
  await assert.rejects(cloudPull(), /nope/);
});

test('cloudSync: resend confirmation succeeds', async () => {
  resendError = null;
  resendEmail = null;
  const { cloudResendConfirmation } = await import('../src/lib/cloudSync.js');
  await cloudResendConfirmation('user@example.com');
  assert.equal(resendEmail, 'user@example.com');
});

test('cloudSync: resend confirmation throws on supabase error', async () => {
  resendError = new Error('bad email');
  resendEmail = null;
  const { cloudResendConfirmation } = await import('../src/lib/cloudSync.js');
  await assert.rejects(cloudResendConfirmation('user@example.com'), /bad email/);
  assert.equal(resendEmail, 'user@example.com');
});
