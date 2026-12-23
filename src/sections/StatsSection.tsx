import { useEffect, useMemo, useRef, useState } from 'react';
import { buildFrequentWords, corpus, countCorpusTotals, quran, searchWordInfo } from '../lib/corpus';
import { formatDecimal, formatNumber, toArabicDigits } from '../lib/arabic';
import type { SearchOptions } from '../lib/arabic';
import { ChartIcon, CloseIcon, DownloadIcon } from '../components/Icons';
import { exportWordCardPdf } from '../lib/islamicPdf';
import { useToast } from '../hooks/useToast';

interface StatsSectionProps {
  active: boolean;
  /** Increases when a morphology rule is switched, so the count is recomputed. */
  morphVersion: number;
  /** Search options (word types and exclusions) applied to statistics. */
  searchOptions?: SearchOptions;
  selectedWord: string | null;
  onSelectWord: (word: string) => void;
  onClearWord: () => void;
  onOpenAyah: (surah: number, ayah: number) => void;
}

const TOP_START = 20;
const TOP_STEP = 20;
const TOP_MAX = 100;
const OCC_START = 24;
const OCC_STEP = 30;

export function StatsSection({
  active,
  morphVersion,
  searchOptions,
  selectedWord,
  onSelectWord,
  onClearWord,
  onOpenAyah,
}: StatsSectionProps) {
  const options = searchOptions ?? { matchMode: 'exact' as const, wordTypes: [], exclude: [] };
  const [topLimit, setTopLimit] = useState(TOP_START);
  const [occLimit, setOccLimit] = useState(OCC_START);
  const [exportingPdf, setExportingPdf] = useState(false);
  const detailsRef = useRef<HTMLElement | null>(null);
  const { message, showToast } = useToast();

  // One card for every selected word: the same matcher as search is used
  // whether the word comes from the search «إحصاء» button or from the table.
  const info = useMemo(() => {
    if (!selectedWord) return null;
    const found = searchWordInfo(selectedWord, options);
    if (found) return found;
    // Fall back to the raw index only when no filters are active.
    if ((options.wordTypes?.length ?? 0) === 0 && (options.exclude?.length ?? 0) === 0) {
      return corpus.wordIndex.get(selectedWord) ?? null;
    }
    return null;
  }, [selectedWord, morphVersion, options]);
  const frequentWords = useMemo(() => (active ? buildFrequentWords(options) : []), [active, morphVersion, options]);
  const totals = useMemo(() => countCorpusTotals(options), [options]);
  const topWords = frequentWords.slice(0, Math.min(topLimit, TOP_MAX));
  const maxCount = frequentWords[0]?.count ?? 1;
  const topSurahs = info ? info.surahs.slice(0, 5) : [];
  const maxSurahCount = topSurahs[0]?.count ?? 1;
  const percent = info ? (info.count / corpus.totalWords) * 100 : 0;

  useEffect(() => {
    setOccLimit(OCC_START);
  }, [selectedWord]);

  const handleExportPdf = async () => {
    if (!info) return;
    setExportingPdf(true);
    try {
      const result = await exportWordCardPdf(info, corpus.totalWords);
      showToast(
        result === 'shared' ? 'تم تجهيز تقرير الكلمة PDF' : 'تم تنزيل تقرير الكلمة PDF',
      );
    } catch {
      showToast('تعذّر تصدير التقرير');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleRowSelect = (word: string) => {
    onSelectWord(word);
    // On phones the details card sits above the table; bring it into view.
    if (window.matchMedia('(max-width: 960px)').matches) {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.setTimeout(() => {
        detailsRef.current?.scrollIntoView({
          behavior: reduceMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      }, 80);
    }
  };

  return (
    <section className="section stats-section" id="stats" hidden={!active} aria-label="إحصاء الكلمات">
      <div className="stats-overview">
        <div className="stat-tile stat-tile-main">
          <span className="stat-label">إجمالي كلمات القرآن</span>
          <strong className="stat-value">{formatNumber(totals.totalWords)}</strong>
          <span className="stat-note">بعد حذف التشكيل وعلامات الوقف</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">الكلمات الفريدة</span>
          <strong className="stat-value">{formatNumber(totals.uniqueWords)}</strong>
          <span className="stat-note">بعد تطبيع الحروف</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">السور</span>
          <strong className="stat-value">{formatNumber(quran.surahs.length)}</strong>
          <span className="stat-note">من الفاتحة إلى الناس</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">الآيات</span>
          <strong className="stat-value">{formatNumber(corpus.ayahs.length)}</strong>
          <span className="stat-note">بالرسم العثماني</span>
        </div>
      </div>

      <div className="stats-layout">
        <aside
          ref={detailsRef}
          className={`stats-details card${info ? '' : ' is-empty'}`}
          aria-label="تفاصيل الكلمة المحددة"
        >
          {info ? (
            <>
              <div className="details-head">
                <div>
                  <h2 className="details-word">بطاقة {info.word}</h2>
                </div>
                <div className="details-actions">
                  <button
                    type="button"
                    className="soft-btn stats-export-btn"
                    onClick={() => void handleExportPdf()}
                    disabled={exportingPdf}
                  >
                    <DownloadIcon size={15} />
                    {exportingPdf ? 'جارٍ التصدير…' : 'تصدير PDF'}
                  </button>
                  <button type="button" className="icon-btn" onClick={onClearWord} aria-label="إغلاق تفاصيل الكلمة">
                    <CloseIcon size={18} />
                  </button>
                </div>
              </div>

              <div className="details-metrics">
                <div className="details-count">
                  <strong>{formatNumber(info.count)}</strong>
                  <span>مرة في القرآن الكريم</span>
                </div>
                <div className="details-meta">
                  <span>{formatDecimal(percent, 2)}٪ من إجمالي الكلمات</span>
                  <span>
                    في <strong>{formatNumber(info.ayahs.length)}</strong> آية · <strong>{formatNumber(info.surahs.length)}</strong> سورة
                  </span>
                </div>
              </div>

              {info.forms.length > 1 && (
                <div className="details-section details-forms">
                  <h3>أشكال الكلمة المحتسبة</h3>
                  <ul className="form-chips">
                    {info.forms.map((form) => (
                      <li key={form.word}>
                        <span>{form.word}</span>
                        <b>{formatNumber(form.count)}</b>
                      </li>
                    ))}
                  </ul>
                  <p className="details-note">
                    هذا العدد يطابق نتائج البحث: يجمع الكلمة مع الكلمات الملحقة بها.
                  </p>
                </div>
              )}

              <div className="details-section">
                <h3>أكثر السور ظهورًا</h3>
                <ul className="surah-rank">
                  {topSurahs.map((surah) => (
                    <li key={surah.surahNumber}>
                      <div className="rank-line">
                        <span className="rank-name">سورة {surah.surahName}</span>
                        <span className="rank-count">{formatNumber(surah.count)}</span>
                      </div>
                      <div className="bar" aria-hidden="true">
                        <span style={{ width: `${Math.max(5, (surah.count / maxSurahCount) * 100)}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="details-section">
                <div className="details-section-head">
                  <h3>مواضع الظهور</h3>
                  <span>{formatNumber(info.ayahs.length)} آية</span>
                </div>
                <div className="occ-list">
                  {info.ayahs.slice(0, occLimit).map((occ) => (
                    <button
                      key={`${occ.ayah.surahNumber}:${occ.ayah.ayahNumber}`}
                      type="button"
                      className="occ-chip"
                      onClick={() => onOpenAyah(occ.ayah.surahNumber, occ.ayah.ayahNumber)}
                      aria-label={`فتح الآية ${toArabicDigits(occ.ayah.ayahNumber)} من سورة ${occ.ayah.surahName}`}
                      title={`فتح الآية ${occ.ayah.ayahNumber} من سورة ${occ.ayah.surahName} في المصحف`}
                    >
                      <span>{occ.ayah.surahName}</span>
                      <b>{formatNumber(occ.ayah.ayahNumber)}</b>
                      {occ.count > 1 && <i>×{toArabicDigits(occ.count)}</i>}
                    </button>
                  ))}
                </div>
                {occLimit < info.ayahs.length && (
                  <button
                    type="button"
                    className="btn-text"
                    onClick={() => setOccLimit((limit) => limit + OCC_STEP)}
                  >
                    عرض المزيد من المواضع ({formatNumber(info.ayahs.length - occLimit)})
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="details-empty">
              <span className="details-empty-icon" aria-hidden="true">
                <ChartIcon size={26} />
              </span>
              <h2>اختر كلمة لعرض إحصاءاتها</h2>
              <p>
                اضغط على أي كلمة في الجدول، أو اضغط زر «إحصاء» في نتائج البحث، لتظهر هنا مواضع
                ظهورها وأكثر السور تكرارًا لها.
              </p>
            </div>
          )}
        </aside>

        <section className="stats-table-card card" aria-labelledby="words-table-title">
          <header className="table-head">
            <div>
              <h2 id="words-table-title">أكثر الكلمات تكرارًا</h2>
            </div>
            <p>اضغط على أي كلمة لعرض مواضعها وتفاصيلها.</p>
          </header>

          <div className="table-scroll">
            <table className="words-table">
              <thead>
                <tr>
                  <th scope="col" className="col-rank">
                    #
                  </th>
                  <th scope="col">
                    الكلمة <span className="th-note">(مجمّعة بقواعد البحث)</span>
                  </th>
                  <th scope="col" className="col-count">
                    التكرار
                  </th>
                </tr>
              </thead>
              <tbody>
                {topWords.map((item, i) => {
                  const isSelected = selectedWord === item.word;
                  return (
                    <tr
                      key={item.word}
                      className={isSelected ? 'is-selected' : undefined}
                      onClick={() => handleRowSelect(item.word)}
                    >
                      <td className="col-rank">{formatNumber(i + 1)}</td>
                      <td className="col-word">
                        <button
                          type="button"
                          className="word-link"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleRowSelect(item.word);
                          }}
                          aria-pressed={isSelected}
                          aria-label={`عرض إحصاء الكلمة ${item.word}`}
                        >
                          {item.word}
                        </button>
                        <span className="word-bar" aria-hidden="true">
                          <i style={{ width: `${Math.max(2, (item.count / maxCount) * 100)}%` }} />
                        </span>
                      </td>
                      <td className="col-count">{formatNumber(item.count)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <footer className="table-foot">
            <span>
              يعرض أعلى {formatNumber(topWords.length)} كلمة من أصل {formatNumber(frequentWords.length)}{' '}
              كلمة أساسية. العدد لكل كلمة يطابق نتائج البحث.
            </span>
            {((options.wordTypes?.length ?? 0) > 0 || (options.exclude?.length ?? 0) > 0) && (
              <span className="stats-filter-note">
                تُطبَّق خيارات البحث الحالية على هذه الإحصاءات.
              </span>
            )}
            {topLimit < Math.min(TOP_MAX, frequentWords.length) && (
              <button
                type="button"
                className="btn-secondary small"
                onClick={() => setTopLimit((limit) => Math.min(TOP_MAX, limit + TOP_STEP))}
              >
                عرض المزيد
              </button>
            )}
          </footer>
        </section>
      </div>

      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </section>
  );
}
