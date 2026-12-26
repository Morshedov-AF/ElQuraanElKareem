// Shared prayer settings store. It is reactive across every page and persists
// with @capacitor/preferences on the Android app and localStorage on the web.
import { useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { CALCULATION_METHODS, PRAYER_KEYS, computePrayerTimes } from './prayerTimes';
import type {
  AsrJuristic,
  CalculationMethodId,
  DateParts,
  HighLatitudeRule,
  PrayerDayResult,
  PrayerKey,
} from './prayerTimes';

export type DstMode = 'system' | 'lebanon' | 'manual';

export interface PrayerSettings {
  method: CalculationMethodId;
  asrJuristic: AsrJuristic;
  highLatitude: HighLatitudeRule;
  /** Label for the active location. */
  city: string;
  latitude: number;
  longitude: number;
  /** Meters above sea level. */
  elevation: number;
  /** Standard UTC offset in minutes. Beirut is UTC+2, so 120. */
  utcOffsetMinutes: number;
  dstMode: DstMode;
  /** Manual DST switch, used when dstMode is "manual". */
  manualDst: boolean;
  /** Minutes added while the manual DST switch is on. */
  manualDstOffsetMinutes: number;
  margins: Record<PrayerKey, number>;
  use12h: boolean;
  arabicNumerals: boolean;
  showCountdown: boolean;
  notifications: Record<PrayerKey, boolean>;
}

export const DEFAULT_CITY = 'برج البراجنة، بيروت';
export const DEFAULT_LATITUDE = 33.85;
export const DEFAULT_LONGITUDE = 35.5;
export const DEFAULT_UTC_OFFSET_MINUTES = 120;

export function createDefaultPrayerSettings(): PrayerSettings {
  return {
    method: 'UmmAlQura',
    asrJuristic: 'standard',
    highLatitude: 'AngleBased',
    city: DEFAULT_CITY,
    latitude: DEFAULT_LATITUDE,
    longitude: DEFAULT_LONGITUDE,
    elevation: 0,
    utcOffsetMinutes: DEFAULT_UTC_OFFSET_MINUTES,
    dstMode: 'lebanon',
    manualDst: false,
    manualDstOffsetMinutes: 60,
    margins: { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
    use12h: true,
    arabicNumerals: false,
    showCountdown: true,
    notifications: { fajr: true, sunrise: false, dhuhr: true, asr: true, maghrib: true, isha: true },
  };
}

export const DEFAULT_PRAYER_SETTINGS: PrayerSettings = createDefaultPrayerSettings();

const STORAGE_KEY = 'elquraanelkareem:prayer-settings';

const isNative = () => Capacitor.isNativePlatform();

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function numberInRange(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  integer = false,
): number {
  let parsed: number;
  if (typeof value === 'number') parsed = value;
  else if (typeof value === 'string' && value.trim() !== '') parsed = Number(value);
  else return fallback;
  if (!Number.isFinite(parsed)) return fallback;
  const clamped = Math.min(max, Math.max(min, parsed));
  return integer ? Math.round(clamped) : clamped;
}

function booleanOr(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function methodId(value: unknown): CalculationMethodId | null {
  if (typeof value !== 'string') return null;
  const key = value.toLowerCase().replace(/[\s_-]/g, '');
  if (key === 'ummalqura' || key === 'makkah') return 'UmmAlQura';
  if (key === 'mwl' || key === 'muslimworldleague') return 'MWL';
  if (key === 'egyptian' || key === 'egypt') return 'Egyptian';
  if (key === 'jafari' || key === 'shia' || key === 'tehran') return 'Jafari';
  return null;
}

/** Reads any unknown value and returns a complete, valid settings object. */
export function sanitizePrayerSettings(raw: unknown): PrayerSettings {
  const defaults = createDefaultPrayerSettings();
  const root = isRecord(raw) ? raw : {};
  // Imported PrayerMethods.json wraps the settings under "settings".
  const source = isRecord(root.settings) ? root.settings : root;

  const marginsSource = isRecord(source.margins) ? source.margins : {};
  const notificationsSource = isRecord(source.notifications) ? source.notifications : {};

  const margins = { ...defaults.margins };
  const notifications = { ...defaults.notifications };
  for (const key of PRAYER_KEYS) {
    margins[key] = numberInRange(marginsSource[key], defaults.margins[key], -180, 180, true);
    notifications[key] = booleanOr(notificationsSource[key], defaults.notifications[key]);
  }

  const dstRaw = typeof source.dstMode === 'string' ? source.dstMode.toLowerCase() : '';
  const dstMode: DstMode =
    dstRaw === 'system' || dstRaw === 'lebanon' || dstRaw === 'manual' ? dstRaw : defaults.dstMode;

  const highLatRaw = typeof source.highLatitude === 'string' ? source.highLatitude : '';
  const highLatMap: Record<string, HighLatitudeRule> = {
    anglebased: 'AngleBased',
    oneventh: 'OneSeventh',
    oneseventh: 'OneSeventh',
    seventh: 'OneSeventh',
    none: 'None',
  };
  const highLatitude =
    highLatMap[highLatRaw.toLowerCase().replace(/[\s_-]/g, '')] ?? defaults.highLatitude;

  const asrRaw = source.asrJuristic;
  const asrNormalized =
    typeof asrRaw === 'string' ? asrRaw.toLowerCase() : asrRaw === 2 || asrRaw === '2' ? '2' : asrRaw === 1 || asrRaw === '1' ? '1' : '';
  const asrJuristic: AsrJuristic =
    asrNormalized === 'hanafi' || asrNormalized === '2' ? 'hanafi' : 'standard';

  const city =
    typeof source.city === 'string' && source.city.trim() !== ''
      ? source.city.trim().slice(0, 80)
      : defaults.city;

  return {
    method: methodId(source.method) ?? defaults.method,
    asrJuristic,
    highLatitude,
    city,
    latitude: numberInRange(source.latitude, defaults.latitude, -90, 90),
    longitude: numberInRange(source.longitude, defaults.longitude, -180, 180),
    elevation: numberInRange(source.elevation, defaults.elevation, -500, 9000),
    utcOffsetMinutes: numberInRange(
      source.utcOffsetMinutes,
      defaults.utcOffsetMinutes,
      -720,
      840,
      true,
    ),
    dstMode,
    manualDst: booleanOr(source.manualDst, defaults.manualDst),
    manualDstOffsetMinutes: numberInRange(
      source.manualDstOffsetMinutes,
      defaults.manualDstOffsetMinutes,
      -180,
      180,
      true,
    ),
    margins,
    use12h: booleanOr(source.use12h, defaults.use12h),
    arabicNumerals: booleanOr(source.arabicNumerals, defaults.arabicNumerals),
    showCountdown: booleanOr(source.showCountdown, defaults.showCountdown),
    notifications,
  };
}

// --- Reactive store ---

let currentSettings: PrayerSettings = sanitizePrayerSettings(null);
let initialized = false;
const listeners = new Set<() => void>();
let nativeWriteQueue: Promise<void> = Promise.resolve();

export function getPrayerSettings(): PrayerSettings {
  return currentSettings;
}

export function subscribePrayerSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifySettingsChanged() {
  for (const listener of Array.from(listeners)) listener();
}

function parseJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch (err) {
    console.warn(err);
    return null;
  }
}

function readWebRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch (err) {
    console.warn(err);
    return null;
  }
}

function persistSettings(settings: PrayerSettings) {
  const raw = JSON.stringify(settings);
  if (isNative()) {
    nativeWriteQueue = nativeWriteQueue
      .then(() => Preferences.set({ key: STORAGE_KEY, value: raw }))
      .then(() => undefined)
      .catch(() => undefined);
  } else {
    try {
      window.localStorage.setItem(STORAGE_KEY, raw);
    } catch (err) {
      console.warn(err);
      // Storage can be full or blocked; the store still works for this session.
    }
  }
}

/** Loads the saved settings once, before the first render. */
export async function initPrayerSettings(): Promise<void> {
  if (initialized) return;
  let raw: string | null = null;
  if (isNative()) {
    try {
      raw = (await Preferences.get({ key: STORAGE_KEY })).value;
    } catch (err) {
      console.warn(err);
      raw = null;
    }
  } else {
    raw = readWebRaw();
  }
  currentSettings = sanitizePrayerSettings(parseJson(raw));
  initialized = true;
  notifySettingsChanged();
}

/** Saves a full or partial change. Listeners run at once, before the disk write. */
export function updatePrayerSettings(
  updater: Partial<PrayerSettings> | ((current: PrayerSettings) => PrayerSettings),
): void {
  const candidate =
    typeof updater === 'function' ? updater(currentSettings) : { ...currentSettings, ...updater };
  const next = sanitizePrayerSettings(candidate);
  if (JSON.stringify(next) === JSON.stringify(currentSettings)) return;
  currentSettings = next;
  persistSettings(next);
  notifySettingsChanged();
}

/** Replaces all settings, for example after importing PrayerMethods.json. */
export function replacePrayerSettings(next: PrayerSettings): void {
  const sanitized = sanitizePrayerSettings(next);
  currentSettings = sanitized;
  persistSettings(sanitized);
  notifySettingsChanged();
}

export function usePrayerSettings(): PrayerSettings {
  return useSyncExternalStore(subscribePrayerSettings, getPrayerSettings, getPrayerSettings);
}

// --- Time zone and daylight saving time ---

export interface OffsetInfo {
  /** Full UTC offset in minutes for the date, including DST. */
  offsetMinutes: number;
  dstActive: boolean;
  standardOffsetMinutes: number;
}

function lastSundayDay(year: number, month: number): number {
  // Day 0 of the next month is the last day of this month.
  const lastDay = new Date(Date.UTC(year, month, 0));
  return lastDay.getUTCDate() - lastDay.getUTCDay();
}

/** Lebanon rule: DST from the last Sunday of March to the last Sunday of October. */
export function isLebanonDst(date: DateParts): boolean {
  const key = date.year * 10000 + date.month * 100 + date.day;
  const start = date.year * 10000 + 3 * 100 + lastSundayDay(date.year, 3);
  const end = date.year * 10000 + 10 * 100 + lastSundayDay(date.year, 10);
  return key >= start && key < end;
}

/** Resolves the UTC offset and DST state for a date from the chosen DST mode. */
export function resolveOffset(settings: PrayerSettings, date: DateParts): OffsetInfo {
  if (settings.dstMode === 'lebanon') {
    const dstActive = isLebanonDst(date);
    return {
      offsetMinutes: settings.utcOffsetMinutes + (dstActive ? 60 : 0),
      dstActive,
      standardOffsetMinutes: settings.utcOffsetMinutes,
    };
  }
  if (settings.dstMode === 'manual') {
    const dstActive = settings.manualDst;
    return {
      offsetMinutes:
        settings.utcOffsetMinutes + (dstActive ? settings.manualDstOffsetMinutes : 0),
      dstActive,
      standardOffsetMinutes: settings.utcOffsetMinutes,
    };
  }
  // System time zone: the device reports the offset at local noon for the date.
  const atDate = -new Date(date.year, date.month - 1, date.day, 12, 0, 0, 0).getTimezoneOffset();
  const january = -new Date(date.year, 0, 1, 12, 0, 0, 0).getTimezoneOffset();
  const july = -new Date(date.year, 6, 1, 12, 0, 0, 0).getTimezoneOffset();
  const standard = Math.min(january, july);
  return { offsetMinutes: atDate, dstActive: atDate > standard, standardOffsetMinutes: standard };
}

/** Returns the device time zone name when it is available. */
export function getSystemTimeZoneName(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'توقيت الجهاز';
  } catch (err) {
    console.warn(err);
    return 'توقيت الجهاز';
  }
}

/** Computes the six times for one date with the active settings and margins. */
export function computeSettingsDay(settings: PrayerSettings, date: DateParts): PrayerDayResult {
  const offset = resolveOffset(settings, date);
  return computePrayerTimes({
    date,
    latitude: settings.latitude,
    longitude: settings.longitude,
    elevation: settings.elevation,
    utcOffsetMinutes: offset.offsetMinutes,
    method: settings.method,
    asrJuristic: settings.asrJuristic,
    highLatitude: settings.highLatitude,
    margins: settings.margins,
  });
}

/** The method definition for the active setting. */
export function getActiveMethod(settings: PrayerSettings) {
  return CALCULATION_METHODS[settings.method];
}
