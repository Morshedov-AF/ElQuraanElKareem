// Import and export of PrayerMethods.json and the yearly CSV file.
// Web uses a normal download; Android writes a cache file and opens the share sheet.
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { PRAYER_KEYS } from './prayerTimes';
import { computeSettingsDay, sanitizePrayerSettings } from './prayerSettings';
import type { PrayerSettings } from './prayerSettings';
import { formatCsvTime } from './prayerFormat';

export type FileDeliveryResult = 'downloaded' | 'shared' | 'cancelled';

const isNative = () => Capacitor.isNativePlatform();

async function deliverFile(
  filename: string,
  content: string,
  mimeType: string,
  title: string,
  useBase64: boolean = false,
): Promise<FileDeliveryResult> {
  if (isNative()) {
    let written;
    if (useBase64) {
      // Write as base64 (raw bytes) so the UTF-8 BOM in CSV content is preserved.
      // The Filesystem UTF8 encoding path may strip the BOM, which breaks Excel's
      // encoding detection for Arabic text.
      const encoder = new TextEncoder();
      const bytes = encoder.encode(content);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64 = btoa(binary);
      written = await Filesystem.writeFile({
        path: filename,
        data: base64,
        directory: Directory.Cache,
      });
    } else {
      // JSON and other text files stay clean: write as UTF-8 text, no BOM.
      written = await Filesystem.writeFile({
        path: filename,
        data: content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
    }
    const uri =
      written.uri ||
      (await Filesystem.getUri({ path: filename, directory: Directory.Cache })).uri;
    await Share.share({ title, dialogTitle: title, files: [uri] });
    return 'shared';
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'downloaded';
}

/** The full settings object in the PrayerMethods.json format. */
export function serializePrayerSettings(settings: PrayerSettings): string {
  return (
    JSON.stringify(
      {
        app: 'ElQuraan ElKareem',
        kind: 'PrayerMethods',
        version: 1,
        exportedAt: new Date().toISOString(),
        settings,
      },
      null,
      2,
    ) + '\n'
  );
}

export function exportPrayerSettingsFile(settings: PrayerSettings): Promise<FileDeliveryResult> {
  return deliverFile(
    'PrayerMethods.json',
    serializePrayerSettings(settings),
    'application/json;charset=utf-8',
    'تصدير إعدادات أوقات الصلاة',
  );
}

/** Reads PrayerMethods.json content. Accepts the exported wrapper or a bare settings object. */
export function parsePrayerSettingsFile(text: string): PrayerSettings {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    console.warn(err);
    throw new Error('INVALID_FILE');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('INVALID_FILE');
  }
  const record = parsed as Record<string, unknown>;
  const source =
    record.settings && typeof record.settings === 'object' && !Array.isArray(record.settings)
      ? (record.settings as Record<string, unknown>)
      : record;
  const knownKeys = [
    'method',
    'asrJuristic',
    'highLatitude',
    'city',
    'latitude',
    'longitude',
    'elevation',
    'utcOffsetMinutes',
    'dstMode',
    'manualDst',
    'manualDstOffsetMinutes',
    'margins',
    'use12h',
    'arabicNumerals',
    'showCountdown',
    'notifications',
  ];
  if (!knownKeys.some((key) => key in source)) {
    throw new Error('INVALID_FILE');
  }
  return sanitizePrayerSettings(parsed);
}

/** Builds a full-year CSV with a UTF-8 byte order mark and 24-hour times. */
export function buildYearCsv(settings: PrayerSettings, year: number): string {
  const lines = ['Date,Fajr,Sunrise,Dhuhr,Asr,Maghrib,Isha'];
  const cursor = new Date(Date.UTC(year, 0, 1));
  while (cursor.getUTCFullYear() === year) {
    const date = { year, month: cursor.getUTCMonth() + 1, day: cursor.getUTCDate() };
    const result = computeSettingsDay(settings, date);
    const columns = PRAYER_KEYS.map((key) => formatCsvTime(result.entries[key].finalMinutes));
    lines.push([result.dateKey, ...columns].join(','));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function exportYearCsv(settings: PrayerSettings, year: number): Promise<FileDeliveryResult> {
  return deliverFile(
    `PrayerTimes-${year}.csv`,
    buildYearCsv(settings, year),
    'text/csv;charset=utf-8',
    `أوقات الصلاة ${year}`,
    true,
  );
}
