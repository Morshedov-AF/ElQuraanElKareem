import { useMemo } from 'react';
import { formatNumber } from '../lib/arabic';

interface ReadingStatsPageProps {
  khatmStreak?: number;
  onBack: () => void;
}

/** A full page that shows reading statistics for the last 7 days. */
export function ReadingStatsPage({ khatmStreak = 0, onBack }: ReadingStatsPageProps) {
  const { total, activeDays, max, rankedDays } = useMemo(() => {
    let history: Record<string, number> = {};
    try {
      const raw = localStorage.getItem('sakina:khatm:history');
      if (raw) history = JSON.parse(raw) || {};
    } catch (err) {
      console.warn(err);
      history = {};
    }
    const weekdays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const days: { date: string; label: string; pages: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const date = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      const weekday = weekdays[new Date(`${date}T00:00:00Z`).getUTCDay()];
      days.push({ date, label: `${weekday} ${date.slice(5)}`, pages: Number(history[date] || 0) });
    }
    const total = Object.values(history).reduce((a, b) => a + Number(b || 0), 0);
    const activeDays = Object.values(history).filter((v) => Number(v) > 0).length;
    const max = Math.max(1, ...days.map((d) => d.pages));
    const rankedDays = [...days].sort((a, b) => b.pages - a.pages || b.date.localeCompare(a.date));
    return { total, activeDays, max, rankedDays, days };
  }, []);

  return (
    <section className="reading-stats-page" id="reading-stats-page" aria-label="إحصاءات القراءة">
      <div className="bookmarks-page-head">
        <button type="button" className="mode-btn" onClick={onBack} aria-label="العودة إلى القرآن">
          العودة إلى القرآن
        </button>
        <h2 className="ayah-info-title">إحصاءات القراءة</h2>
      </div>

      <p className="khatm-status">
        {formatNumber(total)} صفحة إجمالاً · {formatNumber(activeDays)} يوم نشط · سلسلة {khatmStreak} يوم
      </p>
      <div className="settings-stats-rank">
        <div className="details-section-head">
          <h3>أكثر الأيام قراءة</h3>
          <span>{formatNumber(rankedDays.length)} أيام</span>
        </div>
        <ul className="surah-rank" aria-label="صفحات القراءة خلال آخر 7 أيام">
          {rankedDays.map((day) => (
            <li key={day.date}>
              <div className="rank-line">
                <span className="rank-name">{day.label}</span>
                <span className="rank-count">{formatNumber(day.pages)}</span>
              </div>
              <div className="bar" aria-hidden="true">
                <span
                  style={{
                    width:
                      day.pages > 0
                        ? `${Math.max(5, Math.round((day.pages / max) * 100))}%`
                        : '0%',
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
