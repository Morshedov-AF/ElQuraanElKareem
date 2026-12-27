// Fetches the Quran text once at build/development time and writes a bundled,
// self-contained JSON file. Run with: npm run fetch-data
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT = resolve(__dirname, '../src/data/quran.json');

const API = 'https://api.quran.com/api/v4';
const ENDPOINTS = {
  chapters: `${API}/chapters?language=ar`,
  uthmani: `${API}/quran/verses/uthmani`,
  imlaei: `${API}/quran/verses/imlaei`,
};

const EXPECTED_SURAHS = 114;
const EXPECTED_AYAHS = 6236;
const pad3 = (value) => String(value).padStart(3, '0');

async function getJson(url) {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'elquraanelkareemQuranApp/1.0 (static build data fetch)',
    },
  });
  if (!response.ok) {
    throw new Error(`Request failed (${response.status}) for ${url}`);
  }
  return response.json();
}

function cleanText(value) {
  return String(value ?? '')
    .replace(/\uFEFF/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function fail(message) {
  console.error(`\n✗ Data validation failed: ${message}`);
  process.exit(1);
}

console.log('Fetching Quran data from Quran.com API v4…');
const [chaptersResponse, uthmaniResponse, imlaeiResponse] = await Promise.all([
  getJson(ENDPOINTS.chapters),
  getJson(ENDPOINTS.uthmani),
  getJson(ENDPOINTS.imlaei),
]);

const chapters = chaptersResponse.chapters ?? [];
const uthmani = uthmaniResponse.verses ?? [];
const imlaei = imlaeiResponse.verses ?? [];

if (chapters.length !== EXPECTED_SURAHS) fail(`expected 114 chapters, got ${chapters.length}`);
if (uthmani.length !== EXPECTED_AYAHS) fail(`expected 6236 Uthmani verses, got ${uthmani.length}`);
if (imlaei.length !== EXPECTED_AYAHS) fail(`expected 6236 Imla'i verses, got ${imlaei.length}`);

// Validate that both text editions describe the same 6236 verses, in order.
for (let i = 0; i < EXPECTED_AYAHS; i += 1) {
  if (uthmani[i].id !== i + 1 || uthmani[i].verse_key !== imlaei[i].verse_key) {
    fail(`verse mismatch at position ${i + 1}: ${uthmani[i]?.verse_key} vs ${imlaei[i]?.verse_key}`);
  }
  if (!cleanText(uthmani[i].text_uthmani) || !cleanText(imlaei[i].text_imlaei)) {
    fail(`empty verse text at ${uthmani[i].verse_key}`);
  }
}

const uthmaniByKey = new Map(uthmani.map((verse) => [verse.verse_key, verse]));
const imlaeiByKey = new Map(imlaei.map((verse) => [verse.verse_key, verse]));
const bismillah = cleanText(uthmaniByKey.get('1:1')?.text_uthmani);

let globalAyahId = 0;
const surahs = chapters.map((chapter) => {
  const ayahs = [];
  for (let ayahNumber = 1; ayahNumber <= chapter.verses_count; ayahNumber += 1) {
    const key = `${chapter.id}:${ayahNumber}`;
    const display = uthmaniByKey.get(key);
    const simple = imlaeiByKey.get(key);
    if (!display || !simple) fail(`missing verse ${key}`);
    globalAyahId += 1;
    ayahs.push({
      n: ayahNumber,
      id: globalAyahId,
      text: cleanText(display.text_uthmani),
      simple: cleanText(simple.text_imlaei),
      audio: `https://everyayah.com/data/Alafasy_128kbps/${pad3(chapter.id)}${pad3(ayahNumber)}.mp3`,
      fallback: `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${globalAyahId}.mp3`,
    });
  }
  return {
    number: chapter.id,
    name: chapter.name_arabic,
    englishName: chapter.name_simple,
    revelation: chapter.revelation_place === 'makkah' ? 'مكية' : 'مدنية',
    ayahCount: chapter.verses_count,
    bismillahPre: Boolean(chapter.bismillah_pre),
    ayahs,
  };
});

// Integrity checks before writing the bundled file.
if (surahs.length !== EXPECTED_SURAHS) fail(`expected 114 surahs, got ${surahs.length}`);
const totalAyahs = surahs.reduce((sum, surah) => sum + surah.ayahs.length, 0);
if (totalAyahs !== EXPECTED_AYAHS) fail(`expected 6236 ayahs, got ${totalAyahs}`);
surahs.forEach((surah, index) => {
  if (surah.number !== index + 1) fail(`surah numbers are not sequential at ${surah.number}`);
  if (surah.ayahCount !== surah.ayahs.length) fail(`ayah count mismatch in surah ${surah.number}`);
  if (!surah.name || !surah.ayahs.length) fail(`incomplete surah ${surah.number}`);
});
if (!bismillah) fail('missing Bismillah text');

const data = {
  meta: {
    generatedAt: new Date().toISOString(),
    totalSurahs: surahs.length,
    totalAyahs,
    bismillah,
    source: {
      provider: 'Quran.com API v4',
      chapters: ENDPOINTS.chapters,
      uthmani: ENDPOINTS.uthmani,
      imlaei: ENDPOINTS.imlaei,
    },
    reciter: {
      arabicName: 'مشاري راشد العفاسي',
      englishName: 'Mishary Rashid Alafasy',
      narration: 'حفص عن عاصم',
      primaryAudio: 'everyayah.com — Alafasy_128kbps',
      fallbackAudio: 'cdn.islamic.network — ar.alafasy (128 kbps)',
    },
    audioFallbackPattern: 'https://cdn.islamic.network/quran/audio/128/ar.alafasy/{id}.mp3',
  },
  surahs,
};

await mkdir(dirname(OUTPUT), { recursive: true });
await writeFile(OUTPUT, JSON.stringify(data), 'utf8');

const bytes = Buffer.byteLength(JSON.stringify(data), 'utf8');
console.log(`✓ Saved ${OUTPUT}`);
console.log(`✓ Surahs: ${surahs.length}`);
console.log(`✓ Ayahs: ${totalAyahs}`);
console.log(`✓ First surah: ${surahs[0].name} (${surahs[0].ayahs.length} ayahs)`);
console.log(`✓ Last surah: ${surahs[113].name} (${surahs[113].ayahs.length} ayahs)`);
console.log(`✓ File size: ${(bytes / 1024 / 1024).toFixed(2)} MB`);
