import { useEffect, useRef } from 'react';

/** Smallest font scale allowed when a long name must fit in the select box. */
const MIN_SCALE = 0.45;

/**
 * Shrinks the font of a select only when its chosen text is wider than the box.
 * The option list itself stays at the default size.
 */
export function useFitSelectText<T extends HTMLSelectElement>(value: string) {
  const ref = useRef<T>(null);

  useEffect(() => {
    const select = ref.current;
    if (!select) return;
    let frame = 0;
    const canvas = document.createElement('canvas');

    const fit = () => {
      // Reset first so the base size comes from the stylesheet, not a past fit.
      select.style.fontSize = '';
      const style = window.getComputedStyle(select);
      const base = parseFloat(style.fontSize);
      if (!base || select.clientWidth === 0) return;
      const inner =
        select.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight) -
        parseFloat(style.borderLeftWidth) -
        parseFloat(style.borderRightWidth);
      const text = select.options[select.selectedIndex]?.text ?? '';
      if (inner <= 0 || !text) return;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.font = `${style.fontStyle} ${style.fontWeight} ${base}px ${style.fontFamily}`;
      const width = context.measureText(text).width;
      if (width <= inner) return;
      const size = Math.max(base * MIN_SCALE, base * (inner / width));
      select.style.fontSize = `${Math.floor(size * 10) / 10}px`;
    };

    const schedule = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(fit);
    };

    schedule();
    const observer = new ResizeObserver(schedule);
    observer.observe(select);
    // Web fonts can load after the first paint and change the text width.
    document.fonts?.ready.then(schedule).catch(() => {});
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [value]);

  return ref;
}
