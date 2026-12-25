import { useCallback, useEffect, useState } from 'react';
import { IMAMS, IMAMS_INTRO, PROPHET_BIO } from '../data/misc';
import riwayatData from '../data/riwayat_20.json';
import tajweedBookData from '../data/riwayatTajweed20.json';
import islamicHistoryData from '../data/islamicHistory12.json';
import qurraData from '../data/qurra_and_narrators_20.json';
import fiqhEncyclopediaData from '../data/fiqhEncyclopedia.json';
import marajiBiosData from '../data/marajiBios.json';
import { formatNumber } from '../lib/arabic';
import { describeBookError, loadBookFile } from '../lib/remoteBooks';
import { Fold } from '../components/Fold';
import {
  getHighlightRanges,
  normalizeArabic,
  searchMafatihBooks,
  type CrossMafatihSearchResult,
} from '../lib/mafatih';
import { fetchTafsirIndex, TAFSIR_EDITIONS } from '../lib/tafsirFetch';

type MiscTab = 'prophet' | 'history';

const MISC_TABS: { id: MiscTab; label: string }[] = [
  { id: 'prophet', label: 'السير الشريفة' },
  { id: 'history', label: 'التاريخ الإسلامي' },
];

/** Text with **bold** parts. */
function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, index) =>
        part.length > 4 && part.startsWith('**') && part.endsWith('**') ? (
          <strong key={index}>{part.slice(2, -2)}</strong>
        ) : (
          part
        ),
      )}
    </>
  );
}

/* ---------- السير الشريفة: stacked accordion ---------- */

function ProphetPanel() {
  const [openId, setOpenId] = useState<string | null>('card');
  const toggle = useCallback((id: string) => {
    setOpenId((current) => (current === id ? null : id));
  }, []);

  return (
    <article className="card misc-card">
      <p className="misc-lead">{PROPHET_BIO.intro}</p>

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
            {PROPHET_BIO.stages.map((stage, index) => (
              <Fold key={stage.title} nested title={stage.title} defaultOpen={index === 0}>
                <ul className="prophet-points">
                  {stage.points.map((point) => (
                    <li key={point.lead}>
                      <strong>{point.lead}:</strong> {point.text}
                    </li>
                  ))}
                </ul>
              </Fold>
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

function HistoryPanel() {
  const [openId, setOpenId] = useState<string | null>('stage-1');
  const toggle = useCallback((id: string) => {
    setOpenId((current) => (current === id ? null : id));
  }, []);

  return (
    <article className="card misc-card">
      <p className="misc-lead">{HISTORY_BOOK.subtitle}</p>

      <div className="fold-stack">
        {HISTORY_BOOK.stages.map((stage, stageIndex) => {
          const key = `stage-${stage.stage_number}`;
          return (
            <Fold
              key={key}
              sticky
              title={stage.stage_title}
              meta={`${formatNumber(stage.sections.length)} أقسام`}
              open={openId === key}
              onToggle={() => toggle(key)}
            >
              <div className="fold-stack fold-stack-sub">
                {stage.sections.map((section, sectionIndex) => (
                  <Fold
                    key={section.section_title}
                    nested
                    title={section.section_title}
                    defaultOpen={stageIndex === 0 && sectionIndex === 0}
                  >
                    <ul className="prophet-points">
                      {section.items.map((item) => (
                        <li key={item.heading}>
                          <strong>{item.heading}:</strong> {item.details}
                        </li>
                      ))}
                    </ul>
                  </Fold>
                ))}
              </div>
            </Fold>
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

function TajweedChapterView({ chapter }: { chapter: TajweedChapter }) {
  const { content, rules } = chapter;
  return (
    <section className="tajweed-chapter">
      {typeof content === 'string' && <p className="tajweed-paragraph">{content}</p>}
      {Array.isArray(content) && (
        <ul className="tajweed-list">
          {content.map((item, index) => (
            <li key={index}>{item}</li>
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
          {content.notes && <p className="tajweed-note">{content.notes}</p>}
        </>
      )}
      {rules?.map((rule, index) => (
        <div className="tajweed-rule" key={index}>
          <h4 className="tajweed-subheading">{rule.rule}</h4>
          {rule.letters && (
            <p className="tajweed-paragraph">
              <strong>الحروف: </strong>
              {Array.isArray(rule.letters) ? rule.letters.join('، ') : rule.letters}
            </p>
          )}
          {rule.mnemonic && (
            <p className="tajweed-paragraph">
              <strong>المجموعة: </strong>
              {rule.mnemonic}
            </p>
          )}
          {rule.definition && <p className="tajweed-paragraph">{rule.definition}</p>}
          {rule.examples && (
            <p className="tajweed-paragraph">
              <strong>الأمثلة: </strong>
              {rule.examples.join('، ')}
            </p>
          )}
        </div>
      ))}
    </section>
  );
}

export function TajweedPanel() {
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

  return (
    <article className="card misc-card tajweed-card">
      <p className="misc-lead">{TAJWEED_BOOK.description}</p>
      <section className="tajweed-sticky-nav" aria-label="البحث والانتقال في التجويد">
      <div className="tafsir-book-download">
        <button
          type="button"
          className="soft-btn"
          disabled={tajweedDownloading}
          onClick={downloadTajweedBook}
        >
          {tajweedDownloading
            ? 'جارٍ تنزيل الكتاب…'
            : 'تنزيل الكتاب كاملاً'}
        </button>
        {tajweedDownloadMessage && (
          <p className="mafatih-search-hint app-instruction">{tajweedDownloadMessage}</p>
        )}
        {tajweedDownloadError && (
          <p className="mafatih-search-hint app-instruction">{tajweedDownloadError}</p>
        )}
      </div>
      <div className="tajweed-riwayah">
        <label htmlFor="tajweed-riwayah-select" className="fiqh-block-title">
          الرواية
        </label>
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

      </section>

      {selectedBook && (
        <div className="tajweed-book">
          <h3 className="fiqh-block-title" id="tajweed-book-title">
            {selectedBook.riwayah}
          </h3>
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
            {selectedBook.chapters.map((chapter, index) => {
              const key = `chapter-${chapter.chapter_number}`;
              return (
                <Fold
                  key={key}
                  sticky
                  title={chapter.chapter_title}
                  open={openChapterId === key}
                  onToggle={() => toggleChapter(key)}
                  defaultOpen={index === 0}
                >
                  <TajweedChapterView chapter={chapter} />
                </Fold>
              );
            })}
          </div>
        </div>
      )}
    </article>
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
function MarjaBioPage({ scholar }: { scholar: MarjaBioScholar }) {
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
        <h3 className="tafsir-bio-title">{scholar.name}</h3>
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

export function FiqhPanel() {
  const [selectedId, setSelectedId] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('sakina:fiqh:selected');
      const id = raw ? Number(raw) : NaN;
      if (Number.isFinite(id) && FIQH_ENCYCLOPEDIA.maraji.some((m) => m.id === id)) return id;
    } catch (err) {
      console.warn(err);
    }
    return FIQH_ENCYCLOPEDIA.maraji[0]?.id ?? 1;
  });
  const [openId, setOpenId] = useState<string | null>('bio');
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
  const marja =
    FIQH_ENCYCLOPEDIA.maraji.find((item) => item.id === selectedId) ??
    FIQH_ENCYCLOPEDIA.maraji[0];
  const marjaBio = MARAJI_BIOS.find((scholar) => scholar.name === marja.name);

  useEffect(() => {
    try {
      localStorage.setItem('sakina:fiqh:selected', String(selectedId));
    } catch (err) {
      console.warn(err);
    }
  }, [selectedId]);
  const toggle = useCallback((id: string) => {
    setOpenId((current) => (current === id ? null : id));
  }, []);

  return (
    <div className="fiqh-encyclopedia">
      <section className="fiqh-sticky-nav" aria-label="البحث والانتقال في الفقه">
      <div className="tafsir-book-download">
        <button
          type="button"
          className="soft-btn"
          disabled={fiqhDownloading}
          onClick={downloadFiqhBook}
        >
          {fiqhDownloading ? 'جارٍ تنزيل الكتاب…' : 'تنزيل الكتاب كاملاً'}
        </button>
        {fiqhDownloadMessage && (
          <p className="mafatih-search-hint app-instruction">{fiqhDownloadMessage}</p>
        )}
        {fiqhDownloadError && (
          <p className="mafatih-search-hint app-instruction">{fiqhDownloadError}</p>
        )}
      </div>
      <div className="fiqh-reference">
        <label htmlFor="fiqh-marja-select" className="fiqh-block-title">
          المرجع
        </label>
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
      </section>

      <div className="fold-stack">
        {marjaBio && (
          <Fold
            sticky
            title="نبذة عن المرجع"
            open={openId === 'bio'}
            onToggle={() => toggle('bio')}
          >
            {openId === 'bio' && <MarjaBioPage scholar={marjaBio} />}
          </Fold>
        )}
        {marja.sections.map((section) => {
          const key = `section-${section.section_number}`;
          return (
            <Fold
              key={key}
              sticky
              title={
                <>
                  <span className="fiqh-section-no">{formatNumber(section.section_number)}</span>
                  {section.section_label} — {section.section_title}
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
                          <strong>{chapter.chapter_title}:</strong>{' '}
                          <RichText text={chapter.ruling_summary} />
                        </li>
                      ))}
                    </ul>
                  </Fold>
                ))}
              </div>
            </Fold>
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
    </div>
  );
}

type LibrarySearchTab = 'tajweed' | 'fiqh' | 'mafatih' | 'nahj';

type LibrarySearchHit =
  | {
      type: 'mafatih';
      source: 'mafatih' | 'nahj';
      bookTitle: string;
      title: string;
      snippet?: string;
      page: number;
      kindLabel: 'عنوان' | 'نص';
    }
  | {
      type: 'tafsir';
      bookTitle: string;
      title: string;
      snippet: string;
      surah: number;
    }
  | {
      type: 'tab';
      tab: 'tajweed' | 'fiqh';
      bookTitle: string;
      title: string;
      snippet: string;
      marjaId?: number;
    };

/** Makes a short text window around the first match of the folded query. */
function makeLibrarySnippet(text: string, folded: string): string | undefined {
  const needle = folded.replace(/\s+/g, ' ').trim();
  if (needle.length < 2) return undefined;
  const norm = normalizeArabic(text);
  const at = norm.text.replace(/\s+/g, ' ').indexOf(needle);
  if (at < 0) return undefined;
  const normAt = norm.text.indexOf(needle);
  const idx = normAt >= 0 ? normAt : at;
  const start = norm.map[Math.max(0, idx - 45)] ?? 0;
  const end = (norm.map[Math.min(norm.text.length - 1, idx + needle.length + 75)] ?? text.length - 1) + 1;
  return text.slice(start, end).trim();
}

/** Searches the local books: Tajweed and Fiqh. */
function searchLocalLibrary(folded: string): LibrarySearchHit[] {
  const hits: LibrarySearchHit[] = [];
  const matches = (text: string) => normalizeArabic(text).text.includes(folded);

  for (const riwayah of TAJWEED_BOOK.riwayat) {
    for (const chapter of riwayah.chapters) {
      const parts: string[] = [chapter.chapter_title];
      const { content, rules } = chapter;
      if (typeof content === 'string') parts.push(content);
      else if (Array.isArray(content)) parts.push(...content);
      else if (content) {
        if (content.opening_modes) parts.push(...content.opening_modes);
        if (content.notes) parts.push(content.notes);
      }
      if (rules) {
        for (const rule of rules) {
          parts.push(rule.rule);
          if (rule.letters) parts.push(Array.isArray(rule.letters) ? rule.letters.join(' ') : rule.letters);
          if (rule.mnemonic) parts.push(rule.mnemonic);
          if (rule.definition) parts.push(rule.definition);
          if (rule.examples) parts.push(...rule.examples);
        }
      }
      const full = parts.join(' ');
      if (!matches(full)) continue;
      const snippet = makeLibrarySnippet(full, folded) ?? chapter.chapter_title;
      hits.push({
        type: 'tab',
        tab: 'tajweed',
        bookTitle: 'أحكام التجويد',
        title: `${riwayah.riwayah} — ${chapter.chapter_title}`,
        snippet,
      });
    }
  }

  for (const marja of FIQH_ENCYCLOPEDIA.maraji) {
    const marjaLabel = `${marja.name} ${marja.prayer}`;
    if (matches(marjaLabel)) {
      hits.push({
        type: 'tab',
        tab: 'fiqh',
        bookTitle: 'الفقه',
        title: marjaLabel,
        snippet: makeLibrarySnippet(marjaLabel, folded) ?? marjaLabel,
      });
    }
    for (const section of marja.sections) {
      const sectionTitle = `${section.section_label} — ${section.section_title}`;
      for (const book of section.books) {
        const bookFull = `${sectionTitle} ${book.book_title} ${book.chapters
          .map((chapter) => `${chapter.chapter_title} ${chapter.ruling_summary}`)
          .join(' ')}`;
        if (!matches(bookFull)) continue;
        hits.push({
          type: 'tab',
          tab: 'fiqh',
          bookTitle: 'الفقه',
          title: `${marja.name} — ${book.book_title}`,
          snippet: makeLibrarySnippet(bookFull, folded) ?? book.book_title,
        });
      }
    }
    const comparisonFull = `${marja.comparison_table.caption} ${marja.comparison_table.columns.join(' ')} ${marja.comparison_table.rows
      .map((row) => `${row.issue_or_chapter} ${row.marja_opinion} ${row.khamenei_opinion_or_nature}`)
      .join(' ')}`;
    if (matches(comparisonFull)) {
      hits.push({
        type: 'tab',
        tab: 'fiqh',
        bookTitle: 'الفقه',
        title: `${marja.name} — ${marja.comparison_table.caption}`,
        snippet: makeLibrarySnippet(comparisonFull, folded) ?? marja.comparison_table.caption,
      });
    }
  }

  for (const scholar of MARAJI_BIOS) {
    const marja = FIQH_ENCYCLOPEDIA.maraji.find((item) => item.name === scholar.name);
    const parts: string[] = [scholar.name, scholar.title];
    for (const section of scholar.sections) {
      parts.push(section.title);
      if (section.description) parts.push(section.description);
      for (const item of section.items ?? []) {
        parts.push(item.label, item.description);
        if (item.teachers) {
          for (const [group, names] of Object.entries(item.teachers)) {
            parts.push(group, ...names);
          }
        }
      }
      for (const work of section.works ?? []) {
        parts.push(work.title, work.details);
      }
    }
    const full = parts.join(' ');
    if (!matches(full)) continue;
    hits.push({
      type: 'tab',
      tab: 'fiqh',
      bookTitle: 'الفقه',
      title: `${scholar.name} — نبذة عن المرجع`,
      snippet: makeLibrarySnippet(full, folded) ?? scholar.name,
      marjaId: marja?.id,
    });
  }
  return hits;
}

export function BookSearchPanel({
  onOpenSource,
  onOpenAyah,
}: {
  onOpenSource: (tab: LibrarySearchTab) => void;
  onOpenAyah: (surah: number, ayah: number) => void;
}) {
  const [crossQuery, setCrossQuery] = useState('');
  const [crossResults, setCrossResults] = useState<LibrarySearchHit[]>([]);
  const [crossLoading, setCrossLoading] = useState(false);

  useEffect(() => {
    const q = crossQuery.trim();
    if (q.length < 2) {
      setCrossResults([]);
      setCrossLoading(false);
      return;
    }
    const folded = normalizeArabic(q).text.replace(/\s+/g, ' ').trim();
    if (folded.length < 2) {
      setCrossResults([]);
      setCrossLoading(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setCrossLoading(true);

    const tafsirHits = Promise.all(
      TAFSIR_EDITIONS.map(async (edition) => {
        try {
          const index = await fetchTafsirIndex(edition.id, controller.signal);
          const out: LibrarySearchHit[] = [];
          for (const row of index ?? []) {
            const snippet = makeLibrarySnippet(row.text, folded);
            if (!snippet) continue;
            out.push({
              type: 'tafsir',
              bookTitle: edition.label,
              title: `سورة ${row.surah}`,
              snippet,
              surah: row.surah,
            });
            if (out.length >= 10) break;
          }
          return out;
        } catch (err) {
          if ((err as { name?: string })?.name === 'AbortError') return [];
          console.warn(err);
          return [];
        }
      }),
    ).then((lists) => lists.flat());

    Promise.all([
      searchMafatihBooks(q, 40).catch((err) => {
        console.warn(err);
        return [] as CrossMafatihSearchResult[];
      }),
      tafsirHits,
    ]).then(([mafatihHits, tafsirResults]) => {
      if (cancelled) return;
      const localHits = searchLocalLibrary(folded);
      const mapped: LibrarySearchHit[] = mafatihHits.map((hit) => ({
        type: 'mafatih',
        source: hit.source,
        bookTitle: hit.bookTitle,
        title: hit.title,
        snippet: hit.snippet,
        page: hit.page,
        kindLabel: hit.kind === 'title' ? 'عنوان' : 'نص',
      }));
      setCrossResults([
        ...localHits,
        ...tafsirResults,
        ...mapped,
      ]);
      setCrossLoading(false);
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [crossQuery]);

  const openResult = useCallback(
    (result: LibrarySearchHit) => {
      if (result.type === 'mafatih') {
        try {
          localStorage.setItem(
            `sakina:mafatih:open:${result.source}`,
            JSON.stringify({ page: result.page, term: crossQuery.trim() }),
          );
        } catch (err) {
          console.warn(err);
          // Ignore storage failures.
        }
        onOpenSource(result.source);
        return;
      }
      if (result.type === 'tafsir') {
        onOpenAyah(result.surah, 1);
        return;
      }
      if (result.tab === 'fiqh' && result.marjaId) {
        try {
          localStorage.setItem('sakina:fiqh:selected', String(result.marjaId));
        } catch (err) {
          console.warn(err);
        }
      }
      onOpenSource(result.tab);
    },
    [crossQuery, onOpenAyah, onOpenSource],
  );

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

  return (
    <article className="card misc-card mafatih-card">
      <div className="mafatih-search-box" role="search">
        <label className="mafatih-jump-label" htmlFor="cross-book-search-input">
          ابحث في جميع كتب المكتبة
        </label>
        <input
          id="cross-book-search-input"
          type="search"
          className="ayah-jump-input mafatih-search-input"
          placeholder="اكتب كلمة أو أكثر…"
          value={crossQuery}
          onChange={(event) => setCrossQuery(event.target.value)}
          autoComplete="off"
        />
        {crossQuery.trim().length === 1 && (
          <p className="mafatih-search-hint app-instruction">اكتب حرفين على الأقل للبحث.</p>
        )}
        {crossQuery.trim().length >= 2 && (
          <div className="mafatih-search-results" aria-live="polite">
            {crossLoading ? (
              <p className="mafatih-search-hint app-instruction">جارٍ البحث…</p>
            ) : crossResults.length === 0 ? (
              <p className="mafatih-search-hint app-instruction">لا توجد نتائج مطابقة.</p>
            ) : (
              <>
                <p className="mafatih-search-hint app-instruction">
                  {formatNumber(crossResults.length)} نتيجة
                </p>
                <ol className="mafatih-search-list">
                  {crossResults.map((result, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        className="mafatih-search-item"
                        onClick={() => openResult(result)}
                        aria-label={`فتح ${result.bookTitle}`}
                      >
                        <span className="mafatih-search-item-head">
                          <span className="mafatih-search-kind">{result.bookTitle}</span>
                          {result.type === 'mafatih' && (
                            <span className="mafatih-search-kind">{result.kindLabel}</span>
                          )}
                          <span className="mafatih-search-title">
                            {highlightText(result.title, crossQuery)}
                          </span>
                          {result.type === 'mafatih' && (
                            <span className="mafatih-toc-page">صفحة {formatNumber(result.page)}</span>
                          )}
                        </span>
                        {result.snippet && (
                          <span className="mafatih-search-snippet">
                            {highlightText(result.snippet, crossQuery)}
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
    </article>
  );
}

export function MiscSection({ active }: { active: boolean }) {
  const [activeTab, setActiveTab] = useState<MiscTab>('prophet');

  return (
    <section className="section misc-section" id="misc" hidden={!active} aria-label="متفرقات">
      <div className="misc-tabs" role="tablist" aria-label="أقسام متفرقات">
        {MISC_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`misc-tab-${tab.id}`}
              className={`misc-tab${isActive ? ' is-active' : ''}`}
              aria-selected={isActive}
              aria-controls={`misc-panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'prophet' && (
        <section
          className="misc-block"
          id="misc-panel-prophet"
          role="tabpanel"
          aria-labelledby="misc-tab-prophet"
        >
          <header className="misc-head">
            <h2 id="misc-prophet-title">{PROPHET_BIO.title}</h2>
          </header>
          <ProphetPanel />
        </section>
      )}

      {activeTab === 'history' && (
        <section
          className="misc-block"
          id="misc-panel-history"
          role="tabpanel"
          aria-labelledby="misc-tab-history"
        >
          <header className="misc-head">
            <h2 id="misc-history-title">{HISTORY_BOOK.title}</h2>
          </header>
          <HistoryPanel />
        </section>
      )}
    </section>
  );
}
