/** URL for a single word's audio on the Quran CDN (Mishary Al-Afasy word-by-word). */
export function wordAudioUrl(surah: number, ayah: number, wordIndex: number): string {
  const s = String(surah).padStart(3, '0');
  const a = String(ayah).padStart(3, '0');
  const w = String(wordIndex).padStart(3, '0');
  return `https://audio.qurancdn.com/wbw/${s}_${a}_${w}.mp3`;
}
