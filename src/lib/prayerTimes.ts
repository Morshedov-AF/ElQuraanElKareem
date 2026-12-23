// Offline prayer-time engine: spherical astronomy and the Equation of Time.
// It uses no network and no external API, and includes no third-party code.
// The formulas follow the standard PrayTimes calculation steps
// (Hamid Zarrabi-Zadeh, LGPL), rewritten here in TypeScript.

export type PrayerKey = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export const PRAYER_KEYS: PrayerKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

export const PRAYER_NAMES_AR: Record<PrayerKey, string> = {
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

export type CalculationMethodId = 'UmmAlQura' | 'MWL' | 'Egyptian' | 'Jafari';

export interface CalculationMethodDef {
  id: CalculationMethodId;
  nameAr: string;
  nameEn: string;
  /** Fajr angle below the horizon, in degrees. */
  fajrAngle: number;
  /** Isha angle below the horizon, or null when an interval is used. */
  ishaAngle: number | null;
  /** Isha minutes after Maghrib, or null when an angle is used. */
  ishaIntervalMinutes: number | null;
  /** Maghrib angle below the horizon, or null for sunset. */
  maghribAngle: number | null;
  paramsAr: string;
}

export const CALCULATION_METHODS: Record<CalculationMethodId, CalculationMethodDef> = {
  UmmAlQura: {
    id: 'UmmAlQura',
    nameAr: 'أم القرى',
    nameEn: 'Umm Al-Qura',
    fajrAngle: 18.5,
    ishaAngle: null,
    ishaIntervalMinutes: 90,
    maghribAngle: null,
    paramsAr: 'الفجر 18.5°، والعشاء بعد المغرب 90 دقيقة',
  },
  MWL: {
    id: 'MWL',
    nameAr: 'رابطة العالم الإسلامي',
    nameEn: 'Muslim World League',
    fajrAngle: 18,
    ishaAngle: 17,
    ishaIntervalMinutes: null,
    maghribAngle: null,
    paramsAr: 'الفجر 18°، والعشاء 17°',
  },
  Egyptian: {
    id: 'Egyptian',
    nameAr: 'الهيئة المصرية العامة للمساحة',
    nameEn: 'Egyptian General Authority of Survey',
    fajrAngle: 19.5,
    ishaAngle: 17.5,
    ishaIntervalMinutes: null,
    maghribAngle: null,
    paramsAr: 'الفجر 19.5°، والعشاء 17.5°',
  },
  Jafari: {
    id: 'Jafari',
    nameAr: 'المذهب الجعفري',
    nameEn: 'Jafari (Shia Ithna-Ashari)',
    fajrAngle: 16,
    ishaAngle: 14,
    ishaIntervalMinutes: null,
    maghribAngle: 4,
    paramsAr: 'الفجر 16°، والمغرب 4°، والعشاء 14°',
  },
};

export const CALCULATION_METHOD_ORDER: CalculationMethodId[] = ['UmmAlQura', 'MWL', 'Egyptian', 'Jafari'];

export type AsrJuristic = 'standard' | 'hanafi';
export type HighLatitudeRule = 'AngleBased' | 'OneSeventh' | 'None';

export const HIGH_LATITUDE_ORDER: HighLatitudeRule[] = ['AngleBased', 'OneSeventh', 'None'];

export const HIGH_LATITUDE_LABELS_AR: Record<HighLatitudeRule, string> = {
  AngleBased: 'حسب الزاوية',
  OneSeventh: 'سُبع الليل',
  None: 'بدون احتياط',
};

export interface DateParts {
  year: number;
  /** 1 to 12. */
  month: number;
  /** 1 to 31. */
  day: number;
}

export interface PrayerCalculationInput {
  date: DateParts;
  latitude: number;
  longitude: number;
  /** Meters above sea level. Used for the sunrise and sunset horizon dip. */
  elevation?: number;
  /** UTC offset in minutes, including daylight saving, for this date. */
  utcOffsetMinutes: number;
  method: CalculationMethodId;
  asrJuristic: AsrJuristic;
  highLatitude: HighLatitudeRule;
  margins?: Partial<Record<PrayerKey, number>>;
}

export interface PrayerTimeEntry {
  key: PrayerKey;
  /** Base calculated time in minutes from local midnight, rounded, before margins. */
  baseMinutes: number | null;
  /** Final time after the margin, in minutes from local midnight. May pass 1440. */
  finalMinutes: number | null;
  marginMinutes: number;
  /** True when the high-latitude fallback set this time. */
  fallbackApplied: boolean;
  /** UTC instant of the final time, or null when the time is not available. */
  instantMs: number | null;
}

export interface PrayerDayResult {
  dateKey: string;
  date: DateParts;
  utcOffsetMinutes: number;
  entries: Record<PrayerKey, PrayerTimeEntry>;
  list: PrayerTimeEntry[];
}

const DEG = Math.PI / 180;

const sin = (deg: number) => Math.sin(deg * DEG);
const cos = (deg: number) => Math.cos(deg * DEG);
const tan = (deg: number) => Math.tan(deg * DEG);
const arcsin = (value: number) => Math.asin(value) / DEG;
const arccos = (value: number) => Math.acos(value) / DEG;
const arctan2 = (y: number, x: number) => Math.atan2(y, x) / DEG;
const arccot = (value: number) => Math.atan(1 / value) / DEG;
const fixAngle = (angle: number) => angle - 360 * Math.floor(angle / 360);
const fixHour = (hour: number) => hour - 24 * Math.floor(hour / 24);
const timeDiff = (first: number, second: number) => fixHour(second - first);

/** Julian day at 0h UT for a Gregorian date. */
function julianDay(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;
}

/** Solar declination and the Equation of Time (in hours) at a Julian day. */
function sunPosition(jd: number): { declination: number; equation: number } {
  const d = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * d);
  const q = fixAngle(280.459 + 0.98564736 * d);
  const l = fixAngle(q + 1.915 * sin(g) + 0.02 * sin(2 * g));
  const e = 23.439 - 0.00000036 * d;
  const rightAscension = arctan2(cos(e) * sin(l), cos(l)) / 15;
  const equation = q / 15 - fixHour(rightAscension);
  const declination = arcsin(sin(e) * sin(l));
  return { declination, equation };
}

export function dateKeyOf(date: DateParts): string {
  const month = String(date.month).padStart(2, '0');
  const day = String(date.day).padStart(2, '0');
  return `${date.year}-${month}-${day}`;
}

/** Computes the six prayer/event times for one day, fully offline. */
export function computePrayerTimes(input: PrayerCalculationInput): PrayerDayResult {
  const { year, month, day } = input.date;
  const latitude = input.latitude;
  const longitude = input.longitude;
  const method = CALCULATION_METHODS[input.method] ?? CALCULATION_METHODS.MWL;
  const asrFactor = input.asrJuristic === 'hanafi' ? 2 : 1;
  const elevation = Number.isFinite(input.elevation) ? Math.max(0, input.elevation as number) : 0;
  // Sunrise and sunset use the upper limb plus refraction. Height adds horizon dip.
  const riseSetAngle = 0.833 + 0.0347 * Math.sqrt(elevation);
  const utcOffsetHours = input.utcOffsetMinutes / 60;
  const lngHour = longitude / 15;

  // Julian day at local solar midnight, so time arguments are local solar day fractions.
  const jDate = julianDay(year, month, day) - lngHour / 24;

  const midDay = (time: number): number => {
    const { equation } = sunPosition(jDate + time);
    return fixHour(12 - equation);
  };

  const sunAngleTime = (angle: number, time: number, direction: 'ccw' | 'cw'): number => {
    const { declination } = sunPosition(jDate + time);
    const noon = midDay(time);
    const value =
      (-sin(angle) - sin(declination) * sin(latitude)) / (cos(declination) * cos(latitude));
    const arc = arccos(value);
    if (!Number.isFinite(arc)) return NaN;
    const offset = arc / 15;
    return noon + (direction === 'ccw' ? -offset : offset);
  };

  const asrTime = (time: number): number => {
    const { declination } = sunPosition(jDate + time);
    const angle = -arccot(asrFactor + tan(Math.abs(latitude - declination)));
    return sunAngleTime(angle, time, 'cw');
  };

  interface RawTimes {
    fajr: number;
    sunrise: number;
    dhuhr: number;
    asr: number;
    sunset: number;
    maghrib: number;
    isha: number;
  }

  // Initial guesses in local solar hours. Two passes make the sun position accurate.
  let guess = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, sunset: 18, maghrib: 18, isha: 18 };
  let raw: RawTimes = { fajr: NaN, sunrise: NaN, dhuhr: NaN, asr: NaN, sunset: NaN, maghrib: NaN, isha: NaN };
  for (let pass = 0; pass < 2; pass += 1) {
    const t = {
      fajr: guess.fajr / 24,
      sunrise: guess.sunrise / 24,
      dhuhr: guess.dhuhr / 24,
      asr: guess.asr / 24,
      sunset: guess.sunset / 24,
      maghrib: guess.maghrib / 24,
      isha: guess.isha / 24,
    };
    const fajr = sunAngleTime(method.fajrAngle, t.fajr, 'ccw');
    const sunrise = sunAngleTime(riseSetAngle, t.sunrise, 'ccw');
    const dhuhr = midDay(t.dhuhr);
    const asr = asrTime(t.asr);
    const sunset = sunAngleTime(riseSetAngle, t.sunset, 'cw');
    const maghrib =
      method.maghribAngle !== null ? sunAngleTime(method.maghribAngle, t.maghrib, 'cw') : sunset;
    const isha =
      method.ishaAngle !== null ? sunAngleTime(method.ishaAngle, t.isha, 'cw') : NaN;
    raw = { fajr, sunrise, dhuhr, asr, sunset, maghrib, isha };
    guess = {
      fajr,
      sunrise,
      dhuhr,
      asr,
      sunset,
      maghrib,
      isha:
        method.ishaAngle !== null ? isha : maghrib + (method.ishaIntervalMinutes ?? 0) / 60,
    };
  }

  // Local solar time to civil clock time.
  const shift = utcOffsetHours - lngHour;
  let fajr = raw.fajr + shift;
  let sunrise = raw.sunrise + shift;
  let dhuhr = raw.dhuhr + shift;
  let asr = raw.asr + shift;
  const sunset = raw.sunset + shift;
  let maghrib = raw.maghrib + shift;
  let isha = raw.isha + shift;

  let fajrFallback = false;
  let maghribFallback = false;
  let ishaFallback = false;

  if (input.highLatitude !== 'None') {
    const night = timeDiff(sunset, sunrise);
    const portionOfNight = (angle: number): number => {
      const ratio = input.highLatitude === 'AngleBased' ? angle / 60 : 1 / 7;
      return ratio * night;
    };

    const adjust = (
      time: number,
      base: number,
      angle: number,
      beforeBase: boolean,
    ): { time: number; applied: boolean } => {
      if (!Number.isFinite(night) || !Number.isFinite(base)) {
        return { time, applied: false };
      }
      const portion = portionOfNight(angle);
      const difference = beforeBase ? timeDiff(time, base) : timeDiff(base, time);
      if (!Number.isFinite(time) || difference > portion) {
        return { time: base + (beforeBase ? -portion : portion), applied: true };
      }
      return { time, applied: false };
    };

    const fajrResult = adjust(fajr, sunrise, method.fajrAngle, true);
    fajr = fajrResult.time;
    fajrFallback = fajrResult.applied;

    if (method.maghribAngle !== null) {
      const maghribResult = adjust(maghrib, sunset, method.maghribAngle, false);
      maghrib = maghribResult.time;
      maghribFallback = maghribResult.applied;
    }
    if (method.ishaAngle !== null) {
      const ishaResult = adjust(isha, sunset, method.ishaAngle, false);
      isha = ishaResult.time;
      ishaFallback = ishaResult.applied;
    }
  }

  if (method.maghribAngle === null) maghrib = sunset;
  if (method.ishaIntervalMinutes !== null) {
    isha = maghrib + method.ishaIntervalMinutes / 60;
    ishaFallback = false;
  }

  const dayStartUtc = Date.UTC(year, month - 1, day);
  const margins = input.margins ?? {};

  const buildEntry = (
    key: PrayerKey,
    hours: number,
    fallbackApplied: boolean,
  ): PrayerTimeEntry => {
    const marginRaw = Number(margins[key] ?? 0);
    const marginMinutes = Number.isFinite(marginRaw) ? Math.round(marginRaw) : 0;
    const baseMinutes = Number.isFinite(hours)
      ? Math.round(fixHour(hours) * 60)
      : null;
    const finalMinutes = baseMinutes === null ? null : baseMinutes + marginMinutes;
    const instantMs =
      finalMinutes === null
        ? null
        : dayStartUtc + (finalMinutes - input.utcOffsetMinutes) * 60_000;
    return { key, baseMinutes, finalMinutes, marginMinutes, fallbackApplied, instantMs };
  };

  const entries: Record<PrayerKey, PrayerTimeEntry> = {
    fajr: buildEntry('fajr', fajr, fajrFallback),
    sunrise: buildEntry('sunrise', sunrise, false),
    dhuhr: buildEntry('dhuhr', dhuhr, false),
    asr: buildEntry('asr', asr, false),
    maghrib: buildEntry('maghrib', maghrib, maghribFallback),
    isha: buildEntry('isha', isha, ishaFallback),
  };

  return {
    dateKey: dateKeyOf(input.date),
    date: input.date,
    utcOffsetMinutes: input.utcOffsetMinutes,
    entries,
    list: PRAYER_KEYS.map((key) => entries[key]),
  };
}
