import { useEffect, useMemo, useState } from 'react';
import { registerModal } from '../lib/modalRegistry';
import { formatNumber } from '../lib/arabic';
import { quran } from '../lib/corpus';
import { CloseIcon } from './Icons';

const SEEN_KEY = 'elquraanelkareem:ayah-of-day';

/** Local date key such as "2026-12-22", so the ayah changes at local midnight. */
function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

function wasReadToday(): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY) === todayKey();
  } catch (err) {
    console.warn(err);
    return false;
  }
}

function markReadToday() {
  try {
    window.localStorage.setItem(SEEN_KEY, todayKey());
  } catch (err) {
    console.warn(err);
    // Storage can be unavailable in private mode; ignore it.
  }
}

/** Popup with one ayah for the day. It shows at startup until the user reads it. */
export function AyahOfDayModal({
  onOpenAyah,
}: {
  onOpenAyah: (surah: number, ayah: number) => void;
}) {
  const [open, setOpen] = useState(() => !wasReadToday());

  const pick = useMemo(() => {
    const now = new Date();
    const dayIndex = Math.floor(
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000,
    );
    let remaining = dayIndex % 6236;
    for (const surah of quran.surahs) {
      if (remaining < surah.ayahs.length) {
        return { surah, ayah: surah.ayahs[remaining] };
      }
      remaining -= surah.ayahs.length;
    }
    return { surah: quran.surahs[0], ayah: quran.surahs[0].ayahs[0] };
  }, []);

  // Register this modal so the Android back button can close it.
  useEffect(() => {
    if (!open) return;
    return registerModal(() => setOpen(false));
  }, [open]);

  if (!open) return null;

  const read = () => {
    markReadToday();
    setOpen(false);
    onOpenAyah(pick.surah.number, pick.ayah.n);
  };

  return (
    <div
      className="read-confirm-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="aod-title"
      onClick={() => setOpen(false)}
    >
      <div className="read-confirm-card" onClick={(event) => event.stopPropagation()} style={{ maxWidth: 480 }}>
        <div className="aod-head">
          <h3 id="aod-title">آية اليوم</h3>
          <button
            type="button"
            className="install-note-close"
            onClick={() => setOpen(false)}
            aria-label="إغلاق آية اليوم"
          >
            <CloseIcon size={16} />
          </button>
        </div>
        <p className="aod-text">{pick.ayah.text}</p>
        <p className="aod-ref">
          سورة {pick.surah.name} · الآية {formatNumber(pick.ayah.n)}
        </p>
        <div className="read-confirm-actions">
          <button type="button" className="mode-btn" onClick={() => setOpen(false)}>
            إغلاق
          </button>
          <button type="button" className="mode-btn is-active" onClick={read}>
            اقرأ الآية
          </button>
        </div>
      </div>
    </div>
  );
}
