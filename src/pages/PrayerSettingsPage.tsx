import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { Geolocation } from '@capacitor/geolocation';
import {
  CALCULATION_METHODS,
  CALCULATION_METHOD_ORDER,
  HIGH_LATITUDE_LABELS_AR,
  HIGH_LATITUDE_ORDER,
  PRAYER_KEYS,
  PRAYER_NAMES_AR,
} from '../lib/prayerTimes';
import type { HighLatitudeRule, PrayerKey } from '../lib/prayerTimes';
import { formatUtcOffset, localizeDigits, locationToday } from '../lib/prayerFormat';
import {
  getSystemTimeZoneName,
  replacePrayerSettings,
  resolveOffset,
  updatePrayerSettings,
  usePrayerSettings,
} from '../lib/prayerSettings';
import type { DstMode, PrayerSettings } from '../lib/prayerSettings';
import { exportPrayerSettingsFile, parsePrayerSettingsFile } from '../lib/prayerFiles';
import { checkExactAlarmPermission, notificationsSupported, requestExactAlarmPermission, syncPrayerNotifications } from '../lib/prayerNotifications';
import { NumberField } from '../components/NumberField';
import { useToast } from '../hooks/useToast';

const DST_MODES: { id: DstMode; label: string; hint: string }[] = [
  {
    id: 'lebanon',
    label: 'قاعدة لبنان التلقائية',
    hint: 'توقيت صيفي من آخر أحد في آذار إلى آخر أحد في تشرين الأول',
  },
  {
    id: 'system',
    label: 'توقيت الجهاز',
    hint: 'يتبع المنطقة الزمنية للجهاز والتوقيت الصيفي تلقائياً',
  },
  {
    id: 'manual',
    label: 'يدوي',
    hint: 'مفتاح للتوقيت الصيفي مع فرق بالدقائق',
  },
];

const HIGH_LAT_EN: Record<HighLatitudeRule, string> = {
  AngleBased: 'AngleBased',
  OneSeventh: 'OneSeventh',
  None: 'None',
};

function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`pt-switch${checked ? ' is-on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="pt-switch-track" aria-hidden="true">
        <span className="pt-switch-knob" />
      </span>
    </button>
  );
}

/** Prayer settings, shown in the «الإعدادات» tab of the «الأذان» page. */
export function PrayerSettingsView() {
  const settings = usePrayerSettings();
  const digits = settings.arabicNumerals;
  const { message, showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [exactAlarmDenied, setExactAlarmDenied] = useState(false);

  const todayOffset = resolveOffset(settings, locationToday(settings));
  const systemZone = getSystemTimeZoneName();
  const nativeNotifications = notificationsSupported();

  useEffect(() => {
    if (!nativeNotifications) return;
    let cancelled = false;
    void checkExactAlarmPermission().then((denied) => {
      if (!cancelled) setExactAlarmDenied(denied);
    });
    return () => {
      cancelled = true;
    };
  }, [nativeNotifications]);

  // Re-check exact-alarm permission when the app returns to the foreground,
  // so the notice disappears once the user grants it in system settings.
  useEffect(() => {
    if (!nativeNotifications || !Capacitor.isNativePlatform()) return;
    let disposed = false;
    const handle = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) return;
      void checkExactAlarmPermission().then((denied) => {
        if (!disposed) setExactAlarmDenied(denied);
      });
    });
    void handle.then((h) => {
      if (disposed) void h.remove();
    });
    return () => {
      disposed = true;
      void handle.then((h) => h.remove());
    };
  }, [nativeNotifications]);

  const setSettings = (
    updater: Partial<PrayerSettings> | ((current: PrayerSettings) => PrayerSettings),
  ) => updatePrayerSettings(updater);

  const setMargin = (key: PrayerKey, value: number) => {
    setSettings((current) => ({
      ...current,
      margins: { ...current.margins, [key]: value },
    }));
  };

  const setManualLocation = (field: 'latitude' | 'longitude' | 'elevation', value: number) => {
    setSettings((current) => ({
      ...current,
      [field]: value,
      ...(field === 'elevation' ? {} : { city: 'موقع مخصص' }),
    }));
  };

  const handleGps = async () => {
    setGpsBusy(true);
    try {
      if (Capacitor.isNativePlatform()) {
        const status = await Geolocation.checkPermissions();
        if (status.location !== 'granted' && status.coarseLocation !== 'granted') {
          const requested = await Geolocation.requestPermissions();
          if (requested.location !== 'granted' && requested.coarseLocation !== 'granted') {
            throw new Error('DENIED');
          }
        }
      }
      const position = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 30000,
      });
      const latitude = Math.round(position.coords.latitude * 10000) / 10000;
      const longitude = Math.round(position.coords.longitude * 10000) / 10000;
      const altitude = position.coords.altitude;
      setSettings((current) => ({
        ...current,
        latitude,
        longitude,
        elevation:
          typeof altitude === 'number' && Number.isFinite(altitude)
            ? Math.round(altitude)
            : current.elevation,
        city: 'موقع GPS',
      }));
      showToast('تم تحديث الموقع عبر GPS');
    } catch (err) {
      console.warn(err);
      showToast('تعذّر تحديد الموقع. تحقّق من إذن الموقع.');
    } finally {
      setGpsBusy(false);
    }
  };

  const handleExportSettings = async () => {
    setExporting(true);
    try {
      const result = await exportPrayerSettingsFile(settings);
      showToast(
        result === 'shared' ? 'تم تجهيز ملف PrayerMethods.json' : 'تم تنزيل PrayerMethods.json',
      );
    } catch (err) {
      console.warn(err);
      showToast('تعذّر تصدير الإعدادات');
    } finally {
      setExporting(false);
    }
  };

  const handleImportSettings = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const imported = parsePrayerSettingsFile(text);
      replacePrayerSettings(imported);
      showToast('تم استيراد الإعدادات بنجاح');
    } catch (err) {
      console.warn(err);
      showToast('ملف غير صالح. اختر ملف PrayerMethods.json');
    } finally {
      setImporting(false);
    }
  };

  const toggleNotification = async (key: PrayerKey, enabled: boolean) => {
    setSettings((current) => ({
      ...current,
      notifications: { ...current.notifications, [key]: enabled },
    }));
    if (!nativeNotifications) return;
    const result = await syncPrayerNotifications();
    setExactAlarmDenied(result.exactAlarmDenied ?? false);
    if (result.permissionDenied) {
      showToast('الإشعارات غير مسموحة. فعّل إذن الإشعارات من إعدادات التطبيق.');
    } else if (result.error) {
      showToast('تعذّر جدولة الإشعارات');
    } else if (enabled) {
      showToast(`تم تفعيل تذكير ${PRAYER_NAMES_AR[key]}`);
    }
  };

  return (
    <>
      <div className="pt-main pt-main-narrow">

        <section className="pt-card card" aria-labelledby="pt-backup-title">
          <header className="pt-card-head">
            <h2 id="pt-backup-title">إستراد/تصدير</h2>
            <p>إسم الملف (PrayerMethods) و يشمل الملف الموقع والطريقة والهوامش والتنبيهات.</p>
          </header>
          <div className="pt-button-row">
            <button
              type="button"
              className="pt-btn pt-btn-primary"
              onClick={() => void handleExportSettings()}
              disabled={exporting}
            >
              {exporting ? 'جارٍ التصدير…' : 'تصدير'}
            </button>
            <button
              type="button"
              className="pt-btn pt-btn-soft"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
            >
              {importing ? 'جارٍ الاستيراد…' : 'إستيراد'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(event) => void handleImportSettings(event)}
            />
          </div>
        </section>

        <section className="pt-card card" aria-labelledby="pt-method-title">
          <header className="pt-card-head">
            <h2 id="pt-method-title">طريقة الحساب</h2>
            <p>اختر زوايا الفجر والعشاء المعتمدة في منطقتك.</p>
          </header>
          <div className="pt-options" role="radiogroup" aria-label="طريقة الحساب">
            {CALCULATION_METHOD_ORDER.map((id) => {
              const method = CALCULATION_METHODS[id];
              const selected = settings.method === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`pt-option${selected ? ' is-active' : ''}`}
                  onClick={() => setSettings({ method: id })}
                >
                  <span className="pt-option-title">{method.nameAr}</span>
                  <span className="pt-option-sub">{method.paramsAr}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-subgroup">
            <h3 className="pt-subtitle">معامل العصر</h3>
            <div className="pt-options pt-options-compact" role="radiogroup" aria-label="معامل العصر">
              <button
                type="button"
                role="radio"
                aria-checked={settings.asrJuristic === 'standard'}
                className={`pt-option${settings.asrJuristic === 'standard' ? ' is-active' : ''}`}
                onClick={() => setSettings({ asrJuristic: 'standard' })}
              >
                <span className="pt-option-title">قياسي (1)</span>
                <span className="pt-option-sub">ظل المثل</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={settings.asrJuristic === 'hanafi'}
                className={`pt-option${settings.asrJuristic === 'hanafi' ? ' is-active' : ''}`}
                onClick={() => setSettings({ asrJuristic: 'hanafi' })}
              >
                <span className="pt-option-title">حنفي (2)</span>
                <span className="pt-option-sub">ظل المثلين</span>
              </button>
            </div>
          </div>

          <div className="pt-subgroup">
            <h3 className="pt-subtitle">احتياط خطوط العرض العالية</h3>
            <div
              className="pt-options pt-options-compact"
              role="radiogroup"
              aria-label="احتياط خطوط العرض العالية"
            >
              {HIGH_LATITUDE_ORDER.map((rule) => (
                <button
                  key={rule}
                  type="button"
                  role="radio"
                  aria-checked={settings.highLatitude === rule}
                  className={`pt-option${settings.highLatitude === rule ? ' is-active' : ''}`}
                  onClick={() => setSettings({ highLatitude: rule })}
                >
                  <span className="pt-option-title">{HIGH_LATITUDE_LABELS_AR[rule]}</span>
                  <span className="pt-option-sub" dir="ltr">
                    {HIGH_LAT_EN[rule]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="pt-card card" aria-labelledby="pt-location-title">
          <header className="pt-card-head">
            <h2 id="pt-location-title">الموقع والتوقيت</h2>
          </header>

          <div className="pt-button-row">
            <button
              type="button"
              className="pt-btn pt-btn-primary"
              onClick={() => void handleGps()}
              disabled={gpsBusy}
            >
              {gpsBusy ? 'جارٍ تحديد الموقع…' : 'تحديث الموقع عبر GPS'}
            </button>
          </div>

          <h3 className="pt-subtitle">يدويا</h3>

          <div className="pt-grid-3">
            <NumberField
              id="pt-latitude"
              label="خط العرض"
              value={settings.latitude}
              onCommit={(value) => setManualLocation('latitude', value)}
              min={-90}
              max={90}
              step={0.0001}
              unit="°"
            />
            <NumberField
              id="pt-longitude"
              label="خط الطول"
              value={settings.longitude}
              onCommit={(value) => setManualLocation('longitude', value)}
              min={-180}
              max={180}
              step={0.0001}
              unit="°"
            />
            <NumberField
              id="pt-elevation"
              label="الارتفاع"
              value={settings.elevation}
              onCommit={(value) => setManualLocation('elevation', value)}
              min={-500}
              max={9000}
              step={1}
              unit="م"
            />
          </div>

          <div className="pt-subgroup">
            <h3 className="pt-subtitle">التوقيت الصيفي والتوقيت المحلي</h3>
            <div className="pt-options" role="radiogroup" aria-label="نظام التوقيت الصيفي">
              {DST_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  role="radio"
                  aria-checked={settings.dstMode === mode.id}
                  className={`pt-option${settings.dstMode === mode.id ? ' is-active' : ''}`}
                  onClick={() => setSettings({ dstMode: mode.id })}
                >
                  <span className="pt-option-title">{mode.label}</span>
                  <span className="pt-option-sub">{mode.hint}</span>
                </button>
              ))}
            </div>

            <p className="pt-status-line" aria-live="polite">
              الحالة الآن: {formatUtcOffset(todayOffset.offsetMinutes, digits)} — التوقيت الصيفي{' '}
              {todayOffset.dstActive ? 'مفعّل' : 'غير مفعّل'}
            </p>

            {settings.dstMode === 'system' && (
              <p className="pt-note">
                توقيت الجهاز الحالي: <bdi dir="ltr">{systemZone}</bdi>. يُحسب فرق التوقيت لكل يوم
                حسب جهازك.
              </p>
            )}

            {settings.dstMode === 'manual' && (
              <div className="pt-grid-2">
                <NumberField
                  id="pt-manual-dst-offset"
                  label="فرق التوقيت الصيفي"
                  value={settings.manualDstOffsetMinutes}
                  onCommit={(value) => setSettings({ manualDstOffsetMinutes: value })}
                  min={-180}
                  max={180}
                  step={15}
                  unit="دقيقة"
                  hint="المعتاد: 60 دقيقة"
                />
              </div>
            )}

            {settings.dstMode === 'manual' && (
              <div className="pt-setting-row">
                <span className="pt-setting-label">
                  تشغيل التوقيت الصيفي الآن
                  <span className="pt-setting-hint">
                    يُضاف فرق التوقيت الصيفي إلى التوقيت الأساسي.
                  </span>
                </span>
                <Switch
                  checked={settings.manualDst}
                  onChange={(next) => setSettings({ manualDst: next })}
                  label={settings.manualDst ? 'إيقاف التوقيت الصيفي اليدوي' : 'تشغيل التوقيت الصيفي اليدوي'}
                />
              </div>
            )}
          </div>
        </section>

        <section className="pt-card card" aria-labelledby="pt-display-title">
          <header className="pt-card-head">
            <h2 id="pt-display-title">العرض والتنبيهات وهوامش الاحتياط</h2>
          </header>

          <div className="pt-subgroup">
            <h3 className="pt-subtitle">صيغة الساعة</h3>
            <div className="pt-options pt-options-compact" role="radiogroup" aria-label="صيغة الساعة">
              <button
                type="button"
                role="radio"
                aria-checked={settings.use12h}
                className={`pt-option${settings.use12h ? ' is-active' : ''}`}
                onClick={() => setSettings({ use12h: true })}
              >
                <span className="pt-option-title">12 ساعة</span>
                <span className="pt-option-sub">{localizeDigits('5:09 ص', digits)}</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={!settings.use12h}
                className={`pt-option${!settings.use12h ? ' is-active' : ''}`}
                onClick={() => setSettings({ use12h: false })}
              >
                <span className="pt-option-title">24 ساعة</span>
                <span className="pt-option-sub" dir="ltr">
                  {localizeDigits('17:09', digits)}
                </span>
              </button>
            </div>
          </div>

          <div className="pt-subgroup">
            <h3 className="pt-subtitle">الأرقام</h3>
            <div className="pt-options pt-options-compact" role="radiogroup" aria-label="شكل الأرقام">
              <button
                type="button"
                role="radio"
                aria-checked={!settings.arabicNumerals}
                className={`pt-option${!settings.arabicNumerals ? ' is-active' : ''}`}
                onClick={() => setSettings({ arabicNumerals: false })}
              >
                <span className="pt-option-title">إنجليزية (0-9)</span>
                <span className="pt-option-sub" dir="ltr">
                  05:09
                </span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={settings.arabicNumerals}
                className={`pt-option${settings.arabicNumerals ? ' is-active' : ''}`}
                onClick={() => setSettings({ arabicNumerals: true })}
              >
                <span className="pt-option-title">عربية-هندية (٠-٩)</span>
                <span className="pt-option-sub">٠٥:٠٩</span>
              </button>
            </div>
          </div>

          <div className="pt-setting-row">
            <span className="pt-setting-label">
              العدّ التنازلي للصلاة القادمة
              <span className="pt-setting-hint">يعرض الوقت المتبقي حتى الصلاة التالية.</span>
            </span>
            <Switch
              checked={settings.showCountdown}
              onChange={(next) => setSettings({ showCountdown: next })}
              label={settings.showCountdown ? 'إخفاء العدّ التنازلي' : 'إظهار العدّ التنازلي'}
            />
          </div>

          <div className="pt-subgroup">
            <h3 className="pt-subtitle">تنبيهات وهوامش</h3>
            <p className="pt-note">
              هوامش الاحتياط بالدقائق تُضاف إلى الوقت المحسوب لكل صلاة. القيمة الموجبة تؤخّر الوقت
              والسالبة تقدّمه.
            </p>
            {nativeNotifications && (
              <p className="pt-note">
                تُجدول التذكيرات على أندرويد حسب الهوامش المختارة، وتُعاد جدولتها عند فتح التطبيق أو تغيّر التوقيت.
              </p>
            )}
            {nativeNotifications && exactAlarmDenied && (
              <div className="pt-note" role="alert" style={{ color: '#b00020' }}>
                <p>إذن «الإنذار الدقيق» غير مفعّل. قد تصل التذكيرات في وقت غير دقيق.</p>
                <button
                  type="button"
                  className="pt-btn pt-btn-soft"
                  onClick={() =>
                    void (async () => {
                      await requestExactAlarmPermission();
                      const denied = await checkExactAlarmPermission();
                      setExactAlarmDenied(denied);
                    })()
                  }
                >
                  فتح إعدادات النظام
                </button>
              </div>
            )}
            <ul className="pt-switch-list">
              {PRAYER_KEYS.map((key) => (
                <li key={key} className="pt-setting-row pt-notify-row">
                  <span className="pt-setting-label">{PRAYER_NAMES_AR[key]}</span>
                  <div className="pt-notify-controls">
                    <NumberField
                      id={`pt-margin-${key}`}
                      label="هامش"
                      value={settings.margins[key]}
                      onCommit={(value) => setMargin(key, value)}
                      min={-180}
                      max={180}
                      step={1}
                      unit="د"
                    />
                    <Switch
                      checked={settings.notifications[key]}
                      onChange={(next) => void toggleNotification(key, next)}
                      label={`${settings.notifications[key] ? 'إيقاف' : 'تفعيل'} تنبيه ${PRAYER_NAMES_AR[key]}`}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </>
  );
}
