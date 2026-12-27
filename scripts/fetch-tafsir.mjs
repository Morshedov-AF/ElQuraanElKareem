// Fetches the tafsir texts once at build time. All books, including the English
// translations, go to books-repo/books/tafsir/<book>/<surah>.jsonz (uploaded
// to the GitHub books repo). Each file holds { blocks, ayahs } where ayahs maps
// the ayah number to its text block index.
// Run with: node scripts/fetch-tafsir.mjs [--force]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT = resolve(__dirname, '../books-repo/books/tafsir');
const FORCE = process.argv.includes('--force');
const SURAHS = 114;

const THAQALAYN_BASE = 'https://cdn.jsdelivr.net/gh/narmafraz/ThaqalaynTafsirData@main';
const ALQURAN_BASE = 'https://api.alquran.cloud/v1/surah';

// Local folder -> remote Thaqalayn edition id.
const SHIA_BOOKS = {
  mizan: 'ar.mizan',
  majma: 'ar.majma',
  tibyan: 'ar.tibyan',
  burhan: 'ar.burhan',
  safi: 'ar.safi',
};

// Local folder -> remote alquran.cloud edition id.
const GENERAL_BOOKS = {
  muyassar: 'ar.muyassar',
  jalalayn: 'ar.jalalayn',
  qurtubi: 'ar.qurtubi',
};

// English translations used in the ayah modal.
const TRANSLATION_BOOKS = {
  'en-sahih': 'en.sahih',
  'en-pickthall': 'en.pickthall',
  'en-yusufali': 'en.yusufali',
};

function htmlToText(html) {
  return String(html ?? '')
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>/gi, '\n\n')
    .replace(/<hr[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function getJson(url, tries = 8) {
  // jsDelivr sometimes rate-limits; raw GitHub serves the same files as a fallback.
  const urls = [url];
  if (url.startsWith(THAQALAYN_BASE)) {
    urls.push(url.replace(THAQALAYN_BASE, 'https://raw.githubusercontent.com/narmafraz/ThaqalaynTafsirData/main'));
  }
  let lastError;
  for (let attempt = 1; attempt <= tries; attempt++) {
    for (const candidate of urls) {
      try {
        const res = await fetch(candidate, {
          headers: { Accept: 'application/json', 'User-Agent': 'elquraanelkareemQuranApp/1.0 (static build data fetch)' },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status} for ${candidate}`);
        return await res.json();
      } catch (error) {
        lastError = error;
      }
    }
    // Rate-limited or temporary error: wait before the next try.
    await new Promise((r) => setTimeout(r, attempt * 2000));
  }
  throw lastError;
}

async function exists(path) {
  try {
    await readFile(path);
    return true;
  } catch {
    return false;
  }
}

async function fetchShiaSurah(remoteId, surah) {
  const json = await getJson(`${THAQALAYN_BASE}/${remoteId}/${surah}.json`);
  const rawBlocks = Array.isArray(json?.blocks) ? json.blocks : [];
  const refs = Array.isArray(json?.ayahs) ? json.ayahs : [];
  // Keep only the blocks that at least one ayah uses, in a compact list.
  const blocks = [];
  const remap = new Map();
  const ayahs = {};
  for (const ref of refs) {
    const html = rawBlocks[ref.block];
    const text = typeof html === 'string' ? htmlToText(html) : '';
    if (!text) continue;
    if (!remap.has(ref.block)) {
      remap.set(ref.block, blocks.length);
      blocks.push(text);
    }
    ayahs[String(ref.ayah)] = remap.get(ref.block);
  }
  return { blocks, ayahs };
}

async function fetchGeneralSurah(remoteId, surah) {
  const json = await getJson(`${ALQURAN_BASE}/${surah}/${remoteId}`);
  const refs = Array.isArray(json?.data?.ayahs) ? json.data.ayahs : [];
  const blocks = [];
  const ayahs = {};
  for (const item of refs) {
    const text = String(item.text ?? '').trim();
    if (!text) continue;
    ayahs[String(item.numberInSurah)] = blocks.length;
    blocks.push(text);
  }
  return { blocks, ayahs };
}

async function runPool(tasks, limit = 3) {
  let index = 0;
  const workers = Array.from({ length: limit }, async () => {
    while (index < tasks.length) {
      const task = tasks[index++];
      await task();
    }
  });
  await Promise.all(workers);
}

async function downloadBook(folder, fetchSurah, outputRoot) {
  const dir = resolve(outputRoot, folder);
  await mkdir(dir, { recursive: true });
  const tasks = [];
  for (let surah = 1; surah <= SURAHS; surah++) {
    tasks.push(async () => {
      const file = resolve(dir, `${surah}.jsonz`);
      if (!FORCE && (await exists(file))) return;
      const data = await fetchSurah(surah);
      const count = Object.keys(data.ayahs).length;
      if (count === 0) throw new Error(`No ayah text for ${folder} surah ${surah}`);
      const gz = gzipSync(Buffer.from(JSON.stringify(data)), { level: 9 });
      await writeFile(file, gz);
      console.log(`${folder}/${surah}.jsonz (${count} ayahs, ${gz.length} bytes)`);
    });
  }
  await runPool(tasks, 2);
}

for (const [folder, remoteId] of Object.entries(SHIA_BOOKS)) {
  console.log(`Fetching ${folder}...`);
  await downloadBook(folder, (surah) => fetchShiaSurah(remoteId, surah), OUTPUT);
}
for (const [folder, remoteId] of Object.entries(GENERAL_BOOKS)) {
  console.log(`Fetching ${folder}...`);
  await downloadBook(folder, (surah) => fetchGeneralSurah(remoteId, surah), OUTPUT);
}
for (const [folder, remoteId] of Object.entries(TRANSLATION_BOOKS)) {
  console.log(`Fetching ${folder}...`);
  await downloadBook(folder, (surah) => fetchGeneralSurah(remoteId, surah), OUTPUT);
}
console.log('Done.');
