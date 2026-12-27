import { supabase } from './supabase';
import type { AyahRef } from './storage';
import type { HifzItem } from './storage';
import {
  loadBookmarks,
  saveBookmarks,
  loadNotes,
  saveNotes,
  loadHifz,
  saveHifz,
  loadLastRead,
  saveLastRead,
  loadFontLevel,
  saveFontLevel,
  loadNightMode,
  saveNightMode,
  loadLineSpacing,
  saveLineSpacing,
  loadReciterId,
  saveReciterId,
  loadRiwayahId,
  saveRiwayahId,
  loadQuranFontId,
  saveQuranFontId,
  loadDownloadUnit,
  saveDownloadUnit,
  loadDownloadLocation,
  saveDownloadLocation,
  loadDisabledExtraRules,
  saveDisabledExtraRules,
  loadSearchOptions,
  normalizeSearchOptions,
  saveSearchOptions,
  loadTafsirEdition,
  saveTafsirEdition,
} from './storage';

export interface CloudUser {
  id: string;
  email: string | null;
}

const LAST_SYNC_KEY = 'elquraanelkareem:cloud-last-sync';
const LOCAL_UPDATED_KEY = 'elquraanelkareem:local-updated';

export class CloudSyncConflictError extends Error {
  code = 'CONFLICT' as const;
  localUpdatedAt: string | null;
  remoteUpdatedAt: string | null;
  conflictingKeys: string[];
  constructor(
    localUpdatedAt: string | null,
    remoteUpdatedAt: string | null,
    conflictingKeys: string[] = [],
  ) {
    super('CONFLICT');
    this.name = 'CloudSyncConflictError';
    this.localUpdatedAt = localUpdatedAt;
    this.remoteUpdatedAt = remoteUpdatedAt;
    this.conflictingKeys = conflictingKeys;
  }
}

/** Returns the top-level keys whose values differ between two sync payloads. */
export function getConflictingSyncKeys(
  localPayload: Record<string, unknown> | null | undefined,
  remotePayload: Record<string, unknown> | null | undefined,
): string[] {
  const keys = new Set<string>();
  if (localPayload) Object.keys(localPayload).forEach((key) => keys.add(key));
  if (remotePayload) Object.keys(remotePayload).forEach((key) => keys.add(key));
  const out: string[] = [];
  for (const key of keys) {
    if (!deepEqual((localPayload as Record<string, unknown> | null)?.[key], (remotePayload as Record<string, unknown> | null)?.[key])) {
      out.push(key);
    }
  }
  return out.sort();
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null) return a === b;
  if (typeof a !== typeof b) return false;
  if (typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== (b as unknown[]).length) return false;
    return a.every((item, index) => deepEqual(item, (b as unknown[])[index]));
  }
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  if (ka.length !== kb.length) return false;
  return ka.every((key) => deepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
}

export interface CloudSyncOptions {
  force?: boolean;
}

function readLocalUpdated(): string | null {
  return readDirect(LOCAL_UPDATED_KEY);
}

function writeLocalUpdated(value: string) {
  writeDirect(LOCAL_UPDATED_KEY, value);
}

function readDirect(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch (err) {
    console.warn(err);
    return null;
  }
}

function writeDirect(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch (err) {
    console.warn(err);
    // Ignore storage failures.
  }
}

function loadTajweed(): boolean {
  return readDirect('elquraanelkareem:tajweed') === '1';
}

function saveTajweed(enabled: boolean) {
  writeDirect('elquraanelkareem:tajweed', enabled ? '1' : '0');
  void import('./storage.js')
    .then((m) => {
      try {
        m.touchLocalData?.();
      } catch (err) {
        console.warn(err);
        // Ignore.
      }
    })
    .catch(() => {
      // Ignore.
    });
  try {
    window.dispatchEvent(new Event('elquraanelkareem:tajweed-changed'));
  } catch (err) {
    console.warn(err);
    // Ignore missing window in non-browser environments.
  }
}

function loadHighContrast(): boolean {
  return readDirect('elquraanelkareem:high-contrast') === '1';
}

function saveHighContrast(enabled: boolean) {
  writeDirect('elquraanelkareem:high-contrast', enabled ? '1' : '0');
  void import('./storage.js')
    .then((m) => {
      try {
        m.touchLocalData?.();
      } catch (err) {
        console.warn(err);
        // Ignore.
      }
    })
    .catch(() => {
      // Ignore.
    });
  try {
    if (enabled) document.documentElement.dataset.contrast = 'high';
    else delete document.documentElement.dataset.contrast;
  } catch (err) {
    console.warn(err);
    // Ignore missing document in non-browser environments.
  }
}

export async function cloudSignIn(email: string, password: string) {
  if (!supabase) throw new Error('Cloud not configured');
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.user;
}

export async function cloudSignUp(email: string, password: string) {
  if (!supabase) throw new Error('Cloud not configured');
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  return data.user;
}

export async function cloudResendConfirmation(email: string) {
  if (!supabase) throw new Error('Cloud not configured');
  const { error } = await supabase.auth.resend({ type: 'signup', email });
  if (error) throw error;
}

export async function cloudSignOut() {
  if (!supabase) return;
  await supabase.auth.signOut();
  try {
    window.localStorage.removeItem(LAST_SYNC_KEY);
    window.localStorage.removeItem(LOCAL_UPDATED_KEY);
  } catch (err) {
    console.warn(err);
    // Ignore.
  }
}

export async function cloudUser(): Promise<CloudUser | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  const u = data.user;
  if (!u) return null;
  return { id: u.id, email: u.email ?? null };
}

function buildPayload() {
  return {
    bookmarks: loadBookmarks(),
    notes: loadNotes(),
    hifz: loadHifz(),
    lastRead: loadLastRead(),
    fontLevel: loadFontLevel(),
    nightMode: loadNightMode(),
    lineSpacing: loadLineSpacing(),
    reciterId: loadReciterId(),
    riwayahId: loadRiwayahId(),
    quranFontId: loadQuranFontId(),
    downloadUnit: loadDownloadUnit(),
    downloadLocation: loadDownloadLocation(),
    disabledExtraRules: loadDisabledExtraRules(),
    searchOptions: loadSearchOptions(),
    tafsirEdition: loadTafsirEdition(),
    tajweed: loadTajweed(),
    highContrast: loadHighContrast(),
  };
}

export async function cloudPush(options: CloudSyncOptions = {}): Promise<void> {
  if (!supabase) throw new Error('Cloud not configured');
  const user = await cloudUser();
  if (!user) throw new Error('Not signed in');
  // Check the remote row first so we do not overwrite newer cloud data silently.
  const { data: existing, error: selectError } = await supabase
    .from('user_data')
    .select('payload, updated_at')
    .eq('user_id', user.id)
    .maybeSingle();
  if (selectError) throw selectError;
  const remotePayload = (existing as { payload?: Record<string, unknown> } | null)?.payload;
  const remoteUpdated = (existing as { updated_at?: string } | null)?.updated_at;
  const lastSync = readDirect(LAST_SYNC_KEY);
  const localUpdated = readLocalUpdated();
  const force = !!options.force;
  if (remoteUpdated && !force) {
    const remoteDirty = !lastSync || remoteUpdated > lastSync;
    const localDirty = !!localUpdated && (!lastSync || localUpdated > lastSync);
    const remoteNewer =
      !lastSync ? !!localUpdated && remoteUpdated > localUpdated : remoteDirty && !localDirty;
    if (remoteDirty || remoteNewer) {
      const localPayload = buildPayload() as Record<string, unknown>;
      throw new CloudSyncConflictError(
        localUpdated,
        remoteUpdated ?? null,
        getConflictingSyncKeys(localPayload, remotePayload),
      );
    }
  }
  try {
    const m = await import('./storage.js');
    m.setSuppressLocalTouch?.(true);
  } catch (err) {
    console.warn(err);
    // Ignore.
  }
  const payload = buildPayload();
  const updatedAt = new Date().toISOString();
  try {
    const { error } = await supabase
      .from('user_data')
      .upsert({ user_id: user.id, payload, updated_at: updatedAt }, { onConflict: 'user_id' });
    if (error) throw error;
    writeDirect(LAST_SYNC_KEY, updatedAt);
    writeLocalUpdated(updatedAt);
  } finally {
    try {
      const m = await import('./storage.js');
      m.setSuppressLocalTouch?.(false);
    } catch (err) {
      console.warn(err);
      // Ignore.
    }
  }
}

export async function cloudPull(options: CloudSyncOptions = {}): Promise<boolean> {
  if (!supabase) throw new Error('Cloud not configured');
  const user = await cloudUser();
  if (!user) throw new Error('Not signed in');
  const { data, error } = await supabase
    .from('user_data')
    .select('payload, updated_at')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw error;
  const payload = data?.payload as Record<string, unknown> | undefined;
  const remoteUpdated = (data as { updated_at?: string } | null)?.updated_at;
  if (!payload) return false;
  // Legacy rows without updated_at: apply without conflict checks.
  if (!remoteUpdated) {
    try {
      const m = await import('./storage.js');
      m.setSuppressLocalTouch?.(true);
    } catch (err) {
      console.warn(err);
      // Ignore.
    }
    try {
      if (Array.isArray(payload.bookmarks)) saveBookmarks(payload.bookmarks as AyahRef[]);
      if (payload.notes && typeof payload.notes === 'object') saveNotes(payload.notes as Record<string, string>);
      if (Array.isArray(payload.hifz)) saveHifz(payload.hifz as HifzItem[]);
      if (payload.lastRead) saveLastRead(payload.lastRead as AyahRef);
      if (typeof payload.fontLevel === 'number') saveFontLevel(payload.fontLevel);
      if (typeof payload.nightMode === 'boolean') saveNightMode(payload.nightMode);
      if (typeof payload.lineSpacing === 'number') saveLineSpacing(payload.lineSpacing);
      if (typeof payload.reciterId === 'string') saveReciterId(payload.reciterId);
      if (payload.riwayahId === null || typeof payload.riwayahId === 'string') saveRiwayahId(payload.riwayahId as string | null);
      if (typeof payload.quranFontId === 'string') saveQuranFontId(payload.quranFontId);
      if (payload.downloadUnit === 'juz' || payload.downloadUnit === 'hizb' || payload.downloadUnit === 'quarter') saveDownloadUnit(payload.downloadUnit);
      if (payload.downloadLocation === 'app' || payload.downloadLocation === 'folder') saveDownloadLocation(payload.downloadLocation);
      if (Array.isArray(payload.disabledExtraRules)) saveDisabledExtraRules(payload.disabledExtraRules as string[]);
      if (payload.searchOptions && typeof payload.searchOptions === 'object') saveSearchOptions(normalizeSearchOptions(payload.searchOptions));
      if (typeof payload.tafsirEdition === 'string') saveTafsirEdition(payload.tafsirEdition);
      if (typeof payload.tajweed === 'boolean') saveTajweed(payload.tajweed);
      if (typeof payload.highContrast === 'boolean') saveHighContrast(payload.highContrast);
    } finally {
      try {
        const m = await import('./storage.js');
        m.setSuppressLocalTouch?.(false);
      } catch (err) {
        console.warn(err);
        // Ignore.
      }
    }
    return true;
  }
  const lastSync = readDirect(LAST_SYNC_KEY);
  const localUpdated = readLocalUpdated();
  const force = !!options.force;
  const remoteDirty = !lastSync || remoteUpdated > lastSync;
  const localDirty = !!localUpdated && (!lastSync || localUpdated > lastSync);
  // Decide whether this is a conflict.
  let conflict = false;
  if (!force) {
    if (!lastSync) {
      // No common baseline: conflict only if both sides have data newer than nothing? Compare timestamps.
      if (localUpdated && remoteUpdated > localUpdated) {
        // remote newer: not conflict, will apply
      } else if (localUpdated && localUpdated > remoteUpdated) {
        // local newer: skip to avoid dropping local
        return false;
      } else if (localUpdated && localUpdated === remoteUpdated) {
        // same: skip
        return false;
      }
      // if no localUpdated, apply
    } else if (remoteDirty && localDirty) {
      conflict = true;
    } else if (localDirty && !remoteDirty) {
      // local newer, remote not changed: skip to avoid overwriting local with older remote
      return false;
    } else if (!remoteDirty) {
      // remote not newer: skip
      return false;
    }
  }
  if (conflict && !force) {
    const localPayload = buildPayload() as Record<string, unknown>;
    throw new CloudSyncConflictError(
      localUpdated,
      remoteUpdated ?? null,
      getConflictingSyncKeys(localPayload, payload),
    );
  }
  // Apply remote payload (newer wins or forced).
  try {
    const m = await import('./storage.js');
    m.setSuppressLocalTouch?.(true);
  } catch (err) {
    console.warn(err);
    // Ignore.
  }
  try {
    if (Array.isArray(payload.bookmarks)) saveBookmarks(payload.bookmarks as AyahRef[]);
    if (payload.notes && typeof payload.notes === 'object') saveNotes(payload.notes as Record<string, string>);
    if (Array.isArray(payload.hifz)) saveHifz(payload.hifz as HifzItem[]);
    if (payload.lastRead) saveLastRead(payload.lastRead as AyahRef);
    if (typeof payload.fontLevel === 'number') saveFontLevel(payload.fontLevel);
    if (typeof payload.nightMode === 'boolean') saveNightMode(payload.nightMode);
    if (typeof payload.lineSpacing === 'number') saveLineSpacing(payload.lineSpacing);
    if (typeof payload.reciterId === 'string') saveReciterId(payload.reciterId);
    if (payload.riwayahId === null || typeof payload.riwayahId === 'string') saveRiwayahId(payload.riwayahId as string | null);
    if (typeof payload.quranFontId === 'string') saveQuranFontId(payload.quranFontId);
    if (payload.downloadUnit === 'juz' || payload.downloadUnit === 'hizb' || payload.downloadUnit === 'quarter') saveDownloadUnit(payload.downloadUnit);
    if (payload.downloadLocation === 'app' || payload.downloadLocation === 'folder') saveDownloadLocation(payload.downloadLocation);
    if (Array.isArray(payload.disabledExtraRules)) saveDisabledExtraRules(payload.disabledExtraRules as string[]);
    if (payload.searchOptions && typeof payload.searchOptions === 'object') saveSearchOptions(normalizeSearchOptions(payload.searchOptions));
    if (typeof payload.tafsirEdition === 'string') saveTafsirEdition(payload.tafsirEdition);
    if (typeof payload.tajweed === 'boolean') saveTajweed(payload.tajweed);
    if (typeof payload.highContrast === 'boolean') saveHighContrast(payload.highContrast);
  } finally {
    try {
      const m = await import('./storage.js');
      m.setSuppressLocalTouch?.(false);
    } catch (err) {
      console.warn(err);
      // Ignore.
    }
  }
  writeDirect(LAST_SYNC_KEY, remoteUpdated);
  writeLocalUpdated(remoteUpdated);
  return true;
}
