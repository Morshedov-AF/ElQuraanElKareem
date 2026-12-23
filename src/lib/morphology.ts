// Morphology rules and exceptions extracted from QuranKareem-Search.xlsx.
// These tables feed the search protocol (prefix/suffix stripping, broken-plural
// patterns, and exception handling). They are data only; the search logic that
// consumes them lives elsewhere.

import rulesData from '../data/morphology-rules.json';
import exceptionsData from '../data/morphology-exceptions.json';
import extraData from '../data/morphology-extra.json';

export type SlotType = 'PREFIX' | 'SUFFIX' | 'STEM_PATTERN';
export type MorphCategory =
  | 'CONJ_PREP'
  | 'DEF_ARTICLE'
  | 'PRONOUN'
  | 'PLURAL_F'
  | 'PLURAL_M'
  | 'DUAL'
  | 'FEMININE'
  | 'BROKEN_PL'
  | 'VERB_PREFIX'
  | 'VERB_SUFFIX';
export type PosConstraint = 'ANY' | 'NOUN' | 'VERB';
export type ActionType = 'BLOCK' | 'AUDIT_ONLY';

export interface MorphologyRule {
  ruleId: number;
  ruleCode: string;
  slotType: SlotType;
  surfaceForm: string;
  morphCategory: MorphCategory;
  subFeature: string;
  numberGram: string;
  genderGram: string;
  posConstraint: PosConstraint;
  requiresJoiner: number;
  priority: number;
  isActive: number;
  /** Vocalized weight pattern for broken-plural rules; null otherwise. */
  patternWeight: string | null;
  exampleWord: string;
  notes: string;
}

export interface MorphologyException {
  exceptionId: number;
  normalizedToken: string;
  ruleCode: string;
  actionType: ActionType;
  overrideLemma: string;
  reason: string;
}

/** Extra rules that the two workbook tables do not have yet (verb affixes). */
export const EXTRA_MORPHOLOGY_RULES: MorphologyRule[] = extraData.rules as MorphologyRule[];

/** Fused tokens where an attached pronoun loses one letter, such as «منا» ← «من». */
export interface MorphologyFusion {
  fusionId: number;
  normalizedToken: string;
  lemma: string;
  reason: string;
}

export const MORPHOLOGY_FUSIONS: MorphologyFusion[] = extraData.fusions as MorphologyFusion[];

/** Prefix for the ids of fusion rows in the extra-rule switches. */
export const FUSION_SWITCH_PREFIX = 'FUSION_';

const EXTRA_RULE_LABELS: Record<string, string> = {
  PRE_MUD_Y: 'ياء المضارعة (يـ)',
  PRE_MUD_T: 'تاء المضارعة (تـ)',
  PRE_MUD_A: 'همزة المضارعة (أ)',
  PRE_MUD_N: 'نون المضارعة (نـ)',
  SUF_WAW_JAMAA: 'واو الجماعة (ـوا)',
  SUF_PRON_YA: 'ياء المتكلم (ـي)',
  SUF_PRON_NI: 'نون الوقاية مع ياء المتكلم (ـني)',
};

export interface ExtraMorphologySwitch {
  /** Rule code, or FUSION_<id> for a fusion row. */
  id: string;
  kind: 'rule' | 'fusion';
  /** Short Arabic name shown beside the switch. */
  label: string;
  /** Arabic description with an example. */
  notes: string;
}

/** Every extra rule and fusion that can be switched on or off separately. */
export const EXTRA_MORPHOLOGY_SWITCHES: ExtraMorphologySwitch[] = [
  ...EXTRA_MORPHOLOGY_RULES.map((rule) => ({
    id: rule.ruleCode,
    kind: 'rule' as const,
    label: EXTRA_RULE_LABELS[rule.ruleCode] ?? rule.ruleCode,
    notes: rule.notes,
  })),
  ...MORPHOLOGY_FUSIONS.map((fusion) => ({
    id: `${FUSION_SWITCH_PREFIX}${fusion.fusionId}`,
    kind: 'fusion' as const,
    label: `«${fusion.normalizedToken}» ← «${fusion.lemma}»`,
    notes: fusion.reason,
  })),
];

export const MORPHOLOGY_RULES: MorphologyRule[] = rulesData.rules as MorphologyRule[];
export const MORPHOLOGY_EXCEPTIONS: MorphologyException[] = exceptionsData.exceptions as MorphologyException[];

export const morphologyRuleByCode: Map<string, MorphologyRule> = new Map(
  [...MORPHOLOGY_RULES, ...EXTRA_MORPHOLOGY_RULES].map((rule) => [rule.ruleCode, rule]),
);

export const morphologyExceptionsByToken: Map<string, MorphologyException[]> = new Map();
for (const ex of MORPHOLOGY_EXCEPTIONS) {
  const list = morphologyExceptionsByToken.get(ex.normalizedToken) ?? [];
  list.push(ex);
  morphologyExceptionsByToken.set(ex.normalizedToken, list);
}

export function activeMorphologyRules(): MorphologyRule[] {
  return [...MORPHOLOGY_RULES, ...EXTRA_MORPHOLOGY_RULES]
    .filter((rule) => rule.isActive === 1)
    .sort((a, b) => a.priority - b.priority);
}
