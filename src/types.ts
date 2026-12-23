export interface RawAyah {
  n: number;
  /** Global ayah number from 1 to 6236. */
  id: number;
  /** Uthmani script, used for reading and display. */
  text: string;
  /** Imla'i script, used for search and word statistics. */
  simple: string;
  /** Primary recitation URL for this ayah. */
  audio: string;
  /** Backup recitation URL for this ayah. */
  fallback: string;
}

export interface RawSurah {
  number: number;
  name: string;
  englishName: string;
  revelation: string;
  ayahCount: number;
  bismillahPre: boolean;
  ayahs: RawAyah[];
}

export interface QuranMeta {
  generatedAt: string;
  totalSurahs: number;
  totalAyahs: number;
  bismillah: string;
  source: {
    provider: string;
    chapters: string;
    uthmani: string;
    imlaei: string;
  };
  reciter: {
    arabicName: string;
    englishName: string;
    narration: string;
    primaryAudio: string;
    fallbackAudio: string;
  };
  audioFallbackPattern: string;
}

export interface QuranData {
  meta: QuranMeta;
  surahs: RawSurah[];
}

export type TabId =
  | 'read'
  | 'tafsir'
  | 'search'
  | 'stats'
  | 'misc'
  | 'adhan'
  | 'adhan-year'
  | 'adhan-qibla'
  | 'adhan-settings'
  | 'settings';

/** Pages in the top and bottom bars. Each page can hold inner tabs. */
export type MainTabId = 'quran' | 'tafsir' | 'search' | 'misc' | 'adhan' | 'settings';

export interface ReaderTarget {
  surah: number;
  ayah: number;
  /** Changes on every jump so the same ayah can be opened again. */
  token: number;
  /** Optional search term to highlight inside the ayah text. */
  term?: string;
}
