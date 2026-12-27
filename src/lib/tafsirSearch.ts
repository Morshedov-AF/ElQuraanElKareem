const tafsirNormalizeCache = new Map<string, { text: string; map: number[] }>();

/** Normalizes Arabic text for tafsir search and returns a map from normalized indices to original indices. */
export function normalizeArabic(value: string): { text: string; map: number[] } {
  const cached = tafsirNormalizeCache.get(value);
  if (cached) return cached;
  let out = '';
  const map: number[] = [];
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (/\s/.test(ch)) continue;
    if (/[\u064B-\u065F\u0670]/.test(ch)) continue;
    let folded = ch;
    if ('أإآٱ'.includes(ch)) folded = 'ا';
    else if (ch === 'ة') folded = 'ه';
    else if (ch === 'ى' || ch === 'ئ') folded = 'ي';
    folded = folded.toLowerCase();
    for (const c of folded) {
      out += c;
      map.push(i);
    }
  }
  const result = { text: out, map };
  if (tafsirNormalizeCache.size > 2000) tafsirNormalizeCache.clear();
  tafsirNormalizeCache.set(value, result);
  return result;
}

/** Returns a snippet of `text` around the first match of `query` using the normalized-to-original index map. */
export function tafsirSnippet(text: string, query: string, padding = 40): string | null {
  const norm = normalizeArabic(text);
  const nq = normalizeArabic(query).text;
  const idx = norm.text.indexOf(nq);
  if (idx < 0) return null;
  const startNorm = Math.max(0, idx - padding);
  const endNorm = Math.min(norm.text.length, idx + nq.length + padding);
  const start = norm.map[startNorm] ?? 0;
  const end = (norm.map[endNorm - 1] ?? text.length - 1) + 1;
  return text.slice(start, end);
}
