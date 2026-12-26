import { createContext, useContext, useEffect, useState } from 'react';

export type Lang = 'ar' | 'en';

const STORAGE_KEY = 'elquraanelkareem:lang';

export function loadLang(): Lang {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === 'en' ? 'en' : 'ar';
  } catch (err) {
    console.warn(err);
    return 'ar';
  }
}

export function saveLang(lang: Lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch (err) {
    console.warn(err);
    // Ignore storage failures.
  }
}

export const translations: Record<Lang, Record<string, string>> = {
  ar: {
    quran: 'القرآن الكريم',
    tafsir: 'المكتبة',
    search: 'البحث',
    misc: 'متفرقات',
    adhan: 'الأذان',
    settings: 'الإعدادات',
  },
  en: {
    quran: 'Quran',
    tafsir: 'Library',
    search: 'Search',
    misc: 'Misc',
    adhan: 'Prayer',
    settings: 'Settings',
  },
};

interface Ctx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string) => string;
}

export const LangContext = createContext<Ctx>({
  lang: 'ar',
  setLang: () => {},
  t: (k) => k,
});

export function useLang() {
  return useContext(LangContext);
}

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(loadLang);
  const setLang = (l: Lang) => {
    setLangState(l);
    saveLang(l);
  };
  const t = (key: string) => translations[lang][key] ?? key;
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);
  return <LangContext.Provider value={{ lang, setLang, t }}>{children}</LangContext.Provider>;
}