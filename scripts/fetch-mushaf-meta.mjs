// Builds src/data/mushaf-meta.json: the Madani mushaf page (1..604), juz
// number (1..30) and hizb quarter (1..240) for every ayah, in global ayah
// order (1..6236). Source: AlQuran Cloud (quran-uthmani edition).
import { writeFile } from 'node:fs/promises';

const URL_ALL = 'https://api.alquran.cloud/v1/quran/quran-uthmani';

const response = await fetch(URL_ALL);
if (!response.ok) throw new Error(`HTTP ${response.status}`);
const json = await response.json();
if (json.code !== 200 || !Array.isArray(json.data?.surahs)) throw new Error('Bad response');

const rows = [];
for (const surah of json.data.surahs) {
  for (const ayah of surah.ayahs) {
    rows.push([ayah.number, ayah.page, ayah.juz, ayah.hizbQuarter]);
  }
}
rows.sort((a, b) => a[0] - b[0]);

if (rows.length !== 6236) throw new Error(`Expected 6236 ayahs, got ${rows.length}`);
const meta = rows.map(([number, page, juz, quarter], index) => {
  if (number !== index + 1) throw new Error(`Ayah number gap at ${index + 1}`);
  if (!(page >= 1 && page <= 604 && juz >= 1 && juz <= 30 && quarter >= 1 && quarter <= 240)) {
    throw new Error(`Bad metadata for ayah ${number}: ${page} ${juz} ${quarter}`);
  }
  return [page, juz, quarter];
});

await writeFile(new URL('../src/data/mushaf-meta.json', import.meta.url), JSON.stringify(meta) + '\n');
console.log(`Wrote src/data/mushaf-meta.json (${meta.length} ayahs)`);
