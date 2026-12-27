import { useCallback, useEffect, useState } from 'react';
import { downloadTafsirBook, fetchTafsirSurah, fetchTafsirIndex, TAFSIR_EDITIONS, type TafsirSurah } from '../lib/tafsirFetch';
import { describeBookError, registerBookCacheReset } from '../lib/remoteBooks';
import { formatNumber } from '../lib/arabic';
import { useBookSearch } from '../lib/useBookSearch';
import { BookSearchRow } from '../components/BookSearchRow';
import { quran } from '../lib/corpus';
import { normalizeArabic } from '../lib/tafsirSearch.js';
import { PROPHET_BIO } from '../data/misc';
import islamicHistoryData from '../data/islamicHistory12.json';
import { searchMafatihBooks, getHighlightRanges } from '../lib/mafatih';
import { afterRender } from '../lib/scroll';
import { Fold } from '../components/Fold';
import { DownloadIcon, ChevronRightIcon } from '../components/Icons';
import { MafatihBook } from '../components/MafatihBook';
import { FiqhPanel, TajweedPanel, ProphetPanel, HistoryPanel } from './BookPanels';
import { TAFSIR_BIOS, type TafsirBio } from '../data/tafsirBios';
import tajweedBookData from '../data/riwayatTajweed20.json';
import fiqhEncyclopediaData from '../data/fiqhEncyclopedia.json';

type TafsirTab =
  | 'mizan'
  | 'muyassar'
  | 'jalalayn'
  | 'compare'
  | 'tajweed'
  | 'fiqh'
  | 'nahj'
  | 'mafatih'
  | 'prophet'
  | 'history';

const TAFSIR_TABS: { id: TafsirTab; label: string }[] = [
  { id: 'mizan', label: 'تفسير الميزان' },
  { id: 'muyassar', label: 'التفسير الميسر' },
  { id: 'jalalayn', label: 'تفسير الجلالين' },
  { id: 'compare', label: 'مقارنة التفسير' },
  { id: 'tajweed', label: 'أحكام التجويد' },
  { id: 'fiqh', label: 'الفقه' },
  { id: 'nahj', label: 'نهج البلاغة' },
  { id: 'mafatih', label: 'مفاتيح الجنان' },
  { id: 'prophet', label: 'السير الشريفة' },
  { id: 'history', label: 'التاريخ الإسلامي' },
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
function highlightNodes(text: string, query: string): React.ReactNode {
  const ranges = query.trim() ? getHighlightRanges(text, query) : [];
  if (!ranges.length) return text;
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
  return <>{nodes}</>;
}

export function TafsirSurahBody({ edition, surah, active = true, highlightTerm = '' }: { edition: string; surah: number; active?: boolean; highlightTerm?: string }) {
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
                <p className="tafsir-ayah-body">{highlightNodes(text ?? '', highlightTerm)}</p>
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
export const tafsirIndexCache = new Map<string, any>();

registerBookCacheReset(() => tafsirTextCache.clear());
registerBookCacheReset(() => tafsirIndexCache.clear());

function TafsirBookPanel({ edition, bio, title, active = true, onBack }: { edition: string; bio: TafsirBio; title?: string; active?: boolean; onBack?: () => void }) {
  const [openId, setOpenId] = useState<string | null>('bio');
  const search = useBookSearch();
  const searchQuery = search.query;
  const resultIndex = search.resultIndex;
  const [highlightTerm, setHighlightTerm] = useState('');
  const [filteredSurahs, setFilteredSurahs] = useState<number[]>([]);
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
    afterRender(() => { document.getElementById(`tafsir-surah-${edition}-${value}`)?.scrollIntoView({ behavior: 'auto', block: 'start' }); });
  };

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`elquraanelkareem:tafsir:open:${edition}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        const surah = Number(parsed?.surah);
        const term = String(parsed?.term ?? '');
        if (Number.isFinite(surah)) {
          setOpenId(String(surah));
          setHighlightTerm(term);
          search.reset();
          setFilteredSurahs([]);
          setSearching(false);
          afterRender(() => { document.getElementById(`tafsir-surah-${edition}-${surah}`)?.scrollIntoView({ behavior: 'auto', block: 'start' }); });
        }
        localStorage.removeItem(`elquraanelkareem:tafsir:open:${edition}`);
      }
    } catch (err) {
      console.warn(err);
    }
  }, [edition]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent).detail as any;
      if (!detail || detail.type !== 'tafsir') return;
      if (detail.edition !== edition) return;
      const surah = Number(detail.surah);
      if (!Number.isFinite(surah)) return;
      setOpenId(String(surah));
      setHighlightTerm(String(detail.term ?? ''));
      search.reset();
      setFilteredSurahs([]);
      setSearching(false);
      afterRender(() => { document.getElementById(`tafsir-surah-${edition}-${surah}`)?.scrollIntoView({ behavior: 'auto', block: 'start' }); });
    };
    window.addEventListener('elquraanelkareem:open-book', handler);
    return () => window.removeEventListener('elquraanelkareem:open-book', handler);
  }, [edition]);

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

  useEffect(() => { setHighlightTerm(searchQuery.trim().length >= 2 ? searchQuery.trim() : ''); }, [searchQuery]);
  useEffect(() => {
    if (filteredSurahs.length > 0) {
      const first = filteredSurahs[0];
      setOpenId(String(first));
      if (searchQuery.trim().length >= 2) setHighlightTerm(searchQuery.trim());
      afterRender(() => { document.getElementById(`tafsir-surah-${edition}-${first}`)?.scrollIntoView({ behavior: 'auto', block: 'start' }); });
    }
  }, [filteredSurahs]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setFilteredSurahs([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setSearching(true);
    const nqNorm = normalizeArabic(q);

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
        const matches = texts.filter((t) => t.normalized.includes(nqNorm.text)).map((t) => t.surah);
        setFilteredSurahs(matches);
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
      <section className="tafsir-sticky-nav" aria-label="البحث والانتقال في التفسير">
      <header className="book-page-header">
        {onBack && (
          <button
            type="button"
            className="book-corner-btn book-back-btn"
            onClick={onBack}
            aria-label="رجوع"
          >
            <ChevronRightIcon size={18} />
          </button>
        )}
        {title && <h2 className="book-page-title">{title}</h2>}
        {!(download.message && !download.error && download.done === download.total) && (
          <button
            type="button"
            className="book-corner-btn book-download-btn"
            disabled={download.running}
            onClick={downloadFullBook}
            aria-label="تنزيل الكتاب"
          >
            <DownloadIcon size={18} />
          </button>
        )}
      </header>
      <label className="tafsir-book-jump">
        <span className="tafsir-jump-label">انتقل إلى:</span>
        <div className="select-wrap">
          <select className="surah-select" value={openId ?? ''} onChange={(event) => jump(event.target.value)}>
            <option value="" disabled>اختر صفحة</option>
            <option value="bio">{bio.label}</option>
            {quran.surahs.map((surah) => (
              <option key={surah.number} value={String(surah.number)}>
                {surah.number}-{surah.name}
              </option>
            ))}
          </select>
          </div>
      </label>
      <BookSearchRow
        inputId={`tafsir-search-${edition}`}
        draft={search.draft}
        onDraftChange={(value) => { setHighlightTerm(''); search.changeDraft(value); setFilteredSurahs([]); setSearching(false); }}
        onSearch={() => {
          const q = search.draft.trim();
          setHighlightTerm(q.length >= 2 ? q : '');
          search.startSearch();
        }}
        onPrev={() => search.goPrev(filteredSurahs.length, (next) => {
          const surah = filteredSurahs[next];
          jump(String(surah));
          setHighlightTerm(search.query.trim());
        })}
        onNext={() => search.goNext(filteredSurahs.length, (next) => {
          const surah = filteredSurahs[next];
          jump(String(surah));
          setHighlightTerm(search.query.trim());
        })}
        resultIndex={resultIndex}
        total={filteredSurahs.length}
        searching={searching}
        ariaLabel="بحث في التفسير"
      />
      </section>
      <article className="card misc-card fiqh-card">
      <div className="tafsir-book-download">
        {download.message && (
          <p className="mafatih-search-hint app-instruction">{download.message}</p>
        )}
        {download.error && (
          <p className="mafatih-search-hint app-instruction">{download.error}</p>
        )}
      </div>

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
                {openId === key && <TafsirSurahBody edition={edition} surah={surah.number} active={active} highlightTerm={highlightTerm} />}
              </div>
            </Fold>
          );
        })}
      </div>
      </article>
    </>
  );
}

const TAFSIR_EDITION_OPTIONS = [
  { id: 'mizan', edition: 'shia.mizan', title: 'الميزان' },
  { id: 'muyassar', edition: 'ar.muyassar', title: 'الميسر' },
  { id: 'jalalayn', edition: 'ar.jalalayn', title: 'الجلالين' },
] as const;

function TafsirComparePanel({ active, onBack }: { active: boolean; onBack?: () => void }) {
  const [editionA, setEditionA] = useState<string>('mizan');
  const [editionB, setEditionB] = useState<string>('muyassar');
  const [surah, setSurah] = useState<number>(1);

  const defA = TAFSIR_EDITION_OPTIONS.find((item) => item.id === editionA) ?? TAFSIR_EDITION_OPTIONS[0];
  const defB = TAFSIR_EDITION_OPTIONS.find((item) => item.id === editionB) ?? TAFSIR_EDITION_OPTIONS[1];

  return (
    <>
      <section className="tafsir-sticky-nav" aria-label="اختيار التفسيرين">
      <header className="book-page-header">
        {onBack && (
          <button type="button" className="book-corner-btn book-back-btn" onClick={onBack} aria-label="رجوع">
            <ChevronRightIcon size={18} />
          </button>
        )}
        <h2 className="book-page-title">مقارنة التفسير</h2>
      </header>
        <label className="tafsir-book-jump">
          <span className="tafsir-jump-label">التفسير الأول:</span>
          <div className="select-wrap">
            <select className="surah-select" value={editionA} onChange={(event) => setEditionA(event.target.value)}>
              {TAFSIR_EDITION_OPTIONS.map((item) => (
                <option key={item.id} value={item.id}>{item.title}</option>
              ))}
            </select>
          </div>
        </label>
        <label className="tafsir-book-jump">
          <span className="tafsir-jump-label">التفسير الثاني:</span>
          <div className="select-wrap">
            <select className="surah-select" value={editionB} onChange={(event) => setEditionB(event.target.value)}>
              {TAFSIR_EDITION_OPTIONS.map((item) => (
                <option key={item.id} value={item.id}>{item.title}</option>
              ))}
            </select>
          </div>
        </label>
        <label className="tafsir-book-jump">
          <span className="tafsir-jump-label">السورة:</span>
          <div className="select-wrap">
            <select className="surah-select" value={surah} onChange={(event) => setSurah(Number(event.target.value))}>
              {quran.surahs.map((item) => (
                <option key={item.number} value={item.number}>{item.number}-{item.name}</option>
              ))}
            </select>
          </div>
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
    </>
  );
}

/** The «المكتبة» page: books and search as tabs. */
export function makeAllBooksSnippet(text: string, folded: string): string | undefined {
  const needle = folded.trim();
  if (needle.length < 2 || !text) return undefined;
  const norm = normalizeArabic(text);
  const idx = norm.text.indexOf(needle);
  if (idx < 0) return undefined;
  const start = norm.map[Math.max(0, idx - 45)] ?? 0;
  const end = (norm.map[Math.min(norm.text.length - 1, idx + needle.length + 75)] ?? text.length - 1) + 1;
  return text.slice(start, end).trim();
}


function HighlightedText({ text, query }: { text: string; query: string }) {
  const ranges = getHighlightRanges(text, query);
  if (!ranges.length) return <>{text}</>;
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
  return <>{nodes}</>;
}

export function searchLocalBooks(folded: string): any[] {
  if (!folded || folded.trim().length < 2) return [];
  const results: any[] = [];
  const cap = 8;
  try {
    outer: for (const riwayah of (tajweedBookData as any).riwayat ?? []) {
      for (const chapter of riwayah.chapters ?? []) {
        const parts: string[] = [chapter.chapter_title];
        const { content, rules } = chapter;
        if (typeof content === 'string') parts.push(content);
        if (Array.isArray(content)) parts.push(...content);
        if (content && typeof content === 'object' && !Array.isArray(content)) {
          if (content.opening_modes) parts.push(...content.opening_modes);
          if (content.notes) parts.push(content.notes);
        }
        for (const rule of rules ?? []) {
          if (rule.rule) parts.push(rule.rule);
          if (rule.letters) parts.push(Array.isArray(rule.letters) ? rule.letters.join(' ') : rule.letters);
          if (rule.mnemonic) parts.push(rule.mnemonic);
          if (rule.definition) parts.push(rule.definition);
          if (rule.examples) parts.push(...rule.examples);
        }
        const text = parts.filter(Boolean).join(' ');
        if (normalizeArabic(text).text.includes(folded)) {
          results.push({
            type: 'tab',
            tab: 'tajweed',
            bookTitle: 'أحكام التجويد',
            title: chapter.chapter_title,
            snippet: makeAllBooksSnippet(text, folded),
            chapterNumber: chapter.chapter_number,
          });
          if (results.length >= cap) break outer;
        }
      }
      if (results.length >= cap) break;
    }
  } catch (err) {
    console.warn(err);
  }
  if (results.length < cap) {
    try {
      outer2: for (const marja of (fiqhEncyclopediaData as any).maraji ?? []) {
        for (const section of marja.sections ?? []) {
          for (const book of section.books ?? []) {
            for (const ch of book.chapters ?? []) {
              const text = [marja.name, section.section_title, book.book_title, ch.chapter_title, ch.ruling_summary].join(' ');
              if (normalizeArabic(text).text.includes(folded)) {
                results.push({
                  type: 'tab',
                  tab: 'fiqh',
                  bookTitle: 'الفقه',
                  title: `${marja.name} — ${ch.chapter_title}`,
                  snippet: makeAllBooksSnippet(text, folded),
                  marjaId: marja.id,
                  sectionNumber: section.section_number,
                });
                if (results.length >= cap) break outer2;
              }
            }
            if (results.length >= cap) break;
          }
          if (results.length >= cap) break;
        }
        if (results.length >= cap) break;
      }
    } catch (err) {
      console.warn(err);
    }
  }
  if (results.length < cap) {
    // Prophet (السيرة النبوية)
    outerP: for (let i = 0; i < (PROPHET_BIO?.stages?.length ?? 0); i++) {
      const stage = PROPHET_BIO.stages[i];
      const text = [stage.title, ...(stage.points ?? []).map((pt: any) => `${pt.lead} ${pt.text}`)].join(' ');
      if (normalizeArabic(text).text.includes(folded)) {
        results.push({
          type: 'tab',
          tab: 'prophet',
          bookTitle: 'السيرة النبوية',
          title: stage.title,
          snippet: makeAllBooksSnippet(text, folded),
          stageIndex: i,
        });
        if (results.length >= cap) break outerP;
      }
    }
  }
  if (results.length < cap) {
    // History (التاريخ الإسلامي)
    outerH: for (const stage of (islamicHistoryData as any)?.stages ?? []) {
      const text = [
        stage.stage_title,
        ...(stage.sections ?? []).flatMap((sec: any) => [
          sec.section_title,
          ...(sec.items ?? []).flatMap((it: any) => [it.heading, it.details]),
        ]),
      ].join(' ');
      if (normalizeArabic(text).text.includes(folded)) {
        results.push({
          type: 'tab',
          tab: 'history',
          bookTitle: 'التاريخ الإسلامي',
          title: stage.stage_title,
          snippet: makeAllBooksSnippet(text, folded),
          stageNumber: stage.stage_number,
        });
        if (results.length >= cap) break outerH;
      }
    }
  }

  return results;
}

export function TafsirSection({
  active,
  inBookSearchLimit = 60,
  allBooksSearchLimit = 20,
  perBookSearchLimit = 10,
}: {
  active: boolean;
  inBookSearchLimit?: number | null;
  allBooksSearchLimit?: number | null;
  perBookSearchLimit?: number | null;
}) {
  const [activeTab, setActiveTab] = useState<TafsirTab | null>(null);
  const [allQuery, setAllQuery] = useState('');
  useEffect(() => {
    if (activeTab !== null) {
      setAllResults([]);
      setAllLoading(false);
    }
  }, [activeTab]);
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [allResults, setAllResults] = useState<any[]>([]);
  const [allLoading, setAllLoading] = useState(false);

  const switchTab = useCallback((tab: TafsirTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const goHome = useCallback(() => {
    setActiveTab(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(allQuery), 300);
    return () => clearTimeout(timer);
  }, [allQuery]);

  useEffect(() => {
    const q = debouncedQuery.trim();
    if (q.length < 2) {
      setAllResults([]);
      setAllLoading(false);
      return;
    }
    const folded = normalizeArabic(q).text.trim();
    if (folded.length < 2) {
      setAllResults([]);
      setAllLoading(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setAllLoading(true);

    const run = async () => {
      const tafsirResults = (
        await Promise.all(
          TAFSIR_EDITIONS.map(async (edition) => {
            try {
              let index = tafsirIndexCache.get(edition.id);
              if (!index) {
                index = await fetchTafsirIndex(edition.id, controller.signal);
                if (index) tafsirIndexCache.set(edition.id, index);
              }
              if (!index) return [];
              const out: any[] = [];
              for (const row of index ?? []) {
                if (!normalizeArabic(row.text ?? '').text.includes(folded)) continue;
                out.push({
                  type: 'tafsir',
                  bookTitle: edition.label,
                  title: `سورة ${row?.surah ?? ''}`,
                  snippet: makeAllBooksSnippet(row.text ?? '', folded),
                  surah: row.surah,
                  edition: edition.id,
                });
                if (out.length >= 6) break;
              }
              return out;
            } catch (err) {
              if ((err as { name?: string })?.name === 'AbortError') return [];
              return [];
            }
          }),
        )
      ).flat();

      await new Promise((resolve) => setTimeout(resolve, 0));
      if (cancelled) return;

      const mafatihRaw = await searchMafatihBooks(q, allBooksSearchLimit, perBookSearchLimit).catch(() => []);
      const mafatihResults = (mafatihRaw ?? []).map((hit: any) => ({
        type: 'mafatih',
        source: hit?.source ?? 'mafatih',
        bookTitle: hit?.bookTitle ?? '',
        title: hit?.title ?? '',
        snippet: hit?.snippet,
        page: hit?.page,
        paragraphIndex: hit?.paragraphIndex,
        kindLabel: hit?.kind === 'title' ? 'عنوان' : 'نص',
      }));

      const localResults = searchLocalBooks(folded);

      if (cancelled) return;
      const combined = [...localResults, ...tafsirResults, ...mafatihResults];
      const seen = new Set<string>();
      const deduped = combined.filter((item) => {
        const key = `${item.type}|${item.bookTitle}|${item.title}|${item.snippet ?? ''}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0, 30);

      setAllResults(deduped);
      setAllLoading(false);
    };

    run().catch(() => {
      if (!cancelled) setAllLoading(false);
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [debouncedQuery]);

  const openAllResult = useCallback((result: any) => {
    if (!result) return;
    const term = allQuery.trim();
    if (result.type === 'mafatih') {
      try {
        localStorage.setItem(
          `elquraanelkareem:mafatih:open:${result.source}`,
          JSON.stringify({ page: result.page, term: allQuery.trim(), paragraphIndex: result.paragraphIndex }),
        );
      } catch (err) {
        console.warn(err);
      }
      try {
        window.dispatchEvent(new CustomEvent('elquraanelkareem:open-book', { detail: { type: 'mafatih', source: result.source, page: result.page, term, paragraphIndex: result.paragraphIndex } }));
      } catch (err) { console.warn(err); }
      switchTab(result.source === 'nahj' ? 'nahj' : 'mafatih');
      return;
    }
    if (result.type === 'tafsir') {
      const label = result.bookTitle ?? '';
      const edition = result.edition ?? (label.includes('الميزان') ? 'mizan' : label.includes('الميسر') ? 'muyassar' : 'jalalayn');
      try {
        localStorage.setItem(`elquraanelkareem:tafsir:open:${edition}`, JSON.stringify({ surah: result.surah, term: allQuery.trim() }));
      } catch (err) {
        console.warn(err);
      }
      if (label.includes('الميزان')) switchTab('mizan');
      else if (label.includes('الميسر')) switchTab('muyassar');
      else if (label.includes('الجلالين')) switchTab('jalalayn');
      else switchTab(edition as any);
      try {
        window.dispatchEvent(new CustomEvent('elquraanelkareem:open-book', { detail: { type: 'tafsir', edition, surah: result.surah, term } }));
      } catch (err) { console.warn(err); }
      return;
    }
    if (result.tab === 'prophet') {
      try {
        localStorage.setItem('elquraanelkareem:prophet:open', JSON.stringify({ stageIndex: result.stageIndex, term }));
      } catch (err) { console.warn(err); }
      try {
        window.dispatchEvent(new CustomEvent('elquraanelkareem:open-book', { detail: { type: 'tab', tab: 'prophet', stageIndex: result.stageIndex, term } }));
      } catch (err) { console.warn(err); }
      switchTab('prophet');
      return;
    }
    if (result.tab === 'history') {
      try {
        localStorage.setItem('elquraanelkareem:history:open', JSON.stringify({ stageNumber: result.stageNumber, term }));
      } catch (err) { console.warn(err); }
      try {
        window.dispatchEvent(new CustomEvent('elquraanelkareem:open-book', { detail: { type: 'tab', tab: 'history', stageNumber: result.stageNumber, term } }));
      } catch (err) { console.warn(err); }
      switchTab('history');
      return;
    }
    if (result.tab === 'tajweed') {
      try {
        localStorage.setItem('elquraanelkareem:tajweed:open', JSON.stringify({ chapterNumber: result.chapterNumber, term: allQuery.trim() }));
      } catch (err) {
        console.warn(err);
      }
      try {
        window.dispatchEvent(new CustomEvent('elquraanelkareem:open-book', { detail: { type: 'tab', tab: 'tajweed', chapterNumber: result.chapterNumber, term } }));
      } catch (err) { console.warn(err); }
      switchTab('tajweed');
      return;
    }
    if (result.tab === 'fiqh') {
      try {
        localStorage.setItem('elquraanelkareem:fiqh:open', JSON.stringify({ marjaId: result.marjaId, sectionNumber: result.sectionNumber, term: allQuery.trim() }));
      } catch (err) {
        console.warn(err);
      }
      try {
        window.dispatchEvent(new CustomEvent('elquraanelkareem:open-book', { detail: { type: 'tab', tab: 'fiqh', marjaId: result.marjaId, sectionNumber: result.sectionNumber, term } }));
      } catch (err) { console.warn(err); }
      switchTab('fiqh');
      return;
    }
    if (result.tab) {
      switchTab(result.tab);
    }
  }, [allQuery, switchTab]);

  return (
    <section className="section misc-section tafsir-section" id="tafsir" hidden={!active} aria-label="المكتبة">
      <h1 className="sr-only">المكتبة</h1>
      {activeTab === null ? (
        <>
        <div className="library-home-grid">
          {TAFSIR_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className="library-home-btn"
              onClick={() => switchTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <section className="card misc-card" aria-label="بحث في جميع الكتب" style={{ marginTop: '16px' }}>
          <div className="mafatih-search-box" role="search">
            <label className="mafatih-jump-label" htmlFor="all-books-search-input">
              ابحث في جميع كتب المكتبة
            </label>
            <input
              id="all-books-search-input"
              type="search"
              className="ayah-jump-input mafatih-search-input"
              placeholder="اكتب كلمة أو أكثر…"
              value={allQuery}
              onChange={(event) => setAllQuery(event.target.value)}
              autoComplete="off"
            />
            {allQuery.trim().length === 1 && (
              <p className="mafatih-search-hint app-instruction">اكتب حرفين على الأقل للبحث.</p>
            )}
            {allQuery.trim().length >= 2 && (
              <div className="mafatih-search-results" aria-live="polite">
                {allLoading ? (
                  <p className="mafatih-search-hint app-instruction">جارٍ البحث…</p>
                ) : allResults.length === 0 ? (
                  <p className="mafatih-search-hint app-instruction">لا توجد نتائج مطابقة.</p>
                ) : (
                  <>
                    <p className="mafatih-search-hint app-instruction">
                      {formatNumber(allResults.length)} نتيجة
                    </p>
                    <ol className="mafatih-search-list">
                      {(allResults ?? []).filter(Boolean).map((result, i) => (
                        <li key={i}>
                          <button
                            type="button"
                            className="mafatih-search-item"
                            onClick={() => openAllResult(result)}
                            aria-label={`فتح ${result?.bookTitle ?? ''}`}
                          >
                            <span className="mafatih-search-item-head">
                              <span className="mafatih-search-kind">{result?.bookTitle ?? ''}</span>
                              {result.type === 'mafatih' && (
                                <span className="mafatih-search-kind">{result.kindLabel}</span>
                              )}
                              <span className="mafatih-search-title"><HighlightedText text={result?.title ?? ''} query={allQuery} /></span>
                            </span>
                            {result?.snippet && (
                              <span className="mafatih-search-snippet"><HighlightedText text={result.snippet} query={allQuery} /></span>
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
        </section>
        </>
      ) : (
        <>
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
            <TafsirBookPanel edition={def.edition} bio={def.bio} title={def.title} active={active} onBack={goHome} />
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
          <article className="card misc-card fiqh-card">
            <TafsirComparePanel active={active} onBack={goHome} />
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
          <TajweedPanel title="أحكام التجويد" onBack={goHome} />
        </section>
      )}

      {activeTab === 'fiqh' && (
        <section
          className="misc-block"
          id="tafsir-panel-fiqh"
          role="tabpanel"
          aria-labelledby="tafsir-tab-fiqh"
        >
          <FiqhPanel title="الفقه" onBack={goHome} />
        </section>
      )}

      {activeTab === 'nahj' && (
        <section
          className="misc-block"
          id="tafsir-panel-nahj"
          role="tabpanel"
          aria-labelledby="tafsir-tab-nahj"
        >
          <MafatihBook active={active && activeTab === 'nahj'} source="nahj" title="نهج البلاغة" onBack={goHome} searchLimit={inBookSearchLimit} />
        </section>
      )}

      {activeTab === 'mafatih' && (
        <section
          className="misc-block"
          id="tafsir-panel-mafatih"
          role="tabpanel"
          aria-labelledby="tafsir-tab-mafatih"
        >
          <MafatihBook active={active && activeTab === 'mafatih'} title="مفاتيح الجنان" onBack={goHome} searchLimit={inBookSearchLimit} />
        </section>
      )}


      {activeTab === 'prophet' && (
        <section
          className="misc-block"
          id="tafsir-panel-prophet"
          role="tabpanel"
          aria-labelledby="tafsir-tab-prophet"
        >
          <ProphetPanel title="السير الشريفة" onBack={goHome} />
        </section>
      )}

      {activeTab === 'history' && (
        <section
          className="misc-block"
          id="tafsir-panel-history"
          role="tabpanel"
          aria-labelledby="tafsir-tab-history"
        >
          <HistoryPanel title="التاريخ الإسلامي" onBack={goHome} />
        </section>
      )}
        </>
      )}
    </section>
  );
}
