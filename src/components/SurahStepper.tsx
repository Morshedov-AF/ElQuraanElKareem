import type { ReactNode } from 'react';
import type { RawSurah } from '../types';
import { ayahCountText, formatNumber } from '../lib/arabic';
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from './Icons';

export interface SpecialPageOption {
  id: string;
  label: string;
}

interface SurahStepperProps {
  id: string;
  surah: RawSurah;
  surahs: RawSurah[];
  onSelectSurah: (number: number) => void;
  label?: string;
  /** Surah facts shown under the select in place of the surah position note. */
  meta?: ReactNode;
  /** Leaves out the "surah n of m" note below the select. */
  hideNote?: boolean;
  /** Extra pages shown before Al-Fatiha in the picker, without a number. */
  specialPagesBefore?: SpecialPageOption[];
  /** Extra pages shown after An-Nas in the picker, without a number. */
  specialPagesAfter?: SpecialPageOption[];
  /** The open extra page, or null when a surah is open. */
  activeSpecialId?: string | null;
  onSelectSpecial?: (id: string) => void;
}

/** Surah picker with previous/next buttons, shared by the Read and Listen sections. */
export function SurahStepper({
  id,
  surah,
  surahs,
  onSelectSurah,
  label = 'اختر السورة',
  meta,
  hideNote = false,
  specialPagesBefore = [],
  specialPagesAfter = [],
  activeSpecialId = null,
  onSelectSpecial,
}: SurahStepperProps) {
  const go = (number: number) => {
    if (number >= 1 && number <= surahs.length) onSelectSurah(number);
  };

  const specialOptions = [...specialPagesBefore, ...specialPagesAfter];
  const currentKey = activeSpecialId ? `special:${activeSpecialId}` : String(surah.number);
  const keys = [
    ...specialPagesBefore.map((page) => `special:${page.id}`),
    ...surahs.map((item) => String(item.number)),
    ...specialPagesAfter.map((page) => `special:${page.id}`),
  ];
  const currentIndex = keys.indexOf(currentKey);
  const canGoPrev = currentIndex > 0;
  const canGoNext = currentIndex >= 0 && currentIndex < keys.length - 1;

  const openKey = (key: string) => {
    if (key.startsWith('special:')) onSelectSpecial?.(key.slice('special:'.length));
    else go(Number(key));
  };
  const step = (offset: number) => {
    if (currentIndex < 0) return;
    const nextKey = keys[currentIndex + offset];
    if (nextKey !== undefined) openKey(nextKey);
  };

  return (
    <div className="surah-stepper card">
      <button
        type="button"
        className="stepper-arrow"
        onClick={() => step(-1)}
        disabled={!canGoPrev}
        aria-label="السورة السابقة"
      >
        <ChevronRightIcon size={20} />
      </button>

      <div className="select-wrap">
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <select
          id={id}
          className="surah-select"
          value={currentKey}
          onChange={(event) => openKey(event.target.value)}
          aria-label={label}
        >
          {specialPagesBefore.map((page) => (
            <option key={`special:${page.id}`} value={`special:${page.id}`}>
              {page.label}
            </option>
          ))}
          {surahs.map((item) => (
            <option key={item.number} value={item.number}>
              {`${item.number}-${item.name} "${item.revelation}" (${ayahCountText(item.ayahCount)})`}
            </option>
          ))}
          {specialPagesAfter.map((page) => (
            <option key={`special:${page.id}`} value={`special:${page.id}`}>
              {page.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon size={18} className="select-chevron" />
      </div>

      <button
        type="button"
        className="stepper-arrow"
        onClick={() => step(1)}
        disabled={!canGoNext}
        aria-label="السورة التالية"
      >
        <ChevronLeftIcon size={20} />
      </button>

      {meta ? (
        <div className="stepper-meta">{meta}</div>
      ) : (
        !hideNote &&
        specialOptions.length === 0 && (
          <p className="stepper-note" aria-hidden="true">
            السورة {formatNumber(surah.number)} من {formatNumber(surahs.length)}
          </p>
        )
      )}
    </div>
  );
}
