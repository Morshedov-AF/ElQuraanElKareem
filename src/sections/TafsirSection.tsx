import { useCallback, useEffect, useState } from 'react';
import { downloadTafsirBook, fetchTafsirSurah, fetchTafsirIndex, TAFSIR_EDITIONS, type TafsirSurah } from '../lib/tafsirFetch';
import { describeBookError, registerBookCacheReset } from '../lib/remoteBooks';
import { formatNumber } from '../lib/arabic';
import { quran } from '../lib/corpus';
import { normalizeArabic } from '../lib/tafsirSearch.js';
import { Fold } from '../components/Fold';
import { SectionTabs } from '../components/SectionTabs';

type TafsirTab = 'mizan' | 'muyassar' | 'jalalayn';

const TAFSIR_TABS: { id: TafsirTab; label: string }[] = [
  { id: 'mizan', label: 'تفسير الميزان' },
  { id: 'muyassar', label: 'التفسير الميسر' },
  { id: 'jalalayn', label: 'تفسير الجلالين' },
];

interface TafsirBookDef {
  edition: string;
  title: string;
  author: string;
}

const TAFSIR_BOOKS: Record<'mizan' | 'muyassar' | 'jalalayn', TafsirBookDef> = {
  mizan: {
    edition: 'shia.mizan',
    title: 'الميزان في تفسير القرآن',
    author: 'العلامة السيد محمد حسين الطباطبائي',
  },
  muyassar: {
    edition: 'ar.muyassar',
    title: 'التفسير الميسّر',
    author: 'مجمع الملك فهد لطباعة المصحف الشريف',
  },
  jalalayn: {
    edition: 'ar.jalalayn',
    title: 'تفسير الجلالين',
    author: 'جلال الدين المحلي وجلال الدين السيوطي',
  },
};

/** Loads one local surah file and shows the ayah text with its tafsir. */
function TafsirSurahBody({ edition, surah, active = true }: { edition: string; surah: number; active?: boolean }) {
  const [data, setData] = useState<TafsirSurah | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    setData(null);
    setError(null);
    fetchTafsirSurah(edition, surah, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result) setData(result);
        else setError('لا توجد بيانات متاحة.');
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        const message = describeBookError(err);
        setError(message === 'TIMEOUT' ? 'انتهت مهلة الاتصال. تحقق من الإنترنت وأعد المحاولة.' : message);
      });
    return () => controller.abort();
  }, [edition, surah, attempt, active]);

  if (!active) return null;

  if (error) {
    return (
      <div className="tafsir-book-status">
        <p>{error}</p>
        <button type="button" className="soft-btn" onClick={() => setAttempt((value) => value + 1)}>
          إعادة المحاولة
        </button>
      </div>
    );
  }
  if (!data) return <p className="tafsir-book-status">جارٍ تحميل التفسير…</p>;

  const surahData = quran.surahs[surah - 1];
  // Consecutive ayahs that share one tafsir block show together.
  const segments: {
    from: number;
    to: number;
    blockIndex?: number;
    ayahs: typeof surahData.ayahs;
  }[] = [];
  for (const ayah of surahData.ayahs) {
    const rawIndex = data.ayahs[String(ayah.n)];
    const blockIndex = typeof rawIndex === 'number' ? rawIndex : undefined;
    const last = segments[segments.length - 1];
    if (last && blockIndex !== undefined && last.blockIndex === blockIndex) {
      last.to = ayah.n;
      last.ayahs.push(ayah);
    } else {
      segments.push({ from: ayah.n, to: ayah.n, blockIndex, ayahs: [ayah] });
    }
  }

  return (
    <div className="tafsir-ayah-list">
      {segments.map((segment, index) => {
        const text = segment.blockIndex !== undefined ? data.blocks[segment.blockIndex] : undefined;
        const title =
          segment.from === segment.to
            ? `الآية ${formatNumber(segment.from)}`
            : `الآيات ${formatNumber(segment.from)}–${formatNumber(segment.to)}`;
        return (
          <Fold
            key={segment.from}
            nested
            title={title}
            defaultOpen={index === 0}
          >
            <div className="tafsir-ayah">
              {segment.ayahs.map((ayah) => (
                <p key={ayah.n} className="tafsir-ayah-text">
                  {ayah.text}
                </p>
              ))}
              {text ? (
                <p className="tafsir-ayah-body">{text}</p>
              ) : (
                <p className="tafsir-book-status">لا يوجد تفسير لهذه الآية.</p>
              )}
            </div>
          </Fold>
        );
      })}
    </div>
  );
}

/** Cached joined tafsir text for one edition, shared across searches. */
const tafsirTextCache = new Map<string, { surah: number; text: string; normalized: string; map: number[] }[]>();

registerBookCacheReset(() => tafsirTextCache.clear());

function TafsirBookPanel({ edition, title, author, active = true }: TafsirBookDef & { active?: boolean }) {
  const [openId, setOpenId] = useState<string | null>('1');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ surah: number; snippet: string }[]>([]);
  const [searching, setSearching] = useState(false);
  const [download, setDownload] = useState({
    running: false,
    done: 0,
    total: 115,
    message: null as string | null,
    error: null as string | null,
  });
  const toggle = useCallback((id: string) => {
    setOpenId((current) => (current === id ? null : id));
  }, []);

  const jump = (value: string) => {
    if (!value) return;
    setOpenId(value);
    window.requestAnimationFrame(() => {
      document.getElementById(`tafsir-surah-${edition}-${value}`)?.scrollIntoView({ behavior: 'auto', block: 'start' });
    });
  };

  const downloadFullBook = async () => {
    setDownload({ running: true, done: 0, total: 115, message: null, error: null });
    try {
      await downloadTafsirBook(edition, (done, total) => {
        setDownload((current) => ({ ...current, done, total }));
      });
      setDownload({
        running: false,
        done: 115,
        total: 115,
        message: 'تم تنزيل الكتاب وحفظه للاستخدام دون إنترنت.',
        error: null,
      });
    } catch (err) {
      const message = describeBookError(err);
      setDownload((current) => ({
        ...current,
        running: false,
        message: null,
        error: message === 'TIMEOUT' ? 'انتهت مهلة الاتصال. تحقق من الإنترنت وأعد المحاولة.' : message,
      }));
    }
  };

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setSearching(true);
    const nqNorm = normalizeArabic(q);
    const nq = nqNorm.text;

    const filterTexts = (texts: { surah: number; text: string; normalized: string; map: number[] }[]) => {
      const results: { surah: number; snippet: string }[] = [];
      for (const { surah, text, normalized, map } of texts) {
        const idx = normalized.indexOf(nq);
        if (idx >= 0) {
          const startNorm = Math.max(0, idx - 40);
          const endNorm = Math.min(normalized.length, idx + nq.length + 40);
          const start = map[startNorm] ?? 0;
          const end = (map[endNorm - 1] ?? text.length - 1) + 1;
          results.push({ surah, snippet: text.slice(start, end) });
        }
      }
      return results;
    };

    (async () => {
      try {
        let texts = tafsirTextCache.get(edition);
        if (!texts) {
          const index = await fetchTafsirIndex(edition, controller.signal);
          if (cancelled) return;
          const built: { surah: number; text: string; normalized: string; map: number[] }[] = (index ?? []).map((r) => {
            const norm = normalizeArabic(r.text);
            return {
              surah: r.surah,
              text: r.text,
              normalized: norm.text,
              map: norm.map,
            };
          });
          texts = built;
          tafsirTextCache.set(edition, texts);
        }
        if (cancelled) return;
        setSearchResults(filterTexts(texts));
      } catch (err) {
        console.warn(err);
        // Ignore.
      } finally {
        if (!cancelled) setSearching(false);
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [searchQuery, edition]);

  return (
    <>
      <h2 id={`misc-tafsir-${edition}-title`} className="fiqh-title">
        {title}
      </h2>
      <p className="tafsir-book-author">{author}</p>
      <div className="tafsir-book-download">
        <button
          type="button"
          className="soft-btn"
          disabled={download.running}
          onClick={downloadFullBook}
        >
          {download.running
            ? `جارٍ تنزيل الكتاب… ${formatNumber(download.done)} / ${formatNumber(download.total)}`
            : 'تنزيل الكتاب كاملاً'}
        </button>
        {download.message && (
          <p className="mafatih-search-hint app-instruction">{download.message}</p>
        )}
        {download.error && (
          <p className="mafatih-search-hint app-instruction">{download.error}</p>
        )}
      </div>
      <label className="tafsir-book-jump">
        <span className="tafsir-jump-label">انتقل إلى سورة:</span>
        <select value={openId ?? ''} onChange={(event) => jump(event.target.value)}>
          <option value="" disabled>اختر سورة</option>
          {quran.surahs.map((surah) => (
            <option key={surah.number} value={String(surah.number)}>
              {surah.number}-{surah.name}
            </option>
          ))}
        </select>
      </label>
      <div className="mafatih-search-box" role="search" aria-label="بحث في التفسير">
        <label className="mafatih-jump-label" htmlFor={`tafsir-search-${edition}`}>
          بحث في نصوص التفسير
        </label>
        <input
          id={`tafsir-search-${edition}`}
          type="search"
          className="ayah-jump-input mafatih-search-input"
          placeholder="اكتب كلمة…"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          autoComplete="off"
        />
        {searchQuery.trim().length >= 2 && (
          <div className="mafatih-search-results" aria-live="polite">
            {searching ? (
              <p className="mafatih-search-hint app-instruction">جارٍ البحث…</p>
            ) : searchResults.length === 0 ? (
              <p className="mafatih-search-hint app-instruction">لا توجد نتائج.</p>
            ) : (
              <>
                <p className="mafatih-search-hint app-instruction">{formatNumber(searchResults.length)} نتيجة</p>
                <ol className="mafatih-search-list">
                  {searchResults.map((r) => (
                    <li key={r.surah}>
                      <button
                        type="button"
                        className="mafatih-search-item"
                        onClick={() => {
                          jump(String(r.surah));
                          setSearchQuery('');
                        }}
                      >
                        <span className="mafatih-search-item-head">
                          <span className="mafatih-search-title">سورة {quran.surahs[r.surah - 1]?.name}</span>
                          <span className="mafatih-toc-page">{r.snippet}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </div>
        )}
      </div>

      <div className="fold-stack">
        {quran.surahs.map((surah) => {
          const key = String(surah.number);
          return (
            <Fold
              key={key}
              sticky
              title={`${surah.number}-${surah.name}`}
              meta={`${formatNumber(surah.ayahs.length)} آيات`}
              open={openId === key}
              onToggle={() => toggle(key)}
            >
              <div id={`tafsir-surah-${edition}-${key}`}>
                {openId === key && <TafsirSurahBody edition={edition} surah={surah.number} active={active} />}
              </div>
            </Fold>
          );
        })}
      </div>
    </>
  );
}

/** Searches every bundled tafsir book at once and lists matching surahs. */
function MultiTafsirSearch({ onOpenAyah }: { onOpenAyah: (surah: number, ayah: number) => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ edition: string; label: string; surah: number; snippet: string }[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setSearching(true);
    const nq = normalizeArabic(q).text;
    (async () => {
      try {
        const all = await Promise.all(
          TAFSIR_EDITIONS.map(async (ed) => {
            const index = await fetchTafsirIndex(ed.id, controller.signal);
            if (!index) return [];
            const out: { edition: string; label: string; surah: number; snippet: string }[] = [];
            for (const r of index) {
              const norm = normalizeArabic(r.text);
              const normalized = norm.text;
              const idx = normalized.indexOf(nq);
              if (idx >= 0) {
                const startNorm = Math.max(0, idx - 40);
                const endNorm = Math.min(normalized.length, idx + nq.length + 40);
                const start = norm.map[startNorm] ?? 0;
                const end = (norm.map[endNorm - 1] ?? r.text.length - 1) + 1;
                out.push({ edition: ed.id, label: ed.label, surah: r.surah, snippet: r.text.slice(start, end) });
              }
            }
            return out;
          }),
        );
        if (cancelled) return;
        setResults(all.flat());
      } catch (err) {
        console.warn(err);
        // Ignore.
      } finally {
        if (!cancelled) setSearching(false);
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [query]);

  return (
    <article className="card misc-card" aria-label="بحث في جميع التفاسير">
      <h2 className="fiqh-title">بحث في جميع التفاسير</h2>
      <input
        type="search"
        className="ayah-jump-input mafatih-search-input"
        placeholder="ابحث عن كلمة في كل الكتب…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoComplete="off"
      />
      {query.trim().length >= 2 && (
        <div className="mafatih-search-results" aria-live="polite">
          {searching ? (
            <p className="mafatih-search-hint app-instruction">جارٍ البحث…</p>
          ) : results.length === 0 ? (
            <p className="mafatih-search-hint app-instruction">لا توجد نتائج.</p>
          ) : (
            <>
              <p className="mafatih-search-hint app-instruction">{formatNumber(results.length)} نتيجة</p>
              <ol className="mafatih-search-list">
                {results.slice(0, 100).map((r, i) => (
                  <li key={`${r.edition}-${r.surah}-${i}`}>
                    <button
                      type="button"
                      className="mafatih-search-item"
                      onClick={() => {
                        onOpenAyah(r.surah, 1);
                        setQuery('');
                      }}
                    >
                      <span className="mafatih-search-item-head">
                        <span className="mafatih-search-title">
                          {r.label} — سورة {quran.surahs[r.surah - 1]?.name}
                        </span>
                        <span className="mafatih-toc-page">{r.snippet}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      )}
    </article>
  );
}

/** The «تفاسير» page: the three tafsir books as tabs. */
export function TafsirSection({
  active,
  onOpenAyah,
}: {
  active: boolean;
  onOpenAyah: (surah: number, ayah: number) => void;
}) {
  const [activeTab, setActiveTab] = useState<TafsirTab>('mizan');

  const switchTab = useCallback((tab: TafsirTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return (
    <section className="section misc-section tafsir-section" id="tafsir" hidden={!active} aria-label="تفاسير">
      <h1 className="sr-only">تفاسير</h1>
      <MultiTafsirSearch onOpenAyah={onOpenAyah} />
      <SectionTabs
        id="tafsir"
        label="أقسام التفاسير"
        tabs={TAFSIR_TABS}
        active={activeTab}
        onChange={switchTab}
      />

      {(['mizan', 'muyassar', 'jalalayn'] as const).map((book) => {
        const def = TAFSIR_BOOKS[book];
        if (activeTab !== book) return null;
        return (
          <section
            key={book}
            className="misc-block"
            id={`tafsir-panel-${book}`}
            role="tabpanel"
            aria-labelledby={`tafsir-tab-${book}`}
          >
            <article className="card misc-card fiqh-card" aria-labelledby={`misc-tafsir-${def.edition}-title`}>
              <TafsirBookPanel {...def} active={active} />
            </article>
          </section>
        );
      })}
    </section>
  );
}
