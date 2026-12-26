import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType, CSSProperties } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import type { MainTabId, ReaderTarget, TabId } from './types';
import type { SpecialPageId } from './data/reader-pages';
import { normalizePath, useAppRouter } from './lib/router';
import { usePrayerSettings } from './lib/prayerSettings';
import { notificationsSupported, syncPrayerNotifications } from './lib/prayerNotifications';
import { closeTopModal } from './lib/modalRegistry';
import { hifzNotificationsSupported, syncHifzNotifications } from './lib/hifzNotifications';
import { corpus, quran } from './lib/corpus';
import { AVAILABLE_RECITERS, getRecitation, resolveRiwayahId } from './lib/reciters';
import { getQuranFont } from './lib/quranFonts';
import { downloadedRecitersForSurah } from './lib/downloads';
import type { DownloadLocation, DownloadSettingUnit } from './lib/downloads';
import { configureExtraRules, formatNumber, formatTime } from './lib/arabic';
import { checkBooksVersion } from './lib/remoteBooks';
import type { SearchOptions } from './lib/arabic';
import {
  applyNightMode,
  loadBookmarks,
  loadDisabledExtraRules,
  loadDownloadLocation,
  loadDownloadUnit,
  loadFontLevel,
  loadAppFontLevel,
  loadAppLineSpacing,
  FONT_SCALES,
  LINE_SPACING_SCALES,
  loadTextFontLevel,
  loadTextLineSpacing,
  loadLastRead,
  loadLineSpacing,
  loadNightMode,
  loadNotes,
  loadQuranFontId,
  loadReciterId,
  loadRiwayahId,
  loadSearchOptions,
  loadInBookSearchLimit,
  loadAllBooksSearchLimit,
  loadPerBookSearchLimit,
  saveBookmarks,
  saveDisabledExtraRules,
  saveDownloadLocation,
  saveDownloadUnit,
  saveFontLevel,
  saveAppFontLevel,
  saveAppLineSpacing,
  saveTextFontLevel,
  saveTextLineSpacing,
  saveLastRead,
  saveLineSpacing,
  saveNightMode,
  saveNotes,
  saveQuranFontId,
  saveReciterId,
  saveRiwayahId,
  saveSearchOptions,
  saveInBookSearchLimit,
  saveAllBooksSearchLimit,
  savePerBookSearchLimit,
} from './lib/storage';
import type { AyahRef } from './lib/storage';
import { validateImport } from './lib/importValidation';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import { InstallButton } from './components/InstallButton';
import { AyahOfDayModal } from './components/AyahOfDayModal';
import { LangProvider, useLang } from './lib/i18n';
import { lazy, Suspense } from 'react';

import { ReadSection } from './sections/ReadSection';
const SearchSection = lazy(() => import('./sections/SearchSection').then((m) => ({ default: m.SearchSection })));
const StatsSection = lazy(() => import('./sections/StatsSection').then((m) => ({ default: m.StatsSection })));
const TafsirSection = lazy(() => import('./sections/TafsirSection').then((m) => ({ default: m.TafsirSection })));
const PrayerSection = lazy(() => import('./sections/PrayerSection').then((m) => ({ default: m.PrayerSection })));
const SettingsSection = lazy(() => import('./sections/SettingsSection').then((m) => ({ default: m.SettingsSection })));
const SectionTabs = lazy(() => import('./components/SectionTabs').then((m) => ({ default: m.SectionTabs })));

import {
  BookOpenIcon,
  CloseIcon,
  LogoMark,
  MosqueIcon,
  PauseIcon,
  PlayIcon,
  SearchIcon,
  SettingsIcon,
  TafsirIcon,
} from './components/Icons';

interface MainTabDef {
  id: MainTabId;
  label: string;
  shortLabel: string;
  icon: ComponentType<{ size?: number }>;
}


type SearchSubTab = 'search' | 'stats';

const SEARCH_TABS: { id: SearchSubTab; label: string }[] = [
  { id: 'search', label: 'البحث' },
  { id: 'stats', label: 'الكلمات' },
];

/** The main page that holds each inner tab. */
const GROUP_OF: Record<TabId, MainTabId> = {
  read: 'quran',
  tafsir: 'tafsir',
  search: 'search',
  stats: 'search',
  adhan: 'adhan',
  'adhan-year': 'adhan',
  'adhan-qibla': 'adhan',
  'adhan-settings': 'adhan',
  settings: 'settings',
};

/** Inner tab that opens when a main page is chosen from the bars. */
const GROUP_DEFAULT: Record<MainTabId, TabId> = {
  quran: 'read',
  tafsir: 'tafsir',
  search: 'search',
  adhan: 'adhan',
  settings: 'settings',
};

// Apply the saved extra-rule switches before the first search or count.
configureExtraRules(loadDisabledExtraRules());

function QuranApp({ initialTab = 'read' }: { initialTab?: TabId }) {
  const { t } = useLang();
  const TABS: MainTabDef[] = [
    { id: 'quran', label: t('quran'), shortLabel: t('quran'), icon: BookOpenIcon },
    { id: 'tafsir', label: t('tafsir'), shortLabel: t('tafsir'), icon: TafsirIcon },
    { id: 'search', label: t('search'), shortLabel: t('search'), icon: SearchIcon },
    { id: 'adhan', label: t('adhan'), shortLabel: t('adhan'), icon: MosqueIcon },
    { id: 'settings', label: t('settings'), shortLabel: t('settings'), icon: SettingsIcon },
  ];
  const [initialPosition] = useState(loadLastRead);
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);
  const [surahNumber, setSurahNumber] = useState<number>(initialPosition?.surah ?? 1);
  const [lastReadPosition, setLastReadPosition] = useState<{ surah: number; ayah: number }>(() =>
    initialPosition ? { surah: initialPosition.surah, ayah: initialPosition.ayah } : { surah: 1, ayah: 1 },
  );
  // An extra reading page (names, khatm dua, symbols) shown in place of a surah.
  const [specialPage, setSpecialPage] = useState<SpecialPageId | null>(null);
  // Token 0 marks the saved position restored on load; later jumps use 1, 2, 3…
  const [readerTarget, setReaderTarget] = useState<ReaderTarget | null>(() =>
    initialPosition ? { surah: initialPosition.surah, ayah: initialPosition.ayah, token: 0 } : null,
  );
  const [bookmarks, setBookmarks] = useState<AyahRef[]>(loadBookmarks);
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [fontLevel, setFontLevel] = useState(loadFontLevel);
  const [lineSpacing, setLineSpacing] = useState(loadLineSpacing);
  const [appFontLevel, setAppFontLevel] = useState(loadAppFontLevel);
  const [appLineSpacing, setAppLineSpacing] = useState(loadAppLineSpacing);
  const [textFontLevel, setTextFontLevel] = useState(loadTextFontLevel);
  const [textLineSpacing, setTextLineSpacing] = useState(loadTextLineSpacing);
  const [nightMode, setNightMode] = useState(loadNightMode);
  const [reciterId, setReciterId] = useState(loadReciterId);
  const [riwayahId, setRiwayahId] = useState(() => resolveRiwayahId(loadReciterId(), loadRiwayahId()));
  const [quranFontId, setQuranFontId] = useState(loadQuranFontId);
  const [downloadUnit, setDownloadUnit] = useState<DownloadSettingUnit>(loadDownloadUnit);
  const [khatmGoal, setKhatmGoal] = useState<number>(() => Number(localStorage.getItem('elquraanelkareem:khatm:goal') || 5));
  const [khatmToday, setKhatmToday] = useState<number>(() => {
    const last = localStorage.getItem('elquraanelkareem:khatm:lastDate');
    const today = new Date().toISOString().slice(0, 10);
    if (last !== today) return 0;
    return Number(localStorage.getItem('elquraanelkareem:khatm:today') || 0);
  });
  const [khatmStreak, setKhatmStreak] = useState<number>(() => Number(localStorage.getItem('elquraanelkareem:khatm:streak') || 0));
  const [notifEnabled, setNotifEnabled] = useState<boolean>(() => localStorage.getItem('elquraanelkareem:notif:enabled') === '1');
  const [notifTime, setNotifTime] = useState<string>(() => localStorage.getItem('elquraanelkareem:notif:time') || '08:00');

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem('elquraanelkareem:khatm:goal', String(khatmGoal));
    localStorage.setItem('elquraanelkareem:khatm:today', String(khatmToday));
    localStorage.setItem('elquraanelkareem:khatm:streak', String(khatmStreak));
    localStorage.setItem('elquraanelkareem:khatm:lastDate', today);
    try {
      const raw = localStorage.getItem('elquraanelkareem:khatm:history');
      const history = raw ? JSON.parse(raw) : {};
      if (history && typeof history === 'object' && !Array.isArray(history)) {
        history[today] = khatmToday;
        localStorage.setItem('elquraanelkareem:khatm:history', JSON.stringify(history));
      }
    } catch (err) {
      console.warn(err);
      // Ignore storage failures.
    }
  }, [khatmGoal, khatmToday, khatmStreak]);

  useEffect(() => {
    localStorage.setItem('elquraanelkareem:notif:enabled', notifEnabled ? '1' : '0');
    localStorage.setItem('elquraanelkareem:notif:time', notifTime);
  }, [notifEnabled, notifTime]);

  useEffect(() => {
    if (!notifEnabled) return;
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    let timer: number | null = null;
    const schedule = () => {
      const [h, m] = notifTime.split(':').map(Number);
      const now = new Date();
      const target = new Date();
      target.setHours(h, m, 0, 0);
      if (target.getTime() <= now.getTime()) target.setDate(target.getDate() + 1);
      const delay = target.getTime() - now.getTime();
      timer = window.setTimeout(() => {
        if (Notification.permission === 'granted') {
          new Notification('تذكير ورد القراءة', { body: 'حان وقت وردك اليومي من القرآن الكريم.' });
        }
        schedule();
      }, delay);
    };
    schedule();
    return () => { if (timer) window.clearTimeout(timer); };
  }, [notifEnabled, notifTime]);
  const [downloadLocation, setDownloadLocation] = useState<DownloadLocation>(loadDownloadLocation);
  const [downloadFocus, setDownloadFocus] = useState<{ juz: number; token: number } | null>(null);
  const [downloadsVersion, setDownloadsVersion] = useState(0);
  const [sleepChoice, setSleepChoice] = useState<number | null>(null);
  const [showHifzMenu, setShowHifzMenu] = useState(false);
  const hifzMenuRef = useRef<HTMLDivElement | null>(null);
  const [disabledExtraRules, setDisabledExtraRules] = useState<string[]>(loadDisabledExtraRules);
  const [morphVersion, setMorphVersion] = useState(0);
  const [searchOptions, setSearchOptions] = useState<SearchOptions>(loadSearchOptions);
  const [inBookSearchLimit, setInBookSearchLimit] = useState<number | null>(loadInBookSearchLimit());
  const [allBooksSearchLimit, setAllBooksSearchLimit] = useState<number | null>(loadAllBooksSearchLimit());
  const [perBookSearchLimit, setPerBookSearchLimit] = useState<number | null>(loadPerBookSearchLimit());
  const jumpToken = useRef(0);
  const focusToken = useRef(0);

  const currentSurah = quran.surahs[surahNumber - 1];
  const recitation = useMemo(() => getRecitation(reciterId, riwayahId), [reciterId, riwayahId]);
  const quranFont = getQuranFont(quranFontId);
  const downloadedReciters = useMemo(
    () => downloadedRecitersForSurah(surahNumber),
    [surahNumber, downloadsVersion],
  );
  const handleOfflineReady = useCallback(() => setDownloadsVersion((value) => value + 1), []);
  const advanceToNextSurah = useCallback(() => {
    if (surahNumber >= quran.surahs.length) return false;
    const next = surahNumber + 1;
    setSurahNumber(next);
    saveLastRead({ surah: next, ayah: 1 });
    setReaderTarget(null);
    return true;
  }, [surahNumber]);
  const player = useAudioPlayer(quran.surahs, surahNumber, recitation, advanceToNextSurah);
  useEffect(() => {
    player.setSleepTimer(sleepChoice);
  }, [sleepChoice]);
  // Track whether a sleep timer is active, so we only reset the choice when it expires.
  const sleepActiveRef = useRef(false);
  useEffect(() => {
    if (sleepChoice !== null) sleepActiveRef.current = true;
  }, [sleepChoice]);
  useEffect(() => {
    if (sleepActiveRef.current && player.sleepRemaining === null) {
      sleepActiveRef.current = false;
      setSleepChoice(null);
    }
  }, [player.sleepRemaining]);
  // Close the compact hifz menu on outside click or Escape.
  useEffect(() => {
    if (!showHifzMenu) return;
    const onPointerDown = (event: MouseEvent) => {
      if (hifzMenuRef.current && !hifzMenuRef.current.contains(event.target as Node)) {
        setShowHifzMenu(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowHifzMenu(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showHifzMenu]);

  const activeGroup = GROUP_OF[activeTab];
  const activeTabDef = TABS.find((tab) => tab.id === activeGroup) ?? TABS[0];
  const ActiveTabIcon = activeTabDef.icon;
  const showMiniPlayer = player.hasStarted;
  const playingAyah = currentSurah.ayahs[player.index] ?? currentSurah.ayahs[0];
  const miniProgress = player.duration > 0 ? Math.min(100, (player.currentTime / player.duration) * 100) : 0;

  const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'auto' });

  /** Opens one of the inner tabs (reading, listening, search, words, prayer times…). */
  const switchTab = useCallback((tab: TabId) => {
    setActiveTab(tab);
    scrollToTop();
  }, []);

  /** Opens a main page from the top or bottom bar, on its first inner tab. */
  const switchMain = useCallback((group: MainTabId) => {
    setActiveTab(GROUP_DEFAULT[group]);
    scrollToTop();
  }, []);

  const changeSurah = useCallback((number: number) => {
    if (number < 1 || number > quran.surahs.length) return;
    setSurahNumber(number);
    setSpecialPage(null);
    setReaderTarget(null);
    saveLastRead({ surah: number, ayah: 1 });
    scrollToTop();
  }, []);

  /** Opens an extra reading page without changing the saved surah or the audio. */
  const changeSpecialPage = useCallback((id: SpecialPageId) => {
    setSpecialPage(id);
    setReaderTarget(null);
    scrollToTop();
  }, []);

  /** Switches one extra morphology rule on or off. Search and statistics use the new set at once. */
  const changeExtraRule = useCallback((id: string, enabled: boolean) => {
    setDisabledExtraRules((current) => {
      const next = enabled ? current.filter((item) => item !== id) : current.includes(id) ? current : [...current, id];
      configureExtraRules(next);
      saveDisabledExtraRules(next);
      return next;
    });
    setMorphVersion((value) => value + 1);
  }, []);

  /** Opens a specific ayah in the reader (from search results, statistics or bookmarks). */
  const openAyah = useCallback((surah: number, ayah: number, term?: string) => {
    jumpToken.current += 1;
    setSpecialPage(null);
    setSurahNumber(surah);
    saveLastRead({ surah, ayah });
    setReaderTarget({ surah, ayah, token: jumpToken.current, term });
    setActiveTab('read');
    scrollToTop();
  }, []);

  /** Saves the ayah the reader is looking at, so the app can resume there later. */
  const saveReadPosition = useCallback(
    (ayah: number) => {
      saveLastRead({ surah: surahNumber, ayah });
      setLastReadPosition({ surah: surahNumber, ayah });
    },
    [surahNumber],
  );

  const exportData = useCallback(() => {
    const data = { bookmarks, lastRead: lastReadPosition, notes: loadNotes() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'quran-data.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [bookmarks, lastReadPosition]);

  const importData = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      let data: unknown;
      try {
        data = JSON.parse(String(reader.result));
      } catch (err) {
        console.warn(err);
        return;
      }
      const { bookmarks: validBookmarks, lastRead: validLastRead, notes: validNotes } = validateImport(data);
      if (validBookmarks.length > 0) {
        setBookmarks(validBookmarks);
        saveBookmarks(validBookmarks);
      }
      if (validLastRead) {
        setLastReadPosition(validLastRead);
        saveLastRead(validLastRead);
      }
      if (Object.keys(validNotes).length > 0) {
        saveNotes(validNotes);
      }
    };
    reader.readAsText(file);
  }, []);

  const toggleBookmark = useCallback((surah: number, ayah: number) => {
    setBookmarks((current) => {
      const exists = current.some((item) => item.surah === surah && item.ayah === ayah);
      const next = exists
        ? current.filter((item) => !(item.surah === surah && item.ayah === ayah))
        : [...current, { surah, ayah }].sort((a, b) => a.surah - b.surah || a.ayah - b.ayah);
      saveBookmarks(next);
      return next;
    });
  }, []);

  /** Selects a word from search and moves to the «الكلمات» tab. */
  const selectWordFromSearch = useCallback((word: string) => {
    if (!word.trim()) return;
    setSelectedWord(word);
    setActiveTab('stats');
    scrollToTop();
  }, []);

  const selectWordInStats = useCallback((word: string) => {
    if (!corpus.wordIndex.has(word)) return;
    setSelectedWord(word);
  }, []);

  const clearSelectedWord = useCallback(() => {
    setSelectedWord(null);
  }, []);

  const changeFontLevel = useCallback((level: number) => {
    setFontLevel(level);
    saveFontLevel(level);
  }, []);

  const changeLineSpacing = useCallback((level: number) => {
    setLineSpacing(level);
    saveLineSpacing(level);
  }, []);

  const changeAppFontLevel = useCallback((level: number) => {
    setAppFontLevel(level);
    saveAppFontLevel(level);
  }, []);

  const changeAppLineSpacing = useCallback((level: number) => {
    setAppLineSpacing(level);
    saveAppLineSpacing(level);
  }, []);

  const changeTextFontLevel = useCallback((level: number) => {
    setTextFontLevel(level);
    saveTextFontLevel(level);
  }, []);

  const changeTextLineSpacing = useCallback((level: number) => {
    setTextLineSpacing(level);
    saveTextLineSpacing(level);
  }, []);

  useEffect(() => {
    const appScale = FONT_SCALES[appFontLevel];
    document.documentElement.style.setProperty('--app-scale', String(appScale));
    document.documentElement.style.setProperty('--text-scale', String(FONT_SCALES[textFontLevel]));
    document.documentElement.style.setProperty('--text-line-height', String(LINE_SPACING_SCALES[textLineSpacing]));
  }, [appFontLevel, textFontLevel, textLineSpacing]);

  const changeNightMode = useCallback((enabled: boolean) => {
    setNightMode(enabled);
    saveNightMode(enabled);
    applyNightMode(enabled);
  }, []);

  const changeReciter = useCallback(
    (id: string) => {
      setReciterId(id);
      saveReciterId(id);
      // Keep the chosen riwayah when the new reciter recites it.
      setRiwayahId((current) => {
        const next = resolveRiwayahId(id, current);
        if (next !== current) saveRiwayahId(next);
        return next;
      });
    },
    [],
  );

  const changeRiwayah = useCallback((id: string) => {
    setRiwayahId(id);
    saveRiwayahId(id);
  }, []);

  const changeQuranFont = useCallback((id: string) => {
    setQuranFontId(id);
    saveQuranFontId(id);
  }, []);

  const changeDownloadUnit = useCallback((unit: DownloadSettingUnit) => {
    setDownloadUnit(unit);
    saveDownloadUnit(unit);
  }, []);

  const changeDownloadLocation = useCallback((location: DownloadLocation) => {
    setDownloadLocation(location);
    saveDownloadLocation(location);
  }, []);

  /** Opens the Settings download card on the juz that holds a verse. */
  const goToDownloadJuz = useCallback(
    (juz: number) => {
      changeDownloadUnit('juz');
      focusToken.current += 1;
      setDownloadFocus({ juz, token: focusToken.current });
      setActiveTab('settings');
      scrollToTop();
    },
    [changeDownloadUnit],
  );

  const goToListen = useCallback(() => window.scrollTo({ top: 0, behavior: 'auto' }), []);

  const changeSearchOptions = useCallback((next: SearchOptions) => {
    setSearchOptions(next);
    saveSearchOptions(next);
  }, []);
  const changeInBookSearchLimit = useCallback((next: number | null) => {
    setInBookSearchLimit(next);
    saveInBookSearchLimit(next);
  }, []);
  const changeAllBooksSearchLimit = useCallback((next: number | null) => {
    setAllBooksSearchLimit(next);
    saveAllBooksSearchLimit(next);
  }, []);
  const changePerBookSearchLimit = useCallback((next: number | null) => {
    setPerBookSearchLimit(next);
    savePerBookSearchLimit(next);
  }, []);

  let miniStatus = '';
  if (player.error) miniStatus = 'تعذّر التشغيل';
  else if (player.isLoading) miniStatus = 'جارٍ التحميل…';
  else if (player.isPlaying) miniStatus = 'يتلو الآن';
  else miniStatus = 'متوقف مؤقتًا';

  return (
    <div
      className={`app${showMiniPlayer ? ' has-mini' : ''}`}
      style={{ '--quran-font': quranFont.family } as CSSProperties}
    >
      <header className="site-header">
        <div className="header-inner">
          <button type="button" className="brand" onClick={() => switchMain('quran')} aria-label="ElQuraan ElKareem — العودة إلى القرآن الكريم">
            <LogoMark size={40} />
            <span className="brand-text">
              <strong>ElQuraan ElKareem</strong>
              <span>القرآن الكريم</span>
            </span>
          </button>

          <nav className="desktop-nav" aria-label="أقسام التطبيق">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeGroup === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`nav-link${isActive ? ' is-active' : ''}`}
                  onClick={() => switchMain(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon size={18} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <InstallButton />

          <span className="header-current" aria-hidden="true">
            <ActiveTabIcon size={16} />
            {activeTabDef.label}
          </span>
        </div>
      </header>

      <main
        className={`app-main${activeGroup === 'search' ? ' is-search' : ''}${activeGroup === 'tafsir' ? ' is-library' : ''}${activeGroup === 'adhan' ? ' is-prayer' : ''}`}
      >
        <Suspense fallback={null}>
        <section className="section quran-page" id="quran" hidden={activeGroup !== 'quran'} aria-label="القرآن الكريم">
          <ReadSection
            active={activeGroup === 'quran'}
            surah={currentSurah}
            surahs={quran.surahs}
            specialPage={specialPage}
            onSelectSpecialPage={changeSpecialPage}
            target={readerTarget}
            bookmarks={bookmarks}
            fontLevel={fontLevel}
            lineSpacing={lineSpacing}
            recitation={recitation}
            reciters={AVAILABLE_RECITERS}
            downloadedReciters={downloadedReciters}
            player={player}
            onSelectSurah={changeSurah}
            onReciterChange={changeReciter}
            onRiwayahChange={changeRiwayah}
            onOpenAyah={openAyah}
            onToggleBookmark={toggleBookmark}
            onReadAyah={saveReadPosition}
            onGoToDownloadJuz={goToDownloadJuz}
            khatmGoal={khatmGoal}
            khatmStreak={khatmStreak}
            onKhatmIncrement={() => {
              const today = new Date().toISOString().slice(0, 10);
              const last = localStorage.getItem('elquraanelkareem:khatm:lastDate');
              let streak = khatmStreak;
              if (last !== today) {
                const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
                if (last === yesterday && khatmToday >= khatmGoal) streak += 1;
                else if (last !== yesterday) streak = khatmToday >= khatmGoal ? 1 : 0;
                setKhatmToday(0);
              }
              setKhatmToday((v) => v + 1);
              setKhatmStreak(streak);
            }}
          />
        </section>

        <section className="section search-page" id="search-page" hidden={activeGroup !== 'search'} aria-label="البحث">
          <h1 className="sr-only">البحث</h1>
          <SectionTabs
            id="search"
            label="أقسام البحث"
            tabs={SEARCH_TABS}
            active={activeTab === 'stats' ? 'stats' : 'search'}
            onChange={(id) => switchTab(id as TabId)}
          />
          <SearchSection
            active={activeTab === 'search'}
            morphVersion={morphVersion}
            searchOptions={searchOptions}
            onOpenAyah={openAyah}
            onSelectWord={selectWordFromSearch}
            onOpenSettings={() => switchTab('settings')}
            onSearchOptionsChange={changeSearchOptions}
          />
          <StatsSection
            active={activeTab === 'stats'}
            morphVersion={morphVersion}
            searchOptions={searchOptions}
            selectedWord={selectedWord}
            onSelectWord={selectWordInStats}
            onClearWord={clearSelectedWord}
            onOpenAyah={openAyah}
          />
        </section>

        <TafsirSection active={activeGroup === 'tafsir'} inBookSearchLimit={inBookSearchLimit} allBooksSearchLimit={allBooksSearchLimit} perBookSearchLimit={perBookSearchLimit} />


        <PrayerSection
          active={activeGroup === 'adhan'}
          tab={
            activeTab === 'adhan-settings'
              ? 'settings'
              : activeTab === 'adhan-year'
                ? 'year'
                : activeTab === 'adhan-qibla'
                  ? 'qibla'
                  : 'times'
          }
          onTabChange={(tab) =>
            switchTab(
              tab === 'settings'
                ? 'adhan-settings'
                : tab === 'year'
                  ? 'adhan-year'
                  : tab === 'qibla'
                    ? 'adhan-qibla'
                    : 'adhan',
            )
          }
        />

        <SettingsSection
          active={activeTab === 'settings'}
          fontLevel={fontLevel}
          lineSpacing={lineSpacing}
          appFontLevel={appFontLevel}
          appLineSpacing={appLineSpacing}
          textFontLevel={textFontLevel}
          textLineSpacing={textLineSpacing}
          onLineSpacingChange={changeLineSpacing}
          onAppFontLevelChange={changeAppFontLevel}
          onAppLineSpacingChange={changeAppLineSpacing}
          onTextFontLevelChange={changeTextFontLevel}
          onTextLineSpacingChange={changeTextLineSpacing}
          nightMode={nightMode}
          recitation={recitation}
          quranFont={quranFont}
          downloadUnit={downloadUnit}
          downloadLocation={downloadLocation}
          downloadsVersion={downloadsVersion}
          downloadFocus={downloadFocus}
          disabledExtraRules={disabledExtraRules}
          onExtraRuleChange={changeExtraRule}
          searchOptions={searchOptions}
          onSearchOptionsChange={changeSearchOptions}
          onFontLevelChange={changeFontLevel}
          onNightModeChange={changeNightMode}
          onReciterChange={changeReciter}
          onRiwayahChange={changeRiwayah}
          onQuranFontChange={changeQuranFont}
          onDownloadUnitChange={changeDownloadUnit}
          onDownloadLocationChange={changeDownloadLocation}
          onDownloadsChange={handleOfflineReady}
          onExportData={exportData}
          onImportData={importData}
          khatmGoal={khatmGoal}
          khatmStreak={khatmStreak}
          onKhatmGoalChange={setKhatmGoal}
          notifEnabled={notifEnabled}
          notifTime={notifTime}
          onNotifEnabledChange={setNotifEnabled}
          onNotifTimeChange={setNotifTime}
          inBookSearchLimit={inBookSearchLimit}
          onInBookSearchLimitChange={changeInBookSearchLimit}
          allBooksSearchLimit={allBooksSearchLimit}
          onAllBooksSearchLimitChange={changeAllBooksSearchLimit}
          perBookSearchLimit={perBookSearchLimit}
          onPerBookSearchLimitChange={changePerBookSearchLimit}
        />
        </Suspense>
      </main>

      {activeTab === 'settings' && (
        <footer className="site-footer">
          <LogoMark size={30} />
          <p className="footer-meta">
            {formatNumber(quran.surahs.length)} سورة · {formatNumber(corpus.ayahs.length)} آية ·{' '}
            {formatNumber(corpus.totalWords)} كلمة
          </p>
        </footer>
      )}

      {showMiniPlayer && (
        <>
          <div className="mini-player-backdrop" onClick={() => player.stop()} aria-hidden="true" />
          <div className="mini-player" role="region" aria-label="مشغل التلاوة المصغر">
          <div className="mini-seek-row">
            <span className="mini-time" dir="ltr">
              {formatTime(player.currentTime)}
            </span>
            <input
              type="range"
              className="mini-seek"
              min={0}
              max={player.duration > 0 ? player.duration : 0}
              step={0.05}
              value={Math.min(player.currentTime, player.duration || 0)}
              onChange={(event) => player.seek(Number(event.target.value))}
              disabled={player.duration <= 0}
              style={{ '--progress': `${miniProgress}%` } as CSSProperties}
              aria-label="موضع التلاوة"
            />
            <span className="mini-time" dir="ltr">
              {formatTime(player.duration)}
            </span>
            <button type="button" className="mini-btn" onClick={player.stop} aria-label="إيقاف التلاوة">
              <CloseIcon size={18} />
            </button>
          </div>
          <div className="mini-control-row">
            <button
              type="button"
              className="mini-btn mini-play"
              onClick={() => player.toggle()}
              aria-label={player.isPlaying || player.isLoading ? 'إيقاف مؤقت' : 'متابعة التشغيل'}
            >
              {player.isLoading ? (
                <span className="spinner small" aria-hidden="true" />
              ) : player.isPlaying ? (
                <PauseIcon size={18} />
              ) : (
                <PlayIcon size={18} />
              )}
            </button>
            <button
              type="button"
              className="mini-btn mini-rate"
              onClick={player.cycleRate}
              aria-label={`سرعة التلاوة ${player.rate} ضعف`}
              title="سرعة التلاوة"
            >
              <span dir="ltr">{player.rate}×</span>
            </button>
            <input
              type="range"
              className="mini-volume"
              min={0}
              max={1}
              step={0.05}
              value={player.muted ? 0 : player.volume}
              onChange={(event) => player.setVolume(Number(event.target.value))}
              aria-label="مستوى الصوت"
            />
            <button
              type="button"
              className="mini-btn mini-mute"
              onClick={player.toggleMute}
              aria-pressed={player.muted}
              aria-label={player.muted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}
              title="كتم الصوت"
            >
              <span>{player.muted || player.volume === 0 ? '🔇' : '🔊'}</span>
            </button>
            <button type="button" className="mini-main" onClick={goToListen} aria-label="الانتقال إلى التلاوة">
              <span className={`mini-eq${player.isPlaying ? ' is-on' : ''}`} aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span className="mini-info">
                <strong>سورة {currentSurah.name}</strong>
                <span aria-live="polite">
                  الآية {formatNumber(playingAyah.n)} · {miniStatus}
                </span>
              </span>
            </button>
          </div>
          <div className="mini-control-row">
            <button
              type="button"
              className={`mini-btn mini-sleep${sleepChoice ? ' is-on' : ''}`}
              onClick={() => {
                const choices: (number | null)[] = [null, 15, 30, 45, 60];
                const idx = choices.indexOf(sleepChoice);
                setSleepChoice(choices[(idx + 1) % choices.length]);
              }}
              aria-label="مؤقت النوم"
              title="مؤقت النوم"
            >
              <span dir="ltr">{player.sleepRemaining !== null ? `${Math.ceil(player.sleepRemaining / 60)}` : '⏱'}</span>
            </button>
            <button
              type="button"
              className={`mini-btn${player.continuous ? ' is-on' : ''}`}
              onClick={player.toggleContinuous}
              aria-pressed={player.continuous}
              aria-label="التشغيل المتواصل بين السور"
              title="التشغيل المتواصل"
            >
              <span>∞</span>
            </button>
            <button
              type="button"
              className={`mini-btn mini-repeat${player.repeatMode === 'one' ? ' is-on' : ''}`}
              onClick={player.toggleRepeat}
              aria-pressed={player.repeatMode === 'one'}
              aria-label="تكرار الآية"
              title="تكرار الآية"
            >
              <span>↺</span>
            </button>
            <div className="mini-hifz-wrap" ref={hifzMenuRef} style={{ position: 'relative' }}>
              <button
                type="button"
                className={`mini-btn${player.abMode ? ' is-on' : ''}`}
                onClick={() => setShowHifzMenu((v) => !v)}
                aria-expanded={showHifzMenu}
                aria-label="حفظ (تكرار A-B)"
                title="حفظ"
              >
                <span>حفظ</span>
              </button>
              {showHifzMenu && (
                <div className="mini-hifz-menu" role="menu">
                  <button type="button" role="menuitem" onClick={() => { player.setAbStart(); setShowHifzMenu(false); }}>تحديد البداية (A)</button>
                  <button type="button" role="menuitem" onClick={() => { player.setAbEnd(); setShowHifzMenu(false); }}>تحديد النهاية (B)</button>
                  <button type="button" role="menuitem" onClick={() => { player.toggleAbMode(); setShowHifzMenu(false); }}>{player.abMode ? 'إيقاف A-B' : 'تفعيل A-B'}</button>
                  {player.abMode && (
                    <button type="button" role="menuitem" onClick={() => { player.clearAb(); setShowHifzMenu(false); }}>إلغاء</button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        </>
      )}

      <nav className="bottom-nav" aria-label="التنقل الرئيسي">
        <div className="bottom-nav-inner">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeGroup === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={`bottom-link${isActive ? ' is-active' : ''}`}
                onClick={() => switchMain(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={tab.label}
              >
                <span className="bottom-icon">
                  <Icon size={22} />
                </span>
                <span className="bottom-label">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <AyahOfDayModal onOpenAyah={openAyah} />

      <audio ref={player.audioRef} preload="metadata" />
    </div>
  );
}

// Determines whether a hostname belongs to the app itself, so deep links route
// inside the WebView instead of opening in the system browser. Checked
// dynamically so the app works on any self-hosted domain, not just a fixed list.
function isInternalHost(hostname: string): boolean {
  if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
  if (hostname === window.location.hostname) return true;
  const configured = import.meta.env.VITE_INTERNAL_HOSTS;
  if (typeof configured === 'string' && configured.trim() !== '') {
    return configured
      .split(',')
      .map((host) => host.trim())
      .filter(Boolean)
      .includes(hostname);
  }
  // When no hosts are explicitly configured (self-hosted builds), treat every
  // host as internal so deep links route inside the app.
  return true;
}

/** Root component: chooses the page from the URL and handles native app events. */
export default function App() {
  const { path, navigate } = useAppRouter();
  const settings = usePrayerSettings();

  // Refresh saved books when the GitHub books repo version changes.
  useEffect(() => {
    void checkBooksVersion();
    const onOnline = () => {
      void checkBooksVersion();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void checkBooksVersion();
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Reschedule prayer reminders after any settings change.
  useEffect(() => {
    if (!notificationsSupported()) return;
    const timer = window.setTimeout(() => {
      void syncPrayerNotifications();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [settings]);

  // Schedule reminders for hifz items that are due, and reschedule when hifz data changes.
  useEffect(() => {
    if (!hifzNotificationsSupported()) return;
    let timer: number | null = null;
    const schedule = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void syncHifzNotifications();
      }, 350);
    };
    schedule();
    const onChange = () => schedule();
    window.addEventListener('elquraanelkareem:hifz-changed', onChange);
    return () => {
      window.removeEventListener('elquraanelkareem:hifz-changed', onChange);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  // On a fresh start (new process, e.g. after a device reboot) the OS may have
  // dropped scheduled reminders, so resync them once per process launch.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let fresh = false;
    try {
      fresh = sessionStorage.getItem('elquraanelkareem-notif-fresh-start') !== '1';
      if (fresh) sessionStorage.setItem('elquraanelkareem-notif-fresh-start', '1');
    } catch (err) {
      console.warn(err);
      fresh = true;
    }
    if (!fresh) return;
    if (notificationsSupported()) void syncPrayerNotifications();
    if (hifzNotificationsSupported()) void syncHifzNotifications();
  }, []);

  // Re-sync notifications when the app returns to the foreground (e.g. after
  // a reboot or being killed by the OS), and check exact-alarm permission.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let disposed = false;
    const handle = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) return;
      if (notificationsSupported()) {
        void syncPrayerNotifications();
      }
      if (hifzNotificationsSupported()) {
        void syncHifzNotifications();
      }
    });
    void handle.then((h) => {
      if (disposed) void h.remove();
    });
    return () => {
      disposed = true;
      void handle.then((h) => h.remove());
    };
  }, []);

  // Android hardware back button and incoming links.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let disposed = false;
    const handles: Array<{ remove: () => Promise<void> }> = [];
    const keep = (promise: Promise<{ remove: () => Promise<void> }>) => {
      void promise.then((handle) => {
        if (disposed) void handle.remove();
        else handles.push(handle);
      });
    };

    const handleUrl = (rawUrl: string) => {
      try {
        const url = new URL(rawUrl);
        if (isInternalHost(url.hostname)) {
          navigate(normalizePath(url.pathname));
        } else {
          // External links stay outside the WebView.
          window.open(rawUrl, '_system');
        }
      } catch (err) {
        console.warn(err);
        // Ignore malformed URLs.
      }
    };

    keep(
      CapacitorApp.addListener('backButton', () => {
        // Close any open modal before navigating or exiting.
        const modalSelectors = ['.read-confirm-overlay', '.install-overlay'];
        for (const selector of modalSelectors) {
          const overlay = document.querySelector<HTMLElement>(selector);
          if (overlay) {
            overlay.click();
            return;
          }
        }
        // Fallback: check the modal registry for programmatically tracked modals.
        if (closeTopModal()) return;
        const current = normalizePath(window.location.pathname);
        if (current === '/prayer-times/settings') navigate('/prayer-times');
        else if (current === '/prayer-times') navigate('/');
        else void CapacitorApp.exitApp();
      }),
    );
    keep(CapacitorApp.addListener('appUrlOpen', ({ url }) => handleUrl(url)));
    void CapacitorApp.getLaunchUrl().then((launch) => {
      if (!disposed && launch?.url) handleUrl(launch.url);
    });

    return () => {
      disposed = true;
      handles.forEach((handle) => void handle.remove());
    };
  }, [navigate]);

  // Old prayer links open the «الأذان» page on the matching tab.
  const initialTab: TabId =
    path === '/prayer-times/settings' ? 'adhan-settings' : path === '/prayer-times' ? 'adhan' : 'read';
  return (
    <LangProvider>
      <QuranApp key={path} initialTab={initialTab} />
    </LangProvider>
  );
}
