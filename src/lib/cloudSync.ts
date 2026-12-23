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
} from './storage';

export interface CloudUser {
  id: string;
  email: string | null;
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
}

export async function cloudUser(): Promise<CloudUser | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  const u = data.user;
  if (!u) return null;
  return { id: u.id, email: u.email ?? null };
}

export async function cloudPush(): Promise<void> {
  if (!supabase) throw new Error('Cloud not configured');
  const user = await cloudUser();
  if (!user) throw new Error('Not signed in');
  const payload = {
    bookmarks: loadBookmarks(),
    notes: loadNotes(),
    hifz: loadHifz(),
    lastRead: loadLastRead(),
    fontLevel: loadFontLevel(),
    nightMode: loadNightMode(),
  };
  const { error } = await supabase
    .from('user_data')
    .upsert({ user_id: user.id, payload, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw error;
}

export async function cloudPull(): Promise<void> {
  if (!supabase) throw new Error('Cloud not configured');
  const user = await cloudUser();
  if (!user) throw new Error('Not signed in');
  const { data, error } = await supabase
    .from('user_data')
    .select('payload')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw error;
  const payload = data?.payload as Record<string, unknown> | undefined;
  if (!payload) return;
  if (Array.isArray(payload.bookmarks)) saveBookmarks(payload.bookmarks as any);
  if (payload.notes && typeof payload.notes === 'object') saveNotes(payload.notes as any);
  if (Array.isArray(payload.hifz)) saveHifz(payload.hifz as any);
  if (payload.lastRead) saveLastRead(payload.lastRead as any);
  if (typeof payload.fontLevel === 'number') saveFontLevel(payload.fontLevel);
  if (typeof payload.nightMode === 'boolean') saveNightMode(payload.nightMode);
}