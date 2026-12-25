import { useMemo, useState } from 'react';
import type { RawSurah } from '../types';
import type { AyahRef } from '../lib/storage';
import { formatNumber, normalizeArabic } from '../lib/arabic';
import { BookmarkIcon, CloseIcon, SearchIcon } from '../components/Icons';

interface BookmarksPageProps {
  bookmarks: AyahRef[];
  surahs: RawSurah[];
  onOpenAyah: (surah: number, ayah: number) => void;
  onToggleBookmark: (surah: number, ayah: number) => void;
  onBack: () => void;
}

/** A full page that lists saved bookmarks, with a search box to filter them. */
export function BookmarksPage({
  bookmarks,
  surahs,
  onOpenAyah,
  onToggleBookmark,
  onBack,
}: BookmarksPageProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const needle = normalizeArabic(query.trim());
    if (!needle) return bookmarks;
    return bookmarks.filter((ref) => {
      const surah = surahs[ref.surah - 1];
      if (!surah) return false;
      const ayah = surah.ayahs[ref.ayah - 1];
      if (!ayah) return false;
      const haystack = normalizeArabic(`${surah.name} ${ayah.text}`);
      return haystack.includes(needle);
    });
  }, [bookmarks, surahs, query]);

  return (
    <section className="bookmarks-page" id="bookmarks-page" aria-label="الآيات المحفوظة">
      <div className="bookmarks-page-head">
        <button type="button" className="mode-btn" onClick={onBack} aria-label="العودة إلى القرآن">
          العودة إلى القرآن
        </button>
        <h2 className="ayah-info-title">
          <BookmarkIcon size={18} filled /> الآيات المحفوظة{' '}
          <span className="count-pill">{formatNumber(bookmarks.length)}</span>
        </h2>
      </div>

      <form className="search-box card bookmarks-search" role="search" onSubmit={(event) => event.preventDefault()}>
        <SearchIcon size={20} className="search-box-icon" />
        <input
          type="search"
          className="search-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="ابحث في الآيات المحفوظة (اسم السورة أو نص الآية)"
          aria-label="البحث في الآيات المحفوظة"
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

      {bookmarks.length === 0 ? (
        <p className="app-instruction">لا توجد آيات محفوظة بعد.</p>
      ) : filtered.length === 0 ? (
        <p className="app-instruction">لا توجد نتائج مطابقة.</p>
      ) : (
        <ul className="bookmark-list">
          {filtered.map((ref) => {
            const savedSurah = surahs[ref.surah - 1];
            const savedAyah = savedSurah.ayahs[ref.ayah - 1];
            return (
              <li key={`${ref.surah}:${ref.ayah}`} className="bookmark-row">
                <button
                  type="button"
                  className="bookmark-open"
                  onClick={() => onOpenAyah(ref.surah, ref.ayah)}
                >
                  <span className="bookmark-ref">
                    سورة {savedSurah.name} · الآية {formatNumber(ref.ayah)}
                  </span>
                  <span className="bookmark-snippet">{savedAyah.text}</span>
                </button>
                <button
                  type="button"
                  className="bookmark-remove"
                  onClick={() => onToggleBookmark(ref.surah, ref.ayah)}
                  aria-label={`إزالة الآية ${ref.ayah} من سورة ${savedSurah.name} من الآيات المحفوظة`}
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
