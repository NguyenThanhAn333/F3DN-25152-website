import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { CONTENT } from '../data/content';
import type { AppRoute, HomeSectionId, Language, LocalizedContent, ThemeMode, ToastItem } from '../types';

const STORAGE_LANG = 'f3dn_lang';
const STORAGE_THEME = 'f3dn_theme';

function parseRouteFromHash(): { route: AppRoute; section: HomeSectionId | null } {
  if (typeof window === 'undefined') return { route: 'home', section: null };
  const raw = window.location.hash.replace(/^#/, '').trim();
  if (!raw || raw === '/' || raw === 'home') return { route: 'home', section: 'home' };
  if (raw === 'about' || raw === 'achievements' || raw === 'contact') {
    return { route: 'home', section: raw };
  }
  const clean = raw.replace(/^\/+/, '').toLowerCase();
  if (clean === 'faq') return { route: 'faq', section: null };
  if (clean === 'community') return { route: 'community', section: null };
  if (clean === 'games') return { route: 'games', section: null };
  if (clean === 'home' || clean === '') return { route: 'home', section: 'home' };
  return { route: 'not-found', section: null };
}

interface AppContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  route: AppRoute;
  activeSection: HomeSectionId;
  setActiveSection: (section: HomeSectionId) => void;
  navigate: (route: AppRoute, section?: HomeSectionId) => void;
  content: LocalizedContent;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  commandOpen: boolean;
  setCommandOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => {
    if (typeof window === 'undefined') return 'Vietnamese';
    const saved = window.localStorage.getItem(STORAGE_LANG);
    return saved === 'English' ? 'English' : 'Vietnamese';
  });

  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = window.localStorage.getItem(STORAGE_THEME);
    return saved === 'light' ? 'light' : 'dark';
  });

  const initial = parseRouteFromHash();
  const [route, setRoute] = useState<AppRoute>(initial.route);
  const [activeSection, setActiveSection] = useState<HomeSectionId>(initial.section ?? 'home');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [commandOpen, setCommandOpen] = useState(false);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    window.localStorage.setItem(STORAGE_LANG, next);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next: Language = prev === 'Vietnamese' ? 'English' : 'Vietnamese';
      window.localStorage.setItem(STORAGE_LANG, next);
      return next;
    });
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    window.localStorage.setItem(STORAGE_THEME, next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      window.localStorage.setItem(STORAGE_THEME, next);
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang === 'English' ? 'en' : 'vi';
  }, [lang]);

  const scrollToSection = useCallback((section: HomeSectionId) => {
    window.requestAnimationFrame(() => {
      const el = document.getElementById(section);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }, []);

  const navigate = useCallback(
    (nextRoute: AppRoute, section?: HomeSectionId) => {
      setRoute(nextRoute);
      if (nextRoute === 'home') {
        const targetSection = section ?? 'home';
        setActiveSection(targetSection);
        const hash = targetSection === 'home' ? '#home' : `#${targetSection}`;
        if (window.location.hash !== hash) {
          window.history.pushState(null, '', hash);
        }
        window.setTimeout(() => scrollToSection(targetSection), 40);
      } else {
        const hash = `#/${nextRoute}`;
        if (window.location.hash !== hash) {
          window.history.pushState(null, '', hash);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [scrollToSection]
  );

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseRouteFromHash();
      setRoute(parsed.route);
      if (parsed.route === 'home' && parsed.section) {
        setActiveSection(parsed.section);
        window.setTimeout(() => scrollToSection(parsed.section!), 40);
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [scrollToSection]);

  const content = CONTENT[lang];

  const value = useMemo<AppContextValue>(
    () => ({
      lang,
      setLang,
      toggleLang,
      theme,
      setTheme,
      toggleTheme,
      route,
      activeSection,
      setActiveSection,
      navigate,
      content,
      toasts,
      pushToast,
      dismissToast,
      commandOpen,
      setCommandOpen,
    }),
    [
      lang,
      setLang,
      toggleLang,
      theme,
      setTheme,
      toggleTheme,
      route,
      activeSection,
      navigate,
      content,
      toasts,
      pushToast,
      dismissToast,
      commandOpen,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppProvider');
  return ctx;
}
