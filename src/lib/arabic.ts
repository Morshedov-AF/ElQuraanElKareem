// Arabic text helpers shared by search and word statistics.
import {
  EXTRA_MORPHOLOGY_RULES,
  FUSION_SWITCH_PREFIX,
  MORPHOLOGY_EXCEPTIONS,
  MORPHOLOGY_FUSIONS,
  MORPHOLOGY_RULES,
} from './morphology';
import type { MorphCategory } from './morphology';

const REMOVED_MARKS =
  /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u0640\uFE00-\uFE0F\u200C\u200D\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

const ARABIC_LETTERS_ONLY = /[^\u0621-\u063A\u0641-\u064A]/g;

/**
 * Normalizes Arabic for search and counting:
 * - removes tashkeel (diacritics), Quranic marks, tatweel and hidden direction marks
 * - unifies alef forms (أ إ آ ٱ …) into ا
 * - unifies alef maqsura and hamza-on-ya (ى ئ) into ي
 * - unifies hamza-on-waw (ؤ) into و and removes standalone hamza (ء)
 * - unifies ta marbuta (ة) into ه
 * - keeps Arabic letters only
 */
export function normalizeArabic(input: string): string {
  return input
    .replace(REMOVED_MARKS, '')
    // Map Persian/Urdu Arabic-script variants of Arabic letters to their Arabic forms.
    .replace(/[\u06CC\u06D2]/g, '\u064A')
    .replace(/\u06A9/g, '\u0643')
    .replace(/[\u06C1\u06BE]/g, '\u0647')
    .replace(/[\u0623\u0625\u0622\u0671\u0672\u0673\u0675]/g, '\u0627')
    .replace(/[\u0649\u0626\u06CD\u06D0]/g, '\u064A')
    .replace(/\u0624/g, '\u0648')
    .replace(/\u0629/g, '\u0647')
    .replace(/\u0621/g, '')
    .replace(ARABIC_LETTERS_ONLY, '');
}

/** Splits a verse into normalized words, dropping pause marks and empty tokens. */
export function tokenizeArabic(text: string): string[] {
  const tokens: string[] = [];
  for (const part of text.split(/\s+/)) {
    const token = normalizeArabic(part);
    if (token) tokens.push(token);
  }
  return tokens;
}

/** Set of normalized tokens that occur in the Quran text. Used for typo tolerance. */
const KNOWN_CORPUS_TOKENS = new Set<string>();

/** Registers one normalized Quran token (and its morphological forms) for typo tolerance. */
export function registerCorpusToken(token: string): void {
  const normalized = normalizeArabic(token);
  if (!normalized) return;
  KNOWN_CORPUS_TOKENS.add(normalized);
  for (const form of tokenWordForms(normalized)) KNOWN_CORPUS_TOKENS.add(form);
  clearTypoCandidateCache();
}

/** True when a term (or one of its forms) occurs in the Quran text. */
export function isKnownCorpusTerm(term: string): boolean {
  const normalized = normalizeArabic(term);
  if (!normalized) return false;
  if (KNOWN_CORPUS_TOKENS.has(normalized)) return true;
  for (const form of termWordForms(normalized)) {
    if (KNOWN_CORPUS_TOKENS.has(form)) return true;
  }
  return false;
}

/** Levenshtein edit distance between two strings. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[b.length];
}

/** True when two normalized words are close enough to be a common typo. */
export function isTypoClose(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 4 || b.length < 4) return false;
  if (Math.abs(a.length - b.length) > 2) return false;
  if (a[0] !== b[0]) return false;
  const threshold = a.length >= 7 && b.length >= 7 ? 2 : 1;
  return editDistance(a, b) <= threshold;
}

/** Cache of the single close corpus token for an unknown term, or null when ambiguous/none. */
const TYPO_CANDIDATE_CACHE = new Map<string, string | null>();

/** Clears the typo candidate cache when the known corpus token set changes. */
function clearTypoCandidateCache(): void {
  TYPO_CANDIDATE_CACHE.clear();
}

/**
 * Returns the one known corpus token that is close to an unknown term, or null
 * when there are zero or several close tokens (ambiguous). This keeps a
 * misspelling from pulling in unrelated close words.
 */
export function uniqueTypoCandidate(term: string): string | null {
  const normalized = normalizeArabic(term);
  if (!normalized) return null;
  if (isKnownCorpusTerm(normalized)) return null;
  const cached = TYPO_CANDIDATE_CACHE.get(normalized);
  if (cached !== undefined) return cached;

  let candidate: string | null = null;
  let count = 0;
  for (const known of KNOWN_CORPUS_TOKENS) {
    if (isTypoClose(known, normalized)) {
      count += 1;
      if (count === 1) candidate = known;
      else {
        candidate = null;
        break;
      }
    }
  }
  if (count !== 1) candidate = null;
  TYPO_CANDIDATE_CACHE.set(normalized, candidate);
  return candidate;
}

/** Splits a search query into unique normalized terms. */
export function queryTerms(query: string): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const part of query.trim().split(/\s+/)) {
    const term = normalizeArabic(part);
    if (term && !seen.has(term)) {
      seen.add(term);
      terms.push(term);
    }
  }
  return terms;
}

/** Keeps Latin digits. Kept under the old name for existing call sites. */
export function toArabicDigits(value: string | number): string {
  return String(value);
}

/** Formats an integer with Latin digits and commas as thousands separators. */
export function formatNumber(value: number): string {
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '−' : '';
  const grouped = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return sign + grouped;
}

/** Formats a decimal with Latin digits. */
export function formatDecimal(value: number, digits = 1): string {
  return value.toFixed(digits);
}

/** Formats seconds as mm:ss with Latin digits. */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

/** Returns a grammatically reasonable Arabic count label for ayahs/results. */
export function ayahCountText(count: number): string {
  if (count === 1) return 'آية واحدة';
  if (count === 2) return 'آيتان';
  if (count >= 3 && count <= 10) return `${formatNumber(count)} آيات`;
  return `${formatNumber(count)} آية`;
}

/** Returns a grammatically reasonable Arabic label for how many times a word occurs. */
export function occurrenceCountText(count: number): string {
  if (count === 1) return 'مرة واحدة';
  if (count === 2) return 'مرتين';
  if (count >= 3 && count <= 10) return `${formatNumber(count)} مرات`;
  return `${formatNumber(count)} مرة`;
}

/** Returns a grammatically reasonable Arabic label for how many surahs hold a result. */
export function surahCountText(count: number): string {
  if (count === 1) return 'سورة واحدة';
  if (count === 2) return 'سورتين';
  if (count >= 3 && count <= 10) return `${formatNumber(count)} سور`;
  return `${formatNumber(count)} سورة`;
}

/** The forms of «الله» that count as the name itself, with attached particles. */
export const ALLAH_FORMS = new Set([
  'الله',
  'والله',
  'فالله',
  'بالله',
  'لله',
  'ولله',
  'فلله',
  'تالله',
  'وتالله',
  'ابالله',
]);

// --- Arabic meaning particles (حروف المعاني) from the supplied filter list ---
// Each category maps to the normalized tokens that belong to it. A token may
// belong to several categories; its particle mask is the OR of their bits.
const PARTICLE_CATEGORY_IDS = [
  'prep',
  'prep_ext',
  'conj',
  'subj',
  'juss',
  'cond_juss',
  'cond_non',
  'inna',
  'neg',
  'interr',
  'voc',
  'fut',
  'emph',
  'resp',
  'misc',
] as const;

const PARTICLE_CATEGORY_RAW_TOKENS: Record<string, string[]> = {
  prep: ['من', 'إلى', 'عن', 'على', 'في', 'رُبّ', 'ب', 'ك', 'ل'],
  prep_ext: ['و', 'ب', 'ت', 'خلا', 'عدا', 'حاشا', 'مذ', 'منذ'],
  conj: ['و', 'ف', 'ثم', 'أو', 'أم', 'بل', 'لا', 'لكن', 'حتى'],
  subj: ['أن', 'لن', 'كي', 'إذن'],
  juss: ['لم', 'لّما', 'ل', 'لا'],
  cond_juss: ['إن', 'إذما'],
  cond_non: ['لو', 'لولا', 'لوما', 'أمّا'],
  inna: ['إن', 'أن', 'كأن', 'لكن', 'ليت', 'لعل'],
  neg: ['ما', 'لا', 'لم', 'لّما', 'لن', 'لات'],
  interr: ['هل'],
  voc: ['يا', 'أيا', 'هيا', 'أي'],
  fut: ['س', 'سوف'],
  emph: ['قد', 'ألا', 'أما'],
  resp: ['أي', 'أن', 'كلا', 'نعم', 'بلى', 'إي', 'أجل'],
  misc: ['أن', 'كي', 'ما', 'لو', 'إلا', 'هلا', 'ألا', 'لولا'],
};

/** Particle bit for one category: bits 7..21, after the seven word types. */
export function particleCategoryBit(id: string): number {
  const index = PARTICLE_CATEGORY_IDS.indexOf(id as (typeof PARTICLE_CATEGORY_IDS)[number]);
  return index >= 0 ? 1 << (7 + index) : 0;
}

const PARTICLE_TOKEN_MASKS: Record<string, number> = {};
for (const [categoryId, rawTokens] of Object.entries(PARTICLE_CATEGORY_RAW_TOKENS)) {
  const bit = particleCategoryBit(categoryId);
  for (const raw of rawTokens) {
    const norm = normalizeArabic(raw);
    if (!norm) continue;
    PARTICLE_TOKEN_MASKS[norm] = (PARTICLE_TOKEN_MASKS[norm] ?? 0) | bit;
  }
}

/** Bit mask of the particle categories that a normalized token belongs to. */
export function particleMaskForToken(token: string): number {
  return PARTICLE_TOKEN_MASKS[token] ?? 0;
}

// --- Morphology tables (morphology-rules, morphology-exceptions) ---

type PrefixKind = 'conj' | 'article' | 'imperfect';

interface PrefixRule {
  code: string;
  form: string;
  isArticle: boolean;
  kind: PrefixKind;
}

interface SuffixRule {
  code: string;
  form: string;
  morphCategory: MorphCategory;
}

interface PatternRule {
  code: string;
  template: string;
}

interface MatcherState {
  prefixes: PrefixRule[];
  suffixes: SuffixRule[];
  patterns: PatternRule[];
  fusionLemmaMap: Map<string, string[]>;
  termFormCache: Map<string, Set<string>>;
  tokenFormCache: Map<string, Set<string>>;
}

/** Rules from the two workbook tables. They are always on. */
const BASE_RULES = MORPHOLOGY_RULES.filter((rule) => rule.isActive === 1);
/** Ids of extra rules and fusions that the user switched off. */
const disabledExtraRuleIds = new Set<string>();

function buildMatcher(disabled: ReadonlySet<string>): MatcherState {
  const rules = [
    ...BASE_RULES,
    ...EXTRA_MORPHOLOGY_RULES.filter((rule) => rule.isActive === 1 && !disabled.has(rule.ruleCode)),
  ].sort((a, b) => a.priority - b.priority);

  const prefixes: PrefixRule[] = rules
    .filter((rule) => rule.slotType === 'PREFIX')
    .map((rule) => ({
      code: rule.ruleCode,
      form: normalizeArabic(rule.surfaceForm),
      isArticle: rule.ruleCode === 'PRE_AL',
      kind: (rule.morphCategory === 'VERB_PREFIX'
        ? 'imperfect'
        : rule.ruleCode === 'PRE_AL'
          ? 'article'
          : 'conj') as PrefixKind,
    }));

  const suffixes: SuffixRule[] = rules
    .filter((rule) => rule.slotType === 'SUFFIX')
    .map((rule) => ({
      code: rule.ruleCode,
      form: normalizeArabic(rule.surfaceForm),
      morphCategory: rule.morphCategory,
    }))
    .filter((rule) => rule.form.length > 0);

  const patterns: PatternRule[] = rules
    .filter((rule) => rule.slotType === 'STEM_PATTERN')
    .map((rule) => ({
      code: rule.ruleCode,
      template: normalizeArabic(rule.patternWeight ?? rule.surfaceForm),
    }));

  const fusionLemmaMap = new Map<string, string[]>();
  for (const fusion of MORPHOLOGY_FUSIONS) {
    if (disabled.has(`${FUSION_SWITCH_PREFIX}${fusion.fusionId}`)) continue;
    const token = normalizeArabic(fusion.normalizedToken);
    const lemma = normalizeArabic(fusion.lemma);
    if (!token || !lemma) continue;
    const lemmas = fusionLemmaMap.get(token) ?? [];
    if (!lemmas.includes(lemma)) lemmas.push(lemma);
    fusionLemmaMap.set(token, lemmas);
  }

  return {
    prefixes,
    suffixes,
    patterns,
    fusionLemmaMap,
    termFormCache: new Map(),
    tokenFormCache: new Map(),
  };
}

let matcher = buildMatcher(disabledExtraRuleIds);

/** Normalized words in the Quran text, used to check word-type stems. */
const knownWords = new Set<string>();
/** Cached word-type mask for each written Quran word. */
const typeMaskCache = new Map<string, number>();

/** Short words that can carry an attached pronoun (ب+ه، ل+ه، من+ه …). */
const PARTICLES = new Set([
  'ب',
  'ل',
  'م',
  'ع',
  'من',
  'عن',
  'في',
  'علي',
  'الي',
  'ان',
  'ما',
  'لا',
  'رب',
  'عند',
  'بين',
  'حول',
  'دون',
  'قبل',
  'بعد',
  'مع',
  'كل',
  'بعض',
  'غير',
  'سوي',
  'ذو',
  'ذا',
  'ذي',
]);

/** Switches extra morphology rules on or off. Word-form and word-type caches are reset. */
export function configureExtraRules(disabled: Iterable<string>): void {
  const next = new Set(disabled);
  if (next.size === disabledExtraRuleIds.size && Array.from(next).every((id) => disabledExtraRuleIds.has(id))) {
    return;
  }
  disabledExtraRuleIds.clear();
  for (const id of next) disabledExtraRuleIds.add(id);
  matcher = buildMatcher(disabledExtraRuleIds);
  typeMaskCache.clear();
}

/** Ids of the extra rules and fusions that are currently off. */
export function configuredDisabledExtraRules(): string[] {
  return Array.from(disabledExtraRuleIds);
}

/** Runs a function with a temporary rule set, then restores the current rule set. */
export function withDisabledExtraRules<T>(disabled: Iterable<string>, fn: () => T): T {
  const previous = new Set(disabledExtraRuleIds);
  configureExtraRules(disabled);
  try {
    return fn();
  } finally {
    configureExtraRules(previous);
  }
}

const ruleByCode = new Map(
  [...MORPHOLOGY_RULES, ...EXTRA_MORPHOLOGY_RULES].map((rule) => [rule.ruleCode, rule]),
);
const exceptionRuleMap = new Map<string, Set<string>>();
const exceptionFormMap = new Map<string, Set<string>>();
const exceptionLemmaMap = new Map<string, string[]>();
for (const ex of MORPHOLOGY_EXCEPTIONS) {
  const rules = exceptionRuleMap.get(ex.normalizedToken) ?? new Set<string>();
  rules.add(ex.ruleCode);
  exceptionRuleMap.set(ex.normalizedToken, rules);
  const lemma = normalizeArabic(ex.overrideLemma);
  if (lemma) {
    const lemmas = exceptionLemmaMap.get(ex.normalizedToken) ?? [];
    if (!lemmas.includes(lemma)) lemmas.push(lemma);
    exceptionLemmaMap.set(ex.normalizedToken, lemmas);
  }
  const rule = ruleByCode.get(ex.ruleCode);
  if (!rule) continue;
  const forms = exceptionFormMap.get(ex.normalizedToken) ?? new Set<string>();
  const form = rule.slotType === 'STEM_PATTERN'
    ? normalizeArabic(rule.patternWeight ?? rule.surfaceForm)
    : normalizeArabic(rule.surfaceForm);
  forms.add(form);
  exceptionFormMap.set(ex.normalizedToken, forms);
}

/** True when the exceptions table stops this rule for the word or its original token. */
function isAffixBlocked(word: string, original: string, form: string, code: string): boolean {
  for (const candidate of word === original ? [word] : [word, original]) {
    if (exceptionRuleMap.get(candidate)?.has(code)) return true;
    if (exceptionFormMap.get(candidate)?.has(form)) return true;
  }
  return false;
}

function isPatternBlocked(word: string, original: string, code: string, template: string): boolean {
  for (const candidate of word === original ? [word] : [word, original]) {
    if (exceptionRuleMap.get(candidate)?.has(code)) return true;
    if (exceptionFormMap.get(candidate)?.has(template)) return true;
  }
  return false;
}

interface PrefixResult {
  form: string;
  count: number;
  /** True when a verb prefix (ي، ت، أ، ن) was removed on the way to this form. */
  imperfect: boolean;
  /** True when only conjunction or preposition prefixes were removed. */
  safe: boolean;
}

interface SuffixResult {
  form: string;
  count: number;
  /** True when every removed suffix was a pronoun (or nothing was removed). */
  allShortOk: boolean;
}

/**
 * Removes active prefix rules up to three levels deep, respecting the
 * exceptions table. A one-letter conjunction must leave at least two letters,
 * so «ومن» gives «من». «ك» needs four letters on the token side, so «كتاب»
 * does not give «تاب». On the query side a one-letter conjunction needs four
 * letters, so «الكتاب» does not give «تاب». A verb prefix (ي، ت، أ، ن) needs
 * three letters and stops the chain, so «يعلم» gives «علم» but «يؤمن» does
 * not give «ومن» then «من».
 */
function stripPrefixes(word: string, termSide: boolean): PrefixResult[] {
  const out = new Map<string, { count: number; imperfect: boolean; safe: boolean }>([
    [word, { count: 0, imperfect: false, safe: true }],
  ]);
  const stack: {
    current: string;
    articleRemoved: boolean;
    imperfectRemoved: boolean;
    imperfect: boolean;
    safe: boolean;
    depth: number;
  }[] = [{ current: word, articleRemoved: false, imperfectRemoved: false, imperfect: false, safe: true, depth: 0 }];
  while (stack.length > 0) {
    const { current, articleRemoved, imperfectRemoved, imperfect, safe, depth } = stack.pop()!;
    // A verb prefix is the last prefix before the stem, so stop here.
    if (imperfectRemoved || depth >= 3) continue;
    for (const rule of matcher.prefixes) {
      if (articleRemoved && !rule.isArticle) continue;
      if (!rule.form || !current.startsWith(rule.form)) continue;
      // The alef of «ال» is not the hamza of the first-person verb prefix.
      if (rule.kind === 'imperfect' && rule.form === 'ا' && current.startsWith('ال')) continue;
      const rest = current.slice(rule.form.length);
      let minRemain = 2;
      if (rule.kind === 'imperfect') {
        minRemain = 3;
      } else if (!rule.isArticle && rule.form.length === 1) {
        if (termSide) minRemain = 4;
        else minRemain = rule.form === 'ك' ? 4 : 2;
      }
      if (rest.length < minRemain) continue;
      if (isAffixBlocked(current, word, rule.form, rule.code)) continue;
      const count = (out.get(current)?.count ?? 0) + 1;
      const nextImperfect = imperfect || rule.kind === 'imperfect';
      const nextSafe = safe && !rule.isArticle && rule.kind === 'conj';
      const prev = out.get(rest);
      if (prev === undefined || count < prev.count) {
        out.set(rest, { count, imperfect: nextImperfect, safe: nextSafe });
        stack.push({
          current: rest,
          articleRemoved: articleRemoved || rule.isArticle,
          imperfectRemoved: rule.kind === 'imperfect',
          imperfect: nextImperfect,
          safe: nextSafe,
          depth: depth + 1,
        });
      }
    }
  }
  return Array.from(out.entries()).map(([form, info]) => ({
    form,
    count: info.count,
    imperfect: info.imperfect,
    safe: info.safe,
  }));
}

/**
 * Removes active suffix rules up to two levels deep, respecting the
 * exceptions table. A longer suffix wins over a one-letter suffix. A
 * one-letter pronoun suffix («ه»، «ك») can leave two letters, so «منه» gives
 * «من»; other one-letter suffixes need three letters, so «مات» does not give
 * «ما». Multi-letter suffixes need two letters, so «منهم» gives «من».
 */
function stripSuffixes(word: string, original: string): SuffixResult[] {
  const out = new Map<string, { count: number; allShortOk: boolean }>([
    [word, { count: 0, allShortOk: true }],
  ]);
  const stack: { current: string; depth: number }[] = [{ current: word, depth: 0 }];
  while (stack.length > 0) {
    const { current, depth } = stack.pop()!;
    if (depth >= 2) continue;
    const base = out.get(current) ?? { count: 0, allShortOk: true };
    const applicable: { rule: SuffixRule; rest: string; shortOk: boolean }[] = [];
    for (const rule of matcher.suffixes) {
      if (!current.endsWith(rule.form)) continue;
      const rest = current.slice(0, current.length - rule.form.length);
      const shortOk = rule.morphCategory === 'PRONOUN';
      const minRemain = rule.form.length === 1 && !shortOk ? 3 : 2;
      if (rest.length < minRemain) continue;
      if (isAffixBlocked(current, original, rule.form, rule.code)) continue;
      applicable.push({ rule, rest, shortOk });
    }
    // A longer suffix wins over a single-letter one. For example «رحمنا» ends
    // with «نا» (1P pronoun), not with a bare alef that would leave «رحمن».
    const hasLonger = applicable.some(({ rule }) => rule.form.length >= 2);
    for (const { rule, rest, shortOk } of applicable) {
      if (hasLonger && rule.form.length === 1) continue;
      const next = { count: base.count + 1, allShortOk: base.allShortOk && shortOk };
      const prev = out.get(rest);
      if (prev === undefined) {
        out.set(rest, next);
        stack.push({ current: rest, depth: depth + 1 });
      }
    }
  }
  return Array.from(out.entries()).map(([form, info]) => ({
    form,
    count: info.count,
    allShortOk: info.allShortOk,
  }));
}

/** Returns the three root letters when a word follows a broken-plural pattern, else null. */
function extractRoot(word: string, original: string, template: string, code: string): string | null {
  if (!template || word.length !== template.length) return null;
  if (isPatternBlocked(word, original, code, template)) return null;
  const radicals: Record<string, string> = {};
  for (let i = 0; i < template.length; i += 1) {
    const letter = template[i];
    if (letter === 'ف' || letter === 'ع' || letter === 'ل') {
      radicals[letter] = word[i];
    } else if (word[i] !== letter) {
      return null;
    }
  }
  const root = `${radicals['ف'] ?? ''}${radicals['ع'] ?? ''}${radicals['ل'] ?? ''}`;
  return root.length === 3 ? root : null;
}

/**
 * Builds the forms of a word from the morphology tables only: the word
 * itself, active prefixes and suffixes removed, roots of broken-plural
 * patterns, and the lemmas from the exceptions table.
 */
function morphologicalForms(word: string, termSide: boolean): Set<string> {
  const cache = termSide ? matcher.termFormCache : matcher.tokenFormCache;
  const cached = cache.get(word);
  if (cached) return cached;

  const forms = new Set<string>();
  const stems = new Set<string>();
  for (const pref of stripPrefixes(word, termSide)) {
    // A fusion row gives the stem of a fused pronoun, such as «منا» ← «من».
    // Apply it only after conjunction prefixes, so «ومنا» gives «من» but
    // «آمنا» (ا + منا) does not.
    if (pref.safe) {
      for (const lemma of matcher.fusionLemmaMap.get(pref.form) ?? []) forms.add(lemma);
    }
    for (const suf of stripSuffixes(pref.form, word)) {
      // A two-letter stem needs clear affixes: no verb prefix and either
      // prefixes alone or pronoun suffixes. This stops chains such as
      // «فيكون» → «فيك» → «في» and «آمنه» → «منه» → «من».
      if (suf.form.length === 2 && (pref.imperfect || (suf.count > 0 && !suf.allShortOk))) {
        continue;
      }
      forms.add(suf.form);
      stems.add(suf.form);
    }
  }
  // Broken-plural patterns apply only to a stem that has no affix left to
  // remove. This stops false roots such as «صلها» matching the «فعلاء» pattern.
  // A word with an exception lemma uses that lemma instead of a pattern root,
  // so «مساكين» does not also produce the root «سكن».
  if (!exceptionLemmaMap.has(word)) {
    for (const stem of stems) {
      if (
        stem.length >= 4 &&
        stripPrefixes(stem, termSide).some((pref) => pref.count > 0 && !pref.imperfect)
      ) {
        continue;
      }
      if (stripSuffixes(stem, stem).length > 1) continue;
      for (const pattern of matcher.patterns) {
        const root = extractRoot(stem, word, pattern.template, pattern.code);
        if (root) forms.add(root);
      }
    }
  }
  // An exception row may give the lemma of a word, such as «مساكين» ← «مسكين».
  for (const lemma of exceptionLemmaMap.get(word) ?? []) forms.add(lemma);
  cache.set(word, forms);
  return forms;
}

/**
 * True when an attached pronoun suffix is the query word itself. For example
 * «هم» matches «منهم» and «عليهم». The exceptions table still blocks a
 * suffix, so «هم» does not match «جهنم».
 */
function pronounSuffixMatches(token: string, term: string): boolean {
  if (term.length < 2) return false;
  for (const rule of matcher.suffixes) {
    if (rule.morphCategory !== 'PRONOUN' || rule.form.length < 2 || rule.form !== term) continue;
    if (!token.endsWith(rule.form)) continue;
    const rest = token.slice(0, token.length - rule.form.length);
    if (rest.length < 2) continue;
    if (isAffixBlocked(token, token, rule.form, rule.code)) continue;
    return true;
  }
  return false;
}

/** Forms of a word token under the current morphology rules. */
export function tokenWordForms(token: string): Set<string> {
  return morphologicalForms(token, false);
}

/** Forms of a query term under the current morphology rules. */
export function termWordForms(term: string): Set<string> {
  return morphologicalForms(term, true);
}

/** True when a query term is a two-letter-or-longer pronoun suffix, like «هم». */
export function isPronounQueryTerm(term: string): boolean {
  return matcher.suffixes.some(
    (rule) => rule.morphCategory === 'PRONOUN' && rule.form.length >= 2 && rule.form === term,
  );
}

/**
 * True when a normalized token matches the query term under the morphology
 * tables: the token must equal the term or one of its forms after active
 * prefixes and suffixes are removed (with exceptions applied). There is no
 * plain substring match: «من» does not match «الرحمن», because «الرح» is not
 * a prefix and «من» is not a suffix rule. Extra rules add verb prefixes
 * (ي، ت، أ، ن), «واو الجماعة» (قالوا ← قال), and fused pronouns
 * (منا ← من، مني ← من).
 */
export function tokenMatchesTerm(token: string, term: string): boolean {
  // Keep «الله» apart from words such as «له»، «اللهم» and «اللهو».
  if (term === 'الله') return ALLAH_FORMS.has(token);
  if (token === 'اللهم' && term !== 'اللهم') return false;

  const tokenForms = morphologicalForms(token, false);
  const termForms = morphologicalForms(term, true);
  for (const form of termForms) {
    if (tokenForms.has(form)) return true;
  }
  if (!isKnownCorpusTerm(term)) {
    const candidate = uniqueTypoCandidate(term);
    if (candidate !== null && token === candidate) return true;
  }
  return pronounSuffixMatches(token, term);
}

// --- Search match mode, word types and search options ---

export type SearchMatchMode = 'exact' | 'contains' | 'root' | 'lemma';

export type WordTypeId =
  | 'plural_m'
  | 'plural_f'
  | 'broken_plural'
  | 'dual'
  | 'feminine'
  | 'detached_pronoun'
  | 'attached_pronoun';

export const WORD_TYPE_IDS: WordTypeId[] = [
  'plural_m',
  'plural_f',
  'broken_plural',
  'dual',
  'feminine',
  'detached_pronoun',
  'attached_pronoun',
];

interface WordTypeOption {
  id: WordTypeId;
  label: string;
  description: string;
}

export const WORD_TYPE_OPTIONS: WordTypeOption[] = [
  { id: 'plural_m', label: 'جمع المذكر السالم', description: 'مثل: مؤمنون، مؤمنين، العالمين' },
  { id: 'plural_f', label: 'جمع المؤنث السالم', description: 'مثل: مؤمنات، آيات، الصالحات' },
  { id: 'broken_plural', label: 'جمع التكسير', description: 'مثل: قلوب، رجال، مساجد، علماء' },
  { id: 'dual', label: 'المثنى', description: 'مثل: رجلان، رجلين، هذان' },
  { id: 'feminine', label: 'المؤنث', description: 'مثل: جنة، صلاة، مؤمنة، كبرى' },
  {
    id: 'detached_pronoun',
    label: 'الضمائر المنفصلة',
    description: 'مثل: أنا، نحن، هو، هي، هم، أنتم، إياه',
  },
  {
    id: 'attached_pronoun',
    label: 'الضمائر المتصلة',
    description: 'مثل: كتابه، كتابهم، كتابك، كتابنا، ربي',
  },
];

export const WORD_TYPE_LABELS = Object.fromEntries(
  WORD_TYPE_OPTIONS.map((option) => [option.id, option.label]),
) as Record<WordTypeId, string>;

const WORD_TYPE_INDEX = new Map<WordTypeId, number>(
  WORD_TYPE_IDS.map((id, index) => [id, index]),
);

/** Rule groups that can be left out of search results and counts. */
export type SearchExclusionId =
  | 'plural_letters'
  | 'feminine_letters'
  | 'dual_letters'
  | 'detached_pronoun'
  | 'attached_pronoun'
  | 'prep'
  | 'prep_ext'
  | 'conj'
  | 'subj'
  | 'juss'
  | 'cond_juss'
  | 'cond_non'
  | 'inna'
  | 'neg'
  | 'interr'
  | 'voc'
  | 'fut'
  | 'emph'
  | 'resp'
  | 'misc';

interface SearchExclusionOption {
  id: SearchExclusionId;
  label: string;
  description: string;
  /** Bit mask of word types and particle bits that this rule group covers. */
  mask: number;
}

export const SEARCH_EXCLUSION_OPTIONS: SearchExclusionOption[] = [
  {
    id: 'plural_letters',
    label: 'أحرف الجمع',
    description: 'مثل: مؤمنون، مؤمنين، مؤمنات، الصالحات',
    mask: wordTypeMask(['plural_m', 'plural_f']),
  },
  {
    id: 'feminine_letters',
    label: 'أحرف التأنيث',
    description: 'مثل: جنة، صلاة، مؤمنة، كبرى',
    mask: wordTypeMask(['feminine']),
  },
  {
    id: 'dual_letters',
    label: 'أحرف المثنى',
    description: 'مثل: رجلان، رجلين، هذان',
    mask: wordTypeMask(['dual']),
  },
  {
    id: 'detached_pronoun',
    label: 'الضمائر المنفصلة',
    description: 'مثل: أنا، نحن، هو، هي، هم، أنتم، إياه',
    mask: wordTypeMask(['detached_pronoun']),
  },
  {
    id: 'attached_pronoun',
    label: 'الضمائر المتصلة',
    description: 'مثل: كتابه، كتابهم، كتابك، كتابنا، ربي',
    mask: wordTypeMask(['attached_pronoun']),
  },
  {
    id: 'prep',
    label: 'حروف الجر الأصلية',
    description: 'مثل: من، إلى، عن، على، في، رب، ب، ك، ل',
    mask: 0,
  },
  {
    id: 'prep_ext',
    label: 'حروف الجر للقسم والاستثناء والزمان',
    description: 'مثل: و، ب، ت (للقسم)، خلا، عدا، حاشا، مذ، منذ',
    mask: 0,
  },
  {
    id: 'conj',
    label: 'حروف العطف',
    description: 'مثل: و، ف، ثم، أو، أم، بل، لا، لكن، حتى',
    mask: 0,
  },
  {
    id: 'subj',
    label: 'حروف نصب الفعل المضارع',
    description: 'مثل: أن، لن، كي، إذن',
    mask: 0,
  },
  {
    id: 'juss',
    label: 'حروف جزم الفعل المضارع',
    description: 'مثل: لم، لّما، ل (الأمر)، لا (الناهية)',
    mask: 0,
  },
  {
    id: 'cond_juss',
    label: 'حروف الشرط الجازمة',
    description: 'مثل: إنْ، إذما',
    mask: 0,
  },
  {
    id: 'cond_non',
    label: 'حروف الشرط غير الجازمة',
    description: 'مثل: لو، لولا، لوما، أما',
    mask: 0,
  },
  {
    id: 'inna',
    label: 'الحروف المشبّهة بالفعل',
    description: 'مثل: إنّ، أن، كأنّ، لكنّ، ليت، لعلّ',
    mask: 0,
  },
  {
    id: 'neg',
    label: 'حروف النفي',
    description: 'مثل: ما، لا، لم، لّما، لن، لات',
    mask: 0,
  },
  {
    id: 'interr',
    label: 'حروف الاستفهام',
    description: 'مثل: الهمزة (أ)، هل',
    mask: 0,
  },
  {
    id: 'voc',
    label: 'حروف النداء',
    description: 'مثل: يا، أيا، هيا، أي',
    mask: 0,
  },
  {
    id: 'fut',
    label: 'حروف الاستقبال',
    description: 'مثل: السين (س)، سوف',
    mask: 0,
  },
  {
    id: 'emph',
    label: 'حروف التوكيد والتنبيه',
    description: 'مثل: نونا التوكيد، لام الابتداء، قد، ألا، أما',
    mask: 0,
  },
  {
    id: 'resp',
    label: 'حروف التفسير والردع والجواب',
    description: 'مثل: أي، أنْ (تفسيرية)، كلاّ، نعم، بلى، إي، أجل',
    mask: 0,
  },
  {
    id: 'misc',
    label: 'حروف المصدرية والاستثناء والتحضيض',
    description: 'مثل: أنْ، أنّ، كي، ما، لو، إلاّ، هلاّ، ألا، لولا',
    mask: 0,
  },
];

// Assign particle bits to the particle exclusion options (bits 7..21).
for (const option of SEARCH_EXCLUSION_OPTIONS) {
  const bit = particleCategoryBit(option.id);
  if (bit) option.mask = bit;
}

export const SEARCH_EXCLUSION_IDS: SearchExclusionId[] = SEARCH_EXCLUSION_OPTIONS.map(
  (option) => option.id,
);

export const SEARCH_EXCLUSION_LABELS = Object.fromEntries(
  SEARCH_EXCLUSION_OPTIONS.map((option) => [option.id, option.label]),
) as Record<SearchExclusionId, string>;

/** Bit mask of the word types and particle bits left out of search. */
export function exclusionTypeMask(exclusions: readonly SearchExclusionId[]): number {
  let mask = 0;
  for (const id of exclusions) {
    for (const option of SEARCH_EXCLUSION_OPTIONS) {
      if (option.id === id) mask |= option.mask;
    }
  }
  return mask;
}

export interface SearchOptions {
  /** «exact»: word forms per morphology rules. «contains»: any part of a word. «root»/«lemma»: root/lemma matching with fallback. */
  matchMode: SearchMatchMode;
  /** Word types to search in. Empty means all words. */
  wordTypes: WordTypeId[];
  /** Rule groups whose words are left out of search results and counts. */
  exclude: SearchExclusionId[];
  /** Revelation period scope. Default 'all'. */
  revelation: 'all' | 'meccan' | 'medinan';
  /** Optional surah range start (1-114). */
  surahStart: number | null;
  /** Optional surah range end (1-114). */
  surahEnd: number | null;
  /** Optional juz range start (1-30). */
  juzStart: number | null;
  /** Optional juz range end (1-30). */
  juzEnd: number | null;
  /** Require multi-word terms to appear in order. */
  orderedPhrase: boolean;
  /** Max token gap between consecutive terms (0-9), or null for unlimited. */
  maxWordGap: number | null;
  /** Include the opening basmala in counts. Default false. */
  includeOpeningBasmala: boolean;
}

export const DEFAULT_SEARCH_OPTIONS: SearchOptions = {
  matchMode: 'exact',
  wordTypes: [],
  exclude: [],
  revelation: 'all',
  surahStart: null,
  surahEnd: null,
  juzStart: null,
  juzEnd: null,
  orderedPhrase: false,
  maxWordGap: null,
  includeOpeningBasmala: false,
};

/** A pair of filters that cancel each other out (inclusion + matching exclusion). */
export interface SearchFilterConflict {
  inclusion: WordTypeId;
  exclusion: SearchExclusionId;
}

/** Pairs where an inclusion filter and an exclusion filter cover the same words. */
const INCLUSION_EXCLUSION_CONFLICT_PAIRS: ReadonlyArray<readonly [WordTypeId, SearchExclusionId]> = [
  ['plural_m', 'plural_letters'],
  ['plural_f', 'plural_letters'],
  ['dual', 'dual_letters'],
  ['feminine', 'feminine_letters'],
  ['detached_pronoun', 'detached_pronoun'],
  ['attached_pronoun', 'attached_pronoun'],
];

/** Returns the active conflicts between inclusion (word types) and exclusion filters. */
export function conflictingSearchFilters(options: SearchOptions): SearchFilterConflict[] {
  const inclusions = new Set(options.wordTypes);
  const exclusions = new Set(options.exclude);
  const result: SearchFilterConflict[] = [];
  for (const [inclusion, exclusion] of INCLUSION_EXCLUSION_CONFLICT_PAIRS) {
    if (inclusions.has(inclusion) && exclusions.has(exclusion)) {
      result.push({ inclusion, exclusion });
    }
  }
  return result;
}

/** Removes the exclusions that conflict with the currently selected inclusions. */
export function resolveSearchFilterConflicts(options: SearchOptions): SearchOptions {
  const conflicts = conflictingSearchFilters(options);
  if (conflicts.length === 0) return options;
  const conflictingExclusions = new Set(conflicts.map((conflict) => conflict.exclusion));
  return { ...options, exclude: options.exclude.filter((id) => !conflictingExclusions.has(id)) };
}
/** Converts a word-type list to a compact bit mask for fast search. */
export function wordTypeMask(wordTypes: readonly WordTypeId[]): number {
  let mask = 0;
  for (const id of wordTypes) {
    const index = WORD_TYPE_INDEX.get(id);
    if (index !== undefined) mask |= 1 << index;
  }
  return mask;
}

/** Pronouns that stand as their own word in the text. */
export const DETACHED_PRONOUN_TOKENS = new Set([
  'انا',
  'نحن',
  'انت',
  'انتما',
  'انتم',
  'انتن',
  'هو',
  'هي',
  'هما',
  'هم',
  'هن',
  'اياي',
  'ايانا',
  'اياك',
  'اياكما',
  'اياكم',
  'اياكن',
  'اياه',
  'اياها',
  'اياهما',
  'اياهم',
  'اياهن',
]);

/** Registers one written word from the Quran text, so word types can check stems. */
export function registerWordSurface(rawWord: string): void {
  const normalized = normalizeArabic(rawWord);
  if (normalized) knownWords.add(normalized);
}

// --- Word-type classification from the written, vocalized word ---

interface RawLetter {
  ch: string;
  /** Vowel on this letter: a fatha, u damma, i kasra, or - for none. */
  v: string;
  rawIndex: number;
}

const WORD_MARK =
  /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u0640\u200C\u200D\u200E\u200F\u202A-\u202E\u2066-\u2069\uFE00-\uFE0F\uFEFF]/;
const LETTER_VOWELS: Record<string, string> = {
  '\u064E': 'a',
  '\u064B': 'a',
  '\u064F': 'u',
  '\u064C': 'u',
  '\u0650': 'i',
  '\u064D': 'i',
};
const SHADDA = '\u0651';

function parseRawLetters(raw: string): RawLetter[] {
  const letters: RawLetter[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === SHADDA) continue;
    const vowel = LETTER_VOWELS[ch];
    if (vowel) {
      if (letters.length > 0) letters[letters.length - 1].v = vowel;
      continue;
    }
    if (WORD_MARK.test(ch)) continue;
    letters.push({ ch, v: '-', rawIndex: i });
  }
  return letters;
}

/** Letter shape used by the pattern weights (أ إ آ ← ا، ة ← ه، ء is dropped). */
function patternLetter(ch: string): string {
  if ('\u0623\u0625\u0622\u0671'.includes(ch)) return '\u0627';
  if (ch === '\u0629') return '\u0647';
  if (ch === '\u0624') return '\u0648';
  if (ch === '\u0626' || ch === '\u0649') return '\u064A';
  if (ch === '\u0621') return '';
  return ch;
}

function letterSignature(letters: RawLetter[]): string {
  return letters
    .map((letter, index) => (index === letters.length - 1 ? '-' : letter.v))
    .join('');
}

interface BrokenPattern {
  code: string;
  signature: string;
  length: number;
  /** Fixed letters of the weight, such as the alef of أَفْعَال and meem of مَفَاعِل. */
  literals: [number, string][];
}

const BROKEN_PATTERNS: BrokenPattern[] = MORPHOLOGY_RULES.filter(
  (rule) => rule.slotType === 'STEM_PATTERN' && rule.patternWeight,
).map((rule) => {
  const letters = parseRawLetters(rule.patternWeight ?? '');
  const shapes = letters.map((letter) => patternLetter(letter.ch));
  const literals: [number, string][] = [];
  shapes.forEach((shape, index) => {
    if (shape && shape !== '\u0641' && shape !== '\u0639' && shape !== '\u0644') {
      literals.push([index, shape]);
    }
  });
  return {
    code: rule.ruleCode,
    signature: letterSignature(letters),
    length: letters.length,
    literals,
  };
});

const BLOCKED_RULES = new Set(
  MORPHOLOGY_EXCEPTIONS.map((item) => `${item.normalizedToken}|${item.ruleCode}`),
);

const NON_TYPE_TOKENS = new Set<string>(['اللهم', ...ALLAH_FORMS]);
const FEMININE_STOP = new Set(['موسي', 'عيسي', 'يحيي', 'موتي', 'يتامي', 'اساري']);
const PRONOUN_STOP = new Set([
  'ذلك',
  'كذلك',
  'اوليك',
  'الملك',
  'ملك',
  'اله',
  'اليس',
  'ليس',
  'هذه',
  'هذان',
  'هذين',
  'اللذين',
  'اللتين',
  'هولاء',
  'اللاتي',
  'اللائي',
  'ايها',
  'ايتها',
  'ذلكم',
  'ذلكن',
  'كذلكم',
  'يهدي',
  'ذلي',
]);
const PLURAL_M_ALLOW = new Set(['متق', 'مهتد', 'معتد', 'مقتد', 'مفتري', 'مفتر', 'متوكل', 'متذكر']);
const PLURAL_F_ALLOW = new Set(['بن']);
const DUAL_ALLOW = new Set(['اثن', 'هذ', 'هات', 'اللذ', 'اللت', 'كلت']);
const BROKEN_STOP = new Set([
  'حساب',
  'حجاب',
  'لباس',
  'حمار',
  'غبار',
  'رصاص',
  'نحاس',
  'عقاب',
  'صيام',
  'قيام',
  'نكاح',
  'قتال',
  'جدال',
  'خصام',
  'فراق',
  'بلاغ',
  'طلاب',
  'شراب',
  'صراط',
  'بذات',
  'صفات',
]);
/** Stems that end like a dual but are singular nouns in the Quran. */
const DUAL_STOP_STEMS = new Set([
  'انس',
  'شيط',
  'سلط',
  'سبح',
  'رمض',
  'فرق',
  'لقم',
  'سلم',
  'سليم',
  'عمر',
  'هر',
  'قر',
  'عدو',
  'بني',
  'خسر',
  'غفر',
  'بهت',
  'ميز',
  'حسن',
  'احس',
  'ايم',
  'كفر',
  'رحم',
  'غضب',
  'مرج',
  'رهب',
  'قضب',
  'بست',
]);
/** Stems that end like a sound plural but are proper names. */
const PLURAL_STOP_STEMS = new Set([
  'فرع',
  'هر',
  'قار',
  'هاما',
  'جال',
  'طال',
  'فلسط',
  'يقط',
  'اسراي',
  'اسماع',
  'جبر',
  'ميك',
  'يعق',
  'يوس',
  'يون',
  'ادري',
  'الي',
  'زكر',
  'طل',
]);

function stripArticlePrefix(rest: string): string {
  if (rest.startsWith('\u0627\u0644') && rest.length > 3) return rest.slice(2);
  return rest;
}

/**
 * Prefix-stripped written variants of a word. Only safe cuts are made:
 * أل، و، ف، and ب/ك/ل with أل. Short two-letter stems are not left from cuts
 * that include أل, so «بالهمّ» is not read as «بـ + ال + هم».
 */
function prefixVariants(raw: string): string[] {
  const variants = new Set<string>([raw]);
  const queue: { raw: string; depth: number }[] = [{ raw, depth: 0 }];
  while (queue.length > 0) {
    const { raw: current, depth } = queue.pop()!;
    const letters = parseRawLetters(current);
    const bare = letters.map((letter) => letter.ch).join('');
    const cut = (count: number): string => (letters[count] ? current.slice(letters[count].rawIndex) : '');
    const candidates: string[] = [];
    if (bare.startsWith('\u0627\u0644') && letters.length >= 5) candidates.push(cut(2));
    if (bare.startsWith('\u0644\u0644') && letters.length >= 5) {
      candidates.push(current.slice(0, letters[0].rawIndex) + '\u0627' + current.slice(letters[1].rawIndex));
    }
    for (const prefix of ['\u0628\u0627\u0644', '\u0643\u0627\u0644', '\u0641\u0627\u0644']) {
      if (bare.startsWith(prefix) && letters.length >= 6) candidates.push(cut(3));
    }
    if ((letters[0]?.ch === '\u0648' || letters[0]?.ch === '\u0641') && letters.length >= 3) {
      candidates.push(cut(1));
    }
    for (const candidate of candidates) {
      if (!candidate || depth >= 2 || variants.has(candidate) || parseRawLetters(candidate).length < 2) {
        continue;
      }
      variants.add(candidate);
      queue.push({ raw: candidate, depth: depth + 1 });
    }
  }
  return Array.from(variants);
}

/** Bit mask of the word types of one written Quran word. */
function computeRawTypeMask(raw: string): number {
  const norm = normalizeArabic(raw);
  if (!norm) return 0;
  if (NON_TYPE_TOKENS.has(norm)) return 0;

  const variants = prefixVariants(raw);
  const entries = variants
    .map((variant) => ({
      raw: variant,
      norm: normalizeArabic(variant),
      bare: parseRawLetters(variant)
        .map((letter) => letter.ch)
        .join(''),
    }))
    .filter((entry) => entry.norm.length >= 2)
    .sort((a, b) => a.norm.length - b.norm.length);
  const core = entries[0];
  if (!core) return 0;
  const coreNorm = core.norm;
  const coreBare = core.bare;
  if (NON_TYPE_TOKENS.has(coreNorm)) return 0;

  if (DETACHED_PRONOUN_TOKENS.has(norm) || DETACHED_PRONOUN_TOKENS.has(coreNorm)) {
    return wordTypeMask(['detached_pronoun']);
  }

  const found = new Set<WordTypeId>();

  // Feminine: taa marbuta and alif maqsura, read from the written letters.
  if (coreBare.endsWith('\u0629')) {
    const rest = stripArticlePrefix(normalizeArabic(coreBare.slice(0, -1)));
    if (rest.length >= 2 && !FEMININE_STOP.has(rest) && !FEMININE_STOP.has(coreNorm)) {
      found.add('feminine');
    }
  } else if (coreBare.endsWith('\u0649')) {
    const rest = stripArticlePrefix(normalizeArabic(coreBare.slice(0, -1)));
    if (rest.length >= 3 && !FEMININE_STOP.has(rest) && !FEMININE_STOP.has(coreNorm)) {
      found.add('feminine');
    }
  }

  const suffixes = matcher.suffixes;
  const formsOf = (category: MorphCategory): SuffixRule[] =>
    suffixes
      .filter((rule) => rule.morphCategory === category)
      .sort((a, b) => b.form.length - a.form.length);
  const matchSuffix = (rules: SuffixRule[], minRest: number) => {
    for (const rule of rules) {
      if (!coreNorm.endsWith(rule.form)) continue;
      const rest = coreNorm.slice(0, coreNorm.length - rule.form.length);
      if (rest.length < minRest) continue;
      return { rule, form: rule.form, rest, stem: stripArticlePrefix(rest) };
    }
    return null;
  };

  const pluralFRules = formsOf('PLURAL_F');
  if (pluralFRules.length > 0 && !found.has('plural_f')) {
    const hit = matchSuffix(pluralFRules, 2);
    if (
      hit &&
      !BLOCKED_RULES.has(`${norm}|${hit.rule.code}`) &&
      (hit.stem.length >= 3 || knownWords.has(hit.stem) || PLURAL_F_ALLOW.has(hit.stem))
    ) {
      found.add('plural_f');
    }
  }

  const coreLetters = parseRawLetters(core.raw);
  const vowelBefore = (form: string): string => {
    const index = coreLetters.length - form.length - 1;
    return index >= 0 ? coreLetters[index].v : '-';
  };
  const isYin = (form: string): boolean =>
    coreBare.endsWith('\u064A\u0646') && coreNorm.endsWith(form);

  const pluralMRules = formsOf('PLURAL_M');
  if (pluralMRules.length > 0 && !found.has('plural_m')) {
    const hit = matchSuffix(pluralMRules, 3);
    if (hit) {
      // «ين» is dual with fatha before ya, and sound plural with kasra before ya.
      const dualYin =
        hit.form === '\u064A\u0646' &&
        isYin(hit.form) &&
        (vowelBefore(hit.form) === 'a' || vowelBefore(hit.form) === '-');
      const blocked = BLOCKED_RULES.has(`${norm}|${hit.rule.code}`);
      const known =
        knownWords.has(hit.stem) ||
        knownWords.has(`\u0627\u0644${hit.stem}`) ||
        PLURAL_M_ALLOW.has(hit.stem);
      if (!dualYin && !blocked && !PLURAL_STOP_STEMS.has(hit.stem) && !PLURAL_STOP_STEMS.has(hit.rest) && known) {
        found.add('plural_m');
      }
    }
  }

  const dualRules = formsOf('DUAL');
  if (dualRules.length > 0 && !found.has('dual')) {
    const hit = matchSuffix(dualRules, 3);
    if (hit) {
      const pluralYin =
        hit.form === '\u064A\u0646' &&
        isYin(hit.form) &&
        (vowelBefore(hit.form) === 'i' || vowelBefore(hit.form) === '-');
      const blocked = BLOCKED_RULES.has(`${norm}|${hit.rule.code}`);
      const known =
        knownWords.has(hit.stem) ||
        knownWords.has(`\u0627\u0644${hit.stem}`) ||
        PLURAL_M_ALLOW.has(hit.stem) ||
        DUAL_ALLOW.has(hit.stem);
      if (!pluralYin && !blocked && !DUAL_STOP_STEMS.has(hit.stem) && !DUAL_STOP_STEMS.has(hit.rest) && known) {
        found.add('dual');
      }
    }
  }

  const pronounRules = formsOf('PRONOUN');
  if (pronounRules.length > 0 && !PRONOUN_STOP.has(norm) && !PRONOUN_STOP.has(coreNorm)) {
    for (const rule of pronounRules) {
      if (!coreNorm.endsWith(rule.form)) continue;
      const rest = coreNorm.slice(0, coreNorm.length - rule.form.length);
      if (rest.length < (rule.form.length === 1 ? 1 : 2)) continue;
      if (BLOCKED_RULES.has(`${norm}|${rule.code}`)) continue;
      // Normalization turns ة into ه and ى into ي; check the written letter.
      if (rule.form === '\u0647' && !coreBare.endsWith('\u0647')) continue;
      if (rule.form === '\u064A' && !coreBare.endsWith('\u064A')) continue;
      const stem = stripArticlePrefix(rest);
      const known =
        PARTICLES.has(stem) ||
        (stem.length >= 2 && (knownWords.has(stem) || knownWords.has(`\u0627\u0644${stem}`))) ||
        (rule.form.length >= 2 && rest.length >= 4);
      if (known) {
        found.add('attached_pronoun');
        break;
      }
    }
  }

  // Broken plural: compare the vocalized word with the pattern weights.
  // Prefix and pronoun suffixes are cut first, then every fixed pattern
  // letter and every vowel must agree.
  const patternCandidates = new Set<string>(variants);
  for (const variant of variants) {
    const letters = parseRawLetters(variant);
    const bare = letters.map((letter) => letter.ch).join('');
    for (const prefix of ['\u0628', '\u0643', '\u0644']) {
      const addCandidate = (cutIndex: number) => {
        const candidate = variant.slice(letters[cutIndex]?.rawIndex ?? variant.length);
        const first = candidate ? parseRawLetters(candidate)[0] : undefined;
        if (candidate && first && !['\u064A', '\u0648', '\u0649', '\u0626'].includes(first.ch)) {
          patternCandidates.add(candidate);
        }
      };
      if (bare.startsWith(prefix) && letters.length > 3) addCandidate(1);
      if (bare.startsWith(prefix + '\u0627\u0644') && letters.length > 5) addCandidate(3);
    }
  }

  const pronounCuts = [
    '\u0647\u0645\u0627',
    '\u0643\u0645\u0627',
    '\u0647\u0645',
    '\u0647\u0646',
    '\u0647\u0627',
    '\u0643\u0645',
    '\u0643\u0646',
    '\u0646\u0627',
    '\u0646\u064A',
    '\u0647',
    '\u0643',
    '\u064A',
  ];
  brokenPlural: for (const candidate of patternCandidates) {
    const letters = parseRawLetters(candidate);
    const candidateNorm = normalizeArabic(candidate);
    const plain = letters.map((letter) => letter.ch).join('');
    const cuts = new Set<number>([letters.length]);
    for (const suffix of pronounCuts) {
      if (suffix.length + 2 > letters.length || !plain.endsWith(suffix)) continue;
      cuts.add(letters.length - suffix.length);
    }
    for (const cut of cuts) {
      const stemLetters = letters.slice(0, cut);
      if (stemLetters.length < 3) continue;
      const lastLetter = stemLetters[stemLetters.length - 1].ch;
      if (['\u0627', '\u0648', '\u064A', '\u0649'].includes(lastLetter)) continue;
      const signature = letterSignature(stemLetters);
      const shapes = stemLetters.map((letter) => patternLetter(letter.ch));
      for (const pattern of BROKEN_PATTERNS) {
        if (pattern.length !== stemLetters.length || pattern.signature !== signature) continue;
        if (!pattern.literals.every(([index, shape]) => shapes[index] === shape)) continue;
        if (
          BLOCKED_RULES.has(`${norm}|${pattern.code}`) ||
          BLOCKED_RULES.has(`${candidateNorm}|${pattern.code}`) ||
          BROKEN_STOP.has(candidateNorm) ||
          BROKEN_STOP.has(coreNorm)
        ) {
          continue;
        }
        found.add('broken_plural');
        break brokenPlural;
      }
    }
  }

  return wordTypeMask(Array.from(found)) | particleMaskForToken(norm);
}

/** Bit mask of the word types of a written Quran word (cached). */
export function rawWordTypeMask(rawWord: string): number {
  const cached = typeMaskCache.get(rawWord);
  if (cached !== undefined) return cached;
  const mask = computeRawTypeMask(rawWord);
  typeMaskCache.set(rawWord, mask);
  return mask;
}

/** Search match for one token: whole word forms, or any part of the word. */
export function tokenMatchesSearchTerm(
  token: string,
  term: string,
  mode: SearchMatchMode,
): boolean {
  if (mode === 'contains') {
    if (token.includes(term)) return true;
    // Tolerate common typos in whole words when the term is not a known word.
    if (!isKnownCorpusTerm(term)) {
    const candidate = uniqueTypoCandidate(term);
    if (candidate !== null && token === candidate) return true;
  }
    return false;
  }
  // root and lemma fall back to morphological matching (no dedicated root/lemma data).
  if (tokenMatchesTerm(token, term)) return true;
  if (!isKnownCorpusTerm(term)) {
    const candidate = uniqueTypoCandidate(term);
    if (candidate !== null && token === candidate) return true;
  }
  return false;
}
