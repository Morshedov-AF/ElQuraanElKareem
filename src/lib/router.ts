// Small History API router. It supports the three app paths with no reload.
import { useCallback, useEffect, useState } from 'react';

export type AppPath = '/' | '/prayer-times' | '/prayer-times/settings';

export function normalizePath(pathname: string): AppPath {
  const trimmed = pathname.replace(/\/+$/, '') || '/';
  if (trimmed === '/prayer-times/settings') return '/prayer-times/settings';
  if (trimmed === '/prayer-times') return '/prayer-times';
  return '/';
}

export function useAppRouter(): {
  path: AppPath;
  navigate: (path: AppPath, replace?: boolean) => void;
} {
  const [path, setPath] = useState<AppPath>(() => normalizePath(window.location.pathname));

  useEffect(() => {
    const onPop = () => setPath(normalizePath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((next: AppPath, replace = false) => {
    if (replace) {
      window.history.replaceState(null, '', next);
    } else if (normalizePath(window.location.pathname) !== next) {
      window.history.pushState(null, '', next);
    }
    setPath(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return { path, navigate };
}
