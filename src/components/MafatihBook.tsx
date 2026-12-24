import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { formatNumber } from '../lib/arabic';
import { describeBookError } from '../lib/remoteBooks';
import {
  buildMafatihIndex,
  fetchMafatihBook,
  getHighlightRanges,
  locateMafatihPage,
  searchMafatihBook,
  type MafatihBook as MafatihBookData,
  type MafatihBookSource,
} from '../lib/mafatih';

/** Clamps a typed page number into the book range. */
function clampPage(value: number, book: MafatihBookData): number {
  if (!Number.isFinite(value)) return book.startPage;
  return Math.min(book.endPage, Math.max(book.startPage, Math.round(value)));
}

/** A book reader: an index page, linked book pages with a page navigator, and a search box. */
export function MafatihBook({
  active,
  source = 'mafatih',
}: {
  active: boolean;
  source?: MafatihBookSource;
}) {
  const [book, setBook] = useState<MafatihBookData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState<number | null>(null);
  const [pageInput, setPageInput] = useState('');
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState('');
  const [bookmarks, setBookmarks] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(`sakina:mafatih:bookmarks:${source}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((n) => Number.isInteger(n)) : [];
    } catch (err) {
      console.warn(err);
      return [];
    }
  });
  const [notes, setNotes] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem(`sakina:mafatih:notes:${source}`);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (err) {
      console.warn(err);
      return {};
    }
  });
  const [fontSize, setFontSize] = useState<number>(() => {
    const raw = localStorage.getItem(`sakina:mafatih:font-size:${source}`);
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 && value <= 3 ? value : 1;
  });
  const [searchKind, setSearchKind] = useState<'all' | 'title' | 'text'>('all');
  const deferredQuery = useDeferredValue(query);
  const topRef = useRef<HTMLDivElement>(null);
  const restoredRef = useRef(false);

  useEffect(() => {
    if (!active || book) return;
    const controller = new AbortController();
    setError(null);
    fetchMafatihBook(source, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setBook(data);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        const message = describeBookError(err);
        setError(message === 'TIMEOUT' ? 'انتهت مهلة الاتصال. تحقق من الإنترنت وأعد المحاولة.' : message);
      });
    return () => controller.abort();
  }, [active, book, source, attempt]);

  const index = useMemo(() => (book ? buildMafatihIndex(book.toc) : []), [book]);

  useEffect(() => {
    try {
      localStorage.setItem(`sakina:mafatih:bookmarks:${source}`, JSON.stringify(bookmarks));
    } catch (err) {
      console.warn(err);
      // Ignore storage failures.
    }
  }, [bookmarks, source]);

  useEffect(() => {
    try {
      localStorage.setItem(`sakina:mafatih:notes:${source}`, JSON.stringify(notes));
    } catch (err) {
      console.warn(err);
      // Ignore storage failures.
    }
  }, [notes, source]);

  useEffect(() => {
    try {
      localStorage.setItem(`sakina:mafatih:font-size:${source}`, String(fontSize));
    } catch (err) {
      console.warn(err);
      // Ignore storage failures.
    }
  }, [fontSize, source]);

  useEffect(() => {
    if (!book || restoredRef.current) return;
    restoredRef.current = true;
    const rawPending = localStorage.getItem(`sakina:mafatih:open:${source}`);
    let pendingPage = NaN;
    let pendingTerm = '';
    if (rawPending) {
      try {
        const parsed = JSON.parse(rawPending);
        if (parsed && typeof parsed === 'object') {
          pendingPage = Number((parsed as { page?: unknown }).page);
          pendingTerm = String((parsed as { term?: unknown }).term ?? '');
        } else {
          pendingPage = Number(parsed);
        }
      } catch (err) {
        console.warn(err);
        pendingPage = Number(rawPending);
      }
    }
    if (Number.isFinite(pendingPage) && pendingPage >= book.startPage && pendingPage <= book.endPage) {
      setPage(pendingPage);
      setPageInput(String(pendingPage));
      if (pendingTerm) setHighlight(pendingTerm);
      try {
        localStorage.removeItem(`sakina:mafatih:open:${source}`);
      } catch (err) {
        console.warn(err);
        // Ignore storage failures.
      }
      return;
    }
    const saved = Number(localStorage.getItem(`sakina:mafatih:last-page:${source}`));
    if (Number.isFinite(saved) && saved >= book.startPage && saved <= book.endPage) {
      setPage(saved);
      setPageInput(String(saved));
    }
  }, [book, source]);
  const results = useMemo(
    () => (book && deferredQuery.trim().length >= 2 ? searchMafatihBook(book, index, deferredQuery) : []),
    [book, index, deferredQuery],
  );
  const visibleResults = useMemo(
    () => (searchKind === 'all' ? results : results.filter((result) => result.kind === searchKind)),
    [results, searchKind],
  );

  if (!active) return null;
  if (error) {
    return (
      <div className="tafsir-book-status">
        <p>{error}</p>
        <button
          type="button"
          className="soft-btn"
          onClick={() => {
            setError(null);
            setAttempt((value) => value + 1);
          }}
        >
          إعادة المحاولة
        </button>
      </div>
    );
  }
  if (!book) return <p className="tafsir-book-status">جارٍ تنزيل الكتاب…</p>;

  const groups = index;

  const goToPage = (next: number) => {
    const target = clampPage(next, book);
    setPage(target);
    setPageInput(String(target));
    try {
      localStorage.setItem(`sakina:mafatih:last-page:${source}`, String(target));
    } catch (err) {
      console.warn(err);
      // Ignore storage failures; navigation still works.
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    topRef.current?.focus({ preventScroll: true });
  };

  const showIndex = () => {
    setPage(null);
    setHighlight('');
    window.scrollTo({ top: 0, behavior: 'auto' });
    topRef.current?.focus({ preventScroll: true });
  };

  const highlightText = (text: string, q: string): React.ReactNode => {
    const ranges = getHighlightRanges(text, q);
    if (ranges.length === 0) return text;
    const nodes: React.ReactNode[] = [];
    let pos = 0;
    ranges.forEach(([start, end], i) => {
      if (start > pos) nodes.push(text.slice(pos, start));
      nodes.push(
        <mark key={i} className="mafatih-match">
          {text.slice(start, end)}
        </mark>,
      );
      pos = end;
    });
    if (pos < text.length) nodes.push(text.slice(pos));
    return nodes;
  };

  const submitJump = () => {
    const value = Number(pageInput.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))));
    if (Number.isFinite(value) && pageInput.trim() !== '') goToPage(value);
  };

  const searchBox = (className: string) => (
    <div className={className} role="search" aria-label="بحث في الكتاب">
      <label className="mafatih-jump-label" htmlFor="mafatih-search-input">
        بحث في العناوين والنصوص
      </label>
      <input
        id="mafatih-search-input"
        type="search"
        className="ayah-jump-input mafatih-search-input"
        placeholder="اكتب كلمة أو أكثر…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        autoComplete="off"
      />
      {query.trim().length === 1 && (
        <p className="mafatih-search-hint app-instruction">اكتب حرفين على الأقل للبحث.</p>
      )}
      {query.trim().length >= 2 && (
        <div className="mafatih-search-results" aria-live="polite">
          <div className="mafatih-search-filters">
            <label className="mafatih-jump-label" htmlFor="mafatih-search-kind">
              نوع النتيجة
            </label>
            <select
              id="mafatih-search-kind"
              className="surah-select"
              value={searchKind}
              onChange={(event) => setSearchKind(event.target.value as 'all' | 'title' | 'text')}
            >
              <option value="all">الكل</option>
              <option value="title">العناوين</option>
              <option value="text">النصوص</option>
            </select>
          </div>
          {visibleResults.length === 0 ? (
            <p className="mafatih-search-hint app-instruction">لا توجد نتائج مطابقة.</p>
          ) : (
            <>
              <p className="mafatih-search-hint app-instruction">
                {formatNumber(visibleResults.length)} نتيجة
                {results.length >= 60 ? ' (أول 60 نتيجة)' : ''}
              </p>
              <ol className="mafatih-search-list">
                {visibleResults.map((result, i) => (
                  <li key={`${result.kind}-${result.page}-${i}`}>
                    <button
                      type="button"
                      className="mafatih-search-item"
                      onClick={() => {
                        setHighlight(
                          deferredQuery.trim().length >= 2 ? deferredQuery : query,
                        );
                        goToPage(result.page);
                        setQuery('');
                      }}
                    >
                      <span className="mafatih-search-item-head">
                        <span className="mafatih-search-kind">
                          {result.kind === 'title' ? 'عنوان' : 'نص'}
                        </span>
                        <span className="mafatih-search-title">
                          {highlightText(result.title, deferredQuery)}
                        </span>
                        <span className="mafatih-toc-page">صفحة {formatNumber(result.page)}</span>
                      </span>
                      {result.kind === 'text' && result.snippet && (
                        <span className="mafatih-search-snippet">
                          {highlightText(result.snippet, deferredQuery)}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      )}
    </div>
  );

  const pageField = (className: string) => (
    <div className={className}>
      <label className="mafatih-jump-label" htmlFor="mafatih-page-input">
        انتقال إلى صفحة
      </label>
      <div className="mafatih-jump-row">
        <input
          id="mafatih-page-input"
          type="number"
          inputMode="numeric"
          className="ayah-jump-input mafatih-page-input"
          min={book.startPage}
          max={book.endPage}
          placeholder={`${book.startPage}–${book.endPage}`}
          value={pageInput}
          onChange={(event) => setPageInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') submitJump();
          }}
        />
        <button type="button" className="mode-btn is-active" onClick={submitJump}>
          انتقال
        </button>
      </div>
    </div>
  );

  if (page === null) {
    return (
      <article className="card misc-card mafatih-card" ref={topRef} tabIndex={-1}>
        <header className="mafatih-book-head">
          <h3 className="mafatih-book-title">{book.title}</h3>
          <p className="tafsir-book-author">{book.author}</p>
          {book.version && (
            <p className="tafsir-book-author">الإصدار {book.version}</p>
          )}
          {book.updateNotes && (
            <p className="mafatih-search-hint app-instruction">{book.updateNotes}</p>
          )}
          <p className="misc-lead">
            فهرس الكتاب: اختر بابًا أو عنوانًا للانتقال إلى صفحته. يمكنك أيضًا البحث أو الانتقال برقم الصفحة.
          </p>
          {searchBox('mafatih-search-box')}
          {pageField('mafatih-jump-box')}
        </header>

        {bookmarks.length > 0 && (
          <section className="mafatih-bookmarks" aria-label="الصفحات المحفوظة">
            <h4 className="mafatih-nav-title">الصفحات المحفوظة</h4>
            <div className="mafatih-bookmark-list">
              {bookmarks.map((savedPage) => (
                <button
                  key={savedPage}
                  type="button"
                  className="soft-btn"
                  onClick={() => goToPage(savedPage)}
                >
                  صفحة {formatNumber(savedPage)}
                </button>
              ))}
            </div>
          </section>
        )}

        {query.trim().length < 2 && (
        <nav className="mafatih-index" aria-label={`فهرس ${book.title}`}>
          {groups.map((group) => (
            <section key={group.title} className="mafatih-group">
              <h4 className="mafatih-chapter-title">{group.title}</h4>
              <ol className="mafatih-toc-list">
                {group.entries.map((entry) => (
                  <li key={`${entry.page}-${entry.id}`}>
                    <button
                      type="button"
                      className="mafatih-toc-link"
                      onClick={() => goToPage(entry.page)}
                    >
                      <span className="mafatih-toc-title">{entry.title}</span>
                      <span className="mafatih-toc-page">صفحة {formatNumber(entry.page)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </nav>
        )}
      </article>
    );
  }

  const located = locateMafatihPage(book.toc, page);
  const paragraphs = book.pages[String(page)] ?? [];
  const previous = page > book.startPage ? page - 1 : null;
  const next = page < book.endPage ? page + 1 : null;
  const totalPages = book.endPage - book.startPage + 1;

  return (
    <article className="card misc-card mafatih-card" ref={topRef} tabIndex={-1}>
      <div className="mafatih-page-bar">
        <button type="button" className="soft-btn" onClick={showIndex}>
          الفهرس
        </button>
        <span className="mafatih-page-count">
          صفحة {formatNumber(page)} من {formatNumber(book.endPage)} ·{' '}
          {formatNumber(page - book.startPage + 1)} من {formatNumber(totalPages)}
        </span>
        <div className="mafatih-page-actions">
          <button
            type="button"
            className={`soft-btn${bookmarks.includes(page) ? ' is-active' : ''}`}
            onClick={() =>
              setBookmarks((current) =>
                current.includes(page)
                  ? current.filter((item) => item !== page)
                  : [...current, page].sort((a, b) => a - b),
              )
            }
            aria-pressed={bookmarks.includes(page)}
            aria-label="حفظ الصفحة"
          >
            {bookmarks.includes(page) ? 'محفوظة' : 'حفظ'}
          </button>
          <button
            type="button"
            className="soft-btn"
            onClick={async () => {
              const text = `${book.title} — ${located.title} (صفحة ${page})\n\n${paragraphs.join('\n')}`;
              try {
                if (navigator.share) {
                  await navigator.share({ title: `${book.title} — صفحة ${page}`, text });
                } else if (navigator.clipboard) {
                  await navigator.clipboard.writeText(text);
                }
              } catch (err) {
                console.warn(err);
                // Ignore share or clipboard failures.
              }
            }}
            aria-label="نسخ أو مشاركة الصفحة"
          >
            نسخ/مشاركة
          </button>
          <button
            type="button"
            className="soft-btn"
            onClick={() => setFontSize((value) => Math.max(0, value - 1))}
            aria-label="تصغير الخط"
          >
            أ-
          </button>
          <button
            type="button"
            className="soft-btn"
            onClick={() => setFontSize((value) => Math.min(3, value + 1))}
            aria-label="تكبير الخط"
          >
            أ+
          </button>
        </div>
      </div>

      <header className="mafatih-page-head">
        <span className="mafatih-chapter-label">{located.chapter}</span>
        <h3 className="mafatih-page-title">{highlightText(located.title, highlight)}</h3>
      </header>

      <div className="mafatih-body" style={{ fontSize: `${[0.9, 1, 1.15, 1.3][fontSize]}em` }}>
        {paragraphs.length > 0 ? (
          paragraphs.map((text, i) => <p key={i}>{highlightText(text, highlight)}</p>)
        ) : (
          <p className="tafsir-book-status">هذه الصفحة فارغة.</p>
        )}
      </div>

      <section className="mafatih-note-box" aria-label="ملاحظة شخصية">
        <label className="mafatih-jump-label" htmlFor="mafatih-note-input">
          ملاحظة شخصية
        </label>
        <textarea
          id="mafatih-note-input"
          className="ayah-jump-input mafatih-note-input"
          rows={3}
          value={notes[String(page)] ?? ''}
          onChange={(event) =>
            setNotes((current) => ({ ...current, [String(page)]: event.target.value }))
          }
          placeholder="اكتب ملاحظتك هنا…"
        />
      </section>

      <nav className="mafatih-page-links" aria-label="التنقل بين الصفحات">
        {previous ? (
          <button type="button" className="mode-btn" onClick={() => goToPage(previous)}>
            السابق · صفحة {formatNumber(previous)}
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="mode-btn" onClick={showIndex}>
          الفهرس
        </button>
        {next ? (
          <button type="button" className="mode-btn" onClick={() => goToPage(next)}>
            التالي · صفحة {formatNumber(next)}
          </button>
        ) : (
          <span />
        )}
      </nav>

      <section className="mafatih-navigator" aria-label="التنقل بين صفحات الكتاب">
        <h4 className="mafatih-nav-title">التنقل بين الصفحات</h4>
        <div className="mafatih-nav-select-row">
          {searchBox('mafatih-search-box')}
          <label className="mafatih-jump-label" htmlFor="mafatih-toc-select">
            انتقال إلى عنوان
          </label>
          <select
            id="mafatih-toc-select"
            className="surah-select"
            value={page}
            onChange={(event) => goToPage(Number(event.target.value))}
          >
            {groups.map((group) => (
              <optgroup key={group.title} label={group.title}>
                {group.entries.map((entry) => (
                  <option key={`${entry.page}-${entry.id}`} value={entry.page}>
                    {entry.title} — صفحة {formatNumber(entry.page)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="mafatih-nav-jump-row">
          {pageField('mafatih-jump-box')}
          <div className="mafatih-nav-arrows">
            <button
              type="button"
              className="mode-btn"
              onClick={() => previous && goToPage(previous)}
              disabled={!previous}
            >
              الصفحة السابقة
            </button>
            <button
              type="button"
              className="mode-btn"
              onClick={() => next && goToPage(next)}
              disabled={!next}
            >
              الصفحة التالية
            </button>
            <button type="button" className="mode-btn" onClick={showIndex}>
              الفهرس
            </button>
          </div>
        </div>
      </section>
    </article>
  );
}
