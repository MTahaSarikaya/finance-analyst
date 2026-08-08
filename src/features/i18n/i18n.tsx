import { createContext, useContext, useMemo, useState, type PropsWithChildren } from 'react';

type Language = 'en' | 'tr';

type I18nContextValue = {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: keyof typeof dictionary.en) => string;
};

const dictionary = {
  en: {
    dashboard: 'Dashboard',
    chat: 'Chat',
    sources: 'Sources',
    market: 'Market',
    logs: 'Logs',
    signOut: 'Sign out',
    appEyebrow: 'Market Intelligence',
    appTitle: 'Your analytics assistant',
    language: 'TR',
  },
  tr: {
    dashboard: 'Panel',
    chat: 'Sohbet',
    sources: 'Kaynaklar',
    market: 'Piyasa',
    logs: 'Loglar',
    signOut: 'Cikis',
    appEyebrow: 'Piyasa Zekasi',
    appTitle: 'Analitik asistanin',
    language: 'EN',
  },
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: PropsWithChildren) {
  const [language, setLanguage] = useState<Language>('en');
  const value = useMemo(
    () => ({
      language,
      setLanguage,
      t: (key: keyof typeof dictionary.en) => dictionary[language][key],
    }),
    [language],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);

  if (!context) {
    throw new Error('useI18n must be used inside I18nProvider');
  }

  return context;
}
