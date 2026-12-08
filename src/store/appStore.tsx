import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { CONTENT } from '../data/content';
import type {
  AppRoute,
  CommunityUser,
  HomeSectionId,
  Language,
  LocalizedContent,
  ThemeMode,
  ToastItem,
} from '../types';

const STORAGE_LANG = 'f3dn_lang';
const STORAGE_THEME = 'f3dn_theme';
const STORAGE_USER = 'f3dn_user_v1';

function parseRouteFromHash(): { route: AppRoute; section: HomeSectionId | null } {
  if (typeof window === 'undefined') return { route: 'home', section: null };
  const raw = window.location.hash.replace(/^#/, '').trim();
  if (!raw || raw === '/' || raw === 'home') return { route: 'home', section: 'home' };
  if (raw === 'about' || raw === 'achievements' || raw === 'contact') {
    return { route: 'home', section: raw };
  }
  const clean = raw.replace(/^\/+/, '').toLowerCase();
  if (clean === 'honor') return { route: 'honor', section: null };
  if (clean === 'faq') return { route: 'home', section: 'faq' };
  if (clean === 'community') return { route: 'community', section: null };
  if (clean === 'games') return { route: 'home', section: 'games' };
  if (clean === 'terms') return { route: 'terms', section: null };
  if (clean === 'privacy') return { route: 'privacy', section: null };
  if (clean === 'home' || clean === '') return { route: 'home', section: 'home' };
  return { route: 'not-found', section: null };
}

interface AppContextValue {
  lang: Language;
  langPhase: 'idle' | 'out' | 'in';
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: (origin?: { x: number; y: number } | null) => void;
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
  user: CommunityUser | null;
  authModalOpen: boolean;
  setAuthModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  signIn: (username: string, displayName: string, password?: string) => Promise<void>;
  continueAsGuest: () => void;
  signOut: () => Promise<void>;
  visitorCount: number | null;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => {
    if (typeof window === 'undefined') return 'Vietnamese';
    return window.localStorage.getItem(STORAGE_LANG) === 'English' ? 'English' : 'Vietnamese';
  });
  const [langPhase, setLangPhase] = useState<'idle' | 'out' | 'in'>('idle');
  const langTimersRef = useRef<number[]>([]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.langPhase = langPhase;
  }, [langPhase]);

  useEffect(() => {
    return () => {
      langTimersRef.current.forEach((id) => window.clearTimeout(id));
      langTimersRef.current = [];
    };
  }, []);

  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'dark';
    return window.localStorage.getItem(STORAGE_THEME) === 'light' ? 'light' : 'dark';
  });

  const [user, setUser] = useState<CommunityUser | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = window.localStorage.getItem(STORAGE_USER);
      return saved ? (JSON.parse(saved) as CommunityUser) : null;
    } catch {
      return null;
    }
  });

  const initial = parseRouteFromHash();
  const [route, setRoute] = useState<AppRoute>(initial.route);
  const [activeSection, setActiveSection] = useState<HomeSectionId>(initial.section ?? 'home');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [commandOpen, setCommandOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [visitorCount, setVisitorCount] = useState<number | null>(null);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const setLang = useCallback(
    (next: Language) => {
      if (next === lang) return;
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        setLangState(next);
        window.localStorage.setItem(STORAGE_LANG, next);
        return;
      }
      langTimersRef.current.forEach((id) => window.clearTimeout(id));
      langTimersRef.current = [];
      setLangPhase('out');
      const t1 = window.setTimeout(() => {
        setLangState(next);
        window.localStorage.setItem(STORAGE_LANG, next);
        setLangPhase('in');
        const t2 = window.setTimeout(() => setLangPhase('idle'), 440);
        langTimersRef.current.push(t2);
      }, 240);
      langTimersRef.current.push(t1);
    },
    [lang]
  );

  const toggleLang = useCallback(() => {
    setLang(lang === 'Vietnamese' ? 'English' : 'Vietnamese');
  }, [lang, setLang]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    window.localStorage.setItem(STORAGE_THEME, next);
  }, []);

  const toggleTheme = useCallback((origin?: { x: number; y: number } | null) => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    const apply = () => {
      document.documentElement.setAttribute('data-theme', next);
      window.localStorage.setItem(STORAGE_THEME, next);
      flushSync(() => setThemeState(next));
    };

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };

    if (!doc.startViewTransition || reduced) {
      apply();
      return;
    }

    const x = origin?.x ?? window.innerWidth - 48;
    const y = origin?.y ?? 34;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const transition = doc.startViewTransition(() => {
      apply();
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 700,
            easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      })
      .catch(() => {});
  }, [theme]);

  // Sync optional Vercel API session & visitor metrics (zero-error fallback when offline)
  useEffect(() => {
    fetch('/api/metrics/visit', { method: 'POST' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { visitors?: number } | null) => {
        if (data && typeof data.visitors === 'number') setVisitorCount(data.visitors);
      })
      .catch(() => {});

    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { user?: CommunityUser | null } | null) => {
        if (data?.user) {
          setUser(data.user);
          window.localStorage.setItem(STORAGE_USER, JSON.stringify(data.user));
        }
      })
      .catch(() => {});
  }, []);

  const signIn = useCallback(async (username: string, displayName: string, password?: string) => {
    const cleanUser = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '') || 'member';
    const cleanName = displayName.trim() || cleanUser;
    let nextUser: CommunityUser = {
      id: `u_${cleanUser}`,
      username: cleanUser,
      displayName: cleanName,
      role: 'member',
    };
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanUser, displayName: cleanName, password: password ?? '' }),
      });
      if (res.ok) {
        const data = (await res.json()) as { user?: CommunityUser };
        if (data.user) nextUser = data.user;
      }
    } catch {
      // Offline / static hosting fallback
    }
    setUser(nextUser);
    window.localStorage.setItem(STORAGE_USER, JSON.stringify(nextUser));
    setAuthModalOpen(false);
  }, []);

  const continueAsGuest = useCallback(() => {
    const guest: CommunityUser = {
      id: `guest_${Math.random().toString(36).slice(2, 6)}`,
      username: 'guest',
      displayName: lang === 'Vietnamese' ? 'Khách F3DN' : 'F3DN Guest',
      role: 'guest',
    };
    setUser(guest);
    window.localStorage.setItem(STORAGE_USER, JSON.stringify(guest));
    setAuthModalOpen(false);
  }, [lang]);

  const signOut = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore
    }
    setUser(null);
    window.localStorage.removeItem(STORAGE_USER);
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
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      else window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }, []);

  const navigate = useCallback(
    (nextRoute: AppRoute, section?: HomeSectionId) => {
      setRoute(nextRoute);
      if (nextRoute === 'home') {
        const targetSection = section ?? 'home';
        setActiveSection(targetSection);
        const hash = targetSection === 'home' ? '#home' : `#${targetSection}`;
        if (window.location.hash !== hash) window.history.pushState(null, '', hash);
        window.setTimeout(() => scrollToSection(targetSection), 40);
      } else {
        const hash = `#/${nextRoute}`;
        if (window.location.hash !== hash) window.history.pushState(null, '', hash);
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
      langPhase,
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
      user,
      authModalOpen,
      setAuthModalOpen,
      signIn,
      continueAsGuest,
      signOut,
      visitorCount,
    }),
    [
      lang,
      langPhase,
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
      user,
      authModalOpen,
      signIn,
      continueAsGuest,
      signOut,
      visitorCount,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppProvider');
  return ctx;
}
