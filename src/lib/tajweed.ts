/** URL for a single word's audio on the Quran CDN (Mishary Al-Afasy word-by-word). */
export function wordAudioUrl(surah: number, ayah: number, wordIndex: number): string {
  const s = String(surah).padStart(3, '0');
  const a = String(ayah).padStart(3, '0');
  const w = String(wordIndex).padStart(3, '0');
  return `https://audio.qurancdn.com/wbw/${s}_${a}_${w}.mp3`;
}

import { Tajweed, toHtml } from '@quran.ws/tajweed';
import rules from '@quran.ws/tajweed-rules';

const engine = new Tajweed(rules as any);

const cache = new Map<string, string>();

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/**
 * Allow only the span tags that `toHtml` produces, in the exact shape it
 * produces them. Anything else (or a stray `<`/`>`) is dropped by falling
 * back to the fully escaped plain text, so the Quran text can never be
 * interpreted as markup.
 */
function sanitizeTajweedHtml(html: string, fallbackText: string): string {
  const fallback = escapeHtml(fallbackText);
  const tags = html.match(/<\/?[^>]+>/g) ?? [];
  for (const tag of tags) {
    if (tag === '</span>') continue;
    const ok =
      /^<span class="tajweed" data-rule="[^"]*" data-topic="[^"]*" style="color:[^"]*" title="[^"]*" aria-label="[^"]*">$/.test(
        tag,
      );
    if (!ok) return fallback;
  }
  // No unescaped angle brackets may remain outside of the allowed tags.
  if (/[<>]/.test(html.replace(/<\/?[^>]+>/g, ''))) return fallback;
  return html;
}

/** Returns HTML with tajweed colour spans for one ayah's Uthmani text. */
export function tajweedHtml(text: string): string {
  const cached = cache.get(text);
  if (cached) return cached;
  let result: string;
  try {
    const spans = engine.analyze(text);
    const html = toHtml(text, spans, rules as any);
    result = sanitizeTajweedHtml(html, text);
  } catch (err) {
    console.warn(err);
    result = escapeHtml(text);
  }
  cache.set(text, result);
  return result;
}
