import React, { useEffect, useMemo, useRef } from 'react';
import { useAppStore } from '../store/appStore';
import type { AppRoute, HomeSectionId } from '../types';

interface DockItem {
  key: string;
  label: string;
  shortLabel: string;
  targetRoute: AppRoute;
  section?: HomeSectionId;
  active: boolean;
  badge?: string;
  icon: React.ReactNode;
}

export const FloatingSidebar: React.FC = () => {
  const { content, route, activeSection, navigate, lang } = useAppStore();
  const rootRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const springRef = useRef({ x: 40, v: 0, target: 40, raf: 0, initialized: false });

  const isVi = lang === 'Vietnamese';

  const items = useMemo<DockItem[]>(
    () => [
      {
        key: 'home',
        label: content.nav.home,
        shortLabel: isVi ? 'Chính' : 'Home',
        targetRoute: 'home',
        section: 'home',
        active: route === 'home' && activeSection === 'home',
        icon: (
          <svg viewBox="0 0 24 24">
            <path d="M4 11l8-6.5 8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z" />
          </svg>
        ),
      },
      {
        key: 'about',
        label: content.nav.about,
        shortLabel: isVi ? 'Đội' : 'Team',
        targetRoute: 'home',
        section: 'about',
        active: route === 'home' && activeSection === 'about',
        icon: (
          <svg viewBox="0 0 24 24">
            <circle cx="12" cy="8.5" r="3.8" />
            <path d="M4.5 20c.9-3.8 3.8-5.8 7.5-5.8s6.6 2 7.5 5.8" />
          </svg>
        ),
      },
      {
        key: 'honor',
        label: '3D Honor',
        shortLabel: '3D',
        targetRoute: 'honor',
        active: route === 'honor',
        icon: (
          <svg viewBox="0 0 24 24">
            <path d="M12 3 20 7.5v9L12 21 4 16.5v-9z" />
            <path d="M4 7.5 12 12l8-4.5M12 12v9" />
          </svg>
        ),
      },
      {
        key: 'achievements',
        label: content.nav.achievements,
        shortLabel: isVi ? 'Cúp' : 'Awards',
        targetRoute: 'home',
        section: 'achievements',
        active: route === 'home' && activeSection === 'achievements',
        icon: (
          <svg viewBox="0 0 24 24">
            <path d="M7 4h10v5.5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14.5V19M8.5 19h7" />
          </svg>
        ),
      },
      {
        key: 'contact',
        label: content.nav.contact,
        shortLabel: 'Mail',
        targetRoute: 'home',
        section: 'contact',
        active: route === 'home' && activeSection === 'contact',
        icon: (
          <svg viewBox="0 0 24 24">
            <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
            <path d="m4.5 7 7.5 5.6L19.5 7" />
          </svg>
        ),
      },
      {
        key: 'faq',
        label: content.nav.faq,
        shortLabel: 'FAQ',
        targetRoute: 'faq',
        active: route === 'faq',
        icon: (
          <svg viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="8.5" />
            <path d="M9.6 9.4a2.5 2.5 0 0 1 4.6 1.2c0 1.6-2.2 1.9-2.2 3.3M12 17h.01" />
          </svg>
        ),
      },
      {
        key: 'community',
        label: content.nav.community,
        shortLabel: 'Chat',
        targetRoute: 'community',
        active: route === 'community',
        badge: '•',
        icon: (
          <svg viewBox="0 0 24 24">
            <path d="M4.5 6h15a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H9.5L5 20.5v-3H4.5A1.5 1.5 0 0 1 3 16V7.5A1.5 1.5 0 0 1 4.5 6z" />
          </svg>
        ),
      },
      {
        key: 'games',
        label: content.nav.games,
        shortLabel: 'Play',
        targetRoute: 'games',
        active: route === 'games',
        icon: (
          <svg viewBox="0 0 24 24">
            <rect x="3" y="7" width="18" height="10" rx="5" />
            <path d="M8 10v4M6 12h4M15.5 11h.01M17.5 13h.01" />
          </svg>
        ),
      },
    ],
    [activeSection, content.nav, isVi, route]
  );

  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.active)
  );

  // Horizontal Hooke's law spring physics (exact Lucian #041: k=0.16, damping=0.42)
  useEffect(() => {
    const syncPosition = (instant: boolean) => {
      const root = rootRef.current;
      const btn = tabRefs.current[activeIndex];
      const li = btn?.parentElement;
      if (!root || !li) return;

      const targetX = li.offsetLeft + li.offsetWidth / 2;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const st = springRef.current;

      if (instant || !st.initialized || reduced) {
        st.initialized = true;
        st.x = targetX;
        st.target = targetX;
        st.v = 0;
        root.style.setProperty('--x', `${targetX.toFixed(2)}px`);
        return;
      }

      st.target = targetX;
      const step = () => {
        const a = (st.target - st.x) * 0.16 - st.v * 0.42;
        st.v += a;
        st.x += st.v;
        root.style.setProperty('--x', `${st.x.toFixed(2)}px`);
        if (Math.abs(st.target - st.x) > 0.25 || Math.abs(st.v) > 0.25) {
          st.raf = window.requestAnimationFrame(step);
        } else {
          st.x = st.target;
          st.v = 0;
          root.style.setProperty('--x', `${st.x.toFixed(2)}px`);
          st.raf = 0;
        }
      };

      if (!st.raf) {
        st.raf = window.requestAnimationFrame(step);
      }
    };

    syncPosition(false);
    const onResize = () => syncPosition(true);
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      if (springRef.current.raf) {
        window.cancelAnimationFrame(springRef.current.raf);
        springRef.current.raf = 0;
      }
    };
  }, [activeIndex]);

  if (route === 'honor') return null;

  return (
    <nav
      ref={rootRef}
      className="f3-u041"
      aria-label="Bottom navigation"
    >
      <span className="f3-u041-shadow" aria-hidden="true" />
      <div className="f3-u041-bar" aria-hidden="true" />
      <span className="f3-u041-bub" aria-hidden="true" />

      <ul className="f3-u041-tabs" role="tablist">
        {items.map((item, idx) => (
          <li key={item.key} role="none">
            <button
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              title={item.label}
              aria-label={item.label}
              aria-selected={item.active}
              className="f3-u041-tab"
              onClick={() => navigate(item.targetRoute, item.section)}
            >
              <span className="f3-u041-ic" aria-hidden="true">
                {item.icon}
              </span>
              {item.badge && (
                <em className="f3-u041-bd" aria-hidden="true">
                  {item.badge}
                </em>
              )}
              <span className="f3-u041-lab">{item.shortLabel}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
};
