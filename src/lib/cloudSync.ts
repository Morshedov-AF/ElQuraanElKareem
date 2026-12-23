import { supabase } from './supabase';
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
  saveSearchOptions,
  loadTafsirEdition,
  saveTafsirEdition,
} from './storage';

export interface CloudUser {
  id: string;
  email: string | null;
}

const LAST_SYNC_KEY = 'sakina:cloud-last-sync';

function readDirect(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeDirect(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage failures.
  }
}

function loadTajweed(): boolean {
  return readDirect('sakina:tajweed') === '1';
}

function saveTajweed(enabled: boolean) {
  writeDirect('sakina:tajweed', enabled ? '1' : '0');
  try {
    window.dispatchEvent(new Event('sakina:tajweed-changed'));
  } catch {
    // Ignore missing window in non-browser environments.
  }
}

function loadHighContrast(): boolean {
  return readDirect('sakina:high-contrast') === '1';
}

function saveHighContrast(enabled: boolean) {
  writeDirect('sakina:high-contrast', enabled ? '1' : '0');
  try {
    if (enabled) document.documentElement.dataset.contrast = 'high';
    else delete document.documentElement.dataset.contrast;
  } catch {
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
  } catch {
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

export async function cloudPush(): Promise<void> {
  if (!supabase) throw new Error('Cloud not configured');
  const user = await cloudUser();
  if (!user) throw new Error('Not signed in');
  const payload = buildPayload();
  const updatedAt = new Date().toISOString();
  const { error } = await supabase
    .from('user_data')
    .upsert({ user_id: user.id, payload, updated_at: updatedAt }, { onConflict: 'user_id' });
  if (error) throw error;
  writeDirect(LAST_SYNC_KEY, updatedAt);
}

export async function cloudPull(): Promise<boolean> {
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
  const remoteUpdated = (data as any)?.updated_at as string | undefined;
  const localLast = readDirect(LAST_SYNC_KEY);
  // Conflict guard: skip if the cloud row is not newer than the last sync.
  if (remoteUpdated && localLast && remoteUpdated <= localLast) {
    return false;
  }
  if (!payload) return false;
  if (Array.isArray(payload.bookmarks)) saveBookmarks(payload.bookmarks as any);
  if (payload.notes && typeof payload.notes === 'object') saveNotes(payload.notes as any);
  if (Array.isArray(payload.hifz)) saveHifz(payload.hifz as any);
  if (payload.lastRead) saveLastRead(payload.lastRead as any);
  if (typeof payload.fontLevel === 'number') saveFontLevel(payload.fontLevel);
  if (typeof payload.nightMode === 'boolean') saveNightMode(payload.nightMode);
  if (typeof payload.lineSpacing === 'number') saveLineSpacing(payload.lineSpacing);
  if (typeof payload.reciterId === 'string') saveReciterId(payload.reciterId);
  if (payload.riwayahId === null || typeof payload.riwayahId === 'string') saveRiwayahId(payload.riwayahId as any);
  if (typeof payload.quranFontId === 'string') saveQuranFontId(payload.quranFontId);
  if (payload.downloadUnit === 'juz' || payload.downloadUnit === 'hizb' || payload.downloadUnit === 'quarter') saveDownloadUnit(payload.downloadUnit);
  if (payload.downloadLocation === 'app' || payload.downloadLocation === 'folder') saveDownloadLocation(payload.downloadLocation);
  if (Array.isArray(payload.disabledExtraRules)) saveDisabledExtraRules(payload.disabledExtraRules as any);
  if (payload.searchOptions && typeof payload.searchOptions === 'object') saveSearchOptions(payload.searchOptions as any);
  if (typeof payload.tafsirEdition === 'string') saveTafsirEdition(payload.tafsirEdition);
  if (typeof payload.tajweed === 'boolean') saveTajweed(payload.tajweed);
  if (typeof payload.highContrast === 'boolean') saveHighContrast(payload.highContrast);
  if (remoteUpdated) writeDirect(LAST_SYNC_KEY, remoteUpdated);
  return true;
}
