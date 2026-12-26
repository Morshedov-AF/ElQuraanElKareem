import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { afterRender } from '../lib/scroll';
import { formatNumber } from '../lib/arabic';
import { DownloadIcon, ChevronLeftIcon, ChevronRightIcon, SearchIcon } from '../components/Icons';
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
  title,
  onBack,
  searchLimit = 60,
}: {
  active: boolean;
  source?: MafatihBookSource;
  title?: string;
  onBack?: () => void;
  searchLimit?: number | null;
}) {
  const [book, setBook] = useState<MafatihBookData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState<number | null>(null);
  const [pageInput, setPageInput] = useState('');
  const [highlight, setHighlight] = useState('');
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [searchKind, setSearchKind] = useState<'all' | 'title' | 'text'>('all');
  const [resultIndex, setResultIndex] = useState(0);
  const deferredQuery = useDeferredValue(appliedQuery);
  const prevQueryRef = useRef('');
  const pendingAutoOpenRef = useRef('');
  const [bookmarks, setBookmarks] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(`elquraanelkareem:mafatih:bookmarks:${source}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((n) => Number.isInteger(n)) : [];
    } catch (err) {
      console.warn(err);
      return [];
    }
  });
  const [notes, setNotes] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem(`elquraanelkareem:mafatih:notes:${source}`);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (err) {
      console.warn(err);
      return {};
    }
  });
  const [fontSize, setFontSize] = useState<number>(() => {
    const raw = localStorage.getItem(`elquraanelkareem:mafatih:font-size:${source}`);
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 && value <= 3 ? value : 1;
  });
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [downloadMessage, setDownloadMessage] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const quickNavRef = useRef<HTMLElement>(null);
  const restoredRef = useRef(false);

  useEffect(() => {
    if (!active || book) return;
    let cancelled = false;
    setError(null);
    fetchMafatihBook(source)
      .then((data) => {
        if (!cancelled) {
          setBook(data);
        }
      })
      .catch((err) => {
        if (cancelled || (err as { name?: string })?.name === 'AbortError') return;
        const message = describeBookError(err);
        setError(message === 'TIMEOUT' ? 'انتهت مهلة الاتصال. تحقق من الإنترنت وأعد المحاولة.' : message);
      });
    return () => {
      cancelled = true;
    };
  }, [active, book, source, attempt]);

  const index = useMemo(() => (book ? buildMafatihIndex(book.toc) : []), [book]);

  const results = useMemo(
    () => (book && deferredQuery.trim().length >= 2 ? searchMafatihBook(book, index, deferredQuery, searchLimit) : []),
         [book, index, deferredQuery, searchLimit],
  );
  const visibleResults = useMemo(
    () => (searchKind === 'all' ? results : results.filter((result) => result.kind === searchKind)),
    [results, searchKind],
  );
  const safeResultIndex = visibleResults.length === 0 ? 0 : Math.min(resultIndex, visibleResults.length - 1);

  useEffect(() => {
    const prev = prevQueryRef.current.trim();
    const curr = appliedQuery.trim();
    if (curr.length < 2) {
      pendingAutoOpenRef.current = '';
      prevQueryRef.current = appliedQuery;
      return;
    }
    if (prev.length < 2) {
      pendingAutoOpenRef.current = curr;
    } else {
      setResultIndex(0);
    }
    prevQueryRef.current = appliedQuery;
  }, [appliedQuery]);

  useEffect(() => {
    if (!pendingAutoOpenRef.current) return;
    if (deferredQuery.trim() !== pendingAutoOpenRef.current) return;
    if (visibleResults.length === 0) return;
    pendingAutoOpenRef.current = '';
    setResultIndex(0);
    setHighlight(deferredQuery.trim());
    goToPage(visibleResults[0].page);
  }, [deferredQuery, visibleResults]);

  useEffect(() => {
    setResultIndex(0);
  }, [searchKind]);

  useEffect(() => {
    try {
      localStorage.setItem(`elquraanelkareem:mafatih:bookmarks:${source}`, JSON.stringify(bookmarks));
    } catch (err) {
      console.warn(err);
      // Ignore storage failures.
    }
  }, [bookmarks, source]);

  useEffect(() => {
    try {
      localStorage.setItem(`elquraanelkareem:mafatih:notes:${source}`, JSON.stringify(notes));
    } catch (err) {
      console.warn(err);
      // Ignore storage failures.
    }
  }, [notes, source]);

  useEffect(() => {
    try {
      localStorage.setItem(`elquraanelkareem:mafatih:font-size:${source}`, String(fontSize));
    } catch (err) {
      console.warn(err);
      // Ignore storage failures.
    }
  }, [fontSize, source]);

  useEffect(() => {
    if (!book || restoredRef.current) return;
    restoredRef.current = true;
    const rawPending = localStorage.getItem(`elquraanelkareem:mafatih:open:${source}`);
    let pendingPage = NaN;
    let pendingTerm = '';
    let pendingParagraph = NaN;
    if (rawPending) {
      try {
        const parsed = JSON.parse(rawPending);
        if (parsed && typeof parsed === 'object') {
          pendingPage = Number((parsed as { page?: unknown }).page);
          pendingTerm = String((parsed as { term?: unknown }).term ?? '');
          pendingParagraph = Number((parsed as { paragraphIndex?: unknown }).paragraphIndex);
        } else {
          pendingPage = Number(parsed);
        }
      } catch (err) {
        console.warn(err);
        pendingPage = Number(rawPending);
      }
    }
    if (Number.isFinite(pendingPage) && pendingPage >= book.startPage && pendingPage <= book.endPage) {
      let target = pendingPage;
      while (target < book.endPage && !(book.pages?.[String(target)]?.length)) target += 1;
      setPage(target);
      setPageInput(String(target - book.startPage + 1));
      if (pendingTerm) setHighlight(pendingTerm);
      if (Number.isFinite(pendingParagraph)) {
        const idx = pendingParagraph;
        afterRender(() => {
          document.getElementById(`mafatih-para-${idx}`)?.scrollIntoView({ behavior: 'auto', block: 'start' });
        });
      }
      try {
        localStorage.removeItem(`elquraanelkareem:mafatih:open:${source}`);
      } catch (err) {
        console.warn(err);
        // Ignore storage failures.
      }
      return;
    }
    const saved = Number(localStorage.getItem(`elquraanelkareem:mafatih:last-page:${source}`));
    if (Number.isFinite(saved) && saved >= book.startPage && saved <= book.endPage) {
      let target = saved;
      while (target < book.endPage && !(book.pages?.[String(target)]?.length)) target += 1;
      setPage(target);
      setPageInput(String(target - book.startPage + 1));
    }
  }, [book, source]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent).detail as any;
      if (!detail || detail.type !== 'mafatih') return;
      if (detail.source !== source) return;
      if (!book) return;
      const page = Number(detail.page);
      const term = String(detail.term ?? '');
      const paragraphIndex = Number(detail.paragraphIndex);
      if (!Number.isFinite(page) || page < book.startPage || page > book.endPage) return;
      let target = page;
      while (target < book.endPage && !(book.pages?.[String(target)]?.length)) target += 1;
      setPage(target);
      setPageInput(String(target - book.startPage + 1));
      if (term) setHighlight(term);
      if (Number.isFinite(paragraphIndex)) {
        const idx = paragraphIndex;
        afterRender(() => {
          document.getElementById(`mafatih-para-${idx}`)?.scrollIntoView({ behavior: 'auto', block: 'start' });
        });
      }
    };
    window.addEventListener('elquraanelkareem:open-book', handler);
    return () => window.removeEventListener('elquraanelkareem:open-book', handler);
  }, [book, source]);
  const downloadBook = async () => {
    setDownloading(true);
    setDownloadMessage(null);
    try {
      await fetchMafatihBook(source);
      setDownloaded(true);
      setDownloadMessage('تم تنزيل الكتاب وحفظه للاستخدام دون إنترنت.');
    } catch (err) {
      const message = (err as { message?: string })?.message ?? 'تعذّر تنزيل الكتاب.';
      setDownloadMessage(message);
    } finally {
      setDownloading(false);
    }
  };

  if (!active) {
    return null;
  }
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
    let target = clampPage(next, book);
    // Skip pages that have no text content.
    while (target < (book?.endPage ?? target) && !(book?.pages?.[String(target)]?.length)) {
      target += 1;
    }
    setPage(target);
    setPageInput(String(target - book.startPage + 1));
    try {
      localStorage.setItem(`elquraanelkareem:mafatih:last-page:${source}`, String(target));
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
    if (Number.isFinite(value) && pageInput.trim() !== '') goToPage(value + book.startPage - 1);
  };

  

  const quickNav = (
    <section className="mafatih-sticky-nav" aria-label="البحث والانتقال في الكتاب" ref={quickNavRef}>
      <header className="book-page-header">
        {onBack && (
          <button type="button" className="book-corner-btn book-back-btn" onClick={onBack} aria-label="رجوع">
            <ChevronRightIcon size={18} />
          </button>
        )}
        {title && <h2 className="book-page-title">{title}</h2>}
        {!downloaded && (
          <button
            type="button"
            className="book-corner-btn book-download-btn"
            disabled={downloading}
            onClick={downloadBook}
            aria-label="تنزيل الكتاب"
          >
            <DownloadIcon size={18} />
          </button>
        )}
        {downloadMessage && (
          <p className="mafatih-search-hint app-instruction">{downloadMessage}</p>
        )}
      </header>
      <div className="mafatih-search-row">
        <div className="mafatih-search-input-wrap">
          <input
            id="mafatih-search-input"
            type="search"
            className="ayah-jump-input mafatih-search-input"
            placeholder="اكتب كلمة أو أكثر…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setAppliedQuery('');
              setHighlight('');
              pendingAutoOpenRef.current = '';
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                setAppliedQuery(query.trim());
              }
            }}
            autoComplete="off"
          />
          <button
            type="button"
            className="mafatih-search-submit"
            onClick={() => setAppliedQuery(query.trim())}
            aria-label="بدء البحث"
          >
            <SearchIcon size={16} />
          </button>
        </div>
        <select
          id="mafatih-search-kind"
          className="surah-select mafatih-search-kind"
          value={searchKind}
          onChange={(event) => setSearchKind(event.target.value as 'all' | 'title' | 'text')}
          aria-label="نوع النتيجة"
        >
          <option value="all">الكل</option>
          <option value="title">العناوين</option>
          <option value="text">النصوص</option>
        </select>
        <button
          type="button"
          className="mafatih-page-nav-btn"
          onClick={() => {
            if (visibleResults.length === 0) return;
            const next = (safeResultIndex - 1 + visibleResults.length) % visibleResults.length;
            setResultIndex(next);
            const r = visibleResults[next];
            setHighlight(deferredQuery.trim() || query.trim());
            goToPage(r.page);
          }}
          aria-label="النتيجة السابقة"
        >
          <ChevronRightIcon size={16} />
        </button>
        <div className="mafatih-search-count-wrap mafatih-search-count-container">
          <span className="mafatih-search-count">
            {visibleResults.length > 0
              ? `${formatNumber(safeResultIndex + 1)} / ${formatNumber(visibleResults.length)}`
              : '0'}
          </span>
        </div>
        <button
          type="button"
          className="mafatih-page-nav-btn"
          onClick={() => {
            if (visibleResults.length === 0) return;
            const next = (safeResultIndex + 1) % visibleResults.length;
            setResultIndex(next);
            const r = visibleResults[next];
            setHighlight(deferredQuery.trim() || query.trim());
            goToPage(r.page);
          }}
          aria-label="النتيجة التالية"
        >
          <ChevronLeftIcon size={16} />
        </button>
      </div>
      {page !== null && book && (
        <div className="mafatih-page-controls">
          <div className="mafatih-page-nav" aria-label="التنقل بين الصفحات">
            <button
              type="button"
              className="mafatih-page-nav-btn"
              onClick={() => goToPage(book.startPage)}
              disabled={page <= book.startPage}
              aria-label="الصفحة الأولى"
            >
              «
            </button>
            <button
              type="button"
              className="mafatih-page-nav-btn"
              onClick={() => goToPage(page - 1)}
              disabled={page <= book.startPage}
              aria-label="الصفحة السابقة"
            >
              ‹
            </button>
            <div className="mafatih-page-count-wrap mafatih-page-count-container">
              <span className="mafatih-page-count">
                {formatNumber(page - book.startPage + 1)}/{formatNumber(book.endPage - book.startPage + 1)}
              </span>
            </div>
            <button
              type="button"
              className="mafatih-page-nav-btn"
              onClick={() => goToPage(page + 1)}
              disabled={page >= book.endPage}
              aria-label="الصفحة التالية"
            >
              ›
            </button>
            <button
              type="button"
              className="mafatih-page-nav-btn"
              onClick={() => goToPage(book.endPage)}
              disabled={page >= book.endPage}
              aria-label="الصفحة الأخيرة"
            >
              »
            </button>
            <input
              id="mafatih-page-input"
              type="number"
              inputMode="numeric"
              className="ayah-jump-input mafatih-page-input"
              min={1}
              max={book.endPage - book.startPage + 1}
              placeholder={`1–${book.endPage - book.startPage + 1}`}
              value={pageInput}
              onChange={(event) => setPageInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submitJump();
              }}
            />
            <button
              type="button"
              className="mafatih-page-nav-btn"
              onClick={submitJump}
              aria-label="انتقال إلى صفحة"
            >
              ↵
            </button>
          </div>
          <div className="mafatih-page-bar-top">
            <button type="button" className="soft-btn" onClick={showIndex}>
              الفهرس
            </button>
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
                  const located = locateMafatihPage(book.toc, page);
                  const paragraphs = book.pages[String(page)] ?? [];
                  const text = `${book.title} — ${located.title} (صفحة ${page})\n\n${paragraphs.join('\n')}`;
                  try {
                    if (navigator.share) {
                      await navigator.share({ title: `${book.title} — صفحة ${page}`, text });
                    } else if (navigator.clipboard) {
                      await navigator.clipboard.writeText(text);
                    }
                  } catch (err) {
                    console.warn(err);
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
        </div>
      )}
    </section>
  );

  if (page === null) {
    return (
      <>
        {quickNav}
        <article className="card misc-card mafatih-card" ref={topRef} tabIndex={-1}>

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
        </article>
      </>
    );
  }

  const located = locateMafatihPage(book.toc, page);
  const paragraphs = book.pages[String(page)] ?? [];

  return (
    <>
      {quickNav}
      <article className="card misc-card mafatih-card" ref={topRef} tabIndex={-1}>
      <header className="mafatih-page-head">
        <span className="mafatih-chapter-label">{located.chapter}</span>
        <h3 className="mafatih-page-title">{highlightText(located.title, highlight)}</h3>
      </header>

      <div className="mafatih-body" style={{ fontSize: `${[0.9, 1, 1.15, 1.3][fontSize]}em` }}>
        {paragraphs.length > 0 ? (
          paragraphs.map((text, i) => (
            <p key={i} id={`mafatih-para-${i}`}>
              {highlightText(text, highlight)}
            </p>
          ))
        ) : (
          <div className="tafsir-book-status">
            <p>لا يوجد نص لهذه الصفحة.</p>
            {page < (book?.endPage ?? page) && (
              <button type="button" className="soft-btn" onClick={() => goToPage((page ?? 0) + 1)}>
                الصفحة التالية
              </button>
            )}
          </div>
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
      </article>
    </>
  );
}
