import { useCallback, useEffect, useRef, useState } from 'react';

/** A short message that disappears after a set time. */
export function useToast(durationMs = 2400) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  const showToast = useCallback(
    (text: string) => {
      setMessage(text);
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setMessage(null), durationMs);
    },
    [durationMs],
  );

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  return { message, showToast };
}
