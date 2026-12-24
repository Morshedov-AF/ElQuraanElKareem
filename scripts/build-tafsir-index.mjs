// Builds one combined search index per tafsir book from the per-surah files
// in books-repo/books/tafsir, so the app can load all texts in a single
// request instead of 114. Run with: node scripts/build-tafsir-index.mjs
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync, gunzipSync } from 'node:zlib';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../books-repo/books/tafsir');
const SURAHS = 114;

async function main() {
  let folders = [];
  try {
    folders = await readdir(ROOT, { withFileTypes: true });
  } catch {
    console.error('No tafsir folder found; run fetch-tafsir first.');
    process.exit(1);
  }
  for (const entry of folders) {
    if (!entry.isDirectory()) continue;
    const folder = entry.name;
    // English translations are not part of the tafsir search index.
    if (folder.startsWith('en-')) continue;
    const dir = join(ROOT, folder);
    const items = await readdir(dir);
    const hasSurahs = items.some((f) => /^\d+\.jsonz$/.test(f));
    if (!hasSurahs) continue;
    const index = [];
    for (let surah = 1; surah <= SURAHS; surah++) {
      const file = join(dir, `${surah}.jsonz`);
      try {
        const gz = await readFile(file);
        const json = JSON.parse(gunzipSync(gz).toString('utf8'));
        const blocks = Array.isArray(json?.blocks) ? json.blocks : [];
        const text = blocks.join(' ');
        index.push({ surah, text });
      } catch (err) {
        console.warn(`${folder}/${surah}.jsonz skipped: ${err.message}`);
      }
    }
    if (index.length === 0) continue;
    const out = join(dir, 'index.jsonz');
    const gz = gzipSync(Buffer.from(JSON.stringify(index)), { level: 9 });
    await writeFile(out, gz);
    console.log(`${folder}/index.jsonz (${index.length} surahs, ${gz.length} bytes)`);
  }
  console.log('Done.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
