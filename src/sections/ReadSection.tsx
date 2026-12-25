import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import type { RawAyah, RawSurah, ReaderTarget } from '../types';
import type { SpecialPageId, SpecialReaderPage } from '../data/reader-pages';
import { DIVINE_NAMES_LIST, QURAN_SYMBOLS, SPECIAL_READER_PAGES } from '../data/reader-pages';
import khatmDua from '../data/khatm-dua.json';
import { quran } from '../lib/corpus';
import { buildSurahPages, firstAyahOnMushafPage, juzText, quarterText, surahAyahForGlobal } from '../lib/mushaf';
import { FONT_SCALES, LINE_SPACING_SCALES, loadHifz, saveHifz, type HifzItem } from '../lib/storage';
import { registerModal } from '../lib/modalRegistry';
import type { AyahRef } from '../lib/storage';
import type { AudioPlayerApi } from '../hooks/useAudioPlayer';
import { NOT_DOWNLOADED_MESSAGE } from '../hooks/useAudioPlayer';
import type { Recitation, Reciter } from '../lib/reciters';
import { getRecitation, getRiwayat } from '../lib/reciters';
import { findDownloadCovering, unitRefForAyah } from '../lib/downloads';
import { formatNumber, toArabicDigits } from '../lib/arabic';
import { wordAudioUrl, tajweedHtml } from '../lib/tajweed';
import { fetchWords, type WordInfo } from '../lib/wordData';
import { highlightMatches } from '../lib/highlight';
import { SurahStepper } from '../components/SurahStepper';
import {
  BookmarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  PlayIcon,
  ShareIcon,
} from '../components/Icons';
import { AyahInfoModal } from '../components/AyahInfoModal';
import { BookmarksPage } from '../pages/BookmarksPage';
import { HifzPage } from '../pages/HifzPage';
import { ReadingStatsPage } from '../pages/ReadingStatsPage';
import { Capacitor } from '@capacitor/core';

interface ReadSectionProps {
  active: boolean;
  surah: RawSurah;
  surahs: RawSurah[];
  /** An extra reading page, or null when a surah is open. */
  specialPage: SpecialPageId | null;
  onSelectSpecialPage: (id: SpecialPageId) => void;
  target: ReaderTarget | null;
  bookmarks: AyahRef[];
  fontLevel: number;
  lineSpacing: number;
  /** The chosen reciter and riwayah. */
  recitation: Recitation;
  reciters: Reciter[];
  /** Reciters who have saved audio for this surah on the device. */
  downloadedReciters: string[];
  player: AudioPlayerApi;
  onSelectSurah: (number: number) => void;
  onReciterChange: (id: string) => void;
  onRiwayahChange: (id: string) => void;
  onOpenAyah: (surah: number, ayah: number) => void;
  onToggleBookmark: (surah: number, ayah: number) => void;
  onReadAyah: (ayah: number) => void;
  /** Opens the Settings download card on this juz. */
  onGoToDownloadJuz: (juz: number) => void;
  khatmGoal?: number;
  khatmToday?: number;
  khatmStreak?: number;
  onKhatmIncrement?: () => void;
}

const SPECIAL_PAGES_BEFORE = SPECIAL_READER_PAGES.filter((page) => page.position === 'before').map(
  (page) => ({ id: page.id, label: page.label }),
);
const SPECIAL_PAGES_AFTER = SPECIAL_READER_PAGES.filter((page) => page.position === 'after').map(
  (page) => ({ id: page.id, label: page.label }),
);

/** Renders the extra reading pages with the same card and Quran font as a surah page. */
function SpecialPageView({ page }: { page: SpecialReaderPage }) {
  if (page.id === 'names') {
    return (
      <>
        <div className="special-names">
          {DIVINE_NAMES_LIST.map((name, index) => (
            <div key={name} className="special-name">
              <span>{name}</span>
              <span className="ayah-marker" aria-hidden="true">
                {formatNumber(index + 1)}
              </span>
            </div>
          ))}
        </div>
      </>
    );
  }

  if (page.id === 'dua') {
    return (
      <>
        <p className="special-dua-attr">
          من دعاء الإمام علي بن الحسين زين العابدين (عليه السلام) في الصحيفة السجادية، الدعاء{' '}
          {formatNumber(42)}
        </p>
        <div className="special-dua">
          {khatmDua.map((paragraph, index) => (
            <p key={index} className="special-dua-text">
              {paragraph}
            </p>
          ))}
        </div>
      </>
    );
  }

  return (
    <>
      <ul className="symbol-list">
        {QURAN_SYMBOLS.map((symbol) => (
          <li key={symbol.name} className="symbol-row">
            <span className="symbol-glyph" aria-hidden="true">
              {symbol.glyph}
            </span>
            <div className="symbol-info">
              <strong>{symbol.name}</strong>
              <span>{symbol.meaning}</span>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function buildShareText(ayah: RawAyah, surahName: string): string {
  return `${ayah.text}\n\nسورة ${surahName} — الآية ${toArabicDigits(ayah.n)}`;
}

async function renderAyahImage(ayahText: string, surahName: string, ayahNum: number): Promise<Blob> {
  const width = 1080;
  const padding = 72;
  const ctx = document.createElement('canvas').getContext('2d')!;
  // Measure text first to size the canvas.
  const font = 'bold 52px "Amiri Quran", "Amiri", serif';
  ctx.font = font;
  const maxWidth = width - padding * 2;
  const lines: string[] = [];
  const words = ayahText.split(/\s+/).filter(Boolean);
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      // Wrap an over-long word by characters so it never overflows the canvas.
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = '';
        for (const ch of word) {
          const t = chunk + ch;
          if (ctx.measureText(t).width <= maxWidth) chunk = t;
          else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        if (chunk) lines.push(chunk);
        current = '';
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);

  const lineHeight = 78;
  const textBlockHeight = lines.length * lineHeight;
  const height = padding * 2 + 60 + textBlockHeight + 120;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d')!;
  // Background.
  const grad = c.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f5f1e8');
  grad.addColorStop(1, '#e8e0cc');
  c.fillStyle = grad;
  c.fillRect(0, 0, width, height);
  // Border.
  c.strokeStyle = '#1f5c3a';
  c.lineWidth = 6;
  c.strokeRect(24, 24, width - 48, height - 48);
  // Title.
  c.fillStyle = '#1f5c3a';
  c.font = 'bold 34px "IBM Plex Sans Arabic", sans-serif';
  c.textAlign = 'center';
  c.direction = 'rtl';
  c.fillText(`سورة ${surahName} — الآية ${ayahNum}`, width / 2, padding + 40);
  // Ayah text.
  c.fillStyle = '#1a1a1a';
  c.font = font;
  c.textAlign = 'right';
  c.direction = 'rtl';
  let y = padding + 110;
  for (const line of lines) {
    c.fillText(line, width - padding, y);
    y += lineHeight;
  }
  // Footer.
  c.fillStyle = '#6b6b6b';
  c.font = '24px "IBM Plex Sans Arabic", sans-serif';
  c.textAlign = 'center';
  c.direction = 'rtl';
  c.fillText('القرآن الكريم', width / 2, height - padding + 10);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no blob'))), 'image/png');
  });
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (err) {
    console.warn(err);
    // Use the older copy method below.
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch (err) {
    console.warn(err);
    copied = false;
  }
  textarea.remove();
  return copied;
}

/** Uses the phone share sheet when the browser has one, otherwise copies the text. */
async function shareAyah(ayah: RawAyah, surahName: string): Promise<'shared' | 'copied' | 'failed' | 'cancelled'> {
  const text = buildShareText(ayah, surahName);
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  try {
    window.open(url, '_blank');
    return 'shared';
  } catch (err) {
    console.warn(err);
    return (await copyToClipboard(text)) ? 'copied' : 'failed';
  }
}

export function ReadSection({
  active,
  surah,
  surahs,
  specialPage,
  onSelectSpecialPage,
  target,
  bookmarks,
  fontLevel,
  lineSpacing,
  recitation,
  reciters,
  downloadedReciters,
  player,
  onSelectSurah,
  onReciterChange,
  onRiwayahChange,
  onOpenAyah,
  onToggleBookmark,
  onReadAyah,
  onGoToDownloadJuz,
  khatmGoal = 5,
  khatmToday = 0,
  khatmStreak = 0,
  onKhatmIncrement,
}: ReadSectionProps) {
  const lastHandledToken = useRef<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const skipTrackingUntil = useRef(0);
  const pages = useMemo(() => buildSurahPages(surah), [surah]);
  const [pageIndex, setPageIndex] = useState(0);
  const safePageIndex = Math.min(Math.max(pageIndex, 0), pages.length - 1);
  const currentPage = pages[safePageIndex];
  const specialDef = specialPage
    ? SPECIAL_READER_PAGES.find((page) => page.id === specialPage) ?? null
    : null;
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [showHifz, setShowHifz] = useState(false);
  const [showStatsPage, setShowStatsPage] = useState(false);
  const [hifzItems, setHifzItems] = useState<HifzItem[]>(() => loadHifz());
  useEffect(() => {
    const handler = () => setHifzItems(loadHifz());
    window.addEventListener('sakina:hifz-changed', handler);
    return () => window.removeEventListener('sakina:hifz-changed', handler);
  }, []);

  const toggleHifz = (surahNum: number, ayahNum: number) => {
    const items = loadHifz();
    const exists = items.some((item) => item.surah === surahNum && item.ayah === ayahNum);
    const next = exists
      ? items.filter((item) => !(item.surah === surahNum && item.ayah === ayahNum))
      : [...items, { surah: surahNum, ayah: ayahNum, step: 0, due: 0 }];
    saveHifz(next);
    setHifzItems(next);
  };
  const [hideText, setHideText] = useState(false);
  const [tajweedEnabled, setTajweedEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sakina:tajweed') === '1';
    } catch (err) {
      console.warn(err);
      return false;
    }
  });
  useEffect(() => {
    const handler = () => {
      try {
        setTajweedEnabled(localStorage.getItem('sakina:tajweed') === '1');
      } catch (err) {
        console.warn(err);
        setTajweedEnabled(false);
      }
    };
    window.addEventListener('sakina:tajweed-changed', handler);
    return () => window.removeEventListener('sakina:tajweed-changed', handler);
  }, []);
  const [notice, setNotice] = useState<string | null>(null);
  const [infoAyah, setInfoAyah] = useState<{ surah: number; ayah: number } | null>(null);
  const [tajweedTip, setTajweedTip] = useState<string | null>(null);
  const [shareAyahTarget, setShareAyahTarget] = useState<RawAyah | null>(null);
  const [playAyahPrompt, setPlayAyahPrompt] = useState<number | null>(null);
  const [playReciterId, setPlayReciterId] = useState(recitation.reciterId);
  const [playRiwayahId, setPlayRiwayahId] = useState(recitation.riwayahId);
  const [pendingPlayAyah, setPendingPlayAyah] = useState<{ n: number; reciterId: string } | null>(null);

  useEffect(() => {
    if (!shareAyahTarget) return;
    const unregister = registerModal(closeShareAyah);
    return () => unregister();
  }, [shareAyahTarget]);

  useEffect(() => {
    if (playAyahPrompt === null) return;
    const unregister = registerModal(() => setPlayAyahPrompt(null));
    return () => unregister();
  }, [playAyahPrompt]);

  useEffect(() => {
    if (!pendingPlayAyah) return;
    if (recitation.id !== pendingPlayAyah.reciterId) return;
    playAyah(pendingPlayAyah.n, pendingPlayAyah.reciterId);
    setPendingPlayAyah(null);
  }, [recitation.id, pendingPlayAyah]);
  const noticeTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!tajweedTip) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [tajweedTip]);

  const showNotice = (message: string) => {
    setNotice(message);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2200);
  };

  useEffect(
    () => () => {
      if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    },
    [],
  );

  const handleShare = (ayah: RawAyah) => {
    setShareAyahTarget(ayah);
  };

  const closeShareAyah = () => setShareAyahTarget(null);

  const shareAyahAsText = async (ayah: RawAyah) => {
    closeShareAyah();
    const result = await shareAyah(ayah, surah.name);
    if (result === 'copied') showNotice('تم نسخ الآية');
    else if (result === 'failed') showNotice('تعذّر نسخ الآية');
  };

  const shareAyahAsImage = async (ayah: RawAyah) => {
    closeShareAyah();
    await handleShareImage(ayah);
  };

  const handleShareImage = async (ayah: RawAyah) => {
    try {
      const blob = await renderAyahImage(ayah.text, surah.name, ayah.n);
      // On native (Android) the WebView often does not support sharing files
      // through the Web Share API, so use the Capacitor Share plugin instead.
      if (Capacitor.isNativePlatform()) {
        const { Directory, Filesystem } = await import('@capacitor/filesystem');
        const { Share } = await import('@capacitor/share');
        const buffer = await blob.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        const base64 = btoa(binary);
        const written = await Filesystem.writeFile({
          path: 'ayah.png',
          data: base64,
          directory: Directory.Cache,
        });
        const uri =
          written.uri ||
          (await Filesystem.getUri({ path: 'ayah.png', directory: Directory.Cache })).uri;
        await Share.share({ title: `${surah.name} — الآية ${ayah.n}`, files: [uri] });
        showNotice('تمت مشاركة الصورة');
        return;
      }
      const file = new File([blob], 'ayah.png', { type: 'image/png' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `${surah.name} — الآية ${ayah.n}` });
        showNotice('تمت مشاركة الصورة');
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'ayah.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showNotice('تم حفظ الصورة');
      }
    } catch (error) {
      if ((error as { name?: string } | null)?.name === 'AbortError') return;
      showNotice('تعذّر إنشاء الصورة');
    }
  };

  // Scroll tracking reads the latest callback without re-attaching listeners.
  const onReadAyahRef = useRef(onReadAyah);
  onReadAyahRef.current = onReadAyah;

  // A new surah starts on its first mushaf page.
  useEffect(() => {
    setPageIndex(0);
  }, [surah.number]);

  // Load word-by-word translations for this surah (cached per surah).
  useEffect(() => {
    let cancelled = false;
    setWordTranslations(null);
    fetchWords(surah.number)
      .then((data) => {
        if (!cancelled) setWordTranslations(data);
      })
      .catch(() => {
        if (!cancelled) setWordTranslations(null);
      });
    return () => {
      cancelled = true;
    };
  }, [surah.number]);

  // When the saved position, a search result or a statistics occurrence opens
  // an ayah, show its mushaf page, bring it into view and keep it gently
  // highlighted.
  useEffect(() => {
    if (!active || specialPage || !target || target.surah !== surah.number) return;
    if (lastHandledToken.current === target.token) return;

    const index = pages.findIndex((page) => page.ayahs.some((ayah) => ayah.n === target.ayah));
    if (index < 0) return;
    setPageIndex(index);

    const timer = window.setTimeout(() => {
      lastHandledToken.current = target.token;
      const element = document.getElementById(`ayah-${target.surah}-${target.ayah}`);
      if (!element) return;
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      // The restored position jumps at once; other jumps scroll smoothly.
      const immediate = target.token === 0 || reduceMotion;
      skipTrackingUntil.current = Date.now() + (immediate ? 200 : 900);
      element.scrollIntoView({ behavior: immediate ? 'auto' : 'smooth', block: 'start' });
    }, 90);

    return () => window.clearTimeout(timer);
  }, [active, specialPage, target, surah.number, pages]);

  const goToPage = (index: number) => {
    if (index < 0 || index >= pages.length) return;
    setPageIndex(index);
    onReadAyahRef.current(pages[index].ayahs[0].n);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  // While the recitation plays, open the page of the recited verse and keep
  // that verse in view. It stays highlighted until playback ends.
  useEffect(() => {
    if (!active || specialPage || !player.hasStarted) return;
    const playing = surah.ayahs[player.index];
    if (!playing) return;
    const index = pages.findIndex((page) => page.ayahs.some((item) => item.n === playing.n));
    if (index >= 0) setPageIndex(index);
    const timer = window.setTimeout(() => {
      const element = document.getElementById(`ayah-${surah.number}-${playing.n}`);
      if (!element) return;
      const rect = element.getBoundingClientRect();
      if (rect.top < 270 || rect.bottom > window.innerHeight - 110) {
        skipTrackingUntil.current = Date.now() + 700;
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [active, specialPage, player.hasStarted, player.index, surah, pages]);

  const offlineSet = new Set(downloadedReciters);
  const offlineReciters = reciters.filter((reciter) => offlineSet.has(reciter.id));
  const onlineReciters = reciters.filter((reciter) => !offlineSet.has(reciter.id));
  const playingIndex = player.hasStarted ? player.index : -1;
  const [highlightedAyah, setHighlightedAyah] = useState<number | null>(null);
  // The verse that asked the user before it plays.
  const [pending, setPending] = useState<{ index: number; ayah: number } | null>(null);
  const [jumpValue, setJumpValue] = useState('');
  const [wordMode, setWordMode] = useState(false);
  const [wordTranslations, setWordTranslations] = useState<Record<number, WordInfo[]> | null>(null);
  const [failedWords, setFailedWords] = useState<Set<string>>(() => new Set());
  const wordAudioRef = useRef<HTMLAudioElement | null>(null);
  const playWord = (url: string, key: string) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setFailedWords((current) => {
        const next = new Set(current);
        next.add(key);
        return next;
      });
      window.setTimeout(() => {
        setFailedWords((current) => {
          const next = new Set(current);
          next.delete(key);
          return next;
        });
      }, 2500);
      return;
    }
    if (wordAudioRef.current) {
      wordAudioRef.current.pause();
    }
    const audio = new Audio(url);
    wordAudioRef.current = audio;
    const markFailed = () => {
      setFailedWords((current) => {
        const next = new Set(current);
        next.add(key);
        return next;
      });
      // Clear the indicator after a short time.
      window.setTimeout(() => {
        setFailedWords((current) => {
          const next = new Set(current);
          next.delete(key);
          return next;
        });
      }, 2500);
    };
    audio.addEventListener('error', markFailed);
    void audio.play().catch(() => {
      markFailed();
    });
  };
  // First ask about stopping or listening online; when the user says stop, ask about downloading.
  const [stage, setStage] = useState<'choice' | 'offline'>('choice');

  const closePrompt = () => {
    setPending(null);
    setStage('choice');
  };

  const openPrompt = (index: number) => {
    const target = surah.ayahs[index];
    if (!target) return;
    setStage('choice');
    setPending({ index, ayah: target.n });
  };

  useEffect(() => {
    if (!pending) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePrompt();
    };
    window.addEventListener('keydown', onKeyDown);
    const unregister = registerModal(closePrompt);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      unregister();
    };
  }, [pending]);

  // When automatic playback reaches a verse that is not saved, stop and ask.
  useEffect(() => {
    if (!active || player.error !== NOT_DOWNLOADED_MESSAGE) return;
    const index = player.index;
    player.stop();
    openPrompt(index);
  }, [active, player.error, player.index, player.stop, surah]);

  // A tap on the verse text starts or stops its recitation. Buttons inside the
  // verse keep their own actions. A verse that is not saved on the device asks
  // first before it plays over the internet.
  const playAyah = (n: number, reciterIdOverride?: string) => {
    const reciterId = reciterIdOverride ?? recitation.id;
    const index = surah.ayahs.findIndex((item) => item.n === n);
    if (index < 0) return;
    if (player.hasStarted && player.index === index) {
      player.onAyahClick(index, 'auto');
      return;
    }
    if (findDownloadCovering(reciterId, surah.number, n)) {
      player.onAyahClick(index, 'auto');
      return;
    }
    openPrompt(index);
  };

  const openPlayAyah = (n: number) => {
    setPlayReciterId(recitation.reciterId);
    setPlayRiwayahId(recitation.riwayahId);
    setPlayAyahPrompt(n);
  };

  const confirmPlayAyah = () => {
    if (playAyahPrompt === null) return;
    const n = playAyahPrompt;
    const selectedRecitation = getRecitation(playReciterId, playRiwayahId);
    if (playReciterId !== recitation.reciterId) onReciterChange(playReciterId);
    if (playRiwayahId !== recitation.riwayahId) onRiwayahChange(playRiwayahId);
    setPlayAyahPrompt(null);
    setPendingPlayAyah({ n, reciterId: selectedRecitation.id });
  };

  const isWeb = !Capacitor.isNativePlatform();
  const handleAyahClick = (n: number, event: MouseEvent<HTMLParagraphElement>) => {
    if ((event.target as HTMLElement).closest('button')) return;
    if (!isWeb && window.getSelection()?.toString()) return;
    const index = surah.ayahs.findIndex((item) => item.n === n);
    if (index < 0) return;
    setHighlightedAyah(n);
  };

  const listenOnline = () => {
    if (!pending) return;
    const index = pending.index;
    closePrompt();
    player.onAyahClick(index, 'online');
  };

  const askOfflineDownload = () => {
    setStage('offline');
  };

  const stopListening = () => {
    player.stop();
    closePrompt();
  };

  const goToDownload = () => {
    if (!pending) return;
    const info = unitRefForAyah('juz', surah.number, pending.ayah);
    player.stop();
    closePrompt();
    onGoToDownloadJuz(info.pick.juz);
  };

  // Save the ayah nearest the top of the reading area while the user scrolls.
  useEffect(() => {
    if (!active || specialPage) return;
    const list = listRef.current;
    if (!list) return;

    let frame = 0;
    let lastSaved = 0;

    const update = () => {
      frame = 0;
      if (Date.now() < skipTrackingUntil.current) return;
      const elements = Array.from(list.querySelectorAll<HTMLElement>('[data-ayah]'));
      if (elements.length === 0) return;

      // Any ayah that starts above this line has been reached.
      const line = 130;
      const firstAyah = Number(elements[0].dataset.ayah);
      const lastAyah = Number(elements[elements.length - 1].dataset.ayah);
      let current = firstAyah;
      for (const element of elements) {
        if (element.getBoundingClientRect().top > line) break;
        current = Number(element.dataset.ayah);
      }
      // At the bottom of the page, the last ayah counts as read even if it
      // cannot reach the top line (short surahs).
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        current = lastAyah;
      }

      if (current !== lastSaved) {
        lastSaved = current;
        onReadAyahRef.current(current);
      }
    };

    const onScroll = () => {
      if (frame === 0) frame = window.requestAnimationFrame(update);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, [active, specialPage, surah.number, pageIndex]);

  /** Reads the shared jump value as an ayah number and opens it in this surah. */
  const jumpToAyah = () => {
    const n = Number(jumpValue);
    if (!Number.isFinite(n) || n < 1 || n > surah.ayahs.length) return;
    onOpenAyah(surah.number, n);
    setJumpValue('');
  };

  /** Reads the shared jump value as a mushaf page number and opens its first ayah. */
  const jumpToPage = () => {
    const n = Number(jumpValue);
    if (!Number.isFinite(n) || n < 1) return;
    const globalAyah = firstAyahOnMushafPage(n);
    if (!globalAyah) return;
    const ref = surahAyahForGlobal(globalAyah);
    if (!ref) return;
    onOpenAyah(ref.surah, ref.ayah);
    setJumpValue('');
  };



  if (showHifz) {
    return (
      <section
        className="section read-section"
        id="read"
        hidden={!active}
        aria-label="مراجعات الحفظ"
      >
        <HifzPage
          hifz={hifzItems}
          surahs={surahs}
          onOpenAyah={(surah, ayah) => {
            setShowHifz(false);
            onOpenAyah(surah, ayah);
          }}
          onToggleHifz={toggleHifz}
          onBack={() => setShowHifz(false)}
        />
      </section>
    );
  }

  if (showBookmarks) {
    return (
      <section
        className="section read-section"
        id="read"
        hidden={!active}
        aria-label="المحفوظات"
      >
        <BookmarksPage
          bookmarks={bookmarks}
          surahs={surahs}
          onOpenAyah={(surah, ayah) => {
            setShowBookmarks(false);
            onOpenAyah(surah, ayah);
          }}
          onToggleBookmark={onToggleBookmark}
          onBack={() => setShowBookmarks(false)}
        />
      </section>
    );
  }

  if (showStatsPage) {
    return (
      <section
        className="section read-section"
        id="read"
        hidden={!active}
        aria-label="إحصاءات القراءة"
      >
        <ReadingStatsPage
          khatmStreak={khatmStreak}
          onBack={() => setShowStatsPage(false)}
        />
      </section>
    );
  }

  return (
    <section
      className="section read-section"
      id="read"
      hidden={!active}
      aria-label="القراءة"
      style={
        {
          '--quran-scale': FONT_SCALES[fontLevel],
          '--quran-line-height': LINE_SPACING_SCALES[lineSpacing],
        } as CSSProperties
      }
    >
      <h1 className="sr-only">القرآن الكريم</h1>

      <div className="read-sticky-head">
      <SurahStepper
        id="read-surah-select"
        surah={surah}
        surahs={surahs}
        onSelectSurah={onSelectSurah}
        specialPagesBefore={SPECIAL_PAGES_BEFORE}
        specialPagesAfter={SPECIAL_PAGES_AFTER}
        activeSpecialId={specialPage}
        onSelectSpecial={(id) => {
          if (id === 'names' || id === 'dua' || id === 'symbols') onSelectSpecialPage(id);
        }}
        hideNote={specialPage !== null}
        meta={specialPage ? undefined : (
          <div className="stepper-meta-row">
            <div className="meta-actions">
              <button
                type="button"
                className="mode-btn"
                onClick={() => setShowStatsPage(true)}
                title="إحصاءات القراءة"
              >
                إحصاءات
              </button>
              <button
                type="button"
                className={`mode-btn${wordMode ? ' is-active' : ''}`}
                onClick={() => setWordMode((v) => !v)}
                aria-pressed={wordMode}
                title="عرض كلمة بكلمة مع الصوت"
              >
                كلمة
              </button>
              <button
                type="button"
                className={`mode-btn${hideText ? ' is-active' : ''}`}
                onClick={() => setHideText((v) => !v)}
                aria-pressed={hideText}
                title="إخفاء نص الآية (للحفظ)"
              >
                إخفاء
              </button>
              <button
                type="button"
                className={`mode-btn${showHifz ? ' is-active' : ''}`}
                onClick={() => setShowHifz((open) => {
                  const next = !open;
                  if (next) setShowBookmarks(false);
                  return next;
                })}
                aria-expanded={showHifz}
                aria-controls="hifz-page"
                title="مراجعات الحفظ"
              >
                المراجعات
                {hifzItems.length > 0 && <span className="count-pill">{formatNumber(hifzItems.length)}</span>}
              </button>
              <button
                type="button"
                className={`mode-btn${showBookmarks ? ' is-active' : ''}`}
                onClick={() => setShowBookmarks((open) => {
                  const next = !open;
                  if (next) setShowHifz(false);
                  return next;
                })}
                aria-expanded={showBookmarks}
                aria-controls="bookmarks-page"
                title="الآيات المحفوظة"
              >
                المحفوظات
                {bookmarks.length > 0 && <span className="count-pill">{formatNumber(bookmarks.length)}</span>}
              </button>
            </div>
          </div>
        )}
      />

      {specialDef ? (
        <header className="mushaf-page-head special-page-head">
          <span className="page-nav-spacer page-prev-spacer" aria-hidden="true" />
          <div className="mushaf-page-title">
            <strong>{specialDef.title}</strong>
            <span>{specialDef.subtitle}</span>
          </div>
          <span className="page-nav-spacer page-next-spacer" aria-hidden="true" />
        </header>
      ) : (
        <header className="mushaf-page-head">
          {pages.length > 1 ? (
            <button
              type="button"
              className="page-icon-btn page-prev"
              onClick={() => goToPage(safePageIndex - 1)}
              disabled={safePageIndex === 0}
              aria-label="الصفحة السابقة"
              title="الصفحة السابقة"
            >
              <ChevronRightIcon size={20} />
            </button>
          ) : (
            <span className="page-nav-spacer page-prev-spacer" aria-hidden="true" />
          )}
          <div className="mushaf-page-title">
            <strong>
              {juzText(currentPage.juzs)} * {quarterText(currentPage.quarters)}
            </strong>
            <span>
              صفحة {formatNumber(currentPage.page)} من {formatNumber(pages[pages.length - 1].page)}
            </span>
          </div>
          {pages.length > 1 ? (
            <button
              type="button"
              className="page-icon-btn page-next"
              onClick={() => goToPage(safePageIndex + 1)}
              disabled={safePageIndex === pages.length - 1}
              aria-label="الصفحة التالية"
              title="الصفحة التالية"
            >
              <ChevronLeftIcon size={20} />
            </button>
          ) : (
            <span className="page-nav-spacer page-next-spacer" aria-hidden="true" />
          )}
          <div className="mushaf-jump-row">
            <div className="jump-group">
              <button type="button" className="mode-btn jump-group-btn" onClick={jumpToAyah}>
                الى آية
              </button>
              <input
                type="number"
                inputMode="numeric"
                className="jump-group-input"
                value={jumpValue}
                onChange={(event) => setJumpValue(event.target.value)}
                aria-label="رقم الآية أو الصفحة"
                title="اكتب رقم الآية ثم الى آية، أو رقم الصفحة ثم إلى صفحة"
              />
              <button type="button" className="mode-btn jump-group-btn" onClick={jumpToPage}>
                إلى صفحة
              </button>
              <button type="button" className="mode-btn jump-group-btn" onClick={() => onKhatmIncrement?.()}>
                + قراءة
                <span className="count-pill">{formatNumber(khatmToday)} / {formatNumber(khatmGoal)}</span>
              </button>
              <span className="count-pill">ص:{formatNumber(khatmToday)}/{formatNumber(khatmGoal)}*سل:{formatNumber(khatmStreak)}</span>
            </div>
          </div>
          </header>
      )}

      </div>

      <article className="mushaf-card">
        {specialDef ? (
          <SpecialPageView page={specialDef} />
                ) : (
          <>
        {safePageIndex === 0 && surah.bismillahPre && <p className="bismillah">{quran.meta.bismillah}</p>}

        <div className="ayat-list" ref={listRef}>
          {currentPage.ayahs.map((ayah) => {
            const isTarget = target?.surah === surah.number && target.ayah === ayah.n;
            const isSaved = bookmarks.some((ref) => ref.surah === surah.number && ref.ayah === ayah.n);
            const isPlaying = ayah.n - 1 === playingIndex;
            const isHighlighted = highlightedAyah === ayah.n;
            return (
              <p
                key={ayah.n}
                id={`ayah-${surah.number}-${ayah.n}`}
                className={`ayah ayah-click${isTarget ? ' is-target' : ''}${isHighlighted ? ' is-highlighted' : ''}${isPlaying ? ' is-playing' : ''}`}
                data-ayah={ayah.n}
                onClick={(event) => handleAyahClick(ayah.n, event)}
              >
                <span className={`ayah-text${hideText ? ' is-hidden' : ''}`}>
                  {wordMode
                    ? ayah.text.split(/\s+/).filter(Boolean).map((word, wi) => {
                        const apiWord = wordTranslations?.[ayah.n]?.[wi];
                        const translation = apiWord?.translation ?? '';
                        return (
                          <span
                            key={wi}
                            className={`quran-word${failedWords.has(`${surah.number}:${ayah.n}:${wi + 1}`) ? ' quran-word--failed' : ''}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              playWord(wordAudioUrl(surah.number, ayah.n, wi + 1), `${surah.number}:${ayah.n}:${wi + 1}`);
                            }}
                          >
                            <span className="quran-word__text">{word}</span>
                            {translation && (
                              <span className="quran-word__tr" lang="en" dir="ltr">
                                {translation}
                              </span>
                            )}
                          </span>
                        );
                      })
                    : isTarget && target?.term
                      ? highlightMatches(ayah.text, ayah.simple, [target.term]).map((part, i) =>
                          part.hit ? (
                            <mark key={i} className="search-hit ayah-hit">
                              {part.text}
                            </mark>
                          ) : (
                            part.text
                          ),
                        )
                      : tajweedEnabled
                        ? <span
                            onClick={(event) => {
                              const target = (event.target as HTMLElement).closest('.tajweed');
                              if (!target) return;
                              const label = target.getAttribute('title') || target.getAttribute('aria-label');
                              if (label) setTajweedTip(label);
                            }}
                            dangerouslySetInnerHTML={{ __html: tajweedHtml(ayah.text) }}
                          />
                        : ayah.text}
                </span>{' '}
                <button
                  type="button"
                  className={`ayah-marker${isSaved ? ' is-saved' : ''}${isPlaying ? ' is-playing' : ''}`}
                  onClick={() => onToggleBookmark(surah.number, ayah.n)}
                  aria-pressed={isSaved}
                  aria-label={`${isSaved ? 'إزالة' : 'حفظ'} الآية ${ayah.n} ${isSaved ? 'من' : 'في'} الآيات المحفوظة`}
                >
                  {ayah.n}
                </button>
                <button
                  type="button"
                  className="ayah-play"
                  onClick={() => openPlayAyah(ayah.n)}
                  aria-label={`تشغيل الآية ${toArabicDigits(ayah.n)} من سورة ${surah.name}`}
                >
                  <PlayIcon size={14} />
                </button>
                <button
                  type="button"
                  className="ayah-share"
                  onClick={() => void handleShare(ayah)}
                  aria-label={`مشاركة الآية ${toArabicDigits(ayah.n)} من سورة ${surah.name}`}
                >
                  <ShareIcon size={16} />
                </button>
                <button
                  type="button"
                  className="ayah-info"
                  onClick={() => setInfoAyah({ surah: surah.number, ayah: ayah.n })}
                  aria-label={`تفسير وترجمة الآية ${toArabicDigits(ayah.n)}`}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
                </button>
              </p>
            );
          })}
        </div>
          </>
        )}
      </article>

      {tajweedTip && (
        <div className="read-confirm-overlay" onClick={() => setTajweedTip(null)}>
          <div className="read-confirm tajweed-tip" role="dialog" aria-modal="true" aria-label="قاعدة تجويد">
            <p className="read-confirm-text">{tajweedTip}</p>
            <div className="read-confirm-actions">
              <button type="button" className="soft-btn" autoFocus onClick={() => setTajweedTip(null)}>
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {playAyahPrompt !== null && (
        <div className="read-confirm-overlay" onClick={() => setPlayAyahPrompt(null)}>
          <div
            className="read-confirm"
            role="dialog"
            aria-modal="true"
            aria-label="اختيار القارئ والرواية"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="read-confirm-text">اختر القارئ والرواية ثم اضغط تشغيل</p>
            <div className="meta-reciter">
              <label htmlFor="play-reciter-select" className="sr-only">اختر القارئ</label>
              <select
                id="play-reciter-select"
                className="meta-reciter-select"
                value={playReciterId}
                onChange={(event) => {
                  setPlayReciterId(event.target.value);
                  const next = getRiwayat(reciters.find((item) => item.id === event.target.value) ?? reciters[0]);
                  if (next.length) setPlayRiwayahId(next[0].id);
                }}
              >
                {offlineReciters.length > 0 && (
                  <optgroup label="منزَّل على الجهاز">
                    {offlineReciters.map((reciter) => (
                      <option key={reciter.id} value={reciter.id}>
                        {reciter.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label={offlineReciters.length > 0 ? 'بقية القراء' : 'القراء'}>
                  {onlineReciters.map((reciter) => (
                    <option key={reciter.id} value={reciter.id}>
                      {reciter.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
            <div className="meta-riwayah">
              <label htmlFor="play-riwayah-select" className="sr-only">اختر الرواية</label>
              <select
                id="play-riwayah-select"
                className="meta-reciter-select"
                value={playRiwayahId}
                onChange={(event) => setPlayRiwayahId(event.target.value)}
              >
                {getRiwayat(reciters.find((item) => item.id === playReciterId) ?? reciters[0]).map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="read-confirm-actions">
              <button type="button" className="read-confirm-cancel" onClick={() => setPlayAyahPrompt(null)}>
                إلغاء
              </button>
              <button type="button" className="read-confirm-play" onClick={confirmPlayAyah} autoFocus>
                تشغيل
              </button>
            </div>
          </div>
        </div>
      )}

      {shareAyahTarget && (
        <div className="read-confirm-overlay" onClick={closeShareAyah}>
          <div
            className="read-confirm"
            role="dialog"
            aria-modal="true"
            aria-label="مشاركة الآية"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="read-confirm-text">إختر نوع الملف الذي تريد مشاركته</p>
            <div className="read-confirm-actions">
              <button
                type="button"
                className="soft-btn"
                onClick={() => void shareAyahAsImage(shareAyahTarget)}
              >
                صورة
              </button>
              <button
                type="button"
                className="soft-btn"
                autoFocus
                onClick={() => void shareAyahAsText(shareAyahTarget)}
              >
                نص
              </button>
            </div>
          </div>
        </div>
      )}

      {pending && (
        <div className="read-confirm-overlay" onClick={closePrompt}>
          <div
            className="read-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="read-confirm-title"
            aria-describedby="read-confirm-text"
            onClick={(event) => event.stopPropagation()}
          >
            {stage === 'choice' ? (
              <>
                <h2 id="read-confirm-title">الاستماع دون تنزيل</h2>
                <p id="listen-confirm-text">
                  الآية {formatNumber(pending.ayah)} من سورة {surah.name} ليست منزَّلة. القراءة دون
                  اتصال متاحة فقط في تطبيق Android، والصوت المنزَّل يعمل في كل مكان. هل تريد
                  إيقاف الاستماع{typeof navigator !== 'undefined' && navigator.onLine ? ' أم الاستماع عبر الإنترنت' : ''}؟
                </p>
                <div className="read-confirm-actions">
                  <button
                    type="button"
                    className="read-confirm-cancel"
                    onClick={askOfflineDownload}
                    autoFocus
                  >
                    إيقاف الاستماع
                  </button>
                  {typeof navigator === 'undefined' || navigator.onLine ? (
                    <button type="button" className="read-confirm-play" onClick={listenOnline}>
                      الاستماع عبر الإنترنت
                    </button>
                  ) : null}
                </div>
              </>
            ) : (
              <>
                <h2 id="read-confirm-title">تنزيل للاستماع دون اتصال</h2>
                <p id="listen-confirm-text">
                  هل تريد تنزيل الملف للاستماع إلى الآية {formatNumber(pending.ayah)} من سورة{' '}
                  {surah.name} دون اتصال بالإنترنت؟
                </p>
                <div className="read-confirm-actions">
                  <button
                    type="button"
                    className="read-confirm-cancel"
                    onClick={stopListening}
                    autoFocus
                  >
                    لا
                  </button>
                  <button type="button" className="read-confirm-play" onClick={goToDownload}>
                    نعم، تنزيل
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {infoAyah && (
        <AyahInfoModal surah={infoAyah.surah} ayah={infoAyah.ayah} onClose={() => setInfoAyah(null)} />
      )}

      {showBookmarks && (
        <div className="read-confirm-overlay" onClick={() => setShowBookmarks(false)}>
          <div
            id="bookmarks-page"
            className="read-confirm-card"
            onClick={(event) => event.stopPropagation()}
            style={{ maxWidth: 560, textAlign: 'right' }}
          >
            <h3 className="ayah-info-title">
              <BookmarkIcon size={18} filled /> الآيات المحفوظة{' '}
              <span className="count-pill">{formatNumber(bookmarks.length)}</span>
            </h3>
            {bookmarks.length === 0 ? (
              <p className="app-instruction">لا توجد آيات محفوظة بعد.</p>
            ) : (
              <ul className="bookmark-list" id="bookmarks-list">
                {bookmarks.map((ref) => {
                  const savedSurah = surahs[ref.surah - 1];
                  const savedAyah = savedSurah.ayahs[ref.ayah - 1];
                  return (
                    <li key={`${ref.surah}:${ref.ayah}`} className="bookmark-row">
                      <button
                        type="button"
                        className="bookmark-open"
                        onClick={() => {
                          setShowBookmarks(false);
                          onOpenAyah(ref.surah, ref.ayah);
                        }}
                      >
                        <span className="bookmark-ref">
                          سورة {savedSurah.name} · الآية {formatNumber(ref.ayah)}
                        </span>
                        <span className="bookmark-snippet">{savedAyah.text}</span>
                      </button>
                      <button
                        type="button"
                        className="bookmark-remove"
                        onClick={() => onToggleBookmark(ref.surah, ref.ayah)}
                        aria-label={`إزالة الآية ${toArabicDigits(ref.ayah)} من سورة ${savedSurah.name} من الآيات المحفوظة`}
                      >
                        <CloseIcon size={16} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="read-confirm-actions read-confirm-actions-left">
              <button type="button" className="mode-btn" onClick={() => setShowBookmarks(false)}>
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </section>
  );
}
