/** Fonts made for writing Quran text. Each is self-hosted so it works offline. */
export interface QuranFont {
  id: string;
  /** Arabic name shown in the app. */
  name: string;
  /** Latin name of the typeface. */
  latin: string;
  /** Value for the --quran-font CSS variable. */
  family: string;
}

export const QURAN_FONTS: QuranFont[] = [
  {
    id: 'amiri',
    name: 'أميري قرآن',
    latin: 'Amiri Quran',
    family: "'Amiri Quran', 'IBM Plex Sans Arabic', serif",
  },
  {
    id: 'uthmanic-hafs',
    name: 'الخط العثماني',
    latin: 'Uthmanic Hafs',
    family: "'Uthmanic Hafs', 'Amiri Quran', serif",
  },
  {
    id: 'kfgqpc-naskh',
    name: 'نسخ مجمع الملك فهد',
    latin: 'Uthman Taha Naskh',
    family: "'KFGQPC Naskh', 'Amiri Quran', serif",
  },
  {
    id: 'me-quran',
    name: 'مِي قرآن',
    latin: 'Me Quran',
    family: "'Me Quran', 'Amiri Quran', serif",
  },
  {
    id: 'scheherazade',
    name: 'شهرزاد الجديد',
    latin: 'Scheherazade New',
    family: "'Scheherazade New', 'Amiri Quran', serif",
  },
];

export const DEFAULT_QURAN_FONT_ID = 'amiri';

export function getQuranFont(id: string): QuranFont {
  return QURAN_FONTS.find((font) => font.id === id) ?? QURAN_FONTS[0];
}
