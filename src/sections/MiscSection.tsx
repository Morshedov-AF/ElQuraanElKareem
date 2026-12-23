import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { IMAMS, IMAMS_INTRO, PROPHET_BIO } from '../data/misc';
import { TAJWEED_DETAIL, TAJWEED_REVIEW } from '../data/tajweed';
import type { TajweedBlock, TajweedItem } from '../data/tajweed';
import { FIQH } from '../data/fiqh';
import { FIQH_REFERENCES, FIQH_SECTION_TITLES } from '../data/fiqhReferences';
import { formatNumber } from '../lib/arabic';
import { Fold } from '../components/Fold';
import { MafatihBook } from '../components/MafatihBook';
import {
  getHighlightRanges,
  searchMafatihBooks,
  type CrossMafatihSearchResult,
} from '../lib/mafatih';

type MiscTab = 'prophet' | 'tajweed' | 'fiqh' | 'mafatih' | 'nahj' | 'booksearch';

const MISC_TABS: { id: MiscTab; label: string }[] = [
  { id: 'prophet', label: 'السير الشريفة' },
  { id: 'tajweed', label: 'أحكام التجويد' },
  { id: 'fiqh', label: 'الفقه' },
  { id: 'mafatih', label: 'مفاتيح الجنان' },
  { id: 'nahj', label: 'نهج البلاغة' },
  { id: 'booksearch', label: 'بحث في الكتب' },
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

function TajweedList({ items }: { items: TajweedItem[] }): ReactNode {
  return (
    <ul className="tajweed-list">
      {items.map((item, index) => (
        <li key={index}>
          <RichText text={item.text} />
          {item.items && <TajweedList items={item.items.map((text) => ({ text }))} />}
        </li>
      ))}
    </ul>
  );
}

/** Renders one block of the detailed tajweed text or the review table. */
function TajweedBlockView({ block }: { block: TajweedBlock }) {
  switch (block.kind) {
    case 'heading':
      return (
        <h3 className="tajweed-heading">
          <RichText text={block.text} />
        </h3>
      );
    case 'subheading':
      return (
        <h4 className="tajweed-subheading">
          <RichText text={block.text} />
        </h4>
      );
    case 'paragraph':
      return (
        <p className="tajweed-paragraph">
          <RichText text={block.text} />
        </p>
      );
    case 'note':
      return (
        <p className="tajweed-note">
          <RichText text={block.text} />
        </p>
      );
    case 'list':
      return <TajweedList items={block.items} />;
    case 'table':
      return (
        <div className="tajweed-table-wrap">
          <table className="tajweed-table">
            <thead>
              <tr>
                {block.headers.map((header) => (
                  <th key={header} scope="col">
                    <RichText text={header} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>
                      <RichText text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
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

/* ---------- أحكام التجويد: stacked accordion ---------- */

interface TajweedGroup {
  title: string;
  blocks: TajweedBlock[];
}

/** Splits the tajweed blocks at each top-level heading. */
function splitTajweed(blocks: TajweedBlock[]): { lead: TajweedBlock[]; groups: TajweedGroup[] } {
  const lead: TajweedBlock[] = [];
  const groups: TajweedGroup[] = [];
  for (const block of blocks) {
    if (block.kind === 'heading') {
      groups.push({ title: block.text, blocks: [] });
    } else if (groups.length === 0) {
      lead.push(block);
    } else {
      groups[groups.length - 1].blocks.push(block);
    }
  }
  return { lead, groups };
}

/** Body of a tajweed chapter: subheadings become nested folds. */
function TajweedGroupBody({ blocks }: { blocks: TajweedBlock[] }) {
  const items: { title: string | null; blocks: TajweedBlock[] }[] = [];
  for (const block of blocks) {
    if (block.kind === 'subheading') {
      items.push({ title: block.text, blocks: [] });
    } else if (items.length === 0) {
      items.push({ title: null, blocks: [block] });
    } else {
      items[items.length - 1].blocks.push(block);
    }
  }

  return (
    <div className="fold-stack fold-stack-sub">
      {items.map((item, index) =>
        item.title ? (
          <Fold key={index} nested title={<RichText text={item.title} />} defaultOpen>
            {item.blocks.map((block, blockIndex) => (
              <TajweedBlockView key={blockIndex} block={block} />
            ))}
          </Fold>
        ) : (
          item.blocks.map((block, blockIndex) => (
            <TajweedBlockView key={`${index}-${blockIndex}`} block={block} />
          ))
        ),
      )}
    </div>
  );
}

const TAJWEED_RIWAYAHS: { name: string; info: string }[] = [
  { name: 'قالون', info: 'نافع (قالون): مد متصل 4، مد منفصل 2 أو 4، صلة ميم الجمع 2 أو 4، ترقيق الراء وتغليظ اللام والنقل.' },
  { name: 'ورش', info: 'نافع (ورش): مد متصل 6، مد منفصل 6، صلة ميم الجمع 6 قبل همز، ترقيق الراء وتغليظ اللام والنقل ومد البدل.' },
  { name: 'البزي', info: 'ابن كثير (البزي): مد متصل 4، مد منفصل 2، صلة هاء الكناية بعد الساكن، لا إمالة.' },
  { name: 'قنبل', info: 'ابن كثير (قنبل): مد متصل 4، مد منفصل 2، صلة هاء الكناية، لا إمالة.' },
  { name: 'الدوري (أبو عمرو)', info: 'أبو عمرو (الدوري): مد متصل 4، مد منفصل 2 أو 4، إمالة ذوات الياء والراء.' },
  { name: 'السوسي', info: 'أبو عمرو (السوسي): مد متصل 4، مد منفصل 2، إبدال الهمز المفرد والإدغام الكبير.' },
  { name: 'هشام', info: 'ابن عامر (هشام): مد متصل 4، مد منفصل 4، تغيير الهمز المتطرف وقفاً.' },
  { name: 'ابن ذكوان', info: 'ابن عامر (ابن ذكوان): مد متصل 4، مد منفصل 4، إدخال ألف الفصل.' },
  { name: 'شعبة', info: 'عاصم (شعبة): مد متصل 4 أو 5، مد منفصل 4 أو 5، إمالة (رَمَى، أَعْمَى).' },
  { name: 'حفص', info: 'عاصم (حفص): مد متصل 4 أو 5، مد منفصل 4 أو 5، السكتات الأربع.' },
  { name: 'خلف', info: 'حمزة (خلف): مد متصل 6، مد منفصل 6، تغيير الهمز وقفاً، السكت.' },
  { name: 'خلاد', info: 'حمزة (خلاد): مد متصل 6، مد منفصل 6، تغيير الهمز وقفاً.' },
  { name: 'أبو الحارث', info: 'الكسائي (أبو الحارث): مد متصل 4، مد منفصل 4، إمالة هاء التأنيث.' },
  { name: 'الدوري (الكسائي)', info: 'الكسائي (الدوري): مد متصل 4، مد منفصل 4، إمالة هاء التأنيث.' },
  { name: 'ابن وردان', info: 'أبو جعفر (ابن وردان): مد متصل 4، مد منفصل 2، إخفاء النون عند (غ، خ).' },
  { name: 'ابن جماز', info: 'أبو جعفر (ابن جماز): مد متصل 4، مد منفصل 2، إخفاء النون عند (غ، خ).' },
  { name: 'رويس', info: 'يعقوب (رويس): مد متصل 4، مد منفصل 2، قراءة (السراط) بالسين.' },
  { name: 'روح', info: 'يعقوب (روح): مد متصل 4، مد منفصل 2، قراءة (السراط) بالصاد.' },
  { name: 'إسحاق', info: 'خلف العاشر (إسحاق): مد متصل 4، مد منفصل 4، لا سكت.' },
  { name: 'إدريس', info: 'خلف العاشر (إدريس): مد متصل 4، مد منفصل 4، سكت بخلف.' },
];

function TajweedPanel() {
  const { lead, groups } = splitTajweed(TAJWEED_DETAIL.blocks);
  const [riwayah, setRiwayah] = useState<string>('حفص');
  const selected = TAJWEED_RIWAYAHS.find((item) => item.name === riwayah) ?? TAJWEED_RIWAYAHS[0];
  const [openId, setOpenId] = useState<string | null>('0');
  const toggle = useCallback((id: string) => {
    setOpenId((current) => (current === id ? null : id));
  }, []);

  return (
    <article className="card misc-card tajweed-card">
      <p className="misc-lead">{TAJWEED_DETAIL.intro}</p>
      <div className="tajweed-riwayah">
        <label htmlFor="tajweed-riwayah-select" className="field-label">
          الرواية
        </label>
        <select
          id="tajweed-riwayah-select"
          className="surah-select"
          value={riwayah}
          onChange={(event) => setRiwayah(event.target.value)}
        >
          {TAJWEED_RIWAYAHS.map((item) => (
            <option key={item.name} value={item.name}>
              {item.name}
            </option>
          ))}
        </select>
        <p className="tajweed-note">{selected.info}</p>
      </div>
      {lead.map((block, index) => (
        <TajweedBlockView key={index} block={block} />
      ))}

      <div className="fold-stack">
        {groups.map((group, index) => {
          const key = String(index);
          return (
            <Fold
              key={key}
              sticky
              title={<RichText text={group.title} />}
              open={openId === key}
              onToggle={() => toggle(key)}
            >
              <TajweedGroupBody blocks={group.blocks} />
            </Fold>
          );
        })}

        <Fold
          sticky
          title={TAJWEED_REVIEW.title}
          open={openId === 'review'}
          onToggle={() => toggle('review')}
        >
          <p className="misc-lead">{TAJWEED_REVIEW.intro}</p>
          <TajweedBlockView
            block={{ kind: 'table', headers: TAJWEED_REVIEW.headers, rows: TAJWEED_REVIEW.rows }}
          />
        </Fold>
      </div>
    </article>
  );
}

/* ---------- الفقه: stacked accordion ---------- */

function FiqhPanel() {
  const [openId, setOpenId] = useState<string | null>('1');
  const [referenceName, setReferenceName] = useState<string>(FIQH_REFERENCES[0].name);
  const reference = FIQH_REFERENCES.find((item) => item.name === referenceName) ?? FIQH_REFERENCES[0];
  const honorific = reference.name.includes('فضل الله') ? 'رحمه الله' : 'دام ظله';
  const toggle = useCallback((id: string) => {
    setOpenId((current) => (current === id ? null : id));
  }, []);

  return (
    <>
      <div className="fiqh-reference">
        <h3 className="fiqh-block-title" id="fiqh-reference-title">
          المرجع
        </h3>
        <div
          className="fiqh-reference-list"
          role="radiogroup"
          aria-labelledby="fiqh-reference-title"
        >
          {FIQH_REFERENCES.map((item) => {
            const isActive = item.name === reference.name;
            return (
              <button
                key={item.name}
                type="button"
                role="radio"
                aria-checked={isActive}
                className={`fiqh-reference-btn${isActive ? ' is-active' : ''}`}
                onClick={() => setReferenceName(item.name)}
              >
                {item.name}
              </button>
            );
          })}
        </div>

        <section className="fiqh-bio" aria-labelledby="fiqh-bio-title">
          <h3 className="fiqh-block-title" id="fiqh-bio-title">
            نبذة مختصرة
          </h3>
          <p className="fiqh-bio-text">
            <RichText text={reference.bio} />
          </p>
        </section>
      </div>

      <div className="fold-stack">
        {FIQH_SECTION_TITLES.map((title, sectionIndex) => {
          const key = String(sectionIndex + 1);
          return (
            <Fold
              key={key}
              sticky
              title={
                <>
                  <span className="fiqh-section-no">{formatNumber(sectionIndex + 1)}</span>
                  {title}
                </>
              }
              open={openId === key}
              onToggle={() => toggle(key)}
            >
              <ul className="fiqh-list">
                {(reference.sections[sectionIndex] ?? []).map((point, pointIndex) => (
                  <li key={pointIndex}>
                    <RichText text={point} />
                  </li>
                ))}
              </ul>
            </Fold>
          );
        })}

        <Fold
          sticky
          title={
            <>
              <span className="fiqh-section-no">{formatNumber(FIQH_SECTION_TITLES.length + 1)}</span>
              {FIQH.differenceTitle}
            </>
          }
          open={openId === 'difference'}
          onToggle={() => toggle('difference')}
        >
          {reference.differences.length > 0 ? (
            <>
              <p className="misc-lead">
                {`أبرز مواطن الاختلاف الفقهي بين سماحة السيد علي الحسيني الخامنئي (دام ظله) وسماحة ${reference.name} (${honorific}).`}
              </p>
              <div className="tajweed-table-wrap">
                <table className="tajweed-table fiqh-table">
                  <thead>
                    <tr>
                      <th scope="col">المسألة الفقهية</th>
                      <th scope="col">رأي السيد علي الحسيني الخامنئي (دام ظله)</th>
                      <th scope="col">{`رأي ${reference.name} (${honorific})`}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reference.differences.map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {row.map((cell, cellIndex) => (
                          <td key={cellIndex}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="misc-lead fiqh-difference-note">
              لا توجد نقاط خلاف مع نفسه؛ هذا عرض لفتاوى سماحة السيد علي الحسيني الخامنئي (دام ظله).
            </p>
          )}
        </Fold>
      </div>

      <footer className="fiqh-conclusion">
        <h3 className="fiqh-section-title">
          <span className="fiqh-section-no" aria-hidden="true">
            ✦
          </span>
          {FIQH.conclusionTitle}
        </h3>
        <p className="fiqh-conclusion-text">{FIQH.conclusion.replace('{name}', reference.name)}</p>
        <blockquote className="fiqh-dua">
          <p className="fiqh-verse-text">{FIQH.dua}</p>
        </blockquote>
      </footer>
    </>
  );
}

export function MiscSection({ active }: { active: boolean }) {
  const [activeTab, setActiveTab] = useState<MiscTab>('prophet');
  const [crossQuery, setCrossQuery] = useState('');
  const [crossResults, setCrossResults] = useState<CrossMafatihSearchResult[]>([]);
  const [crossLoading, setCrossLoading] = useState(false);

  const switchTab = useCallback((tab: MiscTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const q = crossQuery.trim();
    if (q.length < 2) {
      setCrossResults([]);
      setCrossLoading(false);
      return;
    }
    let cancelled = false;
    setCrossLoading(true);
    searchMafatihBooks(q)
      .then((results) => {
        if (!cancelled) {
          setCrossResults(results);
          setCrossLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setCrossLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [crossQuery]);

  const openCrossResult = useCallback(
    (result: CrossMafatihSearchResult) => {
      try {
        localStorage.setItem(
          `sakina:mafatih:open:${result.source}`,
          JSON.stringify({ page: result.page, term: crossQuery.trim() }),
        );
      } catch {
        // Ignore storage failures.
      }
      switchTab(result.source === 'mafatih' ? 'mafatih' : 'nahj');
    },
    [switchTab],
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
              onClick={() => switchTab(tab.id)}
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

      {activeTab === 'tajweed' && (
        <section
          className="misc-block"
          id="misc-panel-tajweed"
          role="tabpanel"
          aria-labelledby="misc-tab-tajweed"
        >
          <TajweedPanel />
        </section>
      )}

      {activeTab === 'fiqh' && (
        <section
          className="misc-block"
          id="misc-panel-fiqh"
          role="tabpanel"
          aria-labelledby="misc-tab-fiqh"
        >
          <header className="misc-head fiqh-head">
            <h2 id="misc-fiqh-title">الفقه</h2>
            <blockquote className="fiqh-verse">
              <p className="fiqh-verse-text">{FIQH.verse}</p>
              <cite className="fiqh-verse-ref">{FIQH.verseRef}</cite>
            </blockquote>
          </header>
          <article className="card misc-card fiqh-card" aria-labelledby="misc-fiqh-title">
            <FiqhPanel />
          </article>
        </section>
      )}

      {activeTab === 'mafatih' && (
        <section
          className="misc-block"
          id="misc-panel-mafatih"
          role="tabpanel"
          aria-labelledby="misc-tab-mafatih"
        >
          <header className="misc-head">
            <h2>مفاتيح الجنان</h2>
          </header>
          <MafatihBook active={active && activeTab === 'mafatih'} />
        </section>
      )}

      {activeTab === 'nahj' && (
        <section
          className="misc-block"
          id="misc-panel-nahj"
          role="tabpanel"
          aria-labelledby="misc-tab-nahj"
        >
          <header className="misc-head">
            <h2>نهج البلاغة</h2>
          </header>
          <MafatihBook active={active && activeTab === 'nahj'} source="nahj" />
        </section>
      )}

      {activeTab === 'booksearch' && (
        <section
          className="misc-block"
          id="misc-panel-booksearch"
          role="tabpanel"
          aria-labelledby="misc-tab-booksearch"
        >
          <header className="misc-head">
            <h2>بحث في الكتب</h2>
          </header>
          <article className="card misc-card mafatih-card">
            <div className="mafatih-search-box" role="search">
              <label className="mafatih-jump-label" htmlFor="cross-book-search-input">
                بحث في مفاتيح الجنان ونهج البلاغة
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
                <p className="mafatih-search-hint">اكتب حرفين على الأقل للبحث.</p>
              )}
              {crossQuery.trim().length >= 2 && (
                <div className="mafatih-search-results" aria-live="polite">
                  {crossLoading ? (
                    <p className="mafatih-search-hint">جارٍ البحث…</p>
                  ) : crossResults.length === 0 ? (
                    <p className="mafatih-search-hint">لا توجد نتائج مطابقة.</p>
                  ) : (
                    <>
                      <p className="mafatih-search-hint">
                        {formatNumber(crossResults.length)} نتيجة
                      </p>
                      <ol className="mafatih-search-list">
                        {crossResults.map((result, i) => (
                          <li key={`${result.source}-${result.kind}-${result.page}-${i}`}>
                            <button
                              type="button"
                              className="mafatih-search-item"
                              onClick={() => openCrossResult(result)}
                              aria-label={`فتح ${result.bookTitle} صفحة ${result.page}`}
                            >
                              <span className="mafatih-search-item-head">
                                <span className="mafatih-search-kind">{result.bookTitle}</span>
                                <span className="mafatih-search-kind">
                                  {result.kind === 'title' ? 'عنوان' : 'نص'}
                                </span>
                                <span className="mafatih-search-title">
                                  {highlightText(result.title, crossQuery)}
                                </span>
                                <span className="mafatih-toc-page">صفحة {formatNumber(result.page)}</span>
                              </span>
                              {result.kind === 'text' && result.snippet && (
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
        </section>
      )}
    </section>
  );
}
