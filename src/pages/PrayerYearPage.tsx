import { useMemo, useState } from 'react';
import { PRAYER_KEYS, PRAYER_NAMES_AR } from '../lib/prayerTimes';
import type { PrayerKey } from '../lib/prayerTimes';
import { computeSettingsDay, usePrayerSettings } from '../lib/prayerSettings';
import {
  MONTHS_AR,
  WEEKDAYS_AR,
  formatClock,
  localizeDigits,
  locationToday,
} from '../lib/prayerFormat';
import { exportYearCsv } from '../lib/prayerFiles';
import { exportPrayerYearPdf } from '../lib/islamicPdf';
import { useToast } from '../hooks/useToast';
import { ChevronLeftIcon, ChevronRightIcon } from '../components/Icons';
import { Fold } from '../components/Fold';

interface YearRow {
  month: number;
  day: number;
  weekday: string;
  dateLabel: string;
  times: Record<PrayerKey, string>;
}

/** The year prayer table, shown in the «أوقات السنة» tab of the «الأذان» page. */
export function PrayerYearView() {
  const settings = usePrayerSettings();
  const digits = settings.arabicNumerals;
  const currentYear = locationToday(settings).year;
  const [year, setYear] = useState(currentYear);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const { message, showToast } = useToast();

  const rows = useMemo(() => {
    const out: YearRow[] = [];
    const cursor = new Date(Date.UTC(year, 0, 1));
    while (cursor.getUTCFullYear() === year) {
      const month = cursor.getUTCMonth() + 1;
      const day = cursor.getUTCDate();
      const result = computeSettingsDay(settings, { year, month, day });
      const weekday = WEEKDAYS_AR[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
      const times = Object.fromEntries(
        PRAYER_KEYS.map((key) => [
          key,
          formatClock(result.entries[key].finalMinutes, settings.use12h, digits),
        ]),
      ) as Record<PrayerKey, string>;
      out.push({
        month,
        day,
        weekday,
        dateLabel: `${localizeDigits(day, digits)} ${MONTHS_AR[month - 1]}`,
        times,
      });
      cursor.setUTCDate(day + 1);
    }
    return out;
  }, [settings, year, digits]);

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      const result = await exportPrayerYearPdf(settings, year);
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

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const result = await exportYearCsv(settings, year);
      showToast(result === 'shared' ? 'تم تجهيز ملف أوقات السنة' : 'تم تنزيل ملف أوقات السنة');
    } catch (err) {
      console.warn(err);
      showToast('تعذّر تصدير أوقات السنة');
    } finally {
      setExportingCsv(false);
    }
  };

  return (
    <>
      <div className="pt-main">
        <section className="pt-year-hero card" aria-labelledby="pt-year-title">
          <span className="pt-year-basmala" aria-hidden="true">
            بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
          </span>
          <h1 id="pt-year-title" className="sr-only">
            أوقات السنة
          </h1>

          <div className="pt-year-nav">
            <button
              type="button"
              className="pt-icon-btn"
              onClick={() => setYear((value) => value - 1)}
              aria-label="السنة السابقة"
              title="السنة السابقة"
            >
              <ChevronRightIcon size={20} />
            </button>
            <strong className="pt-year-value">{localizeDigits(year, digits)}</strong>
            <button
              type="button"
              className="pt-icon-btn"
              onClick={() => setYear((value) => value + 1)}
              aria-label="السنة التالية"
              title="السنة التالية"
            >
              <ChevronLeftIcon size={20} />
            </button>
            <button
              type="button"
              className="pt-btn pt-btn-soft"
              onClick={() => setYear(currentYear)}
              disabled={year === currentYear}
            >
              السنة الحالية
            </button>
          </div>

          <div className="pt-toolbar-actions pt-year-actions">
            <button
              type="button"
              className="pt-btn pt-btn-primary"
              onClick={() => void handleExportPdf()}
              disabled={exportingPdf}
            >
              {exportingPdf ? 'جارٍ التجهيز…' : 'تصدير PDF'}
            </button>
            <button
              type="button"
              className="pt-btn pt-btn-soft"
              onClick={() => void handleExportCsv()}
              disabled={exportingCsv}
            >
              {exportingCsv ? 'جارٍ التجهيز…' : 'تصدير CSV'}
            </button>
          </div>
        </section>

        <section className="pt-year-accordions" aria-label="أوقات الصلاة حسب الشهر">
          {MONTHS_AR.map((monthName, index) => {
            const month = index + 1;
            const monthRows = rows.filter((row) => row.month === month);
            if (monthRows.length === 0) return null;
            const currentMonth = locationToday(settings).month;
            return (
              <Fold
                key={month}
                title={`${monthName} ${localizeDigits(year, digits)}`}
                defaultOpen={month === currentMonth}
              >
                <div className="table-scroll">
                  <table className="pt-year-table">
                    <thead>
                      <tr>
                        <th scope="col">اليوم</th>
                        <th scope="col">اليوم</th>
                        {PRAYER_KEYS.map((key) => (
                          <th key={key} scope="col">
                            {PRAYER_NAMES_AR[key]}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {monthRows.map((row) => (
                        <tr key={`${row.month}-${row.day}`}>
                          <td>{row.weekday}</td>
                          <td>{row.dateLabel}</td>
                          {PRAYER_KEYS.map((key) => (
                            <td key={key} className="pt-year-time">
                              {row.times[key]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Fold>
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
