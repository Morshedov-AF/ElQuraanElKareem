import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { RawAyah, RawSurah } from '../types';
import { ayahAudioUrls } from '../lib/reciters';
import { toOfflinePolicy } from '../lib/offlinePolicy';
import type { Reciter } from '../lib/reciters';
import { audioCacheName, findDownloadCovering } from '../lib/downloads';
import { ensureFolderPermission, readAudioFile } from '../lib/audioFolder';

/** Error message when an 'offline' play asks for an ayah that is not saved. */
export const NOT_DOWNLOADED_MESSAGE = 'الآية غير منزَّلة على الجهاز.';

/**
 * How the player gets the audio of an ayah:
 * - 'auto': play saved files when they exist, otherwise stream (Read page).
 * - 'online': always stream from the internet, even when files are saved.
 * - 'offline': play only saved files and never download.
 */
export type PlayPolicy = 'auto' | 'online' | 'offline';

export interface AudioPlayerApi {
  audioRef: RefObject<HTMLAudioElement | null>;
  index: number;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  /** Playback speed, for example 1 or 1.5. */
  rate: number;
  error: string | null;
  hasStarted: boolean;
  /** Repeat mode for memorization: 'off' or 'one' (repeat the current ayah). */
  repeatMode: 'off' | 'one';
  /** A-B repeat mode (loop between two ayahs). */
  abMode: boolean;
  abStart: number | null;
  abEnd: number | null;
  /** Play the next surah automatically when the current surah ends. */
  continuous: boolean;
  toggleContinuous: () => void;
  /** Sleep timer in minutes, or null when off. */
  sleepTimer: number | null;
  /** Seconds left on the sleep timer, or null when off. */
  sleepRemaining: number | null;
  /** Playback volume from 0 to 1. */
  volume: number;
  /** Whether audio is muted. */
  muted: boolean;
  toggle: (policy?: PlayPolicy) => void;
  onAyahClick: (index: number, policy?: PlayPolicy) => void;
  next: (policy?: PlayPolicy) => void;
  previous: (policy?: PlayPolicy) => void;
  cycleRate: () => void;
  setRate: (rate: number) => void;
  toggleRepeat: () => void;
  setAbStart: () => void;
  setAbEnd: () => void;
  toggleAbMode: () => void;
  clearAb: () => void;
  setSleepTimer: (minutes: number | null) => void;
  setVolume: (value: number) => void;
  toggleMute: () => void;
  seek: (time: number) => void;
  retry: () => void;
  stop: () => void;
}

interface ResolvedSource {
  url: string;
  fallbackUrl?: string;
  /** True when url is a temporary object URL for a file in the chosen folder. */
  blob?: boolean;
}

const PLAYBACK_ERROR = 'تعذّر تشغيل التلاوة. تأكد من اتصالك بالإنترنت ثم أعد المحاولة.';
const ONLINE_QUERY = 'stream=1';
const RATES = [1, 1.25, 1.5, 2, 0.75];

function errorName(error: unknown): string | undefined {
  return (error as { name?: string } | null)?.name;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/** Adds a query so the service worker does not answer from the saved audio cache. */
function streamUrl(url: string): string {
  return `${url}${url.includes('?') ? '&' : '?'}${ONLINE_QUERY}`;
}

/**
 * Owns the single <audio> element. It lives in App, so recitation continues
 * while the user moves between sections.
 */
export function useAudioPlayer(
  surahs: RawSurah[],
  surahNumber: number,
  reciter: Reciter,
  onSurahEnd?: () => boolean,
): AudioPlayerApi {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const surah = surahs[surahNumber - 1];

  // Resume the last played ayah (and position) for this surah when possible.
  const initialState = (() => {
    try {
      const raw = window.localStorage.getItem('elquraanelkareem:audio');
      if (!raw) return { index: 0, time: 0 };
      const saved = JSON.parse(raw) as { surah?: number; index?: number; time?: number };
      if (saved.surah === surahNumber && typeof saved.index === 'number') {
        return { index: saved.index, time: typeof saved.time === 'number' ? saved.time : 0 };
      }
    } catch (err) {
      console.warn(err);
      // Ignore a broken saved position.
    }
    return { index: 0, time: 0 };
  })();
  const [index, setIndex] = useState(initialState.index);
  const resumeTimeRef = useRef(initialState.time);
  const hasResumedRef = useRef(false);
  const pendingSeekRef = useRef(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRateState] = useState(() => {
    try {
      const raw = window.localStorage.getItem('elquraanelkareem:rate');
      if (raw !== null) {
        const v = Number(raw);
        if (Number.isFinite(v)) return v;
      }
    } catch (err) {
      console.warn(err);
      // Ignore.
    }
    return 1;
  });
  const [error, setError] = useState<string | null>(null);
  const [hasStarted, setHasStarted] = useState(false);
  const [repeatMode, setRepeatMode] = useState<'off' | 'one'>('off');
  const [continuous, setContinuous] = useState(true);
  const continuousRef = useRef(true);
  continuousRef.current = continuous;
  const autoAdvanceRef = useRef(false);
  const onSurahEndRef = useRef(onSurahEnd);
  onSurahEndRef.current = onSurahEnd;
  const [abMode, setAbMode] = useState(false);
  const [abStart, setAbStartState] = useState<number | null>(null);
  const [abEnd, setAbEndState] = useState<number | null>(null);
  const [sleepTimerEnd, setSleepTimerEnd] = useState<number | null>(null);
  const [sleepRemaining, setSleepRemaining] = useState<number | null>(null);
  const [volume, setVolumeState] = useState(() => {
    try {
      const raw = window.localStorage.getItem('elquraanelkareem:volume');
      if (raw !== null) {
        const v = Number(raw);
        if (Number.isFinite(v)) return Math.min(1, Math.max(0, v));
      }
    } catch (err) {
      console.warn(err);
      // Ignore.
    }
    return 1;
  });
  const [muted, setMuted] = useState(() => {
    try {
      return window.localStorage.getItem('elquraanelkareem:muted') === '1';
    } catch (err) {
      console.warn(err);
      return false;
    }
  });

  // Refs keep the stable audio event handlers aware of the latest state.
  const surahRef = useRef(surah);
  surahRef.current = surah;
  const reciterRef = useRef(reciter);
  reciterRef.current = reciter;

  const indexRef = useRef(0);
  const hasStartedRef = useRef(false);
  const repeatModeRef = useRef<'off' | 'one'>('off');
  repeatModeRef.current = repeatMode;
  const abModeRef = useRef(false);
  abModeRef.current = abMode;
  const abStartRef = useRef<number | null>(null);
  abStartRef.current = abStart;
  const abEndRef = useRef<number | null>(null);
  abEndRef.current = abEnd;
  const sleepTimerEndRef = useRef<number | null>(null);
  sleepTimerEndRef.current = sleepTimerEnd;
  hasStartedRef.current = hasStarted;
  const fallbackRef = useRef(false);
  const fallbackUrlRef = useRef<string | undefined>(undefined);
  const wantPlayRef = useRef(false);
  const policyRef = useRef<PlayPolicy>('auto');
  const playTokenRef = useRef(0);
  const prepareAbortRef = useRef<AbortController | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const rateRef = useRef(1);
  useEffect(() => {
    rateRef.current = rate;
    const audio = audioRef.current;
    if (audio) audio.playbackRate = rate;
  }, [rate]);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  const releaseBlobUrl = useCallback(() => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  }, []);

  const cancelPrepare = useCallback(() => {
    prepareAbortRef.current?.abort();
    prepareAbortRef.current = null;
  }, []);

  const failPlayback = useCallback((message: string = PLAYBACK_ERROR) => {
    setIsLoading(false);
    setIsPlaying(false);
    setError(message);
  }, []);

  /** Starts the current audio source; ignores errors caused by a newer request. */
  const attemptPlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = rateRef.current;
    const promise = audio.play();
    if (!promise) return;
    promise.catch((err: unknown) => {
      if (errorName(err) === 'AbortError' || !wantPlayRef.current) return;
      // The browser can block sound after a long download: ask for one more tap.
      if (errorName(err) === 'NotAllowedError') failPlayback('اضغط زر التشغيل لبدء الاستماع.');
      else failPlayback();
    });
  }, [failPlayback]);

  /** Returns the UI state to idle on ayah 1. Optionally unloads the audio source. */
  const resetPlayback = useCallback(
    (unloadAudio: boolean) => {
      playTokenRef.current += 1;
      cancelPrepare();
      releaseBlobUrl();
      wantPlayRef.current = false;
      fallbackRef.current = false;
      fallbackUrlRef.current = undefined;
      policyRef.current = 'auto';
      indexRef.current = 0;
      setIndex(0);
      setHasStarted(false);
      setIsPlaying(false);
      setIsLoading(false);
      setCurrentTime(0);
      setDuration(0);
      setError(null);
      if (unloadAudio) {
        const audio = audioRef.current;
        if (audio) {
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
        }
      }
    },
    [cancelPrepare, releaseBlobUrl],
  );

  /** Finds the audio source for one ayah. The 'offline' policy only uses saved files. */
  const resolveSource = useCallback(
    async (
      sourceSurah: RawSurah,
      ayah: RawAyah,
      sourceReciter: Reciter,
      policy: PlayPolicy,
      signal: AbortSignal,
    ): Promise<ResolvedSource> => {
      const urls = ayahAudioUrls(sourceReciter, sourceSurah.number, ayah.n);

      if (policy === 'online') {
        return {
          url: streamUrl(urls.url),
          fallbackUrl: urls.fallback ? streamUrl(urls.fallback) : undefined,
        };
      }

      const covering = findDownloadCovering(sourceReciter.id, sourceSurah.number, ayah.n);

      if (covering) {
        if (covering.location === 'folder') {
          try {
            const handle = await ensureFolderPermission('read');
            if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
            const blob = await readAudioFile(handle, covering.reciterId, sourceSurah.number, ayah.n);
            if (blob) {
              if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
              return { url: URL.createObjectURL(blob), blob: true };
            }
          } catch (error) {
            if (errorName(error) === 'AbortError') throw error;
            if (policy === 'offline') {
              throw new Error('ملف التلاوة غير موجود في مجلد التنزيل. أعد تنزيله من الإعدادات.');
            }
            // The folder is not reachable now: play the online file instead.
          }
          if (policy === 'offline') {
            throw new Error('ملف التلاوة غير موجود في مجلد التنزيل. أعد تنزيله من الإعدادات.');
          }
        } else if (typeof caches !== 'undefined') {
          // Saved in the app cache: pick the saved file so it plays with no network.
          try {
            const cache = await caches.open(audioCacheName(covering.reciterId));
            if (await cache.match(urls.url, { ignoreVary: true })) return { url: urls.url };
            if (urls.fallback && (await cache.match(urls.fallback, { ignoreVary: true }))) {
              return { url: urls.fallback };
            }
          } catch (err) {
            console.warn(err);
            // Fall through to the checks below.
          }
          if (policy === 'offline') {
            throw new Error('ملفات التلاوة المنزَّلة غير موجودة على الجهاز. أعد تنزيلها من الإعدادات.');
          }
        } else if (policy === 'offline') {
          throw new Error('ملفات التلاوة المنزَّلة غير متاحة في هذا المتصفح.');
        }
      } else if (policy === 'offline') {
        throw new Error(NOT_DOWNLOADED_MESSAGE);
      }

      return { url: urls.url, fallbackUrl: urls.fallback };
    },
    [],
  );

  const playIndex = useCallback(
    async (target: number, policy: PlayPolicy) => {
      const audio = audioRef.current;
      const ayah = surahRef.current.ayahs[target];
      if (!audio || !ayah) return;

      policy = toOfflinePolicy(policy, typeof navigator !== 'undefined' ? navigator.onLine : true);
      policyRef.current = policy;
      const token = ++playTokenRef.current;
      prepareAbortRef.current?.abort();
      const controller = new AbortController();
      prepareAbortRef.current = controller;

      indexRef.current = target;
      setIndex(target);
      setHasStarted(true);
      wantPlayRef.current = true;
      setError(null);
      setIsLoading(true);
      setCurrentTime(0);
      setDuration(0);

      // Resume the saved position the first time this ayah plays after load.
      if (!hasResumedRef.current && target === initialState.index && resumeTimeRef.current > 0) {
        pendingSeekRef.current = resumeTimeRef.current;
        hasResumedRef.current = true;
      }

      let source: ResolvedSource;
      try {
        source = await resolveSource(
          surahRef.current,
          ayah,
          reciterRef.current,
          policy,
          controller.signal,
        );
      } catch (err) {
        if (playTokenRef.current !== token) return;
        if (errorName(err) === 'AbortError') return;
        wantPlayRef.current = false;
        setIsLoading(false);
        setIsPlaying(false);
        setError(messageOf(err, PLAYBACK_ERROR));
        return;
      }

      if (playTokenRef.current !== token || !wantPlayRef.current) {
        if (source.blob) URL.revokeObjectURL(source.url);
        return;
      }

      fallbackRef.current = false;
      fallbackUrlRef.current = source.fallbackUrl;
      if (blobUrlRef.current && blobUrlRef.current !== source.url) releaseBlobUrl();
      blobUrlRef.current = source.blob ? source.url : null;

      if (audio.getAttribute('src') !== source.url) {
        audio.src = source.url;
        audio.load();
      } else {
        try {
          audio.currentTime = 0;
        } catch (err) {
          console.warn(err);
          // The media may not be seekable yet; play() will start it.
        }
      }
      audio.playbackRate = rateRef.current;
      attemptPlay();
    },
    [attemptPlay, releaseBlobUrl, resolveSource],
  );

  const playIndexRef = useRef(playIndex);
  playIndexRef.current = playIndex;

  // Reset playback whenever the selected surah or reciter changes. When the
  // change comes from continuous playback, start the new surah at once.
  useEffect(() => {
    if (autoAdvanceRef.current) {
      autoAdvanceRef.current = false;
      const policy = policyRef.current;
      resetPlayback(false);
      void playIndexRef.current(0, policy);
      return;
    }
    resetPlayback(true);
  }, [surahNumber, reciter.id, resetPlayback]);

  // Attach native media listeners once.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const updateDuration = () => {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      if (pendingSeekRef.current > 0 && Number.isFinite(audio.duration) && audio.duration > 0) {
        const t = Math.min(pendingSeekRef.current, audio.duration);
        try {
          audio.currentTime = t;
        } catch (err) {
          console.warn(err);
          // Ignore.
        }
        setCurrentTime(t);
        pendingSeekRef.current = 0;
      }
    };

    const onTimeUpdate = () => setCurrentTime(audio.currentTime || 0);

    const onPlay = () => {
      if (!wantPlayRef.current) {
        audio.pause();
        return;
      }
      setIsPlaying(true);
    };
    const onPlaying = () => {
      setIsPlaying(true);
      setIsLoading(false);
      setError(null);
    };
    const onPause = () => {
      setIsPlaying(false);
      setIsLoading(false);
    };
    const onWaiting = () => {
      if (wantPlayRef.current) setIsLoading(true);
    };

    const onEnded = () => {
      if (abModeRef.current && abStartRef.current !== null && abEndRef.current !== null) {
        if (indexRef.current < abEndRef.current) {
          void playIndexRef.current(indexRef.current + 1, policyRef.current);
        } else {
          void playIndexRef.current(abStartRef.current, policyRef.current);
        }
        return;
      }
      if (repeatModeRef.current === 'one') {
        void playIndexRef.current(indexRef.current, policyRef.current);
        return;
      }
      const lastIndex = surahRef.current.ayahs.length - 1;
      if (indexRef.current < lastIndex) {
        void playIndexRef.current(indexRef.current + 1, policyRef.current);
        return;
      }
      if (continuousRef.current && onSurahEndRef.current) {
        autoAdvanceRef.current = true;
        if (onSurahEndRef.current()) return;
        autoAdvanceRef.current = false;
      }
      resetPlayback(false);
    };

    const onError = () => {
      const currentSrc = audio.getAttribute('src');
      if (!currentSrc || !audio.error) return;
      if (fallbackRef.current || !fallbackUrlRef.current || currentSrc.startsWith('blob:')) {
        wantPlayRef.current = false;
        failPlayback();
        return;
      }

      // Primary host failed: switch to the fallback URL for the same ayah.
      const fallbackUrl = fallbackUrlRef.current;
      fallbackRef.current = true;
      setError(null);
      setIsLoading(true);
      if (currentSrc !== fallbackUrl) {
        audio.src = fallbackUrl;
        audio.load();
      }
      if (wantPlayRef.current) attemptPlay();
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', updateDuration);
    audio.addEventListener('durationchange', updateDuration);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', updateDuration);
      audio.removeEventListener('durationchange', updateDuration);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, [attemptPlay, failPlayback, resetPlayback]);

  // Persist the chosen playback speed.
  useEffect(() => {
    try {
      window.localStorage.setItem('elquraanelkareem:rate', String(rate));
    } catch (err) {
      console.warn(err);
      // Ignore.
    }
  }, [rate]);

  // Persist the volume.
  useEffect(() => {
    try {
      window.localStorage.setItem('elquraanelkareem:volume', String(volume));
      window.localStorage.setItem('elquraanelkareem:muted', muted ? '1' : '0');
    } catch (err) {
      console.warn(err);
      // Ignore.
    }
    const audio = audioRef.current;
    if (audio) {
      audio.volume = volume;
      audio.muted = muted;
    }
  }, [volume, muted]);

  // Persist the last played position for resume across sessions.
  useEffect(() => {
    if (!hasStarted) return;
    try {
      window.localStorage.setItem('elquraanelkareem:audio', JSON.stringify({ surah: surahNumber, index, time: currentTime }));
    } catch (err) {
      console.warn(err);
      // Ignore.
    }
  }, [hasStarted, surahNumber, index]);

  // Save the playback time periodically and when pausing, for resume.
  useEffect(() => {
    if (!hasStarted) return;
    const save = () => {
      try {
        window.localStorage.setItem(
          'elquraanelkareem:audio',
          JSON.stringify({ surah: surahNumber, index: indexRef.current, time: audioRef.current?.currentTime ?? 0 }),
        );
      } catch (err) {
        console.warn(err);
        // Ignore.
      }
    };
    save();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') save();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', save);
    window.addEventListener('beforeunload', save);
    let interval: number | null = null;
    if (isPlaying) interval = window.setInterval(save, 5000);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', save);
      window.removeEventListener('beforeunload', save);
      if (interval !== null) window.clearInterval(interval);
    };
  }, [hasStarted, isPlaying, surahNumber]);

  // Sleep timer countdown.
  useEffect(() => {
    if (sleepTimerEnd === null) {
      setSleepRemaining(null);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((sleepTimerEnd - Date.now()) / 1000));
      setSleepRemaining(left);
      if (left <= 0) {
        resetPlayback(true);
        setSleepTimerEnd(null);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [sleepTimerEnd, resetPlayback]);

  const toggle = useCallback(
    (policy?: PlayPolicy) => {
      const audio = audioRef.current;
      if (!audio) return;
      if (policy) policyRef.current = policy;

      if (isPlaying || isLoading) {
        wantPlayRef.current = false;
        playTokenRef.current += 1;
        cancelPrepare();
        audio.pause();
        setIsPlaying(false);
        setIsLoading(false);
        return;
      }

      if (error) {
        fallbackRef.current = false;
        setError(null);
        void playIndexRef.current(indexRef.current, policyRef.current);
        return;
      }

      if (!hasStarted || !audio.getAttribute('src')) {
        void playIndexRef.current(indexRef.current, policyRef.current);
        return;
      }

      wantPlayRef.current = true;
      setError(null);
      setIsLoading(true);
      attemptPlay();
    },
    [attemptPlay, cancelPrepare, error, isLoading, isPlaying, hasStarted],
  );

  const onAyahClick = useCallback(
    (target: number, policy?: PlayPolicy) => {
      if (hasStartedRef.current && target === indexRef.current) {
        toggle();
        return;
      }
      void playIndexRef.current(target, policy ?? policyRef.current);
    },
    [toggle],
  );

  const step = useCallback((delta: number, policy?: PlayPolicy) => {
    let target = indexRef.current + delta;
    if (abModeRef.current && abStartRef.current !== null && abEndRef.current !== null) {
      if (target < abStartRef.current) target = abStartRef.current;
      if (target > abEndRef.current) target = abEndRef.current;
    }
    if (target < 0 || target >= surahRef.current.ayahs.length) return;
    if (hasStartedRef.current) {
      void playIndexRef.current(target, policy ?? policyRef.current);
      return;
    }
    if (policy) policyRef.current = policy;
    indexRef.current = target;
    setIndex(target);
    setCurrentTime(0);
    setDuration(0);
    setError(null);
  }, []);

  const next = useCallback((policy?: PlayPolicy) => step(1, policy), [step]);
  const previous = useCallback((policy?: PlayPolicy) => step(-1, policy), [step]);

  const cycleRate = useCallback(() => {
    const nextRate = RATES[(RATES.indexOf(rateRef.current) + 1) % RATES.length];
    rateRef.current = nextRate;
    setRateState(nextRate);
    const audio = audioRef.current;
    if (audio) {
      audio.defaultPlaybackRate = nextRate;
      audio.playbackRate = nextRate;
    }
  }, []);

  const setRate = useCallback((next: number) => {
    if (!Number.isFinite(next)) return;
    const clamped = Math.min(Math.max(next, 0.5), 4);
    rateRef.current = clamped;
    setRateState(clamped);
    const audio = audioRef.current;
    if (audio) {
      audio.defaultPlaybackRate = clamped;
      audio.playbackRate = clamped;
    }
  }, []);

  const toggleRepeat = useCallback(() => {
    setRepeatMode((prev) => (prev === 'off' ? 'one' : 'off'));
  }, []);

  const toggleContinuous = useCallback(() => {
    setContinuous((prev) => !prev);
  }, []);

  const setAbStart = useCallback(() => {
    const cur = indexRef.current;
    setAbStartState(cur);
    setAbEndState((prev) => (prev === null || prev < cur ? cur : prev));
  }, []);

  const setAbEnd = useCallback(() => {
    const cur = indexRef.current;
    setAbEndState(cur);
    setAbStartState((prev) => (prev === null || prev > cur ? cur : prev));
  }, []);

  const toggleAbMode = useCallback(() => {
    setAbMode((prev) => {
      const next = !prev;
      if (next && (abStartRef.current === null || abEndRef.current === null)) {
        const cur = indexRef.current;
        setAbStartState(cur);
        setAbEndState(cur);
      }
      return next;
    });
  }, []);

  const clearAb = useCallback(() => {
    setAbMode(false);
    setAbStartState(null);
    setAbEndState(null);
  }, []);

  const setSleepTimer = useCallback((minutes: number | null) => {
    if (minutes === null || !Number.isFinite(minutes) || minutes <= 0) {
      setSleepTimerEnd(null);
      setSleepRemaining(null);
      return;
    }
    setSleepTimerEnd(Date.now() + minutes * 60 * 1000);
    setSleepRemaining(Math.round(minutes * 60));
  }, []);

  const setVolume = useCallback((value: number) => {
    const clamped = Math.min(Math.max(value, 0), 1);
    setVolumeState(clamped);
    setMuted(clamped === 0);
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      if (prev) {
        // Unmuting: restore a usable level if volume is zero.
        setVolumeState((v) => (v === 0 ? 1 : v));
      }
      return !prev;
    });
  }, []);

  const seek = useCallback((time: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration)) return;
    const clamped = Math.min(Math.max(time, 0), audio.duration);
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const retry = useCallback(() => {
    fallbackRef.current = false;
    setError(null);
    void playIndexRef.current(indexRef.current, policyRef.current);
  }, []);

  // Media Session API: lock-screen / headphone controls.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const ayah = surah.ayahs[index];
    if (hasStarted && ayah) {
      try {
        ms.metadata = new MediaMetadata({
          title: `الآية ${ayah.n} من سورة ${surah.name}`,
          artist: reciter.name,
          album: 'القرآن الكريم',
        });
      } catch (err) {
        console.warn(err);
        // Ignore unsupported metadata.
      }
    }
    ms.playbackState = isPlaying ? 'playing' : hasStarted ? 'paused' : 'none';
    const safe = (fn: (details?: MediaSessionActionDetails) => void) => (details?: MediaSessionActionDetails) => {
      try {
        fn(details);
      } catch (err) {
        console.warn(err);
        // Ignore.
      }
    };
    const playerDuration = () => {
      const audio = audioRef.current;
      return audio && Number.isFinite(audio.duration) ? audio.duration : 0;
    };
    try {
      ms.setActionHandler('play', safe(() => {
        if (!hasStarted) void playIndexRef.current(indexRef.current, policyRef.current);
        else {
          wantPlayRef.current = true;
          setIsLoading(true);
          attemptPlay();
        }
      }));
      ms.setActionHandler('pause', safe(() => {
        wantPlayRef.current = false;
        playTokenRef.current += 1;
        cancelPrepare();
        const audio = audioRef.current;
        if (audio) audio.pause();
        setIsPlaying(false);
        setIsLoading(false);
      }));
      ms.setActionHandler('previoustrack', safe(() => previous()));
      ms.setActionHandler('nexttrack', safe(() => next()));
      ms.setActionHandler('seekto', safe((details?: MediaSessionActionDetails) => {
        if (details?.seekTime !== undefined) seek(details.seekTime);
      }));
      ms.setActionHandler('seekbackward', safe(() => seek(Math.max(0, (audioRef.current?.currentTime ?? 0) - 10))));
      ms.setActionHandler('seekforward', safe(() => seek(Math.min(playerDuration(), (audioRef.current?.currentTime ?? 0) + 10))));
    } catch (err) {
      console.warn(err);
      // Some handlers may be unsupported.
    }
    if (hasStarted && audioRef.current) {
      try {
        ms.setPositionState({
          duration: audioRef.current.duration || 0,
          playbackRate: rateRef.current,
          position: audioRef.current.currentTime || 0,
        });
      } catch (err) {
        console.warn(err);
        // Ignore.
      }
    }
  }, [hasStarted, isPlaying, index, surah, reciter, attemptPlay, cancelPrepare, previous, next, seek, rate]);

  // When the device is offline, never try to stream; use saved files only.
  useEffect(() => {
    const apply = () => {
      if (!navigator.onLine) policyRef.current = 'offline';
    };
    apply();
    window.addEventListener('online', apply);
    window.addEventListener('offline', apply);
    return () => {
      window.removeEventListener('online', apply);
      window.removeEventListener('offline', apply);
    };
  }, []);

  // Reset A-B repeat bounds when the surah changes.
  useEffect(() => {
    setAbMode(false);
    setAbStartState(null);
    setAbEndState(null);
  }, [surahNumber]);

  const stop = useCallback(() => resetPlayback(true), [resetPlayback]);

  return {
    audioRef,
    index,
    isPlaying,
    isLoading,
    currentTime,
    duration,
    rate,
    error,
    hasStarted,
    continuous,
    toggleContinuous,
    repeatMode,
    abMode,
    abStart,
    abEnd,
    sleepTimer: sleepTimerEnd ? Math.ceil((sleepTimerEnd - Date.now()) / 60000) : null,
    sleepRemaining,
    volume,
    muted,
    toggle,
    onAyahClick,
    next,
    previous,
    cycleRate,
    setRate,
    toggleRepeat,
    setAbStart,
    setAbEnd,
    toggleAbMode,
    clearAb,
    setSleepTimer,
    setVolume,
    toggleMute,
    seek,
    retry,
    stop,
  };
}
