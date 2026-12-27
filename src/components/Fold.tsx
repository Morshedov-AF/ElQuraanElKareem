import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronDownIcon } from './Icons';

interface FoldProps {
  /** Header title. */
  title: ReactNode;
  /** Optional short line under the title in the header. */
  sub?: ReactNode;
  /** Optional small badge at the end of the header. */
  meta?: ReactNode;
  /** Controlled open state. Leave out for an independent fold. */
  open?: boolean;
  onToggle?: () => void;
  defaultOpen?: boolean;
  /** Nested fold: smaller header and no sticky toolbar. */
  nested?: boolean;
  /** Keep the header under the tab bar while the body scrolls. */
  sticky?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * One accordion section. With `open` and `onToggle` the parent can keep only
 * one section open at a time. Without them the fold keeps its own state.
 */
export function Fold({
  title,
  sub,
  meta,
  open: controlledOpen,
  onToggle,
  defaultOpen = false,
  nested = false,
  sticky = false,
  className,
  children,
}: FoldProps) {
  const [innerOpen, setInnerOpen] = useState(defaultOpen);
  const open = controlledOpen ?? innerOpen;
  const ref = useRef<HTMLDetailsElement>(null);

  const handleToggle = () => {
    const next = ref.current?.open ?? false;
    if (next === open) return;
    if (controlledOpen === undefined) setInnerOpen(next);
    onToggle?.();
  };

  // Keep the DOM in sync when the parent changes the state.
  useEffect(() => {
    if (ref.current && ref.current.open !== open) ref.current.open = open;
  }, [open]);

  const classes = [
    'fold',
    nested ? 'fold-sub' : '',
    sticky ? 'fold-sticky' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <details ref={ref} className={classes} open={open} onToggle={handleToggle}>
      <summary className="fold-head">
        <span className="fold-title">
          <span className="fold-title-text">{title}</span>
          {sub ? <span className="fold-sub-text">{sub}</span> : null}
        </span>
        {meta ? <span className="fold-meta">{meta}</span> : null}
        <span className="fold-chevron" aria-hidden="true">
          <ChevronDownIcon size={18} />
        </span>
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}
