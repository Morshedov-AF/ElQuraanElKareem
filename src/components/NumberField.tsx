import { useEffect, useRef, useState } from 'react';

interface NumberFieldProps {
  id: string;
  label: string;
  value: number;
  onCommit: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  hint?: string;
  disabled?: boolean;
  inputMode?: 'decimal' | 'numeric';
}

/** A numeric input that keeps the typed text while focused and saves valid numbers on blur or Enter. */
export function NumberField({
  id,
  label,
  value,
  onCommit,
  min,
  max,
  step,
  unit,
  hint,
  disabled = false,
  inputMode,
}: NumberFieldProps) {
  const [draft, setDraft] = useState(String(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(String(value));
  }, [value]);

  const commit = () => {
    const normalized = draft.replace(',', '.').trim();
    const parsed = normalized === '' ? NaN : Number(normalized);
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, parsed));
      onCommit(clamped);
      setDraft(String(clamped));
    } else {
      setDraft(String(value));
    }
  };

  return (
    <div className="pt-field">
      <label htmlFor={id} className="pt-field-label">
        {label}
      </label>
      <div className="pt-input-wrap">
        <input
          id={id}
          className="pt-input"
          type="number"
          dir="ltr"
          inputMode={inputMode ?? (step && !Number.isInteger(step) ? 'decimal' : 'numeric')}
          value={draft}
          min={min}
          max={max}
          step={step ?? 1}
          disabled={disabled}
          onFocus={() => {
            focused.current = true;
          }}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => {
            focused.current = false;
            commit();
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
        />
        {unit && <span className="pt-input-unit">{unit}</span>}
      </div>
      {hint && <span className="pt-hint">{hint}</span>}
    </div>
  );
}
