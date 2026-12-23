// Lists bundled assets that must be precached for a cold-start offline read:
// every tafsir/translation JSONZ file, the Mafatih book text and the Nahj book text.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function collectOfflineAssets(root = process.cwd()) {
  const assets = [];
  const tafsirDir = join(root, 'public', 'tafsir');
  if (existsSync(tafsirDir)) {
    for (const folder of readdirSync(tafsirDir, { withFileTypes: true })) {
      if (!folder.isDirectory()) continue;
      const dir = join(tafsirDir, folder.name);
      for (const file of readdirSync(dir)) {
        if (file.endsWith('.jsonz')) assets.push(`/tafsir/${folder.name}/${file}`);
      }
    }
  }
  for (const book of ['mafatih', 'nahj']) {
    if (existsSync(join(root, 'public', book, 'book.json'))) {
      assets.push(`/${book}/book.json`);
    }
  }
  return assets.sort();
}
