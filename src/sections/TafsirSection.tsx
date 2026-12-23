import { useCallback, useEffect, useState } from 'react';
import { fetchTafsirSurah, type TafsirSurah } from '../lib/tafsirFetch';
import { formatNumber } from '../lib/arabic';
import { quran } from '../lib/corpus';
import { loadHifz, saveHifz, type HifzItem } from '../lib/storage';
import { Fold } from '../components/Fold';
import { SectionTabs } from '../components/SectionTabs';

type TafsirTab = 'mizan' | 'muyassar' | 'jalalayn' | 'hifz';

const TAFSIR_TABS: { id: TafsirTab; label: string }[] = [
  { id: 'mizan', label: 'تفسير الميزان' },
  { id: 'muyassar', label: 'التفسير الميسر' },
  { id: 'jalalayn', label: 'تفسير الجلالين' },
  { id: 'hifz', label: 'مراجعة الحفظ' },
];

/** Spaced-repetition intervals in days for hifz review steps. */
const HIFZ_INTERVALS = [0, 1, 3, 7, 14, 30, 60];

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
function TafsirSurahBody({ edition, surah }: { edition: string; surah: number }) {
  const [data, setData] = useState<TafsirSurah | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError(null);
    fetchTafsirSurah(edition, surah, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result) setData(result);
        else setError('لا توجد بيانات متاحة.');
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setError('تعذّر تحميل التفسير.');
      });
    return () => controller.abort();
  }, [edition, surah]);

  if (error) return <p className="tafsir-book-status">{error}</p>;
  if (!data) return <p className="tafsir-book-status">جارٍ التحميل…</p>;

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
      {segments.map((segment) => {
        const text = segment.blockIndex !== undefined ? data.blocks[segment.blockIndex] : undefined;
        return (
          <section key={segment.from} className="tafsir-ayah">
            <span className="tafsir-ayah-no">
              {segment.from === segment.to
                ? `الآية ${formatNumber(segment.from)}`
                : `الآيات ${formatNumber(segment.from)}–${formatNumber(segment.to)}`}
            </span>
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
          </section>
        );
      })}
    </div>
  );
}

function normalizeArabic(value: string): string {
  return value
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىئ]/g, 'ي')
    .toLowerCase();
}

/** Cached joined tafsir text for one edition, shared across searches. */
const tafsirTextCache = new Map<string, { surah: number; text: string; normalized: string }[]>();

function TafsirBookPanel({ edition, title, author }: TafsirBookDef) {
  const [openId, setOpenId] = useState<string | null>('1');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ surah: number; snippet: string }[]>([]);
  const [searching, setSearching] = useState(false);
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
    const nq = normalizeArabic(q);

    const filterTexts = (texts: { surah: number; text: string; normalized: string }[]) => {
      const results: { surah: number; snippet: string }[] = [];
      for (const { surah, text, normalized } of texts) {
        const idx = normalized.indexOf(nq);
        if (idx >= 0) {
          const start = Math.max(0, idx - 40);
          const end = Math.min(text.length, idx + q.length + 40);
          results.push({ surah, snippet: text.slice(start, end) });
        }
      }
      return results;
    };

    (async () => {
      try {
        let texts = tafsirTextCache.get(edition);
        if (!texts) {
          const built: { surah: number; text: string; normalized: string }[] = [];
          const CONCURRENCY = 8;
          for (let i = 0; i < quran.surahs.length; i += CONCURRENCY) {
            if (cancelled) return;
            const chunk = quran.surahs.slice(i, i + CONCURRENCY);
            const chunkResults = await Promise.all(
              chunk.map(async (surah) => {
                if (cancelled) return null;
                try {
                  const data = await fetchTafsirSurah(edition, surah.number, controller.signal);
                  if (!data) return null;
                  const text = data.blocks.join(' ');
                  return { surah: surah.number, text, normalized: normalizeArabic(text) };
                } catch {
                  return null;
                }
              }),
            );
            for (const r of chunkResults) if (r) built.push(r);
          }
          if (cancelled) return;
          texts = built;
          tafsirTextCache.set(edition, texts);
        }
        if (cancelled) return;
        setSearchResults(filterTexts(texts));
      } catch {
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
      <label className="tafsir-book-jump">
        <span>انتقل إلى سورة:</span>
        <select value={openId ?? ''} onChange={(event) => jump(event.target.value)}>
          <option value="" disabled>اختر سورة</option>
          {quran.surahs.map((surah) => (
            <option key={surah.number} value={String(surah.number)}>
              سورة {surah.name}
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
              <p className="mafatih-search-hint">جارٍ البحث…</p>
            ) : searchResults.length === 0 ? (
              <p className="mafatih-search-hint">لا توجد نتائج.</p>
            ) : (
              <>
                <p className="mafatih-search-hint">{formatNumber(searchResults.length)} نتيجة</p>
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
              title={`سورة ${surah.name}`}
              meta={`${formatNumber(surah.ayahs.length)} آيات`}
              open={openId === key}
              onToggle={() => toggle(key)}
            >
              <div id={`tafsir-surah-${edition}-${key}`}>
                {openId === key && <TafsirSurahBody edition={edition} surah={surah.number} />}
              </div>
            </Fold>
          );
        })}
      </div>
    </>
  );
}

/** Lists memorized ayahs and schedules them with a simple spaced repetition. */
function HifzReview({ onOpenAyah }: { onOpenAyah: (surah: number, ayah: number) => void }) {
  const [items, setItems] = useState<HifzItem[]>(loadHifz);
  const [now, setNow] = useState(() => Date.now());

  const persist = (next: HifzItem[]) => {
    saveHifz(next);
    setItems(next);
    setNow(Date.now());
  };

  const review = (item: HifzItem, remembered: boolean) => {
    const next = items.map((entry) => {
      if (entry.surah !== item.surah || entry.ayah !== item.ayah) return entry;
      if (!remembered) return { ...entry, step: 0, due: Date.now() };
      const step = Math.min(entry.step + 1, HIFZ_INTERVALS.length - 1);
      return { ...entry, step, due: Date.now() + HIFZ_INTERVALS[step] * 86400000 };
    });
    persist(next);
  };

  const remove = (item: HifzItem) => {
    persist(items.filter((entry) => !(entry.surah === item.surah && entry.ayah === item.ayah)));
  };

  const sorted = [...items].sort((a, b) => a.due - b.due);
  const dueCount = items.filter((item) => item.due <= now).length;

  if (items.length === 0) {
    return (
      <p className="misc-lead">
        لا توجد آيات في مراجعة الحفظ. افتح تفسير أي آية ثم اختر «إضافة إلى مراجعة الحفظ».
      </p>
    );
  }

  return (
    <div className="hifz-review">
      <p className="misc-lead">
        لديك {formatNumber(items.length)} آية للمراجعة، منها {formatNumber(dueCount)} مستحقة الآن.
      </p>
      <ul className="hifz-list">
        {sorted.map((item) => {
          const surah = quran.surahs[item.surah - 1];
          const ayah = surah?.ayahs[item.ayah - 1];
          const isDue = item.due <= now;
          const daysLeft = Math.ceil((item.due - now) / 86400000);
          return (
            <li key={`${item.surah}:${item.ayah}`} className="hifz-item card">
              <div className="hifz-item-head">
                <strong>سورة {surah?.name} · الآية {formatNumber(item.ayah)}</strong>
                <span className="hifz-status">
                  {isDue ? 'مستحقة الآن' : `المراجعة بعد ${formatNumber(daysLeft)} يوم`}
                </span>
              </div>
              {ayah && <p className="hifz-text">{ayah.text}</p>}
              <div className="hifz-actions">
                <button type="button" className="mode-btn" onClick={() => onOpenAyah(item.surah, item.ayah)}>
                  اقرأ
                </button>
                <button type="button" className="mode-btn" onClick={() => review(item, false)}>
                  نسيت
                </button>
                <button type="button" className="mode-btn is-active" onClick={() => review(item, true)}>
                  تذكرت
                </button>
                <button type="button" className="mode-btn" onClick={() => remove(item)}>
                  إزالة
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The «تفاسير» page: the three tafsir books and the hifz review as tabs. */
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
              <TafsirBookPanel {...def} />
            </article>
          </section>
        );
      })}

      {activeTab === 'hifz' && (
        <section
          className="misc-block"
          id="tafsir-panel-hifz"
          role="tabpanel"
          aria-labelledby="tafsir-tab-hifz"
        >
          <header className="misc-head">
            <h2>مراجعة الحفظ</h2>
          </header>
          <HifzReview onOpenAyah={onOpenAyah} />
        </section>
      )}
    </section>
  );
}
