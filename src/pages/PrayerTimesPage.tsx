import { useEffect, useMemo, useState } from 'react';
import {
  CALCULATION_METHODS,
  PRAYER_NAMES_AR,
} from '../lib/prayerTimes';
import type { DateParts } from '../lib/prayerTimes';
import {
  computeSettingsDay,
  resolveOffset,
  usePrayerSettings,
} from '../lib/prayerSettings';
import {
  addDays,
  findNextPrayer,
  formatClock,
  formatCountdown,
  formatDateInputValue,
  formatLongDate,
  formatMarginBadge,
  isSameDate,
  locationToday,
  parseDateInputValue,
} from '../lib/prayerFormat';
import { exportYearCsv } from '../lib/prayerFiles';
import { exportPrayerYearPdf } from '../lib/islamicPdf';
import { useToast } from '../hooks/useToast';
import { ChevronLeftIcon, ChevronRightIcon, SunIcon, SnowIcon } from '../components/Icons';

/** Daily prayer schedule, shown in the «مواقيت الصلاة» tab of the «الأذان» page. */
export function PrayerTimesView() {
  const settings = usePrayerSettings();
  const [selectedDate, setSelectedDate] = useState<DateParts>(() => locationToday(settings));
  const [now, setNow] = useState(() => new Date());
  const [exporting, setExporting] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const { message, showToast } = useToast();

  // A one-second tick keeps the countdown live and moves the highlight on time.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const today = useMemo(() => locationToday(settings, now), [settings, now]);
  const day = useMemo(() => computeSettingsDay(settings, selectedDate), [settings, selectedDate]);
  const offset = useMemo(() => resolveOffset(settings, selectedDate), [settings, selectedDate]);
  const next = useMemo(() => findNextPrayer(settings, now), [settings, now]);

  const method = CALCULATION_METHODS[settings.method];
  const digits = settings.arabicNumerals;
  const hours12 = settings.use12h;
  const readingToday = isSameDate(selectedDate, today);
  const nextKeyOnSelectedDay =
    next && isSameDate(next.date, selectedDate) ? next.key : null;

  const changeDate = (date: DateParts) => setSelectedDate(date);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const result = await exportYearCsv(settings, selectedDate.year);
      showToast(
        result === 'shared' ? 'تم تجهيز ملف أوقات السنة' : 'تم تنزيل ملف أوقات السنة',
      );
    } catch (err) {
      console.warn(err);
      showToast('تعذّر تصدير أوقات السنة');
    } finally {
      setExporting(false);
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      const result = await exportPrayerYearPdf(settings, selectedDate.year);
      showToast(
        result === 'shared' ? 'تم تجهيز ملف أوقات السنة PDF' : 'تم تنزيل ملف أوقات السنة PDF',
      );
    } catch (err) {
      console.warn(err);
      showToast('تعذّر تصدير أوقات السنة PDF');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <>
      <div className="pt-main">
        <section className="pt-hero card" aria-labelledby="pt-city-title">
          <div className="pt-hero-top">
            <div className="pt-hero-loc">
              <h1 id="pt-city-title">
                {settings.city} {method.nameAr}/{settings.asrJuristic === 'hanafi' ? 'حنفي' : 'قياسي'}
              </h1>
            </div>
            <div className="pt-badges">
              {offset.dstActive ? (
                <span className="pt-badge pt-badge-gold">توقيت صيفي</span>
              ) : null}
              <span className="pt-season-icon" aria-hidden="true">
                {offset.dstActive ? <SunIcon size={22} /> : <SnowIcon size={22} />}
              </span>
            </div>
          </div>

          <section className="pt-toolbar" aria-label="اختيار التاريخ والتصدير">
          <div className="pt-day-nav">
            <button
              type="button"
              className="pt-icon-btn"
              onClick={() => changeDate(addDays(selectedDate, -1))}
              aria-label="اليوم السابق"
              title="اليوم السابق"
            >
              <ChevronRightIcon size={20} />
            </button>
            <div className="pt-date-main">
              <label htmlFor="pt-date-input" className="sr-only">
                التاريخ
              </label>
              <input
                id="pt-date-input"
                className="pt-date-input"
                type="date"
                dir="ltr"
                value={formatDateInputValue(selectedDate)}
                onChange={(event) => {
                  const parsed = parseDateInputValue(event.target.value);
                  if (parsed) changeDate(parsed);
                }}
              />
              <span className="pt-date-long">
                {formatLongDate(selectedDate, digits)}
                {readingToday ? ' · اليوم' : ''}
              </span>
            </div>
            <button
              type="button"
              className="pt-icon-btn"
              onClick={() => changeDate(addDays(selectedDate, 1))}
              aria-label="اليوم التالي"
              title="اليوم التالي"
            >
              <ChevronLeftIcon size={20} />
            </button>
          </div>

          <div className="pt-toolbar-actions">
            <button
              type="button"
              className="pt-btn pt-btn-soft"
              onClick={() => changeDate(locationToday(settings))}
              disabled={readingToday}
            >
              اليوم
            </button>
            <button
              type="button"
              className="pt-btn pt-btn-soft"
              onClick={() => void handleExportPdf()}
              disabled={exportingPdf}
            >
              {exportingPdf ? 'جارٍ التجهيز…' : 'تصدير PDF'}
            </button>
            <button
              type="button"
              className="pt-btn pt-btn-primary"
              onClick={() => void handleExportCsv()}
              disabled={exporting}
            >
              {exporting ? 'جارٍ التجهيز…' : 'تصدير CSV'}
            </button>
          </div>
        </section>
        </section>

        {!readingToday && next && (
          <p className="pt-browse-note">
            العدّ التنازلي للصلاة القادمة الآن. الأوقات أدناه لليوم المعروض.
          </p>
        )}

        <section className="pt-list" aria-label="أوقات الصلوات">
          {day.list.map((entry) => {
            const isNext = nextKeyOnSelectedDay === entry.key;
            return (
              <article
                key={entry.key}
                className={`pt-row card${isNext ? ' is-next' : ''}`}
                aria-current={isNext ? 'time' : undefined}
              >
                <div className="pt-row-head">
                  <div className="pt-row-title">
                    <span className="pt-row-dot" aria-hidden="true" />
                    <div className="pt-row-text">
                      <strong>{PRAYER_NAMES_AR[entry.key]}</strong>
                      {(isNext || entry.fallbackApplied) && (
                        <span className="pt-row-tags">
                          {isNext && <span className="pt-tag pt-tag-next">الصلاة القادمة</span>}
                          {entry.fallbackApplied && (
                            <span className="pt-tag pt-tag-fallback">
                              احتياط خط العرض العالي
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="pt-row-time">
                    <span className="pt-final-time" dir="ltr">
                      {formatClock(entry.finalMinutes, hours12, digits)}{' '}
                      {entry.marginMinutes !== 0
                        ? formatMarginBadge(entry.marginMinutes, digits)
                        : ''}
                    </span>
                  </div>
                </div>
                {isNext && settings.showCountdown && next && (
                  <div className="pt-row-countdown">
                    <span>المتبقي</span>
                    <strong dir="ltr">{formatCountdown(next.remainingMs, digits)}</strong>
                  </div>
                )}
              </article>
            );
          })}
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
