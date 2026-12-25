import { useCallback, useEffect, useState } from 'react';
import { downloadTafsirBook, fetchTafsirSurah, fetchTafsirIndex, type TafsirSurah } from '../lib/tafsirFetch';
import { describeBookError, registerBookCacheReset } from '../lib/remoteBooks';
import { formatNumber } from '../lib/arabic';
import { quran } from '../lib/corpus';
import { normalizeArabic } from '../lib/tafsirSearch.js';
import { Fold } from '../components/Fold';
import { MafatihBook } from '../components/MafatihBook';
import { SectionTabs } from '../components/SectionTabs';
import { BookSearchPanel, FiqhPanel, TajweedPanel } from './MiscSection';
import { TAFSIR_BIOS, type TafsirBio } from '../data/tafsirBios';

type TafsirTab =
  | 'mizan'
  | 'muyassar'
  | 'jalalayn'
  | 'compare'
  | 'tajweed'
  | 'fiqh'
  | 'nahj'
  | 'mafatih'
  | 'booksearch';

const TAFSIR_TABS: { id: TafsirTab; label: string }[] = [
  { id: 'mizan', label: 'تفسير الميزان' },
  { id: 'muyassar', label: 'التفسير الميسر' },
  { id: 'jalalayn', label: 'تفسير الجلالين' },
  { id: 'compare', label: 'مقارنة التفسير' },
  { id: 'tajweed', label: 'أحكام التجويد' },
  { id: 'fiqh', label: 'الفقه' },
  { id: 'nahj', label: 'نهج البلاغة' },
  { id: 'mafatih', label: 'مفاتيح الجنان' },
  { id: 'booksearch', label: 'بحث في الكتب' },
];

interface TafsirBookDef {
  edition: string;
  title: string;
  bio: TafsirBio;
}

const TAFSIR_BOOKS: Record<'mizan' | 'muyassar' | 'jalalayn', TafsirBookDef> = {
  mizan: {
    edition: 'shia.mizan',
    title: 'الميزان في تفسير القرآن',
    bio: TAFSIR_BIOS.mizan,
  },
  muyassar: {
    edition: 'ar.muyassar',
    title: 'التفسير الميسّر',
    bio: TAFSIR_BIOS.muyassar,
  },
  jalalayn: {
    edition: 'ar.jalalayn',
    title: 'تفسير الجلالين',
    bio: TAFSIR_BIOS.jalalayn,
  },
};

/** First page of each tafsir tab: the author or institution introduction. */
function TafsirBioPage({ bio }: { bio: TafsirBio }) {
  return (
    <div className="tafsir-bio">
      <header className="tafsir-bio-head">
        <h3 className="tafsir-bio-title">{bio.heading}</h3>
        {bio.subtitle && <p className="tafsir-bio-sub">{bio.subtitle}</p>}
      </header>
      {bio.summary && <p className="tafsir-bio-summary">{bio.summary}</p>}
      {bio.facts && bio.facts.length > 0 && (
        <ul className="tafsir-bio-facts">
          {bio.facts.map((fact) => (
            <li key={fact.label}>
              <span>{fact.label}: </span>
              {fact.value}
            </li>
          ))}
        </ul>
      )}
      {bio.sections.map((section) => (
        <section key={section.heading} className="tafsir-bio-section">
          <h4 className="tafsir-bio-section-title">{section.heading}</h4>
          {section.text && <p className="tafsir-bio-text">{section.text}</p>}
          {section.entries?.map((entry) => (
            <div key={entry.label} className="tafsir-bio-entry">
              <strong>{entry.label}</strong>
              <p>{entry.text}</p>
              {entry.list && (
                <ul className="tafsir-bio-list">
                  {entry.list.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
          {section.works && (
            <ul className="tafsir-bio-works">
              {section.works.map((work) => (
                <li key={work.title}>
                  <strong>{work.title}</strong>
                  <span>{work.detail}</span>
                </li>
              ))}
            </ul>
          )}
          {section.list && (
            <ul className="tafsir-bio-list">
              {section.list.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}


/** Loads one local surah file and shows the ayah text with its tafsir. */
export function TafsirSurahBody({ edition, surah, active = true }: { edition: string; surah: number; active?: boolean }) {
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

function TafsirBookPanel({ edition, bio, active = true }: { edition: string; bio: TafsirBio; active?: boolean }) {
  const [openId, setOpenId] = useState<string | null>('bio');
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
      <section className="tafsir-sticky-nav" aria-label="البحث والانتقال في التفسير">
      <label className="tafsir-book-jump">
        <span className="tafsir-jump-label">انتقل إلى:</span>
        <select value={openId ?? ''} onChange={(event) => jump(event.target.value)}>
          <option value="" disabled>اختر صفحة</option>
          <option value="bio">{bio.label}</option>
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
      </section>

      <div className="fold-stack">
        <Fold
          key="bio"
          sticky
          title={bio.label}
          open={openId === 'bio'}
          onToggle={() => toggle('bio')}
        >
          <div id={`tafsir-surah-${edition}-bio`}>
            {openId === 'bio' && <TafsirBioPage bio={bio} />}
          </div>
        </Fold>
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

const TAFSIR_EDITION_OPTIONS = [
  { id: 'mizan', edition: 'shia.mizan', title: 'الميزان' },
  { id: 'muyassar', edition: 'ar.muyassar', title: 'الميسر' },
  { id: 'jalalayn', edition: 'ar.jalalayn', title: 'الجلالين' },
] as const;

function TafsirComparePanel({ active }: { active: boolean }) {
  const [editionA, setEditionA] = useState<string>('mizan');
  const [editionB, setEditionB] = useState<string>('muyassar');
  const [surah, setSurah] = useState<number>(1);

  const defA = TAFSIR_EDITION_OPTIONS.find((item) => item.id === editionA) ?? TAFSIR_EDITION_OPTIONS[0];
  const defB = TAFSIR_EDITION_OPTIONS.find((item) => item.id === editionB) ?? TAFSIR_EDITION_OPTIONS[1];

  return (
    <div className="tafsir-compare">
      <section className="tafsir-sticky-nav" aria-label="اختيار التفسيرين">
        <label className="tafsir-book-jump">
          <span className="tafsir-jump-label">التفسير الأول:</span>
          <select value={editionA} onChange={(event) => setEditionA(event.target.value)}>
            {TAFSIR_EDITION_OPTIONS.map((item) => (
              <option key={item.id} value={item.id}>{item.title}</option>
            ))}
          </select>
        </label>
        <label className="tafsir-book-jump">
          <span className="tafsir-jump-label">التفسير الثاني:</span>
          <select value={editionB} onChange={(event) => setEditionB(event.target.value)}>
            {TAFSIR_EDITION_OPTIONS.map((item) => (
              <option key={item.id} value={item.id}>{item.title}</option>
            ))}
          </select>
        </label>
        <label className="tafsir-book-jump">
          <span className="tafsir-jump-label">السورة:</span>
          <select value={surah} onChange={(event) => setSurah(Number(event.target.value))}>
            {quran.surahs.map((item) => (
              <option key={item.number} value={item.number}>{item.number}-{item.name}</option>
            ))}
          </select>
        </label>
      </section>
      <div className="tafsir-compare-grid">
        <article className="card misc-card tafsir-compare-col">
          <header className="misc-head"><h3>{defA.title}</h3></header>
          <TafsirSurahBody edition={defA.edition} surah={surah} active={active} />
        </article>
        <article className="card misc-card tafsir-compare-col">
          <header className="misc-head"><h3>{defB.title}</h3></header>
          <TafsirSurahBody edition={defB.edition} surah={surah} active={active} />
        </article>
      </div>
    </div>
  );
}

/** The «المكتبة» page: books and search as tabs. */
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
    <section className="section misc-section tafsir-section" id="tafsir" hidden={!active} aria-label="المكتبة">
      <h1 className="sr-only">المكتبة</h1>
      <SectionTabs
        id="tafsir"
        label="أقسام المكتبة"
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
            <header className="misc-head">
              <h2 id={`misc-tafsir-${def.edition}-title`}>{def.title}</h2>
            </header>
            <article className="card misc-card fiqh-card" aria-labelledby={`misc-tafsir-${def.edition}-title`}>
              <TafsirBookPanel edition={def.edition} bio={def.bio} active={active} />
            </article>
          </section>
        );
      })}

      {activeTab === 'compare' && (
        <section
          className="misc-block"
          id="tafsir-panel-compare"
          role="tabpanel"
          aria-labelledby="tafsir-tab-compare"
        >
          <header className="misc-head">
            <h2>مقارنة التفسير</h2>
          </header>
          <article className="card misc-card fiqh-card">
            <TafsirComparePanel active={active} />
          </article>
        </section>
      )}

      {activeTab === 'tajweed' && (
        <section
          className="misc-block"
          id="tafsir-panel-tajweed"
          role="tabpanel"
          aria-labelledby="tafsir-tab-tajweed"
        >
          <header className="misc-head">
            <h2>أحكام التجويد</h2>
          </header>
          <TajweedPanel />
        </section>
      )}

      {activeTab === 'fiqh' && (
        <section
          className="misc-block"
          id="tafsir-panel-fiqh"
          role="tabpanel"
          aria-labelledby="tafsir-tab-fiqh"
        >
          <header className="misc-head">
            <h2>الفقه</h2>
          </header>
          <article className="card misc-card fiqh-card">
            <FiqhPanel />
          </article>
        </section>
      )}

      {activeTab === 'nahj' && (
        <section
          className="misc-block"
          id="tafsir-panel-nahj"
          role="tabpanel"
          aria-labelledby="tafsir-tab-nahj"
        >
          <header className="misc-head">
            <h2>نهج البلاغة</h2>
          </header>
          <MafatihBook active={active && activeTab === 'nahj'} source="nahj" />
        </section>
      )}

      {activeTab === 'mafatih' && (
        <section
          className="misc-block"
          id="tafsir-panel-mafatih"
          role="tabpanel"
          aria-labelledby="tafsir-tab-mafatih"
        >
          <header className="misc-head">
            <h2>مفاتيح الجنان</h2>
          </header>
          <MafatihBook active={active && activeTab === 'mafatih'} />
        </section>
      )}

      {activeTab === 'booksearch' && (
        <section
          className="misc-block"
          id="tafsir-panel-booksearch"
          role="tabpanel"
          aria-labelledby="tafsir-tab-booksearch"
        >
          <header className="misc-head">
            <h2>بحث في الكتب</h2>
          </header>
          <BookSearchPanel onOpenSource={switchTab} onOpenAyah={onOpenAyah} />
        </section>
      )}
    </section>
  );
}
