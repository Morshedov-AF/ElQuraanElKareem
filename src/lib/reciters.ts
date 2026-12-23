/** A recitation style (riwayah) of a reciter, with its own audio folder when it differs. */
export interface RiwayahOption {
  id: string;
  /** Name as shown in the app, for example "حفص عن عاصم". */
  name: string;
  /** everyayah.com folder for this riwayah; the reciter folder is used when absent. */
  folder?: string;
  fallbackFolder?: string;
  /** True when no verse-by-verse audio is known for this riwayah. */
  unavailable?: boolean;
}

/** Reciters whose verse-by-verse audio is hosted on everyayah.com. */
export interface Reciter {
  id: string;
  /** Name as shown in the app. */
  name: string;
  /** everyayah.com folder with 128 kbps (or the best available) files. */
  folder: string;
  /** Lower-bitrate folder used when the primary folder fails. */
  fallbackFolder?: string;
  /** Riwayat that this reciter recites. Defaults to Hafs 'an Asim. */
  riwayat?: RiwayahOption[];
}

/** One reciter with one riwayah: what the player, downloads and folders work with. */
export interface Recitation {
  /** Unique id: the reciter id for Hafs, or '<reciterId>--<riwayahId>' for other riwayat. */
  id: string;
  reciterId: string;
  /** Reciter name; same as reciterName, so a Recitation fits where a Reciter is expected. */
  name: string;
  reciterName: string;
  riwayahId: string;
  riwayahName: string;
  folder: string;
  fallbackFolder?: string;
}

export const HAFS_NAME = 'حفص عن عاصم';

/** Riwayah names that are not Hafs, as written in the reciter list. */
const QALOON = 'قالون عن نافع';
const DURI = 'الدوري عن أبي عمرو';
const WARSH = 'ورش عن نافع';
const KHALAF = 'خلف عن حمزة';
const SHUBA = 'شعبة عن عاصم';
const MUJAWWAD = 'حفص عن عاصم (مجود)';

/**
 * Reciters and their riwayat, from the reciter sheet.
 * A riwayah with no everyayah.com verse-by-verse folder is marked unavailable.
 */
export const RECITERS: Reciter[] = [
  {
    id: 'dokali',
    name: 'الدوكالي محمد العالم',
    folder: '',
    riwayat: [{ id: 'qaloon', name: QALOON, unavailable: true }],
  },
  {
    id: 'fateh-zubair',
    name: 'الفاتح محمد الزبير',
    folder: '',
    riwayat: [{ id: 'duri', name: DURI, unavailable: true }],
  },
  {
    id: 'rachid-belalia',
    name: 'رشيد بلعالية',
    folder: '',
    riwayat: [{ id: 'warsh', name: WARSH, unavailable: true }],
  },
  { id: 'ghamdi', name: 'سعد الغامدي', folder: 'Ghamadi_40kbps' },
  {
    id: 'abdulbasit',
    name: 'عبد الباسط عبد الصمد',
    folder: 'Abdul_Basit_Murattal_64kbps',
    fallbackFolder: 'Abdul_Basit_Murattal_192kbps',
    riwayat: [
      { id: 'hafs', name: HAFS_NAME },
      { id: 'hafs-mujawwad', name: MUJAWWAD, folder: 'Abdul_Basit_Mujawwad_128kbps' },
      { id: 'warsh', name: WARSH, folder: 'warsh/warsh_Abdul_Basit_128kbps' },
    ],
  },
  {
    id: 'sudais',
    name: 'عبد الرحمن السديس',
    folder: 'Abdurrahmaan_As-Sudais_64kbps',
    fallbackFolder: 'Abdurrahmaan_As-Sudais_192kbps',
  },
  {
    id: 'karani',
    name: 'عبد العزيز الكرعاني',
    folder: '',
    riwayat: [{ id: 'warsh', name: WARSH, unavailable: true }],
  },
  {
    id: 'hudhaify',
    name: 'علي الحذيفي',
    folder: 'Hudhaify_128kbps',
    fallbackFolder: 'Hudhaify_64kbps',
    riwayat: [
      { id: 'hafs', name: HAFS_NAME },
      { id: 'qaloon', name: QALOON, unavailable: true },
    ],
  },
  {
    id: 'qazabri',
    name: 'عمر القزابري',
    folder: '',
    riwayat: [{ id: 'warsh', name: WARSH, unavailable: true }],
  },
  { id: 'maher', name: 'ماهر المعيقلي', folder: 'MaherAlMuaiqly128kbps', fallbackFolder: 'Maher_AlMuaiqly_64kbps' },
  {
    id: 'minshawi',
    name: 'محمد صديق المنشاوي',
    folder: 'Minshawy_Murattal_128kbps',
    riwayat: [
      { id: 'duri', name: DURI, unavailable: true },
      { id: 'hafs', name: HAFS_NAME },
      {
        id: 'hafs-mujawwad',
        name: MUJAWWAD,
        folder: 'Minshawy_Mujawwad_64kbps',
        fallbackFolder: 'Minshawy_Mujawwad_192kbps',
      },
    ],
  },
  {
    id: 'husary',
    name: 'محمود خليل الحصري',
    folder: 'Husary_128kbps',
    fallbackFolder: 'Husary_64kbps',
    riwayat: [
      { id: 'duri', name: DURI, unavailable: true },
      { id: 'hafs', name: HAFS_NAME },
      {
        id: 'hafs-mujawwad',
        name: MUJAWWAD,
        folder: 'Husary_128kbps_Mujawwad',
        fallbackFolder: 'Husary_Mujawwad_64kbps',
      },
      { id: 'qaloon', name: QALOON, unavailable: true },
      { id: 'warsh', name: WARSH, unavailable: true },
    ],
  },
  {
    id: 'alafasy',
    name: 'مشاري راشد العفاسي',
    folder: 'Alafasy_128kbps',
    fallbackFolder: 'Alafasy_64kbps',
    riwayat: [
      { id: 'hafs', name: HAFS_NAME },
      { id: 'khalaf', name: KHALAF, unavailable: true },
      { id: 'shuba', name: SHUBA, unavailable: true },
    ],
  },
  {
    id: 'nureen',
    name: 'نورين محمد صديق',
    folder: '',
    riwayat: [
      { id: 'duri', name: DURI, unavailable: true },
      { id: 'hafs', name: HAFS_NAME, unavailable: true },
    ],
  },
  {
    id: 'dussary',
    name: 'ياسر الدوسري',
    folder: 'Yasser_Ad-Dussary_128kbps',
  },
  {
    id: 'yassin-jazairi',
    name: 'ياسين الجزائري',
    folder: 'warsh/warsh_yassin_al_jazaery_64kbps',
    riwayat: [{ id: 'warsh', name: WARSH }],
  },
];

export const DEFAULT_RECITER_ID = 'alafasy';
export const DEFAULT_RIWAYAH_ID = 'hafs';

/** Playable riwayat of a reciter. Reciters with no list recite Hafs 'an Asim. */
export function getRiwayat(reciter: Reciter): RiwayahOption[] {
  const all =
    reciter.riwayat && reciter.riwayat.length > 0
      ? reciter.riwayat
      : [{ id: DEFAULT_RIWAYAH_ID, name: HAFS_NAME }];
  return all.filter((item) => !item.unavailable);
}

/** Reciters with at least one riwayah that has audio files. */
export const AVAILABLE_RECITERS: Reciter[] = RECITERS.filter((reciter) =>
  getRiwayat(reciter).some((item) => Boolean(item.folder ?? reciter.folder)),
);

export function getReciter(id: string): Reciter {
  return (
    AVAILABLE_RECITERS.find((reciter) => reciter.id === id) ??
    AVAILABLE_RECITERS.find((reciter) => reciter.id === DEFAULT_RECITER_ID) ??
    AVAILABLE_RECITERS[0]
  );
}

/** Picks the wanted riwayah when the reciter has it, otherwise Hafs, otherwise the first one. */
function chooseRiwayah(riwayat: RiwayahOption[], wanted?: string | null): RiwayahOption {
  return (
    riwayat.find((item) => item.id === wanted) ??
    riwayat.find((item) => item.id === DEFAULT_RIWAYAH_ID) ??
    riwayat[0] ?? { id: DEFAULT_RIWAYAH_ID, name: HAFS_NAME }
  );
}

/** Keeps the wanted riwayah when the reciter recites it, otherwise uses a playable one. */
export function resolveRiwayahId(reciterId: string, wanted?: string | null): string {
  return chooseRiwayah(getRiwayat(getReciter(reciterId)), wanted).id;
}

/** Builds the full recitation (reciter + riwayah) that owns audio files and downloads. */
export function getRecitation(reciterId: string, riwayahId?: string | null): Recitation {
  const reciter = getReciter(reciterId);
  const riwayat = getRiwayat(reciter);
  const riwayah = chooseRiwayah(riwayat, riwayahId);
  const single = riwayat.length === 1;
  const id = single || riwayah.id === DEFAULT_RIWAYAH_ID ? reciter.id : `${reciter.id}--${riwayah.id}`;
  const unavailable = Boolean(riwayah.unavailable);
  return {
    id,
    reciterId: reciter.id,
    name: reciter.name,
    reciterName: reciter.name,
    riwayahId: riwayah.id,
    riwayahName: riwayah.name,
    folder: unavailable ? '' : (riwayah.folder ?? reciter.folder),
    fallbackFolder: unavailable || riwayah.folder ? riwayah.fallbackFolder : reciter.fallbackFolder,
  };
}

/** Reads a saved recitation id such as 'alafasy' or 'abdulbasit--warsh'. */
export function getRecitationById(id: string): Recitation {
  const [reciterId, riwayahId] = id.split('--');
  return getRecitation(reciterId, riwayahId);
}

/** Name for lists: the reciter, plus the riwayah when it is not Hafs 'an Asim. */
export function recitationLabel(id: string): string {
  const recitation = getRecitationById(id);
  return recitation.riwayahName === HAFS_NAME
    ? recitation.reciterName
    : `${recitation.reciterName} · ${recitation.riwayahName}`;
}

function pad3(value: number): string {
  return String(value).padStart(3, '0');
}

function folderUrl(folder: string, surah: number, ayah: number): string {
  return `https://everyayah.com/data/${folder}/${pad3(surah)}${pad3(ayah)}.mp3`;
}

/** Primary and fallback audio URL for one ayah. */
export function ayahAudioUrls(reciter: Reciter, surah: number, ayah: number): { url: string; fallback?: string } {
  return {
    url: folderUrl(reciter.folder, surah, ayah),
    fallback: reciter.fallbackFolder ? folderUrl(reciter.fallbackFolder, surah, ayah) : undefined,
  };
}
