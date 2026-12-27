import { useCallback, useEffect, useMemo, useState } from 'react';
import { IMAMS, IMAMS_INTRO, PROPHET_BIO } from '../data/misc';
import riwayatData from '../data/riwayat_20.json';
import tajweedBookData from '../data/riwayatTajweed20.json';
import islamicHistoryData from '../data/islamicHistory12.json';
import qurraData from '../data/qurra_and_narrators_20.json';
import fiqhEncyclopediaData from '../data/fiqhEncyclopedia.json';
import marajiBiosData from '../data/marajiBios.json';
import { formatNumber } from '../lib/arabic';
import { getHighlightRanges, normalizeArabic } from '../lib/mafatih';
import { afterRender } from '../lib/scroll';
import { DownloadIcon, ChevronRightIcon } from '../components/Icons';
import { describeBookError, loadBookFile } from '../lib/remoteBooks';
import { Fold } from '../components/Fold';
import { useBookSearch } from '../lib/useBookSearch';
import { BookSearchRow } from '../components/BookSearchRow';

/** Text with **bold** parts. */
function RichText({ text, query = '' }: { text: string; query?: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, index) => {
        const isBold = part.length > 4 && part.startsWith('**') && part.endsWith('**');
        const content = isBold ? part.slice(2, -2) : part;
        const highlighted = query.trim() ? highlightText(content, query) : content;
        return isBold ? (
          <strong key={index}>{highlighted}</strong>
        ) : (
          <span key={index}>{highlighted}</span>
        );
      })}
    </>
  );
}

function highlightText(text: string, q: string): React.ReactNode {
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
}

/* ---------- السير الشريفة: stacked accordion ---------- */

const prophetStageTextCache = new WeakMap<object, string>();
const historyStageTextCache = new WeakMap<object, string>();

export function filterProphetStages(query: string) {
  const folded = query.trim().toLowerCase();
  if (!folded) return PROPHET_BIO.stages;
  return PROPHET_BIO.stages.filter((stage) => {
    let text = prophetStageTextCache.get(stage);
    if (text === undefined) {
      text = (stage.title + ' ' + stage.points.map((point) => point.lead + ' ' + point.text).join(' ')).toLowerCase();
      prophetStageTextCache.set(stage, text);
    }
    return text.includes(folded);
  });
}

export function filterHistoryStages(query: string) {
  const folded = query.trim().toLowerCase();
  if (!folded) return HISTORY_BOOK.stages;
  return HISTORY_BOOK.stages.filter((stage) => {
    let text = historyStageTextCache.get(stage);
    if (text === undefined) {
      text = (
        stage.stage_title +
        ' ' +
        stage.sections
          .map((section) => section.section_title + ' ' + section.items.map((item) => item.heading + ' ' + item.details).join(' '))
          .join(' ')
      ).toLowerCase();
      historyStageTextCache.set(stage, text);
    }
    return text.includes(folded);
  });
}

export function ProphetPanel({ title, onBack }: { title?: string; onBack?: () => void } = {}) {
  const [openId, setOpenId] = useState<string | null>('card');
  const search = useBookSearch();
  const searchQuery = search.query;
  const resultIndex = search.resultIndex;
  const [openStageIndex, setOpenStageIndex] = useState<number | null>(null);
  const [highlightTerm, setHighlightTerm] = useState('');
  const activeQuery = searchQuery || highlightTerm;
  useEffect(() => { setOpenStageIndex(null); }, [searchQuery]);
  const toggle = useCallback((id: string) => {
    setOpenId((current) => (current === id ? null : id));
  }, []);
  const hasQuery = searchQuery.trim().length > 0;
  const filteredStages = useMemo(
    () => (hasQuery ? filterProphetStages(searchQuery) : PROPHET_BIO.stages),
    [hasQuery, searchQuery],
  );
  const resultTotal = hasQuery ? filteredStages.length : 0;
  useEffect(() => {
    try {
      const raw = localStorage.getItem('elquraanelkareem:prophet:open');
      if (raw) {
        const parsed = JSON.parse(raw);
        const stageIndex = Number(parsed?.stageIndex);
        const term = String(parsed?.term ?? '');
        if (Number.isFinite(stageIndex)) {
          const stage = PROPHET_BIO.stages[stageIndex];
          const filtered = filterProphetStages('');
          const idx = stage ? filtered.findIndex((st) => st === stage) : -1;
          setOpenId('stages');
          if (idx >= 0) setOpenStageIndex(idx);
          if (term) { setHighlightTerm(term); search.reset(); }
          else setHighlightTerm('');
          afterRender(() => document.getElementById(`prophet-stage-${idx >= 0 ? idx : 0}`)?.scrollIntoView({ behavior: 'auto', block: 'start' }));
        }
        localStorage.removeItem('elquraanelkareem:prophet:open');
      }
    } catch (err) { console.warn(err); }
  }, []);
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent).detail as any;
      if (!detail || detail.tab !== 'prophet') return;
      const stageIndex = Number(detail.stageIndex);
      const term = String(detail.term ?? '');
      if (!Number.isFinite(stageIndex)) return;
      const stage = PROPHET_BIO.stages[stageIndex];
      const filtered = filterProphetStages('');
      const idx = stage ? filtered.findIndex((st) => st === stage) : -1;
      setOpenId('stages');
      if (idx >= 0) setOpenStageIndex(idx);
      if (term) { setHighlightTerm(term); search.reset(); }
      else setHighlightTerm('');
      afterRender(() => document.getElementById(`prophet-stage-${idx >= 0 ? idx : 0}`)?.scrollIntoView({ behavior: 'auto', block: 'start' }));
    };
    window.addEventListener('elquraanelkareem:open-book', handler);
    return () => window.removeEventListener('elquraanelkareem:open-book', handler);
  }, []);

  return (
    <>
      <section className="tafsir-sticky-nav" aria-label="السير الشريفة">
        <header className="book-page-header">
          {onBack && (
            <button type="button" className="book-corner-btn book-back-btn" onClick={onBack} aria-label="رجوع">
              <ChevronRightIcon size={18} />
            </button>
          )}
          {title && <h2 className="book-page-title">{title}</h2>}
        </header>
        <BookSearchRow
          draft={search.draft}
          onDraftChange={(value) => { setHighlightTerm(''); search.changeDraft(value); }}
          onSearch={() => { setOpenStageIndex(null); search.startSearch(); }}
          onPrev={() => search.goPrev(resultTotal, (next) => {
            setOpenId('stages');
            setOpenStageIndex(next);
            afterRender(() => document.getElementById(`prophet-stage-${next}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
          })}
          onNext={() => search.goNext(resultTotal, (next) => {
            setOpenId('stages');
            setOpenStageIndex(next);
            afterRender(() => document.getElementById(`prophet-stage-${next}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
          })}
          resultIndex={resultIndex}
          total={resultTotal}
        />
        <label className="tafsir-book-jump" aria-label="انتقال">
          <span className="tafsir-jump-label">انتقال:</span>
          <select
            className="surah-select"
            value={openId ?? ''}
            onChange={(event) => setOpenId(event.target.value || null)}
          >
            <option value="" disabled>اختر قسم</option>
            <option value="card">{PROPHET_BIO.cardTitle}</option>
            <option value="stages">{PROPHET_BIO.stagesTitle}</option>
            <option value="imams">الأئمة الاثنا عشر</option>
            <option value="traits">{PROPHET_BIO.traitsTitle}</option>
            <option value="sources">{PROPHET_BIO.sourcesTitle}</option>
          </select>
        </label>
      </section>
    <article className="card misc-card">
      <h3 className="fiqh-block-title tajweed-desc">{PROPHET_BIO.intro}</h3>

      <div className="fold-stack">
        <Fold
          sticky
          title={PROPHET_BIO.cardTitle}
          open={openId === 'card'}
          onToggle={() => toggle('card')}
        >
          <dl className="prophet-card-grid">
            {PROPHET_BIO.card.map((fact) => (
              <div key={fact.label} className="prophet-fact">
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        </Fold>

        <Fold
          sticky
          title={PROPHET_BIO.stagesTitle}
          meta={`${formatNumber(PROPHET_BIO.stages.length)} مراحل`}
          open={openId === 'stages'}
          onToggle={() => toggle('stages')}
        >
          <div className="fold-stack fold-stack-sub">
            {filteredStages.map((stage, index) => (
              <div key={stage.title} id={`prophet-stage-${index}`}>
                <Fold nested title={highlightText(stage.title, activeQuery)} open={openStageIndex === null ? index === 0 : openStageIndex === index} onToggle={() => setOpenStageIndex((cur) => (cur === index ? null : index))}>
                  <ul className="prophet-points">
                    {stage.points.map((point) => (
                      <li key={point.lead}>
                        <strong>{highlightText(point.lead, activeQuery)}:</strong> {highlightText(point.text, activeQuery)}
                      </li>
                    ))}
                  </ul>
                </Fold>
              </div>
            ))}
          </div>
        </Fold>

        <Fold
          sticky
          title="الأئمة الاثنا عشر"
          meta={`${formatNumber(IMAMS.length)} أئمة`}
          open={openId === 'imams'}
          onToggle={() => toggle('imams')}
        >
          <p className="misc-lead misc-imams-intro">{IMAMS_INTRO}</p>
          <div className="fold-stack fold-stack-sub">
            {IMAMS.map((imam) => (
              <Fold
                key={imam.n}
                nested
                title={
                  <>
                    <span className="imam-no">{formatNumber(imam.n)}</span>
                    {imam.name}
                  </>
                }
              >
                <dl className="imam-meta">
                  <div>
                    <dt>الكنية واللقب</dt>
                    <dd>{imam.kunya}</dd>
                  </div>
                  <div>
                    <dt>{imam.lifeLabel}</dt>
                    <dd>{imam.life}</dd>
                  </div>
                </dl>
                <p className="imam-bio">
                  <strong>السيرة:</strong> {imam.bio}
                </p>
                {imam.deputies && (
                  <div className="imam-deputies">
                    <p className="imam-deputies-title">
                      <strong>{imam.deputiesTitle}</strong>
                    </p>
                    <ol className="imam-deputies-list">
                      {imam.deputies.map((deputy) => (
                        <li key={deputy.name}>
                          <strong>{deputy.name}</strong>
                          <span className="imam-deputy-period">فترة السفارة: {deputy.period}</span>
                          <p>{deputy.bio}</p>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </Fold>
            ))}
          </div>
        </Fold>

        <Fold
          sticky
          title={PROPHET_BIO.traitsTitle}
          open={openId === 'traits'}
          onToggle={() => toggle('traits')}
        >
          <ul className="prophet-points">
            {PROPHET_BIO.traits.map((trait) => (
              <li key={trait.lead}>
                <strong>{trait.lead}:</strong> {trait.text}
              </li>
            ))}
          </ul>
        </Fold>

        <Fold
          sticky
          title={PROPHET_BIO.sourcesTitle}
          open={openId === 'sources'}
          onToggle={() => toggle('sources')}
        >
          <p className="prophet-sources">{PROPHET_BIO.sources}</p>
        </Fold>
      </div>
    </article>
    </>
  );
}

/* ---------- التاريخ الإسلامي: stacked accordion ---------- */

interface HistoryItem {
  heading: string;
  details: string;
}

interface HistorySection {
  section_title: string;
  items: HistoryItem[];
}

interface HistoryStage {
  stage_number: number;
  stage_title: string;
  sections: HistorySection[];
}

interface HistoryTimelineRow {
  era: string;
  figure: string;
  rulers: string;
  milestones: string;
}

const HISTORY_BOOK = islamicHistoryData as {
  title: string;
  subtitle: string;
  sources: string[];
  stages: HistoryStage[];
  comparative_timeline: HistoryTimelineRow[];
};

export function HistoryPanel({ title, onBack }: { title?: string; onBack?: () => void } = {}) {
  const [openId, setOpenId] = useState<string | null>('stage-1');
  const search = useBookSearch();
  const searchQuery = search.query;
  const resultIndex = search.resultIndex;
  const [highlightTerm, setHighlightTerm] = useState('');
  const activeQuery = searchQuery || highlightTerm;
  const toggle = useCallback((id: string) => {
    setOpenId((current) => (current === id ? null : id));
  }, []);
  const hasQuery = searchQuery.trim().length > 0;
  const filteredStages = useMemo(
    () => (hasQuery ? filterHistoryStages(searchQuery) : HISTORY_BOOK.stages),
    [hasQuery, searchQuery],
  );
  const resultTotal = hasQuery ? filteredStages.length : 0;
  useEffect(() => {
    try {
      const raw = localStorage.getItem('elquraanelkareem:history:open');
      if (raw) {
        const parsed = JSON.parse(raw);
        const stageNumber = Number(parsed?.stageNumber);
        const term = String(parsed?.term ?? '');
        if (Number.isFinite(stageNumber)) {
          const filtered = filterHistoryStages('');
          const idx = filtered.findIndex((st) => st.stage_number === stageNumber);
          if (idx >= 0) setOpenId(`stage-${filtered[idx].stage_number}`);
          else setOpenId(`stage-${stageNumber}`);
          if (term) { setHighlightTerm(term); search.reset(); }
          else setHighlightTerm('');
          afterRender(() => document.getElementById(`history-stage-${idx >= 0 ? idx : 0}`)?.scrollIntoView({ behavior: 'auto', block: 'start' }));
        }
        localStorage.removeItem('elquraanelkareem:history:open');
      }
    } catch (err) { console.warn(err); }
  }, []);
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent).detail as any;
      if (!detail || detail.tab !== 'history') return;
      const stageNumber = Number(detail.stageNumber);
      const term = String(detail.term ?? '');
      if (!Number.isFinite(stageNumber)) return;
      const filtered = filterHistoryStages('');
      const idx = filtered.findIndex((st) => st.stage_number === stageNumber);
      if (idx >= 0) setOpenId(`stage-${filtered[idx].stage_number}`);
      else setOpenId(`stage-${stageNumber}`);
      if (term) { setHighlightTerm(term); search.reset(); }
      else setHighlightTerm('');
      afterRender(() => document.getElementById(`history-stage-${idx >= 0 ? idx : 0}`)?.scrollIntoView({ behavior: 'auto', block: 'start' }));
    };
    window.addEventListener('elquraanelkareem:open-book', handler);
    return () => window.removeEventListener('elquraanelkareem:open-book', handler);
  }, []);
  useEffect(() => {
    if (hasQuery && filteredStages.length > 0) setOpenId(`stage-${filteredStages[0].stage_number}`);
  }, [hasQuery, filteredStages]);

  return (
    <>
      <section className="tafsir-sticky-nav" aria-label="التاريخ الإسلامي">
        <header className="book-page-header">
          {onBack && (
            <button type="button" className="book-corner-btn book-back-btn" onClick={onBack} aria-label="رجوع">
              <ChevronRightIcon size={18} />
            </button>
          )}
          {title && <h2 className="book-page-title">{title}</h2>}
        </header>
        <BookSearchRow
          draft={search.draft}
          onDraftChange={(value) => { setHighlightTerm(''); search.changeDraft(value); }}
          onSearch={() => { search.startSearch(); }}
          onPrev={() => search.goPrev(resultTotal, (next) => {
            setOpenId(`stage-${filteredStages[next].stage_number}`);
            afterRender(() => document.getElementById(`history-stage-${next}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
          })}
          onNext={() => search.goNext(resultTotal, (next) => {
            setOpenId(`stage-${filteredStages[next].stage_number}`);
            afterRender(() => document.getElementById(`history-stage-${next}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
          })}
          resultIndex={resultIndex}
          total={resultTotal}
        />
        <label className="tafsir-book-jump" aria-label="انتقال">
          <span className="tafsir-jump-label">انتقال:</span>
          <select
            className="surah-select"
            value={openId ?? ''}
            onChange={(event) => setOpenId(event.target.value || null)}
          >
            <option value="" disabled>اختر مرحلة</option>
            {HISTORY_BOOK.stages.map((stage) => (
              <option key={stage.stage_number} value={`stage-${stage.stage_number}`}>
                {stage.stage_title}
              </option>
            ))}
          </select>
        </label>
      </section>
    <article className="card misc-card">
      <h3 className="fiqh-block-title tajweed-desc">{HISTORY_BOOK.subtitle}</h3>

      <div className="fold-stack">
        {filteredStages.map((stage, stageIndex) => {
          const key = `stage-${stage.stage_number}`;
          return (
            <div key={key} id={`history-stage-${stageIndex}`}>
              <Fold
                sticky
                title={highlightText(stage.stage_title, activeQuery)}
                meta={`${formatNumber(stage.sections.length)} أقسام`}
                open={openId === key}
                onToggle={() => toggle(key)}
              >
                <div className="fold-stack fold-stack-sub">
                  {stage.sections.map((section, sectionIndex) => (
                    <Fold
                      key={section.section_title}
                      nested
                      title={highlightText(section.section_title, activeQuery)}
                      defaultOpen={stageIndex === 0 && sectionIndex === 0}
                    >
                      <ul className="prophet-points">
                        {section.items.map((item) => (
                          <li key={item.heading}>
                            <strong>{highlightText(item.heading, activeQuery)}:</strong> {highlightText(item.details, activeQuery)}
                          </li>
                        ))}
                      </ul>
                    </Fold>
                  ))}
                </div>
              </Fold>
            </div>
          );
        })}

        <Fold
          sticky
          title="الخط الزمني المقارن"
          meta={`${formatNumber(HISTORY_BOOK.comparative_timeline.length)} حقبة`}
          open={openId === 'timeline'}
          onToggle={() => toggle('timeline')}
        >
          <div className="fold-stack fold-stack-sub">
            {HISTORY_BOOK.comparative_timeline.map((row) => (
              <Fold key={row.era} nested title={`${row.era} — ${row.figure}`}>
                <dl className="imam-meta">
                  <div>
                    <dt>الحكام</dt>
                    <dd>{row.rulers}</dd>
                  </div>
                </dl>
                <p className="imam-bio">
                  <strong>المحطات:</strong> {row.milestones}
                </p>
              </Fold>
            ))}
          </div>
        </Fold>

        <Fold
          sticky
          title="المصادر"
          open={openId === 'sources'}
          onToggle={() => toggle('sources')}
        >
          <p className="prophet-sources">{HISTORY_BOOK.sources.join('، ')}</p>
        </Fold>
      </div>
    </article>
    </>
  );
}

/* ---------- أحكام التجويد: body per riwayah ---------- */

interface TajweedRule {
  rule: string;
  letters?: string | string[];
  mnemonic?: string;
  definition?: string;
  examples?: string[];
}

interface TajweedChapter {
  chapter_number: number;
  chapter_title: string;
  content?: string | string[] | { opening_modes?: string[]; notes?: string };
  rules?: TajweedRule[];
}

interface TajweedBookRiwayah {
  id: number;
  riwayah: string;
  reciter: string;
  narrator: string;
  chapters: TajweedChapter[];
}

const TAJWEED_BOOK = tajweedBookData as {
  title: string;
  description: string;
  riwayat: TajweedBookRiwayah[];
};

function TajweedChapterView({ chapter, query = '' }: { chapter: TajweedChapter; query?: string }) {
  const { content, rules } = chapter;
  return (
    <section className="tajweed-chapter">
      {typeof content === 'string' && <p className="tajweed-paragraph">{highlightText(content, query)}</p>}
      {Array.isArray(content) && (
        <ul className="tajweed-list">
          {content.map((item, index) => (
            <li key={index}>{highlightText(item, query)}</li>
          ))}
        </ul>
      )}
      {content && typeof content === 'object' && !Array.isArray(content) && (
        <>
          {content.opening_modes && (
            <ul className="tajweed-list">
              {content.opening_modes.map((mode, index) => (
                <li key={index}>{mode}</li>
              ))}
            </ul>
          )}
          {content.notes && <p className="tajweed-note">{highlightText(content.notes, query)}</p>}
        </>
      )}
      {rules?.map((rule, index) => (
        <div className="tajweed-rule" key={index}>
          <h4 className="tajweed-subheading">{highlightText(rule.rule, query)}</h4>
          {rule.letters && (
            <p className="tajweed-paragraph">
              <strong>الحروف: </strong>
              {highlightText(Array.isArray(rule.letters) ? rule.letters.join('، ') : rule.letters, query)}
            </p>
          )}
          {rule.mnemonic && (
            <p className="tajweed-paragraph">
              <strong>المجموعة: </strong>
              {highlightText(rule.mnemonic, query)}
            </p>
          )}
          {rule.definition && <p className="tajweed-paragraph">{highlightText(rule.definition, query)}</p>}
          {rule.examples && (
            <p className="tajweed-paragraph">
              <strong>الأمثلة: </strong>
              {highlightText(rule.examples.join('، '), query)}
            </p>
          )}
        </div>
      ))}
    </section>
  );
}

export function tajweedChapterText(chapter: any): string {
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
  return parts.filter(Boolean).join(' ');
}

const tajweedNormCache = new WeakMap<object, string>();

export function filterTajweedChapters(book: any, query: string) {
  const folded = normalizeArabic(query.trim()).text;
  const chapters = book?.chapters ?? [];
  if (folded.length < 2) return chapters;
  return chapters.filter((chapter: any) => {
    let norm = tajweedNormCache.get(chapter);
    if (norm === undefined) {
      norm = normalizeArabic(tajweedChapterText(chapter)).text;
      tajweedNormCache.set(chapter, norm);
    }
    return norm.includes(folded);
  });
}

export function TajweedPanel({ title, onBack }: { title?: string; onBack?: () => void } = {}) {
  const riwayat = riwayatData.riwayat as {
    riwayah_id: number;
    riwayah_name: string;
    narrator: string;
    reciter: string;
    reciter_id: number;
    category: string;
  }[];
  const qurra = qurraData.qurra as {
    reciter_id: number;
    reciter_name: string;
    reciter_full_name: string;
    reciter_country: string;
    reciter_death_ah: number;
    category: string;
    narrators: {
      riwayah_id: number;
      riwayah_title: string;
      narrator_name: string;
      narrator_full_name: string;
      narrator_country: string;
      narrator_death_ah: number;
    }[];
  }[];

  const [riwayahId, setRiwayahId] = useState<number>(riwayat[0]?.riwayah_id ?? 1);
  const [openChapterId, setOpenChapterId] = useState<string | null>('chapter-1');
  const search = useBookSearch();
  const searchQuery = search.query;
  const resultIndex = search.resultIndex;
  const [highlightTerm, setHighlightTerm] = useState('');
  const activeQuery = searchQuery || highlightTerm;
  useEffect(() => { search.setResultIndex(0); }, [riwayahId]);
  const [tajweedDownloading, setTajweedDownloading] = useState(false);
  const [tajweedDownloadMessage, setTajweedDownloadMessage] = useState<string | null>(null);
  const [tajweedDownloadError, setTajweedDownloadError] = useState<string | null>(null);
  const downloadTajweedBook = async () => {
    setTajweedDownloading(true);
    setTajweedDownloadMessage(null);
    setTajweedDownloadError(null);
    try {
      await loadBookFile('tajweed/riwayatTajweed20.json');
      await loadBookFile('tajweed/riwayat_20.json');
      await loadBookFile('tajweed/qurra_and_narrators_20.json');
      setTajweedDownloadMessage('تم تنزيل الكتاب وحفظه للاستخدام دون إنترنت.');
    } catch (err) {
      const message = describeBookError(err);
      setTajweedDownloadError(message === 'TIMEOUT' ? 'انتهت مهلة الاتصال. تحقق من الإنترنت وأعد المحاولة.' : message);
    } finally {
      setTajweedDownloading(false);
    }
  };
  const toggleChapter = useCallback((id: string) => {
    setOpenChapterId((current) => (current === id ? null : id));
  }, []);
  const selectedRiwayah = riwayat.find((item) => item.riwayah_id === riwayahId) ?? riwayat[0];
  const selectedQari = qurra.find((item) => item.reciter_id === selectedRiwayah?.reciter_id);
  const selectedNarrator = selectedQari?.narrators.find(
    (item) => item.riwayah_id === selectedRiwayah?.riwayah_id,
  );
  const selectedBook = TAJWEED_BOOK.riwayat.find((item) => item.id === riwayahId) ?? TAJWEED_BOOK.riwayat[0];
  const hasQuery = searchQuery.trim().length > 0;
  const filteredChapters = useMemo(() => filterTajweedChapters(selectedBook, searchQuery), [selectedBook, searchQuery]);
  const resultTotal = hasQuery ? filteredChapters.length : 0;
  useEffect(() => {
    if (hasQuery && filteredChapters.length > 0) setOpenChapterId(`chapter-${filteredChapters[0].chapter_number}`);
  }, [searchQuery]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('elquraanelkareem:tajweed:open');
      if (raw) {
        const parsed = JSON.parse(raw);
        const chapterNumber = Number(parsed?.chapterNumber);
        const term = String(parsed?.term ?? '');
        if (Number.isFinite(chapterNumber)) {
          setOpenChapterId(`chapter-${chapterNumber}`);
          setHighlightTerm(term);
          search.reset();
          const idx = (selectedBook?.chapters ?? []).findIndex((c: any) => c.chapter_number === chapterNumber);
          if (idx >= 0) {
            afterRender(() => { document.getElementById(`tajweed-chapter-${idx}`)?.scrollIntoView({ behavior: 'auto', block: 'start' }); });
          }
        }
        localStorage.removeItem('elquraanelkareem:tajweed:open');
      }
    } catch (err) {
      console.warn(err);
    }
  }, []);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent).detail as any;
      if (!detail || detail.tab !== 'tajweed') return;
      const chapterNumber = Number(detail.chapterNumber);
      if (!Number.isFinite(chapterNumber)) return;
      const term = String(detail.term ?? '');
      setOpenChapterId(`chapter-${chapterNumber}`);
      setHighlightTerm(term);
      const idx = (selectedBook?.chapters ?? []).findIndex((c: any) => c.chapter_number === chapterNumber);
      if (idx >= 0) {
        afterRender(() => { document.getElementById(`tajweed-chapter-${idx}`)?.scrollIntoView({ behavior: 'auto', block: 'start' }); });
      }
    };
    window.addEventListener('elquraanelkareem:open-book', handler);
    return () => window.removeEventListener('elquraanelkareem:open-book', handler);
  }, [selectedBook]);

  return (
    <>
      <section className="tajweed-sticky-nav" aria-label="البحث والانتقال في التجويد">
      <header className="book-page-header">
        {onBack && (
          <button type="button" className="book-corner-btn book-back-btn" onClick={onBack} aria-label="رجوع">
            <ChevronRightIcon size={18} />
          </button>
        )}
        {title && <h2 className="book-page-title">{title}</h2>}
        {!tajweedDownloadMessage || tajweedDownloadError ? (
          <button
            type="button"
            className="book-corner-btn book-download-btn"
            disabled={tajweedDownloading}
            onClick={downloadTajweedBook}
            aria-label="تنزيل الكتاب"
          >
            <DownloadIcon size={18} />
          </button>
        ) : null}
      </header>
      <h3 className="fiqh-block-title tajweed-desc">{TAJWEED_BOOK.description}</h3>
      <div className="tajweed-riwayah">
        <label htmlFor="tajweed-riwayah-select" className="fiqh-block-title">
          الرواية:
        </label>
        <div className="select-wrap">
          <select
            id="tajweed-riwayah-select"
            className="surah-select"
            value={riwayahId}
            onChange={(event) => {
              setRiwayahId(Number(event.target.value));
              setOpenChapterId('chapter-1');
            }}
          >
            {riwayat.map((item) => (
              <option key={item.riwayah_id} value={item.riwayah_id}>
                {item.riwayah_name}
              </option>
            ))}
          </select>
          </div>
      </div>

        <BookSearchRow
          draft={search.draft}
          onDraftChange={(value) => { setHighlightTerm(''); search.changeDraft(value); }}
          onSearch={() => { search.startSearch(); }}
          onPrev={() => search.goPrev(resultTotal, (next) => {
            setOpenChapterId(`chapter-${filteredChapters[next].chapter_number}`);
            afterRender(() => document.getElementById(`tajweed-chapter-${next}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
          })}
          onNext={() => search.goNext(resultTotal, (next) => {
            setOpenChapterId(`chapter-${filteredChapters[next].chapter_number}`);
            afterRender(() => document.getElementById(`tajweed-chapter-${next}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
          })}
          resultIndex={resultIndex}
          total={resultTotal}
        />

      </section>
      <article className="card misc-card tajweed-card">
      {tajweedDownloadMessage && (
        <p className="mafatih-search-hint app-instruction">{tajweedDownloadMessage}</p>
      )}
      {tajweedDownloadError && (
        <p className="mafatih-search-hint app-instruction">{tajweedDownloadError}</p>
      )}

      {selectedBook && (
        <div className="tajweed-book">
          <div className="fold-stack">
            <Fold title="القارئ و الراوي">
              <section className="fiqh-bio" aria-labelledby="tajweed-qari-title">
                <h3 className="fiqh-block-title" id="tajweed-qari-title">القارئ</h3>
                <p className="fiqh-bio-text">
                  <strong>{selectedQari?.reciter_name}</strong>
                  {selectedQari?.reciter_full_name ? ` — ${selectedQari.reciter_full_name}` : ''}
                </p>
                <p className="fiqh-bio-text">
                  البلد: {selectedQari?.reciter_country} — الوفاة: {selectedQari?.reciter_death_ah} هـ
                </p>
                <p className="fiqh-bio-text">الفئة: {selectedQari?.category}</p>
              </section>
              <section className="fiqh-bio" aria-labelledby="tajweed-narrator-title">
                <h3 className="fiqh-block-title" id="tajweed-narrator-title">الراوي</h3>
                <p className="fiqh-bio-text">
                  <strong>{selectedNarrator?.narrator_name}</strong>
                  {selectedNarrator?.narrator_full_name ? ` — ${selectedNarrator.narrator_full_name}` : ''}
                </p>
                <p className="fiqh-bio-text">
                  البلد: {selectedNarrator?.narrator_country} — الوفاة: {selectedNarrator?.narrator_death_ah} هـ
                </p>
                <p className="fiqh-bio-text">الرواية: {selectedRiwayah?.riwayah_name}</p>
              </section>
            </Fold>
            {(hasQuery ? filteredChapters : selectedBook.chapters).map((chapter: any, index: number) => {
              const key = `chapter-${chapter.chapter_number}`;
              return (
                <div key={key} id={`tajweed-chapter-${index}`}>
                  <Fold
                    sticky
                    title={highlightText(chapter.chapter_title, activeQuery)}
                    open={openChapterId === key}
                    onToggle={() => toggleChapter(key)}
                    defaultOpen={index === 0}
                  >
                    <TajweedChapterView chapter={chapter} query={activeQuery} />
                  </Fold>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </article>
  </>
  );
}

/* ---------- الفقه: stacked accordion ---------- */

const FIQH_ENCYCLOPEDIA = fiqhEncyclopediaData as {
  maraji: {
    id: number;
    full_title: string;
    name: string;
    prayer: string;
    status: string;
    sections: {
      section_number: number;
      section_label: string;
      section_title: string;
      declared_books_count: number;
      books: {
        book_number: number;
        book_title: string;
        chapters: { chapter_title: string; ruling_summary: string }[];
      }[];
    }[];
    comparison_table: {
      caption: string;
      columns: string[];
      rows: {
        issue_or_chapter: string;
        marja_opinion: string;
        khamenei_opinion_or_nature: string;
      }[];
    };
  }[];
};

const FIQH_SEARCH_INDEX = FIQH_ENCYCLOPEDIA.maraji.map((marja) => ({
  marja,
  nameNorm: normalizeArabic(marja.name).text,
  sections: marja.sections.map((section) => ({
    section,
    textNorm: normalizeArabic(
      [
        section.section_label,
        section.section_title,
        ...section.books.flatMap((book) => [
          book.book_title,
          ...book.chapters.flatMap((chapter) => [chapter.chapter_title, chapter.ruling_summary]),
        ]),
      ].join(' '),
    ).text,
  })),
}));

type MarjaBioItem = {
  label: string;
  description: string;
  teachers?: Record<string, string[]>;
};

type MarjaBioSection = {
  title: string;
  description?: string;
  items?: MarjaBioItem[];
  works?: { title: string; details: string }[];
};

type MarjaBioScholar = {
  name: string;
  title: string;
  birth_hijri: string;
  birth_gregorian: number;
  birth_place: string;
  residence?: string;
  death_hijri?: string;
  death_gregorian?: number;
  death_place?: string;
  sections: MarjaBioSection[];
};

const MARAJI_BIOS = (marajiBiosData as { scholars: MarjaBioScholar[] }).scholars;

/** First page of each marja in the fiqh tab: the scholar's biography. */
function MarjaBioPage({ scholar, query = '' }: { scholar: MarjaBioScholar; query?: string }) {
  const facts: { label: string; value: string }[] = [
    {
      label: 'الميلاد',
      value: `${scholar.birth_hijri} (${scholar.birth_gregorian} م) — ${scholar.birth_place}`,
    },
  ];
  if (scholar.death_hijri) {
    facts.push({
      label: 'الوفاة',
      value: `${scholar.death_hijri} (${scholar.death_gregorian} م) — ${scholar.death_place}`,
    });
  }
  if (scholar.residence) {
    facts.push({ label: 'الإقامة', value: scholar.residence });
  }
  return (
    <div className="tafsir-bio">
      <header className="tafsir-bio-head">
        <h3 className="tafsir-bio-title">{highlightText(scholar.name, query)}</h3>
        {scholar.title && <p className="tafsir-bio-sub">{scholar.title}</p>}
      </header>
      <ul className="tafsir-bio-facts">
        {facts.map((fact) => (
          <li key={fact.label}>
            <span>{fact.label}: </span>
            {fact.value}
          </li>
        ))}
      </ul>
      {scholar.sections.map((section) => (
        <section key={section.title} className="tafsir-bio-section">
          <h4 className="tafsir-bio-section-title">{section.title}</h4>
          {section.description && <p className="tafsir-bio-text">{section.description}</p>}
          {section.items?.map((item) => (
            <div key={item.label} className="tafsir-bio-entry">
              <strong>{item.label}</strong>
              <p>{item.description}</p>
              {item.teachers &&
                Object.entries(item.teachers).map(([group, names]) => (
                  <div key={group}>
                    <strong>{group}</strong>
                    <ul className="tafsir-bio-list">
                      {names.map((name) => (
                        <li key={name}>{name}</li>
                      ))}
                    </ul>
                  </div>
                ))}
            </div>
          ))}
          {section.works && (
            <ul className="tafsir-bio-works">
              {section.works.map((work) => (
                <li key={work.title}>
                  <strong>{work.title}</strong>{' '}
                  <span>{work.details}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

export type FiqhTarget = { marjaId: number; sectionNumber?: number };

export function fiqhSearchResults(query: string): FiqhTarget[] {
  const folded = normalizeArabic(query.trim()).text;
  if (folded.length < 2) {
    return FIQH_ENCYCLOPEDIA.maraji.map((marja) => ({ marjaId: marja.id }));
  }
  const out: FiqhTarget[] = [];
  for (const entry of FIQH_SEARCH_INDEX) {
    if (entry.nameNorm.includes(folded)) {
      out.push({ marjaId: entry.marja.id });
    }
    for (const sectionEntry of entry.sections) {
      if (sectionEntry.textNorm.includes(folded)) {
        out.push({ marjaId: entry.marja.id, sectionNumber: sectionEntry.section.section_number });
      }
    }
  }
  return out;
}

export function FiqhPanel({ title, onBack }: { title?: string; onBack?: () => void } = {}) {
  const [selectedId, setSelectedId] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('elquraanelkareem:fiqh:selected');
      const id = raw ? Number(raw) : NaN;
      if (Number.isFinite(id) && FIQH_ENCYCLOPEDIA.maraji.some((m) => m.id === id)) return id;
    } catch (err) {
      console.warn(err);
    }
    return FIQH_ENCYCLOPEDIA.maraji[0]?.id ?? 1;
  });
  const [openId, setOpenId] = useState<string | null>('bio');
  const search = useBookSearch();
  const searchQuery = search.query;
  const resultIndex = search.resultIndex;
  const [highlightTerm, setHighlightTerm] = useState('');
  const activeQuery = searchQuery || highlightTerm;
  const [fiqhDownloading, setFiqhDownloading] = useState(false);
  const [fiqhDownloadMessage, setFiqhDownloadMessage] = useState<string | null>(null);
  const [fiqhDownloadError, setFiqhDownloadError] = useState<string | null>(null);
  const downloadFiqhBook = async () => {
    setFiqhDownloading(true);
    setFiqhDownloadMessage(null);
    setFiqhDownloadError(null);
    try {
      await loadBookFile('fiqh/fiqhEncyclopedia.json');
      setFiqhDownloadMessage('تم تنزيل الكتاب وحفظه للاستخدام دون إنترنت.');
    } catch (err) {
      const message = describeBookError(err);
      setFiqhDownloadError(message === 'TIMEOUT' ? 'انتهت مهلة الاتصال. تحقق من الإنترنت وأعد المحاولة.' : message);
    } finally {
      setFiqhDownloading(false);
    }
  };
  useEffect(() => {
    try {
      const raw = localStorage.getItem('elquraanelkareem:fiqh:open');
      if (raw) {
        const parsed = JSON.parse(raw);
        const marjaId = Number(parsed?.marjaId);
        const sectionNumber = Number(parsed?.sectionNumber);
        const term = String(parsed?.term ?? '');
        if (Number.isFinite(marjaId)) {
          setSelectedId(marjaId);
          if (Number.isFinite(sectionNumber)) setOpenId(`section-${sectionNumber}`);
          else setOpenId('bio');
          setHighlightTerm(term);
          search.reset();
          if (Number.isFinite(sectionNumber)) {
            afterRender(() => { document.getElementById(`fiqh-section-${sectionNumber}`)?.scrollIntoView({ behavior: 'auto', block: 'start' }); });
          }
        }
        localStorage.removeItem('elquraanelkareem:fiqh:open');
      }
    } catch (err) {
      console.warn(err);
    }
  }, []);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent).detail as any;
      if (!detail || detail.tab !== 'fiqh') return;
      const marjaId = Number(detail.marjaId);
      const sectionNumber = Number(detail.sectionNumber);
      const term = String(detail.term ?? '');
      if (!Number.isFinite(marjaId)) return;
      setSelectedId(marjaId);
      if (Number.isFinite(sectionNumber)) {
        setOpenId(`section-${sectionNumber}`);
        setHighlightTerm(term);
        search.reset();
        afterRender(() => { document.getElementById(`fiqh-section-${sectionNumber}`)?.scrollIntoView({ behavior: 'auto', block: 'start' }); });
      } else {
        setOpenId('bio');
        setHighlightTerm(term);
        search.reset();
        afterRender(() => { document.getElementById('fiqh-card')?.scrollIntoView({ behavior: 'auto', block: 'start' }); });
      }
    };
    window.addEventListener('elquraanelkareem:open-book', handler);
    return () => window.removeEventListener('elquraanelkareem:open-book', handler);
  }, []);

  const marja =
    FIQH_ENCYCLOPEDIA.maraji.find((item) => item.id === selectedId) ??
    FIQH_ENCYCLOPEDIA.maraji[0];
  const marjaBio = MARAJI_BIOS.find((scholar) => scholar.name === marja.name);
  const hasQuery = searchQuery.trim().length > 0;
  const fiqhResults = useMemo(() => fiqhSearchResults(searchQuery), [searchQuery]);
  const resultTotal = hasQuery ? fiqhResults.length : 0;
  useEffect(() => {
    if (hasQuery && fiqhResults.length > 0) {
      setSelectedId(fiqhResults[0].marjaId);
      if (fiqhResults[0].sectionNumber != null) setOpenId(`section-${fiqhResults[0].sectionNumber}`);
      else setOpenId('bio');
    }
  }, [hasQuery, fiqhResults]);

  useEffect(() => {
    try {
      localStorage.setItem('elquraanelkareem:fiqh:selected', String(selectedId));
    } catch (err) {
      console.warn(err);
    }
  }, [selectedId]);
  const toggle = useCallback((id: string) => {
    setOpenId((current) => (current === id ? null : id));
  }, []);

  return (
    <>
      <section className="fiqh-sticky-nav" aria-label="البحث والانتقال في الفقه">
      <header className="book-page-header">
        {onBack && (
          <button type="button" className="book-corner-btn book-back-btn" onClick={onBack} aria-label="رجوع">
            <ChevronRightIcon size={18} />
          </button>
        )}
        {title && <h2 className="book-page-title">{title}</h2>}
        {!fiqhDownloadMessage || fiqhDownloadError ? (
          <button
            type="button"
            className="book-corner-btn book-download-btn"
            disabled={fiqhDownloading}
            onClick={downloadFiqhBook}
            aria-label="تنزيل الكتاب"
          >
            <DownloadIcon size={18} />
          </button>
        ) : null}
      </header>
      <h3 className="fiqh-block-title">الفقه بأقسامه الأربعة و كتبه الثمانية.</h3>
      <div className="fiqh-reference">
        <label htmlFor="fiqh-marja-select" className="fiqh-block-title">
          المرجع:
        </label>
        <div className="select-wrap">
          <select
            id="fiqh-marja-select"
            className="surah-select"
            value={selectedId}
            onChange={(event) => {
              setSelectedId(Number(event.target.value));
              setOpenId('bio');
            }}
          >
            {FIQH_ENCYCLOPEDIA.maraji.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} {item.prayer}
              </option>
            ))}
          </select>
          </div>
      </div>
        <BookSearchRow
          draft={search.draft}
          onDraftChange={(value) => { setHighlightTerm(''); search.changeDraft(value); }}
          onSearch={() => { search.startSearch(); }}
          onPrev={() => search.goPrev(resultTotal, (next) => {
            const targetPrev = fiqhResults[next];
            setSelectedId(targetPrev.marjaId);
            if (targetPrev.sectionNumber != null) {
              setOpenId(`section-${targetPrev.sectionNumber}`);
              afterRender(() => document.getElementById(`fiqh-section-${targetPrev.sectionNumber}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
            } else {
              setOpenId('bio');
              afterRender(() => document.getElementById('fiqh-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
            }
          })}
          onNext={() => search.goNext(resultTotal, (next) => {
            const targetNext = fiqhResults[next];
            setSelectedId(targetNext.marjaId);
            if (targetNext.sectionNumber != null) {
              setOpenId(`section-${targetNext.sectionNumber}`);
              afterRender(() => document.getElementById(`fiqh-section-${targetNext.sectionNumber}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
            } else {
              setOpenId('bio');
              afterRender(() => document.getElementById('fiqh-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
            }
          })}
          resultIndex={resultIndex}
          total={resultTotal}
        />
      </section>
      <article className="card misc-card fiqh-card" id="fiqh-card">
      {fiqhDownloadMessage && (
        <p className="mafatih-search-hint app-instruction">{fiqhDownloadMessage}</p>
      )}
      {fiqhDownloadError && (
        <p className="mafatih-search-hint app-instruction">{fiqhDownloadError}</p>
      )}

      <div className="fold-stack">
        {marjaBio && (
          <Fold
            sticky
            title="نبذة عن المرجع"
            open={openId === 'bio'}
            onToggle={() => toggle('bio')}
          >
            {openId === 'bio' && <MarjaBioPage scholar={marjaBio} query={activeQuery} />}
          </Fold>
        )}
        {marja.sections.map((section) => {
          const key = `section-${section.section_number}`;
          return (
            <div id={`fiqh-section-${section.section_number}`} key={key}>
            <Fold
              sticky
              title={
                <>
                  <span className="fiqh-section-no">{formatNumber(section.section_number)}</span>
                  {highlightText(section.section_label, activeQuery)} — {highlightText(section.section_title, activeQuery)}
                </>
              }
              meta={`${formatNumber(section.declared_books_count)} كتب`}
              open={openId === key}
              onToggle={() => toggle(key)}
            >
              <div className="fold-stack fold-stack-sub">
                {section.books.map((book) => (
                  <Fold
                    key={`${section.section_number}-${book.book_number}`}
                    nested
                    title={
                      <>
                        <span className="fiqh-section-no">{formatNumber(book.book_number)}</span>
                        {book.book_title}
                      </>
                    }
                  >
                    <ul className="fiqh-list">
                      {book.chapters.map((chapter, chapterIndex) => (
                        <li key={chapterIndex}>
                          <strong>{highlightText(chapter.chapter_title, activeQuery)}:</strong>{' '}
                          <RichText text={chapter.ruling_summary} query={activeQuery} />
                        </li>
                      ))}
                    </ul>
                  </Fold>
                ))}
              </div>
            </Fold>
            </div>
          );
        })}

        <Fold
          sticky
          title={
            <>
              <span className="fiqh-section-no">{formatNumber(marja.sections.length + 1)}</span>
              {marja.comparison_table.caption}
            </>
          }
          open={openId === 'comparison'}
          onToggle={() => toggle('comparison')}
        >
          <div className="tajweed-table-wrap">
            <table className="tajweed-table fiqh-table">
              <thead>
                <tr>
                  {marja.comparison_table.columns.map((column, columnIndex) => (
                    <th key={columnIndex} scope="col">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {marja.comparison_table.rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    <td>{row.issue_or_chapter}</td>
                    <td>{row.marja_opinion}</td>
                    <td>{row.khamenei_opinion_or_nature}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Fold>
      </div>
      </article>
  </> );
}

