import { useEffect, useRef, useState } from 'react';
import { FONT_SCALES, LINE_SPACING_SCALES } from '../lib/storage';
import { countTermsInCorpus, quran } from '../lib/corpus';
import type { TermCountSummary } from '../lib/corpus';
import { EXTRA_MORPHOLOGY_SWITCHES } from '../lib/morphology';
import {
  SEARCH_EXCLUSION_OPTIONS,
  SEARCH_EXCLUSION_LABELS,
  WORD_TYPE_LABELS,
  WORD_TYPE_OPTIONS,
  conflictingSearchFilters,
  resolveSearchFilterConflicts,
  withDisabledExtraRules,
} from '../lib/arabic';
import type { SearchExclusionId, SearchMatchMode, SearchOptions, WordTypeId } from '../lib/arabic';
import { getReciter } from '../lib/reciters';
import type { Recitation } from '../lib/reciters';
import { QURAN_FONTS } from '../lib/quranFonts';
import type { QuranFont } from '../lib/quranFonts';
import type { DownloadLocation, DownloadSettingUnit } from '../lib/downloads';
import { AudioDownloads } from '../components/AudioDownloads';
import { useFitSelectText } from '../hooks/useFitSelectText';
import { MoonIcon, SunIcon } from '../components/Icons';
import { useLang } from '../lib/i18n';
import { isCloudConfigured } from '../lib/supabase';
import { cloudSignIn, cloudSignUp, cloudSignOut, cloudUser, cloudPush, cloudPull, cloudResendConfirmation, CloudSyncConflictError, type CloudUser } from '../lib/cloudSync';
import { refreshSavedBooks } from '../lib/remoteBooks';

interface SettingsSectionProps {
  active: boolean;
  fontLevel: number;
  lineSpacing: number;
  appFontLevel: number;
  appLineSpacing: number;
  textFontLevel: number;
  textLineSpacing: number;
  nightMode: boolean;
  recitation: Recitation;
  quranFont: QuranFont;
  downloadUnit: DownloadSettingUnit;
  downloadLocation: DownloadLocation;
  downloadsVersion: number;
  downloadFocus: { juz: number; token: number } | null;
  /** Extra morphology rule and fusion ids that are switched off. */
  disabledExtraRules: string[];
  onExtraRuleChange: (id: string, enabled: boolean) => void;
  /** Match mode and word-type filters for the search tab. */
  searchOptions: SearchOptions;
  onSearchOptionsChange: (options: SearchOptions) => void;
  onFontLevelChange: (level: number) => void;
  onLineSpacingChange: (level: number) => void;
  onAppFontLevelChange: (level: number) => void;
  onAppLineSpacingChange: (level: number) => void;
  onTextFontLevelChange: (level: number) => void;
  onTextLineSpacingChange: (level: number) => void;
  onNightModeChange: (enabled: boolean) => void;
  onReciterChange: (id: string) => void;
  onRiwayahChange: (id: string) => void;
  onQuranFontChange: (id: string) => void;
  onDownloadUnitChange: (unit: DownloadSettingUnit) => void;
  onDownloadLocationChange: (location: DownloadLocation) => void;
  onDownloadsChange: () => void;
  onExportData: () => void;
  onImportData: (file: File) => void;
  khatmGoal?: number;
  khatmStreak?: number;
  onKhatmGoalChange?: (goal: number) => void;
  notifEnabled?: boolean;
  notifTime?: string;
  onNotifEnabledChange?: (v: boolean) => void;
  onNotifTimeChange?: (v: string) => void;
  inBookSearchLimit?: number | null;
  onInBookSearchLimitChange?: (limit: number | null) => void;
  allBooksSearchLimit?: number | null;
  onAllBooksSearchLimitChange?: (limit: number | null) => void;
  perBookSearchLimit?: number | null;
  onPerBookSearchLimitChange?: (limit: number | null) => void;
}

type SettingsTab = 'general' | 'quran' | 'download' | 'search';
const SETTINGS_TABS: { id: SettingsTab; label: string }[] = [
  { id: 'general', label: 'عامة' },
  { id: 'quran', label: 'القرآن الكريم' },
  { id: 'download', label: 'التنزيل' },
  { id: 'search', label: 'البحث في القرآن' },
];

const FONT_LEVEL_NAMES = ['صغير', 'عادي', 'كبير', 'أكبر', 'الأكبر'];
const LINE_SPACING_NAMES = ['مضغوط', 'عادي', 'واسع', 'الأوسع'];
/** Words shown in the extra-rule panel so the effect of each rule is visible. */
const RULE_PREVIEW_WORDS = ['من', 'قال', 'علم', 'يد'];

export function SettingsSection({
  active,
  fontLevel,
  lineSpacing,
  appFontLevel,
  appLineSpacing,
  textFontLevel,
  textLineSpacing,
  nightMode,
  recitation,
  quranFont,
  downloadUnit,
  downloadLocation,
  downloadsVersion,
  downloadFocus,
  disabledExtraRules,
  onExtraRuleChange,
  searchOptions,
  onSearchOptionsChange,
  onFontLevelChange,
  onLineSpacingChange,
  onAppFontLevelChange,
  onAppLineSpacingChange,
  onTextFontLevelChange,
  onTextLineSpacingChange,
  onNightModeChange,
  onReciterChange,
  onRiwayahChange,
  onQuranFontChange,
  onDownloadUnitChange,
  onDownloadLocationChange,
  onDownloadsChange,
  onExportData,
  onImportData,
  khatmGoal = 5,
  onKhatmGoalChange,
  notifEnabled = false,
  notifTime = '08:00',
  onNotifEnabledChange,
  onNotifTimeChange,
  inBookSearchLimit = 60,
  onInBookSearchLimitChange,
  allBooksSearchLimit = 20,
  onAllBooksSearchLimitChange,
  perBookSearchLimit = 10,
  onPerBookSearchLimitChange,
}: SettingsSectionProps) {
  const importRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const { lang, setLang } = useLang();
  const [highContrast, setHighContrast] = useState<boolean>(() => {
    try {
      return localStorage.getItem('elquraanelkareem:high-contrast') === '1';
    } catch (err) {
      console.warn(err);
      return false;
    }
  });
  useEffect(() => {
    if (highContrast) document.documentElement.dataset.contrast = 'high';
    else delete document.documentElement.dataset.contrast;
    try {
      localStorage.setItem('elquraanelkareem:high-contrast', highContrast ? '1' : '0');
    } catch (err) {
      console.warn(err);
      // Ignore storage failures.
    }
  }, [highContrast]);

  const [tajweedColors, setTajweedColors] = useState<boolean>(() => {
    try {
      return localStorage.getItem('elquraanelkareem:tajweed') === '1';
    } catch (err) {
      console.warn(err);
      return false;
    }
  });
  const toggleTajweed = () => {
    setTajweedColors((v) => {
      const next = !v;
      try {
        localStorage.setItem('elquraanelkareem:tajweed', next ? '1' : '0');
      } catch (err) {
        console.warn(err);
        // Ignore storage failures.
      }
      window.dispatchEvent(new Event('elquraanelkareem:tajweed-changed'));
      return next;
    });
  };

  const [cloudEmail, setCloudEmail] = useState('');
  const [cloudPassword, setCloudPassword] = useState('');
  const [cloudUserState, setCloudUserState] = useState<CloudUser | null>(null);
  const [cloudStatus, setCloudStatus] = useState<string>('');
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudNeedsConfirm, setCloudNeedsConfirm] = useState(false);
  const [booksBusy, setBooksBusy] = useState(false);
  const [booksStatus, setBooksStatus] = useState('');
  useEffect(() => {
    if (!isCloudConfigured()) return;
    void cloudUser().then(setCloudUserState).catch(() => setCloudUserState(null));
  }, []);

  useEffect(() => {
    if (downloadFocus) setActiveTab('download');
  }, [downloadFocus?.token]);

  // Counts for the four preview words. The table shows the live counts for the
  // current rule set. Each rule shows its own effect: all other extra rules are
  // off, once with this rule on and once with it off. The cache keeps those
  // fixed comparisons across toggles.
  const countCacheRef = useRef(new Map<string, TermCountSummary[]>());
  const [rulePreview, setRulePreview] = useState<{ rules: any[] } | null>(null);
  useEffect(() => {
    if (!active) {
      setRulePreview(null);
      return;
    }
    let cancelled = false;
    const id = window.setTimeout(() => {
      const cache = countCacheRef.current;
      const countsFor = (disabled: string[]) => {
        const key = [...disabled].sort().join('|');
        let value = cache.get(key);
        if (!value) {
          value = withDisabledExtraRules(disabled, () => countTermsInCorpus(RULE_PREVIEW_WORDS));
          cache.set(key, value);
        }
        return value;
      };
      const allOff = EXTRA_MORPHOLOGY_SWITCHES.map((item) => item.id);
      const whenOff = countsFor(allOff);
      const rules = EXTRA_MORPHOLOGY_SWITCHES.map((item) => ({
        ...item,
        enabled: !disabledExtraRules.includes(item.id),
        whenOn: countsFor(allOff.filter((id) => id !== item.id)),
        whenOff,
      }));
      if (!cancelled) setRulePreview({ rules });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [active, disabledExtraRules]);

  const reciter = getReciter(recitation.reciterId);
  const reciterSelectRef = useFitSelectText<HTMLSelectElement>(reciter.id);
  const riwayahSelectRef = useFitSelectText<HTMLSelectElement>(recitation.riwayahId);
  const changeFontLevel = (delta: number) => {
    const next = Math.min(FONT_SCALES.length - 1, Math.max(0, fontLevel + delta));
    if (next !== fontLevel) onFontLevelChange(next);
  };
  const changeLineSpacing = (delta: number) => {
    const next = Math.min(LINE_SPACING_SCALES.length - 1, Math.max(0, lineSpacing + delta));
    if (next !== lineSpacing) onLineSpacingChange(next);
  };
  const changeAppFontLevel = (delta: number) => {
    const next = Math.min(FONT_SCALES.length - 1, Math.max(0, appFontLevel + delta));
    if (next !== appFontLevel) onAppFontLevelChange(next);
  };
  const changeAppLineSpacing = (delta: number) => {
    const next = Math.min(LINE_SPACING_SCALES.length - 1, Math.max(0, appLineSpacing + delta));
    if (next !== appLineSpacing) onAppLineSpacingChange(next);
  };
  const changeTextFontLevel = (delta: number) => {
    const next = Math.min(FONT_SCALES.length - 1, Math.max(0, textFontLevel + delta));
    if (next !== textFontLevel) onTextFontLevelChange(next);
  };
  const changeTextLineSpacing = (delta: number) => {
    const next = Math.min(LINE_SPACING_SCALES.length - 1, Math.max(0, textLineSpacing + delta));
    if (next !== textLineSpacing) onTextLineSpacingChange(next);
  };
  const setSearchMatchMode = (matchMode: SearchMatchMode) => {
    if (searchOptions.matchMode !== matchMode) onSearchOptionsChange({ ...searchOptions, matchMode });
  };
  const toggleWordType = (id: WordTypeId) => {
    const selected = searchOptions.wordTypes.includes(id);
    const wordTypes = selected
      ? searchOptions.wordTypes.filter((item) => item !== id)
      : [...searchOptions.wordTypes, id];
    onSearchOptionsChange({ ...searchOptions, wordTypes });
  };
  const toggleExclusion = (id: SearchExclusionId) => {
    const selected = searchOptions.exclude.includes(id);
    const exclude = selected
      ? searchOptions.exclude.filter((item) => item !== id)
      : [...searchOptions.exclude, id];
    onSearchOptionsChange({ ...searchOptions, exclude });
  };
  const allExcluded = SEARCH_EXCLUSION_OPTIONS.every((option) =>
    searchOptions.exclude.includes(option.id),
  );
  const toggleAllExclusions = () => {
    onSearchOptionsChange({
      ...searchOptions,
      exclude: allExcluded ? [] : SEARCH_EXCLUSION_OPTIONS.map((option) => option.id),
    });
  };
  const searchConflicts = conflictingSearchFilters(searchOptions);
  const resolveSearchConflicts = () => {
    onSearchOptionsChange(resolveSearchFilterConflicts(searchOptions));
  };

  const handleCloudSignIn = async () => {
    setCloudBusy(true);
    setCloudStatus('');
    setCloudNeedsConfirm(false);
    try {
      await cloudSignIn(cloudEmail.trim(), cloudPassword);
      setCloudUserState(await cloudUser());
      setCloudStatus('تم تسجيل الدخول.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذّر تسجيل الدخول.';
      setCloudStatus(msg);
      if (/not confirmed/i.test(msg)) setCloudNeedsConfirm(true);
    } finally {
      setCloudBusy(false);
    }
  };
  const handleCloudSignUp = async () => {
    setCloudBusy(true);
    setCloudStatus('');
    setCloudNeedsConfirm(false);
    try {
      await cloudSignUp(cloudEmail.trim(), cloudPassword);
      const u = await cloudUser();
      setCloudUserState(u);
      if (!u) {
        setCloudNeedsConfirm(true);
        setCloudStatus('تم إنشاء الحساب. تحقّق من بريدك لتأكيد الحساب، ثم سجّل الدخول.');
      } else {
        setCloudStatus('تم إنشاء الحساب.');
      }
    } catch (err) {
      setCloudStatus(err instanceof Error ? err.message : 'تعذّر إنشاء الحساب.');
    } finally {
      setCloudBusy(false);
    }
  };
  const handleCloudResend = async () => {
    const email = cloudEmail.trim();
    if (!email) {
      setCloudStatus('أدخل البريد الإلكتروني أولاً.');
      return;
    }
    setCloudBusy(true);
    setCloudStatus('');
    try {
      await cloudResendConfirmation(email);
      setCloudStatus('تم إرسال رسالة التأكيد. تحقّق من بريدك.');
    } catch (err) {
      setCloudStatus(err instanceof Error ? err.message : 'تعذّر إرسال التأكيد.');
    } finally {
      setCloudBusy(false);
    }
  };
  const handleCloudSignOut = async () => {
    setCloudBusy(true);
    setCloudStatus('');
    try {
      await cloudSignOut();
      setCloudUserState(null);
      setCloudStatus('تم تسجيل الخروج.');
    } catch (err) {
      setCloudStatus(err instanceof Error ? err.message : 'تعذّر تسجيل الخروج.');
    } finally {
      setCloudBusy(false);
    }
  };
  const handleCloudPush = async () => {
    setCloudBusy(true);
    setCloudStatus('');
    try {
      await cloudPush();
      setCloudStatus('تم رفع البيانات.');
    } catch (err) {
      if (err instanceof CloudSyncConflictError) {
        const detail = err.conflictingKeys && err.conflictingKeys.length > 0 ? ` (${err.conflictingKeys.join(', ')})` : '';
        const ok = window.confirm(`السحابة تحتوي على تغييرات أحدث${detail}. استبدالها بالبيانات المحلية؟`);
        if (ok) {
          try {
            await cloudPush({ force: true });
            setCloudStatus('تم رفع البيانات.');
          } catch (e) {
            setCloudStatus(e instanceof Error ? e.message : 'تعذّر الرفع.');
          }
        } else {
          setCloudStatus('تم الإلغاء. استخدم «جلب» للاحتفاظ ببيانات السحابة.');
        }
      } else {
        setCloudStatus(err instanceof Error ? err.message : 'تعذّر الرفع.');
      }
    } finally {
      setCloudBusy(false);
    }
  };
  const handleCloudPull = async () => {
    setCloudBusy(true);
    setCloudStatus('');
    try {
      const applied = await cloudPull();
      if (applied) setCloudStatus('تم جلب البيانات. أعد تحميل التطبيق لتطبيقها.');
      else setCloudStatus('البيانات المحلية أحدث أو محدّثة. لم يتم التغيير.');
    } catch (err) {
      if (err instanceof CloudSyncConflictError) {
        const detail = err.conflictingKeys && err.conflictingKeys.length > 0 ? ` (${err.conflictingKeys.join(', ')})` : '';
        const ok = window.confirm(`تم تعديل البيانات محلياً وسحابياً${detail}. استبدال المحلي ببيانات السحابة؟`);
        if (ok) {
          try {
            await cloudPull({ force: true });
            setCloudStatus('تم جلب البيانات. أعد تحميل التطبيق لتطبيقها.');
          } catch (e) {
            setCloudStatus(e instanceof Error ? e.message : 'تعذّر الجلب.');
          }
        } else {
          setCloudStatus('تم الإلغاء. استخدم «رفع» للاحتفاظ بالبيانات المحلية.');
        }
      } else {
        setCloudStatus(err instanceof Error ? err.message : 'تعذّر الجلب.');
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const handleRefreshBooks = async () => {
    setBooksBusy(true);
    setBooksStatus('');
    try {
      await refreshSavedBooks();
      setBooksStatus('تم حذف النسخ المحفوظة. سيتم تنزيل النسخ الجديدة عند فتح الكتاب.');
      window.setTimeout(() => window.location.reload(), 600);
    } catch (err) {
      console.warn(err);
      setBooksStatus('تعذّر تحديث الكتب المحملة.');
      setBooksBusy(false);
    }
  };

  return (
    <section className="section settings-section" id="settings" hidden={!active} aria-labelledby="settings-title">
      <h1 id="settings-title" className="sr-only">
        الإعدادات
      </h1>

      <div className="misc-tabs" role="tablist" aria-label="أقسام الإعدادات">
        {SETTINGS_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`settings-tab-${tab.id}`}
              className={`misc-tab${isActive ? ' is-active' : ''}`}
              aria-selected={isActive}
              aria-controls={`settings-panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'general' && (
        <div id="settings-panel-general" role="tabpanel" aria-labelledby="settings-tab-general">
          <section className="settings-card card" aria-labelledby="settings-font-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-font-title">حجم خط التطبيق</h2>
                <p className="app-instruction">كبّر أو صغّر نص التطبيق دون تغيير خط النصوص.</p>
              </div>
            </header>
            <div className="font-row">
              <span className="font-row-label">الخط:</span>
              <div className="font-controls" role="group" aria-label="حجم خط التطبيق">
              <button
                type="button"
                className="font-btn"
                onClick={() => changeAppFontLevel(-1)}
                disabled={appFontLevel === 0}
                aria-label="تصغير خط التطبيق"
              >
                <span aria-hidden="true">أ−</span>
              </button>
              <span className="font-level" aria-live="polite">
                {FONT_LEVEL_NAMES[appFontLevel]}
              </span>
              <button
                type="button"
                className="font-btn"
                onClick={() => changeAppFontLevel(1)}
                disabled={appFontLevel === FONT_SCALES.length - 1}
                aria-label="تكبير خط التطبيق"
              >
                <span aria-hidden="true">أ+</span>
              </button>
            </div>
            </div>
            <div className="font-row">
              <span className="font-row-label">المسافة:</span>
              <div className="font-controls" role="group" aria-label="تباعد أسطر التطبيق" style={{ marginTop: 8 }}>
              <button
                type="button"
                className="font-btn"
                onClick={() => changeAppLineSpacing(-1)}
                disabled={appLineSpacing === 0}
                aria-label="تقليل تباعد الأسطر"
              >
                <span aria-hidden="true">−</span>
              </button>
              <span className="font-level" aria-live="polite">
                {LINE_SPACING_NAMES[appLineSpacing]}
              </span>
              <button
                type="button"
                className="font-btn"
                onClick={() => changeAppLineSpacing(1)}
                disabled={appLineSpacing === LINE_SPACING_SCALES.length - 1}
                aria-label="زيادة تباعد الأسطر"
              >
                <span aria-hidden="true">+</span>
              </button>
            </div>
            </div>
          </section>

          <section className="settings-card card" aria-labelledby="settings-text-font-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-text-font-title">حجم خط النصوص</h2>
                <p className="app-instruction">كبّر أو صغّر نصوص التطبيق دون تغيير خط المصحف.</p>
              </div>
            </header>
            <div className="font-row">
              <span className="font-row-label">الخط:</span>
              <div className="font-controls" role="group" aria-label="حجم خط النصوص">
                <button
                  type="button"
                  className="font-btn"
                  onClick={() => changeTextFontLevel(-1)}
                  disabled={textFontLevel === 0}
                  aria-label="تصغير خط النصوص"
                >
                  <span aria-hidden="true">أ−</span>
                </button>
                <span className="font-level" aria-live="polite">
                  {FONT_LEVEL_NAMES[textFontLevel]}
                </span>
                <button
                  type="button"
                  className="font-btn"
                  onClick={() => changeTextFontLevel(1)}
                  disabled={textFontLevel === FONT_SCALES.length - 1}
                  aria-label="تكبير خط النصوص"
                >
                  <span aria-hidden="true">أ+</span>
                </button>
              </div>
            </div>
            <div className="font-row">
              <span className="font-row-label">المسافة:</span>
              <div className="font-controls" role="group" aria-label="تباعد أسطر النصوص" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="font-btn"
                  onClick={() => changeTextLineSpacing(-1)}
                  disabled={textLineSpacing === 0}
                  aria-label="تقليل تباعد الأسطر"
                >
                  <span aria-hidden="true">−</span>
                </button>
                <span className="font-level" aria-live="polite">
                  {LINE_SPACING_NAMES[textLineSpacing]}
                </span>
                <button
                  type="button"
                  className="font-btn"
                  onClick={() => changeTextLineSpacing(1)}
                  disabled={textLineSpacing === LINE_SPACING_SCALES.length - 1}
                  aria-label="زيادة تباعد الأسطر"
                >
                  <span aria-hidden="true">+</span>
                </button>
              </div>
            </div>
          </section>

          <section className="settings-card card" aria-labelledby="settings-mode-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-mode-title">وضع القراءة</h2>
                <p className="app-instruction">اختر ألوانًا فاتحة أو داكنة للتطبيق كله.</p>
              </div>
            </header>
            <div className="mode-options" role="group" aria-label="وضع القراءة">
              <button
                type="button"
                className={`mode-btn${!nightMode ? ' is-active' : ''}`}
                aria-pressed={!nightMode}
                onClick={() => onNightModeChange(false)}
              >
                <SunIcon size={16} />
                <span>نهاري</span>
              </button>
              <button
                type="button"
                className={`mode-btn${nightMode ? ' is-active' : ''}`}
                aria-pressed={nightMode}
                onClick={() => onNightModeChange(true)}
              >
                <MoonIcon size={16} />
                <span>ليلي</span>
              </button>
            </div>
          </section>

          <section className="settings-card card" aria-labelledby="settings-lang-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-lang-title">لغة الواجهة</h2>
                <p className="app-instruction">اختر لغة واجهة التطبيق (التجربة).</p>
              </div>
            </header>
            <div className="mode-options" role="group" aria-label="لغة الواجهة">
              <button type="button" className={`mode-btn${lang === 'ar' ? ' is-active' : ''}`} onClick={() => setLang('ar')}>
                العربية
              </button>
              <button type="button" className={`mode-btn${lang === 'en' ? ' is-active' : ''}`} onClick={() => setLang('en')}>
                English
              </button>
            </div>
          </section>

          <section className="settings-card card" aria-labelledby="settings-a11y-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-a11y-title">إمكانية الوصول</h2>
                <p className="app-instruction">تباين عالٍ وأهداف لمس أكبر لتسهيل القراءة.</p>
              </div>
            </header>
            <div className="khatm-row">
              <span>تباين عالٍ</span>
              <button
                type="button"
                className={`mode-btn${highContrast ? ' is-active' : ''}`}
                onClick={() => setHighContrast((v) => !v)}
                aria-pressed={highContrast}
              >
                {highContrast ? 'مفعّل' : 'معطّل'}
              </button>
            </div>
          </section>

          <section className="settings-card card" aria-labelledby="settings-search-limit-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-search-limit-title">حدود البحث</h2>
                <p className="app-instruction">القيم الافتراضية: 60 في كتاب، 20 في الكتب منها 10 لكل كتاب.</p>
              </div>
            </header>
            <div className="khatm-row">
              <span>في الكتب</span>
              <input
                type="number"
                min={1}
                max={500}
                value={allBooksSearchLimit ?? ''}
                disabled={allBooksSearchLimit === null}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 1) onAllBooksSearchLimitChange?.(Math.min(500, Math.round(n)));
                }}
                className="ayah-jump-input mafatih-search-input"
                style={{ width: 80 }}
              />
              <label style={{ marginInlineStart: 8 }}>
                <input
                  type="checkbox"
                  checked={allBooksSearchLimit === null}
                  onChange={(e) => onAllBooksSearchLimitChange?.(e.target.checked ? null : 20)}
                />
                {' '}بدون حد
              </label>
            </div>
            <div className="khatm-row">
              <span>في كتاب من الكتب</span>
              <input
                type="number"
                min={1}
                max={500}
                value={perBookSearchLimit ?? ''}
                disabled={perBookSearchLimit === null}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 1) onPerBookSearchLimitChange?.(Math.min(500, Math.round(n)));
                }}
                className="ayah-jump-input mafatih-search-input"
                style={{ width: 80 }}
              />
              <label style={{ marginInlineStart: 8 }}>
                <input
                  type="checkbox"
                  checked={perBookSearchLimit === null}
                  onChange={(e) => onPerBookSearchLimitChange?.(e.target.checked ? null : 10)}
                />
                {' '}بدون حد
              </label>
            </div>
            <div className="khatm-row">
              <span>في كتاب</span>
              <input
                type="number"
                min={1}
                max={500}
                value={inBookSearchLimit ?? ''}
                disabled={inBookSearchLimit === null}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 1) onInBookSearchLimitChange?.(Math.min(500, Math.round(n)));
                }}
                className="ayah-jump-input mafatih-search-input"
                style={{ width: 80 }}
              />
              <label style={{ marginInlineStart: 8 }}>
                <input
                  type="checkbox"
                  checked={inBookSearchLimit === null}
                  onChange={(e) => onInBookSearchLimitChange?.(e.target.checked ? null : 60)}
                />
                {' '}بدون حد
              </label>
            </div>
          </section>

          

          <section className="settings-card card" aria-labelledby="settings-cloud-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-cloud-title">مزامنة سحابية</h2>
                <p className="app-instruction">سجّل الدخول لرفع/جلب الإشارات والحفظ وموضع القراءة.</p>
              </div>
            </header>
            {!isCloudConfigured() ? (
              <p className="mafatih-search-hint app-instruction">
                غير مُعدّ: أضف VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY في ملف .env.
              </p>
            ) : cloudUserState ? (
              <>
                <p className="khatm-status">مسجّل: {cloudUserState.email}</p>
                <div className="data-backup-row">
                  <button type="button" className="mode-btn" onClick={handleCloudPush} disabled={cloudBusy}>
                    رفع
                  </button>
                  <button type="button" className="mode-btn" onClick={handleCloudPull} disabled={cloudBusy}>
                    جلب
                  </button>
                  <button type="button" className="mode-btn" onClick={handleCloudSignOut} disabled={cloudBusy}>
                    خروج
                  </button>
                </div>
              </>
            ) : (
              <>
                <input
                  type="email"
                  className="ayah-jump-input mafatih-search-input"
                  placeholder="البريد الإلكتروني"
                  value={cloudEmail}
                  onChange={(e) => setCloudEmail(e.target.value)}
                  autoComplete="email"
                />
                <input
                  type="password"
                  className="ayah-jump-input mafatih-search-input"
                  placeholder="كلمة المرور"
                  value={cloudPassword}
                  onChange={(e) => setCloudPassword(e.target.value)}
                  autoComplete="current-password"
                />
                <div className="data-backup-row">
                  <button type="button" className="mode-btn" onClick={handleCloudSignIn} disabled={cloudBusy}>
                    دخول
                  </button>
                  <button type="button" className="mode-btn" onClick={handleCloudSignUp} disabled={cloudBusy}>
                    إنشاء حساب
                  </button>
                  <button type="button" className="mode-btn" onClick={handleCloudResend} disabled={cloudBusy}>
                    إعادة إرسال التأكيد
                  </button>
                </div>
                {cloudNeedsConfirm && (
                  <p className="mafatih-search-hint app-instruction">
                    الحساب غير مُؤكَّد. افتح رسالة التأكيد في بريدك أو اضغط «إعادة إرسال التأكيد».
                  </p>
                )}
              </>
            )}
            {cloudStatus && <p className="mafatih-search-hint app-instruction">{cloudStatus}</p>}
          </section>

          <section className="settings-card card" aria-labelledby="settings-data-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-data-title">نسخة احتياطية</h2>
                <p className="app-instruction">صدّر الإشارات وآخر موضع قراءة إلى ملف، أو استوردها على جهاز آخر.</p>
              </div>
            </header>
            <div className="data-backup-row">
              <button type="button" className="mode-btn" onClick={onExportData}>
                تصدير
              </button>
              <button type="button" className="mode-btn" onClick={() => importRef.current?.click()}>
                استيراد
              </button>
              <input
                ref={importRef}
                type="file"
                accept="application/json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onImportData(f);
                  e.target.value = '';
                }}
              />
            </div>
          </section>
        </div>
      )}

      {activeTab === 'quran' && (
        <div id="settings-panel-quran" role="tabpanel" aria-labelledby="settings-tab-quran">
<section className="settings-card card settings-wide" aria-labelledby="settings-quran-font-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-quran-font-title">خط القرآن</h2>
                <p className="app-instruction">اختر خطًا من الخطوط المتخصصة في كتابة المصحف. يُستخدم الخط المختار لنص القرآن فقط.</p>
              </div>
            </header>
            <div className="quran-font-preview" style={{ fontFamily: quranFont.family }}>
              {quran.meta.bismillah}
            </div>
            <div className="quran-font-list" role="radiogroup" aria-label="خط القرآن">
              {QURAN_FONTS.map((font) => {
                const selected = font.id === quranFont.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`quran-font-option${selected ? ' is-active' : ''}`}
                    onClick={() => onQuranFontChange(font.id)}
                  >
                    <span className="quran-font-option-name" style={{ fontFamily: font.family }}>
                      {font.name}
                    </span>
                    <span className="quran-font-option-latin" dir="ltr">
                      {font.latin}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="font-row" style={{ marginTop: 10 }}>
              <span className="font-row-label">الخط:</span>
              <div className="font-controls" role="group" aria-label="حجم خط المصحف">
                <button type="button" className="font-btn" onClick={() => changeFontLevel(-1)} disabled={fontLevel === 0} aria-label="تصغير خط المصحف"><span aria-hidden="true">أ−</span></button>
                <span className="font-level" aria-live="polite">{FONT_LEVEL_NAMES[fontLevel]}</span>
                <button type="button" className="font-btn" onClick={() => changeFontLevel(1)} disabled={fontLevel === FONT_SCALES.length - 1} aria-label="تكبير خط المصحف"><span aria-hidden="true">أ+</span></button>
              </div>
            </div>
            <div className="font-row">
              <span className="font-row-label">المسافة:</span>
              <div className="font-controls" role="group" aria-label="تباعد أسطر المصحف" style={{ marginTop: 8 }}>
                <button type="button" className="font-btn" onClick={() => changeLineSpacing(-1)} disabled={lineSpacing === 0} aria-label="تقليل تباعد الأسطر"><span aria-hidden="true">−</span></button>
                <span className="font-level" aria-live="polite">{LINE_SPACING_NAMES[lineSpacing]}</span>
                <button type="button" className="font-btn" onClick={() => changeLineSpacing(1)} disabled={lineSpacing === LINE_SPACING_SCALES.length - 1} aria-label="زيادة تباعد الأسطر"><span aria-hidden="true">+</span></button>
              </div>
            </div>
          </section>
<section className="settings-card card" aria-labelledby="settings-tajweed-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-tajweed-title">تجويد النص</h2>
                <p className="app-instruction">لوّن حروف التجويد داخل نص القرآن (تجريبي).</p>
              </div>
            </header>
            <div className="khatm-row">
              <span>تلوين التجويد</span>
              <button
                type="button"
                className={`mode-btn${tajweedColors ? ' is-active' : ''}`}
                onClick={toggleTajweed}
                aria-pressed={tajweedColors}
              >
                {tajweedColors ? 'مفعّل' : 'معطّل'}
              </button>
            </div>
            <ul className="tajweed-legend" aria-label="دليل ألوان التجويد">
              {[
                { color: '#c2410c', label: 'التفخيم والترقيق' },
                { color: '#7e22ce', label: 'علاقات الحروف' },
                { color: '#0369a1', label: 'النون والتنوين' },
                { color: '#0f766e', label: 'الميم الساكنة' },
                { color: '#a16207', label: 'المشددتان' },
                { color: '#be123c', label: 'المد' },
                { color: '#15803d', label: 'القلقلة' },
                { color: '#64748b', label: 'ما يُكتب ولا يُلفظ' },
              ].map((item) => (
                <li key={item.label} className="tajweed-legend-item">
                  <span className="tajweed-legend-swatch" style={{ background: item.color }} aria-hidden="true" />
                  <span>{item.label}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="settings-card settings-card-stack card" aria-labelledby="settings-khatm-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-khatm-title">الختمة</h2>
                <p className="app-instruction">هدف يومي وسلسلة إنجاز.</p>
              </div>
            </header>
            <div className="khatm-row">
              <span>هدف صفحات/يوم:</span>
              <div className="font-controls" role="group" aria-label="هدف الختمة">
                <button type="button" className="font-btn" onClick={() => onKhatmGoalChange?.(Math.max(1, khatmGoal - 1))} disabled={khatmGoal <= 1} aria-label="إنقاص الهدف">−</button>
                <span className="font-level">{khatmGoal}</span>
                <button type="button" className="font-btn" onClick={() => onKhatmGoalChange?.(Math.min(40, khatmGoal + 1))} disabled={khatmGoal >= 40} aria-label="زيادة الهدف">+</button>
              </div>
            </div>

          </section>

          <section className="settings-card settings-card-stack card" aria-labelledby="settings-notif-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-notif-title">تذكير يومي</h2>
                <p className="app-instruction">تذكير بورد القراءة.</p>
              </div>
            </header>
            <div className="khatm-row">
              <span>تفعيل التذكير</span>
              <button type="button" className={`mode-btn${notifEnabled ? ' is-active' : ''}`} onClick={() => onNotifEnabledChange?.(!notifEnabled)}>
                {notifEnabled ? 'مفعّل' : 'معطّل'}
              </button>
            </div>
            <div className="khatm-row">
              <span>الوقت</span>
              <input type="time" value={notifTime} onChange={(e) => onNotifTimeChange?.(e.target.value)} className="ayah-jump-input" style={{ width: 110 }} />
            </div>
          </section>

        </div>
      )}
      {activeTab === 'download' && (
        <div id="settings-panel-download" role="tabpanel" aria-labelledby="settings-tab-download">
          

          <section className="settings-card card" aria-labelledby="settings-books-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-books-title">الكتب المحملة</h2>
                <p className="app-instruction">
                  يزيل النسخ المحفوظة من التفاسير ومفاتيح الجنان ونهج البلاغة. ينزّل التطبيق النسخ الجديدة من GitHub عند فتح الكتاب.
                </p>
              </div>
            </header>
            <div className="data-backup-row">
              <button type="button" className="mode-btn" onClick={handleRefreshBooks} disabled={booksBusy}>
                {booksBusy ? 'جارٍ التحديث…' : 'تحديث الكتب المحملة'}
              </button>
            </div>
            {booksStatus && <p className="mafatih-search-hint app-instruction">{booksStatus}</p>}
          </section>

          <AudioDownloads
            reciter={recitation}
            unit={downloadUnit}
            location={downloadLocation}
            version={downloadsVersion}
            focusJuz={downloadFocus}
            onUnitChange={onDownloadUnitChange}
            onLocationChange={onDownloadLocationChange}
            onDownloadsChange={onDownloadsChange}
            reciterSelectRef={reciterSelectRef}
            riwayahSelectRef={riwayahSelectRef}
            onReciterChange={onReciterChange}
            onRiwayahChange={onRiwayahChange}
          />
        </div>
      )}

      {activeTab === 'search' && (
        <div id="settings-panel-search" role="tabpanel" aria-labelledby="settings-tab-search">
          {searchConflicts.length > 0 && (
            <div className="search-conflict-banner" role="alert">
              <span>
                تعارض: الأنواع المحددة مستبعدة أيضًا ({searchConflicts.map((c) => `${WORD_TYPE_LABELS[c.inclusion]} ↔ ${SEARCH_EXCLUSION_LABELS[c.exclusion]}`).join('، ')}). الأفضلية: الاستبعاد.
              </span>
              <button type="button" className="soft-btn" onClick={resolveSearchConflicts}>
                تعطيل الاستبعادات المتعارضة
              </button>
            </div>
          )}
          <section className="settings-card card settings-wide" aria-labelledby="settings-search-title">
            <div className="search-options-block">
              <div className="search-options-row">
                <div className="search-options-text">
                  <strong>طريقة المطابقة</strong>
                  <span>
                    «مطابقة تامة» تبحث بالكلمة وصورها الصرفية، و«احتواء» تبحث عن أي جزء من الكلمة داخل الكلمات.
                  </span>
                </div>
                <div className="mode-options" role="group" aria-label="طريقة مطابقة البحث">
                  <button
                    type="button"
                    className={`mode-btn${searchOptions.matchMode === 'exact' ? ' is-active' : ''}`}
                    aria-pressed={searchOptions.matchMode === 'exact'}
                    onClick={() => setSearchMatchMode('exact')}
                  >
                    مطابقة تامة
                  </button>
                  <button
                    type="button"
                    className={`mode-btn${searchOptions.matchMode === 'contains' ? ' is-active' : ''}`}
                    aria-pressed={searchOptions.matchMode === 'contains'}
                    onClick={() => setSearchMatchMode('contains')}
                  >
                    احتواء
                  </button>

                </div>
              </div>
            </div>
          </section>

          <section className="settings-card card settings-wide" aria-labelledby="settings-scope-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-scope-title">نطاق البحث</h2>
                <p className="app-instruction">فترة النزول، نطاق السور، ونطاق الأجزاء.</p>
              </div>
            </header>
            <div className="search-options-block">
              <div className="search-options-row">
                <div className="search-options-text"><strong>فترة النزول</strong></div>
                <div className="mode-options" role="group" aria-label="فترة النزول">
                  {(['all', 'meccan', 'medinan'] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      className={`mode-btn${searchOptions.revelation === value ? ' is-active' : ''}`}
                      aria-pressed={searchOptions.revelation === value}
                      onClick={() => onSearchOptionsChange({ ...searchOptions, revelation: value })}
                    >
                      {value === 'all' ? 'الكل' : value === 'meccan' ? 'مكية' : 'مدنية'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="search-options-row">
                <div className="search-options-text"><strong>نطاق السور</strong><span> 1-114 (اختياري)</span></div>
                <div className="mode-options">
                  <input
                    type="number"
                    min={1}
                    max={114}
                    value={searchOptions.surahStart ?? ''}
                    onChange={(e) => {
                      const v = e.target.value === '' ? null : Number(e.target.value);
                      onSearchOptionsChange({ ...searchOptions, surahStart: v });
                    }}
                    placeholder="من"
                    aria-label="بداية نطاق السور"
                  />
                  <input
                    type="number"
                    min={1}
                    max={114}
                    value={searchOptions.surahEnd ?? ''}
                    onChange={(e) => {
                      const v = e.target.value === '' ? null : Number(e.target.value);
                      onSearchOptionsChange({ ...searchOptions, surahEnd: v });
                    }}
                    placeholder="إلى"
                    aria-label="نهاية نطاق السور"
                  />
                </div>
              </div>
              <div className="search-options-row">
                <div className="search-options-text"><strong>نطاق الأجزاء</strong><span> 1-30 (اختياري)</span></div>
                <div className="mode-options">
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={searchOptions.juzStart ?? ''}
                    onChange={(e) => {
                      const v = e.target.value === '' ? null : Number(e.target.value);
                      onSearchOptionsChange({ ...searchOptions, juzStart: v });
                    }}
                    placeholder="من"
                    aria-label="بداية نطاق الأجزاء"
                  />
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={searchOptions.juzEnd ?? ''}
                    onChange={(e) => {
                      const v = e.target.value === '' ? null : Number(e.target.value);
                      onSearchOptionsChange({ ...searchOptions, juzEnd: v });
                    }}
                    placeholder="إلى"
                    aria-label="نهاية نطاق الأجزاء"
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="settings-card card settings-wide" aria-labelledby="settings-proximity-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-proximity-title">تقريب الكلمات (استعلامات متعددة)</h2>
              </div>
            </header>
            <div className="search-options-block">
              <div className="search-options-row">
                <div className="search-options-text"><strong>ترتيب العبارة</strong></div>
                <button
                  type="button"
                  role="switch"
                  className={`pt-switch${searchOptions.orderedPhrase ? ' is-on' : ''}`}
                  aria-checked={searchOptions.orderedPhrase}
                  onClick={() => onSearchOptionsChange({ ...searchOptions, orderedPhrase: !searchOptions.orderedPhrase })}
                >
                  <span className="pt-switch-track" aria-hidden="true"><span className="pt-switch-knob" /></span>
                </button>
              </div>
              <div className="search-options-row">
                <div className="search-options-text"><strong>أقصى فجوة بين الكلمات</strong><span> 0-9 (null = غير محدود)</span></div>
                <input
                  type="number"
                  min={0}
                  max={9}
                  value={searchOptions.maxWordGap ?? ''}
                  onChange={(e) => {
                    const v = e.target.value === '' ? null : Number(e.target.value);
                    onSearchOptionsChange({ ...searchOptions, maxWordGap: v });
                  }}
                  placeholder="غير محدود"
                  aria-label="أقصى فجوة بين الكلمات"
                />
              </div>
              <div className="search-options-row">
                <div className="search-options-text"><strong>تضمين بسملة الفاتحة</strong></div>
                <button
                  type="button"
                  role="switch"
                  className={`pt-switch${searchOptions.includeOpeningBasmala ? ' is-on' : ''}`}
                  aria-checked={searchOptions.includeOpeningBasmala}
                  onClick={() => onSearchOptionsChange({ ...searchOptions, includeOpeningBasmala: !searchOptions.includeOpeningBasmala })}
                >
                  <span className="pt-switch-track" aria-hidden="true"><span className="pt-switch-knob" /></span>
                </button>
              </div>
            </div>
          </section>

          <section className="settings-card card settings-wide" aria-labelledby="settings-word-types-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-word-types-title">أنواع الكلمات</h2>
                <p className="app-instruction">
                  تضيّق البحث على أنواع محددة. إذا لم تحدد نوعًا، يبحث التطبيق في كل الكلمات. ويمكن البحث بنوع
                  وحده دون كتابة كلمة.
                </p>
              </div>
            </header>
            <div className="search-options-block">
              <ul className="pt-switch-list search-type-list">
                {WORD_TYPE_OPTIONS.map((option) => {
                  const checked = searchOptions.wordTypes.includes(option.id);
                  return (
                    <li key={option.id} className="pt-setting-row">
                      <span className="pt-setting-label">
                        {option.label}
                        <span className="pt-setting-hint">{option.description}</span>
                      </span>
                      <button
                        type="button"
                        role="switch"
                        className={`pt-switch${checked ? ' is-on' : ''}`}
                        aria-checked={checked}
                        aria-label={`${checked ? 'إلغاء' : 'تحديد'} نوع ${option.label}`}
                        onClick={() => toggleWordType(option.id)}
                      >
                        <span className="pt-switch-track" aria-hidden="true">
                          <span className="pt-switch-knob" />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {searchOptions.wordTypes.length > 0 && (
                <div className="search-options-actions">
                  <p className="morph-note search-options-note">
                    الأنواع المحددة حاليًا: {searchOptions.wordTypes.map((id) => WORD_TYPE_LABELS[id]).join('، ')}.
                  </p>
                  <button
                    type="button"
                    className="soft-btn"
                    onClick={() => onSearchOptionsChange({ ...searchOptions, wordTypes: [] })}
                  >
                    مسح الأنواع المحددة
                  </button>
                </div>
              )}
            </div>
          </section>

          <section className="settings-card card settings-wide" aria-labelledby="settings-exclude-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-exclude-title">استبعاد من البحث</h2>
                <p className="app-instruction">
                  علّم القواعد التي تريد استبعاد كلماتها من نتائج البحث وأعداده. الكلمات المستبعدة لا تظهر ولا تُعدّ
                  ولا تُلوَّن في نتائج البحث.
                </p>
              </div>
            </header>
            <div className="exclude-toolbar">
              <button type="button" className="soft-btn" onClick={toggleAllExclusions}>
                {allExcluded ? 'إلغاء تحديد الكل' : 'تحديد الكل'}
              </button>
            </div>
            <ul className="pt-switch-list search-exclude-list">
              {SEARCH_EXCLUSION_OPTIONS.map((option) => {
                const checked = searchOptions.exclude.includes(option.id);
                return (
                  <li key={option.id} className="pt-setting-row">
                    <label className="exclude-check-row" htmlFor={`search-exclude-${option.id}`}>
                      <input
                        id={`search-exclude-${option.id}`}
                        type="checkbox"
                        className="exclude-check"
                        checked={checked}
                        onChange={() => toggleExclusion(option.id)}
                      />
                      <span className="pt-setting-label">
                        {option.label}
                        <span className="pt-setting-hint">{option.description}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            {searchOptions.exclude.length > 0 && (
              <div className="search-options-actions">
                <button
                  type="button"
                  className="soft-btn"
                  onClick={() => onSearchOptionsChange({ ...searchOptions, exclude: [] })}
                >
                  إلغاء الاستبعاد
                </button>
              </div>
            )}
          </section>

          <section className="settings-card card" aria-labelledby="settings-morph-title">
            <header className="settings-head">
              <div>
                <h2 id="settings-morph-title">قواعد الصرف الإضافية</h2>
                <p className="app-instruction">
                  شغّل أو أوقف كل قاعدة على حدة. القواعد المفعّلة تُستخدم في البحث والإحصاء. الأرقام تبيّن عدد مرات
                  ورود كل كلمة.
                </p>
              </div>
            </header>
            {rulePreview && (
              <>
                <ul className="morph-rules">
                  {rulePreview.rules.map((item) => (
                    <li key={item.id} className="morph-rule">
                      <div className="morph-rule-head">
                        <div className="morph-rule-text">
                          <strong>{item.label}</strong>
                          <span>{item.notes}</span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          className={`morph-switch${item.enabled ? ' is-on' : ''}`}
                          aria-checked={item.enabled}
                          aria-label={`${item.enabled ? 'إيقاف' : 'تشغيل'} قاعدة ${item.label}`}
                          onClick={() => onExtraRuleChange(item.id, !item.enabled)}
                        >
                          <span className="morph-switch-knob" aria-hidden="true" />
                        </button>
                      </div>

                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>
      )}
    </section>
  );
}