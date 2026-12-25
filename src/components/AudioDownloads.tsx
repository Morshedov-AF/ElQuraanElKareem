import { useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { Recitation } from '../lib/reciters';
import { AVAILABLE_RECITERS, HAFS_NAME, getReciter, getRiwayat, recitationLabel } from '../lib/reciters';
import { ayahCountText, formatNumber } from '../lib/arabic';
import {
  DOWNLOAD_UNIT_LABELS,
  deleteDownload,
  discardOtherFolderDownloads,
  downloadTarget,
  findDownloadCoveringTarget,
  formatBytes,
  getDownloadTarget,
  loadDownloads,
} from '../lib/downloads';
import type { DownloadItem, DownloadLocation, DownloadPick, DownloadSettingUnit } from '../lib/downloads';
import {
  AUDIO_FOLDER_NAME,
  chooseAudioFolder,
  folderSupported,
  loadAudioFolder,
} from '../lib/audioFolder';
import { ChevronDownIcon, CloseIcon, DownloadIcon } from './Icons';

const UNITS: DownloadSettingUnit[] = ['juz', 'hizb', 'quarter'];

const UNIT_COUNTS: Record<DownloadSettingUnit, number> = {
  juz: 30,
  hizb: 60,
  quarter: 240,
};

/** Tells the user how many files were already on the device and were not downloaded again. */
function skippedNotice(count: number): string {
  if (count === 1) return 'تم تخطي ملف واحد لأنه منزَّل مسبقًا.';
  if (count === 2) return 'تم تخطي ملفين لأنهما منزَّلان مسبقًا.';
  const files = count >= 3 && count <= 10 ? `${formatNumber(count)} ملفات` : `${formatNumber(count)} ملفًا`;
  return `تم تخطي ${files} لأنها منزَّلة مسبقًا.`;
}

interface AudioDownloadsProps {
  reciter: Recitation;
  unit: DownloadSettingUnit;
  location: DownloadLocation;
  reciterSelectRef?: RefObject<HTMLSelectElement | null>;
  riwayahSelectRef?: RefObject<HTMLSelectElement | null>;
  onReciterChange?: (id: string) => void;
  onRiwayahChange?: (id: string) => void;
  /** Changes when another part of the app adds a download. */
  version: number;
  /** Asks the picker to show a juz, for example from the Listen page. */
  focusJuz?: { juz: number; token: number } | null;
  onUnitChange: (unit: DownloadSettingUnit) => void;
  onLocationChange: (location: DownloadLocation) => void;
  onDownloadsChange: () => void;
}

/** Saves the reciter's audio for one juz, hizb or quarter for offline listening. */
export function AudioDownloads({
  reciter,
  unit,
  location,
  version,
  focusJuz,
  onUnitChange,
  onLocationChange,
  onDownloadsChange,
  reciterSelectRef,
  riwayahSelectRef,
  onReciterChange,
  onRiwayahChange,
}: AudioDownloadsProps) {
  const [pick, setPick] = useState<DownloadPick>({ surah: 1, ayah: 1, juz: 1, hizb: 1, quarter: 1 });
  const sectionRef = useRef<HTMLElement>(null);
  const lastFocusToken = useRef<number | null>(null);
  const [items, setItems] = useState<DownloadItem[]>(loadDownloads);
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [folderName, setFolderName] = useState<string | null>(null);
  const [folderBusy, setFolderBusy] = useState(false);
  const [removingKey, setRemovingKey] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const canUseFolder = folderSupported();

  const target = useMemo(() => getDownloadTarget(reciter, unit, pick), [reciter, unit, pick]);

  // A saved download covers this target when it holds all its files, not only
  // when it has the same key. For example a saved juz covers a quarter in it.
  const covering = useMemo(
    () => findDownloadCoveringTarget(reciter.id, target, items),
    [reciter.id, target, items],
  );
  const downloaded = covering !== null;
  const isDownloading = progress !== null;

  // Refresh the list when another part of the app saves a unit.
  useEffect(() => {
    setItems(loadDownloads());
  }, [version]);

  // Show the juz chosen from the Listen page and bring this card into view.
  useEffect(() => {
    if (!focusJuz || lastFocusToken.current === focusJuz.token) return;
    lastFocusToken.current = focusJuz.token;
    setError(null);
    setNotice(null);
    setPick((prev) => ({ ...prev, juz: focusJuz.juz }));
    const timer = window.setTimeout(() => {
      sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [focusJuz]);

  // Show the name of the folder that was chosen before.
  useEffect(() => {
    let alive = true;
    void loadAudioFolder().then((handle) => {
      if (alive) setFolderName(handle?.name ?? null);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Stop an active download if this card closes.
  useEffect(() => () => abortRef.current?.abort(), []);

  const changeUnit = (next: DownloadSettingUnit) => {
    if (isDownloading) return;
    setError(null);
    setNotice(null);
    onUnitChange(next);
  };

  const changePick = (value: number) => {
    setNotice(null);
    setPick((prev) => ({ ...prev, [unit]: value }));
  };

  const pickFolder = async () => {
    setLocationError(null);
    setFolderBusy(true);
    try {
      const handle = await chooseAudioFolder();
      if (!handle) return;
      setFolderName(handle.name);
      discardOtherFolderDownloads(handle.name);
      setItems(loadDownloads());
      onDownloadsChange();
      onLocationChange('folder');
    } catch (err) {
      setLocationError(err instanceof Error && err.message ? err.message : 'تعذّر اختيار المجلد.');
    } finally {
      setFolderBusy(false);
    }
  };

  const selectLocation = async (next: DownloadLocation) => {
    if (isDownloading || folderBusy) return;
    setLocationError(null);
    if (next === 'app') {
      onLocationChange('app');
      return;
    }
    if (!canUseFolder) {
      setLocationError('اختيار مجلد غير متاح في هذا المتصفح. استخدم ذاكرة التطبيق.');
      return;
    }
    if (folderName) {
      onLocationChange('folder');
      return;
    }
    await pickFolder();
  };

  const start = async () => {
    if (isDownloading) return;
    setError(null);
    setNotice(null);
    if (downloaded) {
      setNotice(`${target.label} منزَّل على الجهاز مسبقًا. لم يُنزَّل شيء.`);
      return;
    }
    if (location === 'folder' && !folderName) {
      setError('اختر مجلدًا على الجهاز أولًا.');
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setProgress({ done: 0, total: target.entries.length, label: target.label });
    try {
      const result = await downloadTarget(
        reciter,
        target,
        controller.signal,
        (done, total) => setProgress({ done, total, label: target.label }),
        location,
      );
      setItems(loadDownloads());
      onDownloadsChange();
      if (result.skipped >= target.entries.length) {
        setNotice(`كل ملفات ${target.label} منزَّلة مسبقًا. لم يُنزَّل شيء.`);
      } else if (result.skipped > 0) {
        setNotice(skippedNotice(result.skipped));
      }
    } catch (err) {
      const name = (err as { name?: string } | null)?.name;
      if (name !== 'AbortError') {
        setError(err instanceof Error && err.message ? err.message : 'تعذّر تنزيل التلاوة.');
      }
    } finally {
      abortRef.current = null;
      setProgress(null);
    }
  };

  const cancel = () => abortRef.current?.abort();

  const remove = async (item: DownloadItem) => {
    setRemovingKey(item.key);
    try {
      setItems(await deleteDownload(item));
      onDownloadsChange();
    } finally {
      setRemovingKey(null);
    }
  };

  const totalBytes = items.reduce((sum, item) => sum + item.bytes, 0);
  const percent = progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
  const unitNumber = pick[unit];
  const reciterObj = getReciter(reciter.reciterId);
  const riwayat = getRiwayat(reciterObj);

  return (
    <section
      ref={sectionRef}
      className="settings-card card settings-wide"
      aria-labelledby="settings-download-title"
    >
      <header className="settings-head">
        <div>
          <h2 id="settings-download-title">تنزيل التلاوة</h2>
          <p>
            اختر طريقة التنزيل: جزء أو حزب أو ربع، ثم اختر مكان حفظ ملفات الصوت على جهازك.
          </p>
        </div>
      </header>

      {onReciterChange && onRiwayahChange && (
        <div className="reciter-fields">
          <div className="reciter-field">
            <label htmlFor="audio-reciter-select" className="field-label">
              القارئ
            </label>
            <div className="select-wrap">
              <select
                ref={reciterSelectRef}
                id="audio-reciter-select"
                className="surah-select"
                value={reciter.reciterId}
                onChange={(event) => onReciterChange(event.target.value)}
              >
                {AVAILABLE_RECITERS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <ChevronDownIcon size={18} className="select-chevron" />
            </div>
          </div>
          <div className="reciter-field">
            <label htmlFor="audio-riwayah-select" className="field-label">
              الرواية
            </label>
            <div className="select-wrap">
              <select
                ref={riwayahSelectRef}
                id="audio-riwayah-select"
                className="surah-select"
                value={reciter.riwayahId}
                onChange={(event) => onRiwayahChange(event.target.value)}
              >
                {riwayat.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <ChevronDownIcon size={18} className="select-chevron" />
            </div>
          </div>
        </div>
      )}

      <div className="download-units" role="group" aria-label="طريقة التنزيل">
        {UNITS.map((item) => (
          <button
            key={item}
            type="button"
            className={`mode-btn${unit === item ? ' is-active' : ''}`}
            aria-pressed={unit === item}
            onClick={() => changeUnit(item)}
            disabled={isDownloading}
          >
            {DOWNLOAD_UNIT_LABELS[item]}
          </button>
        ))}
      </div>

      <div className="download-picker">
        <div className="select-wrap download-select">
          <label htmlFor="download-primary-select" className="sr-only">
            {unit === 'juz' ? 'اختر الجزء' : unit === 'hizb' ? 'اختر الحزب' : 'اختر الربع'}
          </label>
          <select
            id="download-primary-select"
            className="surah-select"
            value={unitNumber}
            onChange={(event) => changePick(Number(event.target.value))}
            disabled={isDownloading}
          >
            {Array.from({ length: UNIT_COUNTS[unit] }, (_, i) => i + 1).map((number) => (
              <option key={number} value={number}>
                {unit === 'juz'
                  ? `الجزء ${formatNumber(number)}`
                  : unit === 'hizb'
                    ? `الحزب ${formatNumber(number)}`
                    : `الربع ${formatNumber(number)}`}
              </option>
            ))}
          </select>
          <ChevronDownIcon size={18} className="select-chevron" />
        </div>

        <button type="button" className="download-btn" onClick={start} disabled={isDownloading || downloaded}>
          <DownloadIcon size={17} />
          <span>{downloaded ? 'مُنزَّل على الجهاز' : 'تنزيل'}</span>
        </button>
      </div>

      <p className="download-hint">
        {target.label} بصوت {reciter.reciterName}
        {reciter.riwayahName === HAFS_NAME ? '' : ` (${reciter.riwayahName})`} ·{' '}
        {ayahCountText(target.entries.length)}
      </p>

      <div className="download-location">
        <span className="download-location-title">مكان حفظ الملفات</span>
        <div className="download-units" role="group" aria-label="مكان حفظ الملفات">
          <button
            type="button"
            className={`mode-btn${location === 'app' ? ' is-active' : ''}`}
            aria-pressed={location === 'app'}
            onClick={() => void selectLocation('app')}
            disabled={isDownloading || folderBusy}
          >
            ذاكرة التطبيق
          </button>
          <button
            type="button"
            className={`mode-btn${location === 'folder' ? ' is-active' : ''}`}
            aria-pressed={location === 'folder'}
            onClick={() => void selectLocation('folder')}
            disabled={isDownloading || folderBusy || !canUseFolder}
          >
            مجلد على الجهاز
          </button>
        </div>

        {!canUseFolder && (
          <p className="download-hint">
            اختيار مجلد غير متاح في هذا المتصفح. تُحفظ الملفات في ذاكرة التطبيق.
          </p>
        )}

        {location === 'folder' && canUseFolder && (
          <div className="download-folder-row">
            <span className="download-folder-name">
              {folderName ? `المجلد: ${folderName}` : 'لم يُختر مجلد بعد'}
            </span>
            <button
              type="button"
              className="btn-text"
              onClick={() => void pickFolder()}
              disabled={isDownloading || folderBusy}
            >
              {folderName ? 'تغيير المجلد' : 'اختيار المجلد'}
            </button>
          </div>
        )}

        {location === 'folder' && canUseFolder && (
          <p className="download-hint">
            تُحفظ ملفات الصوت داخل مجلد {AUDIO_FOLDER_NAME} في المجلد المختار.
          </p>
        )}

        {locationError && (
          <p className="download-error" role="alert">
            {locationError}
          </p>
        )}
      </div>

      {isDownloading && progress && (
        <div className="download-progress" role="status" aria-live="polite">
          <div className="download-progress-head">
            <span>
              جارٍ تنزيل {progress.label}… {formatNumber(progress.done)} من {formatNumber(progress.total)}
            </span>
            <button type="button" className="btn-text" onClick={cancel}>
              إلغاء
            </button>
          </div>
          <div
            className="download-bar"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-label="تقدم التنزيل"
          >
            <span style={{ width: `${percent}%` }} />
          </div>
        </div>
      )}

      {error && (
        <p className="download-error" role="alert">
          {error}
        </p>
      )}

      {notice && (
        <p className="download-notice" role="status" aria-live="polite">
          {notice}
        </p>
      )}

      {items.length > 0 && (
        <div className="download-list-wrap">
          <div className="download-list-head">
            <strong>على جهازك</strong>
            <span>
              {formatNumber(items.length)} تنزيل · {formatBytes(totalBytes)}
            </span>
          </div>
          <ul className="download-list">
            {items.map((item) => {
              const itemLabel = recitationLabel(item.reciterId);
              const place =
                item.location === 'folder'
                  ? item.folderLabel
                    ? `مجلد ${item.folderLabel}`
                    : 'مجلد على الجهاز'
                  : 'ذاكرة التطبيق';
              return (
                <li key={item.key} className="download-row">
                  <div className="download-row-info">
                    <strong>{item.label}</strong>
                    <span>
                      {itemLabel} · {formatBytes(item.bytes)} · {place}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="download-remove"
                    onClick={() => void remove(item)}
                    disabled={removingKey === item.key}
                    aria-label={`حذف ${item.label} بصوت ${itemLabel}`}
                  >
                    <CloseIcon size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
