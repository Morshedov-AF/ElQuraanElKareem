// Formatting helpers and date helpers for the prayer times pages.
import { dateKeyOf } from './prayerTimes';
import type { DateParts, PrayerKey, PrayerTimeEntry } from './prayerTimes';
import { computeSettingsDay, resolveOffset } from './prayerSettings';
import type { PrayerSettings } from './prayerSettings';

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export const WEEKDAYS_AR = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

export const MONTHS_AR = [
  'كانون الثاني',
  'شباط',
  'آذار',
  'نيسان',
  'أيار',
  'حزيران',
  'تموز',
  'آب',
  'أيلول',
  'تشرين الأول',
  'تشرين الثاني',
  'كانون الأول',
];

/** Converts every Latin digit 0-9 to an Arabic-Indic digit. */
export function toArabicIndicDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (digit) => ARABIC_INDIC_DIGITS[Number(digit)]);
}

export function localizeDigits(text: string | number, arabicNumerals: boolean): string {
  return arabicNumerals ? toArabicIndicDigits(text) : String(text);
}

/** Formats minutes from local midnight as a clock time in 12h or 24h. */
export function formatClock(
  minutes: number | null,
  use12h: boolean,
  arabicNumerals: boolean,
): string {
  if (minutes === null || !Number.isFinite(minutes)) return '—';
  const total = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const hour24 = Math.floor(total / 60);
  const minute = total % 60;
  let hourText: string;
  let period = '';
  if (use12h) {
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    hourText = String(hour12);
    period = hour24 < 12 ? 'ص' : 'م';
  } else {
    hourText = String(hour24).padStart(2, '0');
  }
  const text = `${hourText}:${String(minute).padStart(2, '0')}${period ? ` ${period}` : ''}`;
  return localizeDigits(text, arabicNumerals);
}

/** Formats a time for CSV files: 24-hour, Latin digits, empty when unavailable. */
export function formatCsvTime(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes)) return '';
  const total = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const hour = Math.floor(total / 60);
  const minute = total % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** A short margin badge such as "+2m" or "−1m". Empty when the margin is zero. */
export function formatMarginBadge(margin: number, arabicNumerals: boolean): string {
  if (!margin) return '';
  const sign = margin > 0 ? '+' : '−';
  return localizeDigits(`${sign}${Math.abs(margin)}m`, arabicNumerals);
}

/** Formats a remaining duration as HH:MM:SS. */
export function formatCountdown(remainingMs: number, arabicNumerals: boolean): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const text = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  return localizeDigits(text, arabicNumerals);
}

/** Formats a UTC offset such as "UTC+2" or "UTC+5:30". */
export function formatUtcOffset(offsetMinutes: number, arabicNumerals = false): string {
  const sign = offsetMinutes < 0 ? '−' : '+';
  const absolute = Math.abs(offsetMinutes);
  const hours = Math.floor(absolute / 60);
  const minutes = absolute % 60;
  const text = minutes === 0 ? `UTC${sign}${hours}` : `UTC${sign}${hours}:${String(minutes).padStart(2, '0')}`;
  return localizeDigits(text, arabicNumerals);
}

export function formatLongDate(date: DateParts, arabicNumerals: boolean): string {
  const weekday = new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
  const text = `${WEEKDAYS_AR[weekday]}، ${date.day} ${MONTHS_AR[date.month - 1]} ${date.year}`;
  return localizeDigits(text, arabicNumerals);
}

export function formatDateInputValue(date: DateParts): string {
  return dateKeyOf(date);
}

export function parseDateInputValue(value: string): DateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/** The device's local calendar date for an instant. */
export function localDateParts(instant: Date = new Date()): DateParts {
  return { year: instant.getFullYear(), month: instant.getMonth() + 1, day: instant.getDate() };
}

export function addDays(date: DateParts, delta: number): DateParts {
  const moved = new Date(Date.UTC(date.year, date.month - 1, date.day + delta));
  return {
    year: moved.getUTCFullYear(),
    month: moved.getUTCMonth() + 1,
    day: moved.getUTCDate(),
  };
}

export function isSameDate(first: DateParts, second: DateParts): boolean {
  return first.year === second.year && first.month === second.month && first.day === second.day;
}

/**
 * The calendar date at the chosen location right now. In system time zone mode
 * this is the device's local date; otherwise it uses the resolved UTC offset.
 */
export function locationToday(settings: PrayerSettings, now: Date = new Date()): DateParts {
  if (settings.dstMode === 'system') return localDateParts(now);
  let date = localDateParts(now);
  for (let pass = 0; pass < 2; pass += 1) {
    const offset = resolveOffset(settings, date).offsetMinutes;
    const shifted = new Date(now.getTime() + offset * 60_000);
    date = {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
    };
  }
  return date;
}

/** Prayers that count for the "next prayer" countdown. Sunrise is an event, not a prayer. */
export const PRAYER_EVENT_KEYS: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export interface NextPrayerInfo {
  key: PrayerKey;
  entry: PrayerTimeEntry;
  date: DateParts;
  dateKey: string;
  instantMs: number;
  remainingMs: number;
  isTomorrow: boolean;
}

/** Finds the next upcoming prayer from now, moving to tomorrow's Fajr after Isha. */
export function findNextPrayer(
  settings: PrayerSettings,
  now: Date = new Date(),
): NextPrayerInfo | null {
  const nowMs = now.getTime();
  const today = locationToday(settings, now);
  let best: NextPrayerInfo | null = null;

  for (const dayOffset of [0, 1]) {
    const date = addDays(today, dayOffset);
    const result = computeSettingsDay(settings, date);
    for (const key of PRAYER_EVENT_KEYS) {
      const entry = result.entries[key];
      if (entry.instantMs === null) continue;
      if (entry.instantMs <= nowMs) continue;
      if (!best || entry.instantMs < best.instantMs) {
        best = {
          key,
          entry,
          date,
          dateKey: result.dateKey,
          instantMs: entry.instantMs,
          remainingMs: entry.instantMs - nowMs,
          isTomorrow: !isSameDate(date, today),
        };
      }
    }
  }
  return best;
}
