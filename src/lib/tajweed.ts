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

/** Returns HTML with tajweed colour spans for one ayah's Uthmani text. */
export function tajweedHtml(text: string): string {
  const cached = cache.get(text);
  if (cached) return cached;
  const spans = engine.analyze(text);
  const html = toHtml(text, spans, rules as any);
  cache.set(text, html);
  return html;
}