import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { searchCorpus } from '../lib/corpus';
import type { SearchResult } from '../lib/corpus';
import {
  WORD_TYPE_LABELS,
  SEARCH_EXCLUSION_LABELS,
  DEFAULT_SEARCH_OPTIONS,
  ayahCountText,
  formatNumber,
  occurrenceCountText,
  surahCountText,
} from '../lib/arabic';
import type { SearchOptions } from '../lib/arabic';
import { highlightMatches } from '../lib/highlight';
import { ChartIcon, CloseIcon, SearchIcon, SettingsIcon } from '../components/Icons';
import { Fold } from '../components/Fold';

interface SearchSectionProps {
  active: boolean;
  /** Increases when a morphology rule is switched, so results are recomputed. */
  morphVersion: number;
  /** Match mode and word-type filters chosen in the settings tab. */
  searchOptions: SearchOptions;
  onOpenAyah: (surah: number, ayah: number, term?: string) => void;
  onSelectWord: (word: string) => void;
  onOpenSettings: () => void;
  onSearchOptionsChange?: (next: SearchOptions) => void;
}

interface SurahGroup {
  surahNumber: number;
  surahName: string;
  results: SearchResult[];
}

const EXAMPLES = ['الرحمن', 'الصلاة', 'موسى', 'الكتاب', 'الصبر', 'الجنة'];
/** Target number of ayahs in one page. A surah group is never split. */
const PAGE_SIZE = 10;

function StateCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="state-card card">
      <span className="state-icon" aria-hidden="true">
        <SearchIcon size={28} />
      </span>
      <h2>{title}</h2>
      {children}
    </div>
  );
}

/** Shows the verse text and marks every word that matches a search term or word type. */
function HighlightedText({
  text,
  simple,
  terms,
  searchOptions,
}: {
  text: string;
  simple: string;
  terms: string[];
  searchOptions: SearchOptions;
}) {
  return (
    <>
      {highlightMatches(text, simple, terms, searchOptions).map((part, index) =>
        part.hit ? (
          <mark key={index} className="search-hit">
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

/** Search results arrive in mushaf order, so one surah is always one contiguous group. */
function groupBySurah(results: SearchResult[]): SurahGroup[] {
  const groups: SurahGroup[] = [];
  for (const result of results) {
    const last = groups[groups.length - 1];
    if (last && last.surahNumber === result.ayah.surahNumber) {
      last.results.push(result);
    } else {
      groups.push({
        surahNumber: result.ayah.surahNumber,
        surahName: result.ayah.surahName,
        results: [result],
      });
    }
  }
  return groups;
}

/** End index of the next page of whole surah groups. */
function nextGroupEnd(groups: SurahGroup[], start: number): number {
  let end = start;
  let ayahs = 0;
  while (end < groups.length && (ayahs < PAGE_SIZE || end === start)) {
    ayahs += groups[end].results.length;
    end += 1;
  }
  return end;
}

export function SearchSection({
  active,
  morphVersion,
  searchOptions,
  onOpenAyah,
  onSelectWord,
  onOpenSettings,
  onSearchOptionsChange,
}: SearchSectionProps) {
  const [query, setQuery] = useState('');
  const [openRule, setOpenRule] = useState<string | null>('current');
  const toggleRule = useCallback((id: string) => {
    setOpenRule((current) => (current === id ? null : id));
  }, []);
  const inputRef = useRef<HTMLInputElement>(null);
  const deferredQuery = useDeferredValue(query);
  // searchOptions is in deps so filter toggles recompute results immediately;
  // deferredQuery only defers the typed text, never the filter state.
  const response = useMemo(
    () => searchCorpus(deferredQuery, searchOptions),
    [deferredQuery, morphVersion, searchOptions],
  );
  const groups = useMemo(() => groupBySurah(response.results), [response.results]);
  const [visibleGroupCount, setVisibleGroupCount] = useState(() => nextGroupEnd(groups, 0));
  const isStale = query !== deferredQuery;
  const trimmedQuery = deferredQuery.trim();
  const hasInput = trimmedQuery.length > 0;
  const hasUsableQuery = response.terms.length > 0;
  const selectedTypes = searchOptions.wordTypes;
  const hasTypes = selectedTypes.length > 0;
  const excludedRules = searchOptions.exclude;
  const hasExclusions = excludedRules.length > 0;
  const isContains = searchOptions.matchMode === 'contains';
  const typeNames = selectedTypes.map((id) => WORD_TYPE_LABELS[id]).join('، ');
  const excludeNames = excludedRules.map((id) => SEARCH_EXCLUSION_LABELS[id]).join('، ');
  const showResults = hasUsableQuery || (!hasInput && hasTypes);
  // The statistics button works for any single-word exact search, even when
  // word-type filters or exclusions change the result count.
  const statTerm =
    response.terms.length === 1 && !isContains
      ? (response.exactWord?.word ?? response.terms[0])
      : null;

  useEffect(() => {
    setVisibleGroupCount(nextGroupEnd(groups, 0));
  }, [groups]);

  const applyExample = (example: string) => {
    setQuery(example);
    inputRef.current?.focus();
  };

  const visibleGroups = groups.slice(0, visibleGroupCount);
  const visibleAyahCount = visibleGroups.reduce((sum, group) => sum + group.results.length, 0);
  const hasMoreGroups = visibleGroupCount < groups.length;
  // (summary rendered as JSX below)

  return (
    <section className="section search-section" id="search" hidden={!active} aria-label="البحث في القرآن">
      <div className="search-sticky">
      <form className="search-box card" role="search" onSubmit={(event) => event.preventDefault()}>
        <SearchIcon size={22} className="search-box-icon" />
        <input
          ref={inputRef}
          type="search"
          className="search-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="ابحث عن كلمة… مثال: الرحمن، الصلاة"
          aria-label="ابحث في آيات القرآن الكريم"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
        />
        {query && (
          <button
            type="button"
            className="search-clear"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="مسح البحث"
          >
            <CloseIcon size={16} />
          </button>
        )}
      </form>

      <div className="example-row" aria-label="أمثلة للبحث">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            className={`example-chip${response.normalizedQuery === example ? ' is-active' : ''}`}
            onClick={() => applyExample(example)}
          >
            {example}
          </button>
        ))}
        {statTerm && response.exactWord && (
          <button
            type="button"
            className="search-stat-btn"
            onClick={() => onSelectWord(statTerm)}
            aria-label={`إحصاء «${statTerm}»`}
            title={`إحصاء «${statTerm}»`}
          >
            <ChartIcon size={18} />
            <span>بطاقة الكلمة</span>
          </button>
        )}
        {response.terms.length === 1 &&
          !response.exactWord &&
          hasUsableQuery &&
          (hasTypes || hasExclusions || isContains || searchOptions.matchMode !== 'exact') && (
            <div className="search-word-card-note" role="status">
              <span>بطاقة الكلمة مخفية أثناء تفعيل المرشحات أو وضع الاحتواء.</span>
              {onSearchOptionsChange && (
                <button
                  type="button"
                  className="soft-btn"
                  onClick={() => onSearchOptionsChange({ ...DEFAULT_SEARCH_OPTIONS })}
                >
                  إعادة تعيين
                </button>
              )}
            </div>
          )}
      </div>
      </div>

      <div className="search-results" aria-busy={isStale}>
        {response.modeNotice && (
          <p className="morph-note search-options-note">{response.modeNotice}</p>
        )}
        {!hasInput && !hasTypes && (
          <StateCard title="ابحث عن أي كلمة في القرآن الكريم">
            <p>
              اكتب كلمة كاملة، وسيطابقها البحث مع سوابقها ولواحقها حسب قواعد الصرف. اضغط على الآية لفتحها في القرآن، أو اضغط زر «إحصاء»
              لعرض إحصاءات الكلمة. يمكنك من الإعدادات اختيار المطابقة التامة أو الاحتواء، وتحديد أنواع الكلمات: الجمع، والمثنى،
              والمؤنث، والضمائر المنفصلة والمتصلة.
            </p>
            <div className="empty-examples">
              {EXAMPLES.slice(0, 4).map((example) => (
                <button key={example} type="button" className="soft-btn" onClick={() => applyExample(example)}>
                  {example}
                </button>
              ))}
            </div>
          </StateCard>
        )}

        {hasInput && !hasUsableQuery && (
          <StateCard title="اكتب كلمة عربية للبحث">
            <p>لا يحتوي بحثك على حروف عربية. جرّب كلمة مثل «الرحمن» أو «الصلاة».</p>
          </StateCard>
        )}

        {showResults && response.total === 0 && (
          <StateCard title="لا توجد آيات مطابقة">
            <p>
              {hasUsableQuery ? (
                <>
                  لم نعثر على نتائج لكلمة «{trimmedQuery}»
                  {hasTypes ? ` ضمن الأنواع المحددة (${typeNames})` : ''}. جرّب كلمة أخرى أو تحقق من الإملاء أو غيّر
                  خيارات البحث.
                </>
              ) : (
                <>لا توجد آيات تحوي كلمات من الأنواع المحددة ({typeNames}). جرّب نوعًا آخر أو غيّر خيارات البحث.</>
              )}
            </p>
          </StateCard>
        )}

        {showResults && response.total > 0 && (
          <>
            <div className="search-summary card">
              <p className="summary-text">
              {hasUsableQuery ? (
                <>
                  {response.terms.length === 1 ? (
                    <>ترد كلمة <strong className="summary-count">«{trimmedQuery}»</strong></>
                  ) : (
                    <>ترد كلمات البحث <strong className="summary-count">«{trimmedQuery}»</strong></>
                  )}
                  {' '}
                  <strong className="summary-count">{occurrenceCountText(response.occurrences)}</strong>
                  {' في '}
                  <strong className="summary-count">{ayahCountText(response.total)}</strong>
                  {' موزعة على '}
                  <strong className="summary-count">{surahCountText(response.surahCount)}</strong>
                  {hasTypes ? ` ضمن الأنواع: ${typeNames}` : ''}
                  {isContains ? ' (مطابقة الاحتواء)' : ''}
                  {response.touchesBasmalah ? ' (بما في ذلك البسملة)' : ''}
                </>
              ) : (
                <>
                  {`ترد كلمات من الأنواع: ${typeNames} `}
                  <strong className="summary-count">{occurrenceCountText(response.occurrences)}</strong>
                  {' في '}
                  <strong className="summary-count">{ayahCountText(response.total)}</strong>
                  {' موزعة على '}
                  <strong className="summary-count">{surahCountText(response.surahCount)}</strong>
                </>
              )}
            </p>
              <div className="summary-actions">
                {isContains && <span className="norm-chip">المطابقة: احتواء</span>}
                {hasTypes && <span className="norm-chip">الأنواع: {typeNames}</span>}
              </div>
            </div>

            <div className="results-list">
              {visibleGroups.map((group) => (
                <Fold
                  key={group.surahNumber}
                  defaultOpen
                  title={`سورة ${group.surahName}`}
                >
                  {group.results.map(({ ayah }) => {
                    const openThisAyah = () =>
                      onOpenAyah(ayah.surahNumber, ayah.ayahNumber, response.terms[0] ?? trimmedQuery);
                    return (
                      <article
                        key={`${ayah.surahNumber}:${ayah.ayahNumber}`}
                        className="result-row"
                        onClick={openThisAyah}
                      >
                        <p className="result-text">
                          <HighlightedText
                            text={ayah.text}
                            simple={ayah.simple}
                            terms={response.terms}
                            searchOptions={searchOptions}
                          />
                        </p>
                        <div className="result-side">
                          <span className="result-ayah-no">الآية {formatNumber(ayah.ayahNumber)}</span>
                        </div>
                      </article>
                    );
                  })}
                </Fold>
              ))}
            </div>

            {hasMoreGroups && (
              <div className="load-more-wrap">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setVisibleGroupCount((count) => nextGroupEnd(groups, count))}
                >
                  عرض المزيد من النتائج
                  <span>(بقي {formatNumber(response.total - visibleAyahCount)})</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <aside className="search-rules card misc-card" aria-label="قواعد البحث">
        <div className="search-rules-head">
          <h2>كيف يعمل البحث؟</h2>
          <button type="button" className="soft-btn search-options-btn" onClick={onOpenSettings}>
            <SettingsIcon size={16} />
            خيارات البحث
          </button>
        </div>
        <div className="fold-stack">
          <Fold
            sticky
            title="الخيارات الحالية"
            open={openRule === 'current'}
            onToggle={() => toggleRule('current')}
          >
            <p className="search-options-current misc-lead">
              المطابقة: {isContains ? 'احتواء (أي جزء من الكلمة)' : 'تامة (الكلمة وصورها الصرفية)'} · الأنواع:{' '}
              {hasTypes ? typeNames : 'كل الكلمات'}
            </p>
          </Fold>

          <Fold
            sticky
            title="المستبعد"
            meta={hasExclusions ? `${excludedRules.length} مستبعد` : 'لا شيء'}
            open={openRule === 'excluded'}
            onToggle={() => toggleRule('excluded')}
          >
            {hasExclusions ? (
              <p className="misc-lead">{excludeNames}</p>
            ) : (
              <p className="misc-lead">لا توجد كلمات مستبعدة.</p>
            )}
          </Fold>

          <Fold
            sticky
            title="قواعد التطبّيع والصرف"
            open={openRule === 'rules'}
            onToggle={() => toggleRule('rules')}
          >
            <p className="misc-lead">
              يتجاهل البحث التشكيل وعلامات الوقف، ويوحّد الألف (أ إ آ ← ا)، والتاء المربوطة (ة ← ه)،
              والياء (ى ئ ← ي)، والهمزات (ؤ ← و، وتُحذف الهمزة المفردة). يطابق البحث الكلمة نفسها أو
              صورها بعد تجريد السوابق واللواحق حسب جدولي قواعد الصرف والاستثناءات: فيطابق «من» مثلًا
              «ومن» و«منهم»، ولا يطابق «الرحمن» لأن «الرح» ليست سابقة. وفي المطابقة التامة لا يطابق البحث
              أجزاءً عشوائية من الكلمة، أما مطابقة الاحتواء فتطابق أي جزء من الكلمة. ويمكنك من الإعدادات
              تحديد أنواع الكلمات المطلوبة. ويقبل عدة كلمات فيبحث عن آية تحتويها جميعًا. كما يجرّد السوابق واللواحق مثل
              «كتابهم» و«مؤمنات»، ويربط جموع التكسير بأصولها مثل «قلوب» مع «قلب»، ويمنع المطابقات الخاطئة
              مثل «جهنم» مع «هم». ويضيف البحث قواعد ناقصة: حروف المضارعة (ي ت أ ن) مثل «يعلم» ←
              «علم»، وواو الجماعة مثل «قالوا» ← «قال»، وياء المتكلم مثل «ربي» ← «رب»، والصيغ المدغمة
              مثل «منا» ← «من».
            </p>
          </Fold>

          <Fold
            sticky
            title="طريقة الحساب"
            open={openRule === 'how'}
            onToggle={() => toggleRule('how')}
          >
            <p className="misc-lead">
              يُقسَّم النص إلى كلمات، ثم يُحذف التشكيل وعلامات الوقف، وتُطبَّع الحروف بنفس قواعد البحث:
              الألف (أ إ آ ← ا)، والتاء المربوطة (ة ← ه)، والياء (ى ئ ← ي)، والهمزات (ؤ ← و،
              وتُحذف الهمزة المفردة). تظهر الكلمات هنا بشكلها المطبع، مثل: «الصلاة» ← «الصلاه».
            </p>
            <p className="misc-lead">
              يعرض جدول «أكثر الكلمات تكرارًا» الكلمات الأساسية مجموعةً بقواعد البحث نفسها: تُجمع
              الكلمة مع الكلمات الملحقة بها مثل «بالرحمن» و«للرحمن»، وتُطوى الأشكال الملحقة مثل «ومن»
              و«منهم» و«منا» تحت كلمتها الأساسية «من». لذلك يطابق العدد في كل صف عدد نتائج البحث
              للكلمة نفسها، وتظهر الأشكال المحتسبة في بطاقة الكلمة.
            </p>
            <p className="misc-lead">
              ويستخدم البحث جداول قواعد الصرف والاستثناءات عند جمع الملحقات والملاحق وجموع التكسير،
              ولا يعدّ أجزاءً عشوائية من الكلمة: فكلمة «من» تجمع «ومن» و«منهم» ولا تجمع «الرحمن».
              وتُستعمل القواعد نفسها في البحث والإحصاء، ومنها حروف المضارعة وواو الجماعة وياء المتكلم
              والصيغ المدغمة، فيبقى العدد مطابقًا لنتائج البحث.
            </p>
          </Fold>
        </div>
      </aside>
    </section>
  );
}
