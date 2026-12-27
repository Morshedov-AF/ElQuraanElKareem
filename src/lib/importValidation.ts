import { isAyahRef, type AyahRef } from './storage.js';

export interface ImportResult {
  bookmarks: AyahRef[];
  lastRead: AyahRef | null;
  notes: Record<string, string>;
}

export function validateImport(data: unknown): ImportResult {
  const result: ImportResult = { bookmarks: [], lastRead: null, notes: {} };
  if (!data || typeof data !== 'object') return result;
  const obj = data as { bookmarks?: unknown; lastRead?: unknown; notes?: unknown };

  if (Array.isArray(obj.bookmarks)) {
    const refs: AyahRef[] = [];
    for (const item of obj.bookmarks) {
      let candidate: unknown = item;
      if (Array.isArray(item) && item.length >= 2) {
        candidate = { surah: item[0], ayah: item[1] };
      }
      if (isAyahRef(candidate)) refs.push(candidate);
    }
    if (refs.length > 0) {
      result.bookmarks = refs.sort((a, b) => a.surah - b.surah || a.ayah - b.ayah);
    }
  }

  const lr = obj.lastRead;
  if (lr && typeof lr === 'object') {
    const ref = lr as { surah?: unknown; ayah?: unknown };
    if (isAyahRef({ surah: ref.surah, ayah: ref.ayah })) {
      result.lastRead = { surah: ref.surah as number, ayah: ref.ayah as number };
    }
  }

  if (obj.notes && typeof obj.notes === 'object' && !Array.isArray(obj.notes)) {
    for (const [key, value] of Object.entries(obj.notes as Record<string, unknown>)) {
      if (typeof value !== 'string' || value.trim() === '') continue;
      const [surah, ayah] = key.split(':').map(Number);
      if (isAyahRef({ surah, ayah })) result.notes[key] = value;
    }
  }

  return result;
}
