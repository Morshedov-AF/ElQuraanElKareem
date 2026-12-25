import { useMemo, useState } from 'react';
import type { RawSurah } from '../types';
import type { HifzItem } from '../lib/storage';
import { formatNumber, normalizeArabic } from '../lib/arabic';
import { CloseIcon, SearchIcon } from '../components/Icons';

interface HifzPageProps {
  hifz: HifzItem[];
  surahs: RawSurah[];
  onOpenAyah: (surah: number, ayah: number) => void;
  onToggleHifz: (surah: number, ayah: number) => void;
  onBack: () => void;
}

/** A full page that lists saved hifz review items, with a search box to filter them. */
export function HifzPage({
  hifz,
  surahs,
  onOpenAyah,
  onToggleHifz,
  onBack,
}: HifzPageProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const needle = normalizeArabic(query.trim());
    if (!needle) return hifz;
    return hifz.filter((item) => {
      const surah = surahs[item.surah - 1];
      if (!surah) return false;
      const ayah = surah.ayahs[item.ayah - 1];
      if (!ayah) return false;
      const haystack = normalizeArabic(`${surah.name} ${ayah.text}`);
      return haystack.includes(needle);
    });
  }, [hifz, surahs, query]);

  return (
    <section className="hifz-page" id="hifz-page" aria-label="مراجعات الحفظ">
      <div className="hifz-page-head">
        <button type="button" className="mode-btn" onClick={onBack} aria-label="العودة إلى القرآن">
          العودة إلى القرآن
        </button>
        <h2 className="ayah-info-title">
          مراجعات الحفظ{' '}
          <span className="count-pill">{formatNumber(hifz.length)}</span>
        </h2>
      </div>

      <form className="search-box card hifz-search" role="search" onSubmit={(event) => event.preventDefault()}>
        <SearchIcon size={20} className="search-box-icon" />
        <input
          type="search"
          className="search-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="ابحث في مراجعات الحفظ (اسم السورة أو نص الآية)"
          aria-label="البحث في مراجعات الحفظ"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
        />
        {query && (
          <button
            type="button"
            className="search-clear"
            onClick={() => setQuery('')}
            aria-label="مسح البحث"
          >
            <CloseIcon size={16} />
          </button>
        )}
      </form>

      {hifz.length === 0 ? (
        <p className="app-instruction">لا توجد مراجعات حفظ بعد.</p>
      ) : filtered.length === 0 ? (
        <p className="app-instruction">لا توجد نتائج مطابقة.</p>
      ) : (
        <ul className="bookmark-list">
          {filtered.map((item) => {
            const savedSurah = surahs[item.surah - 1];
            const savedAyah = savedSurah.ayahs[item.ayah - 1];
            return (
              <li key={`${item.surah}:${item.ayah}`} className="bookmark-row">
                <button
                  type="button"
                  className="bookmark-open"
                  onClick={() => onOpenAyah(item.surah, item.ayah)}
                >
                  <span className="bookmark-ref">
                    سورة {savedSurah.name} · الآية {formatNumber(item.ayah)}
                  </span>
                  <span className="bookmark-snippet">{savedAyah.text}</span>
                </button>
                <button
                  type="button"
                  className="bookmark-remove"
                  onClick={() => onToggleHifz(item.surah, item.ayah)}
                  aria-label={`إزالة الآية ${item.ayah} من سورة ${savedSurah.name} من مراجعات الحفظ`}
                >
                  <CloseIcon size={16} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
