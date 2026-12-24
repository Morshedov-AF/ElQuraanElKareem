// Lists small bundled assets that must be precached for a cold-start offline read.
// All books (tafsir, English translations, Mafatih and Nahj) are downloaded on
// first use from the GitHub books repo, so there is nothing to precache here.
export function collectOfflineAssets() {
  return [];
}
