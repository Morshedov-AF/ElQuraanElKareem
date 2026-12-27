import { useCallback, useState } from 'react';

/** Small state helper for on-demand book search bars. */
export function useBookSearch() {
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [resultIndex, setResultIndex] = useState(0);

  const changeDraft = useCallback((value: string) => {
    setDraft(value);
    setQuery('');
    setResultIndex(0);
  }, []);

  const startSearch = useCallback(() => {
    setQuery(draft.trim());
    setResultIndex(0);
  }, [draft]);

  const reset = useCallback(() => {
    setDraft('');
    setQuery('');
    setResultIndex(0);
  }, []);

  const goPrev = useCallback(
    (total: number, onNavigate: (index: number) => void) => {
      if (total <= 0) return;
      const next = (resultIndex - 1 + total) % total;
      setResultIndex(next);
      onNavigate(next);
    },
    [resultIndex],
  );

  const goNext = useCallback(
    (total: number, onNavigate: (index: number) => void) => {
      if (total <= 0) return;
      const next = (resultIndex + 1) % total;
      setResultIndex(next);
      onNavigate(next);
    },
    [resultIndex],
  );

  return { draft, query, resultIndex, setResultIndex, changeDraft, startSearch, reset, goPrev, goNext };
}
