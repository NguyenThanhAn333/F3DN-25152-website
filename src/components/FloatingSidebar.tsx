import React, { useMemo, useState } from 'react';
import { ASSET_BASE } from '../data/content';
import { useAppStore } from '../store/appStore';
import type { AppRoute, HomeSectionId } from '../types';
import { LangRoll } from '../ui/LangRoll';

interface NavEntry {
  key: string;
  label: string;
  targetRoute: AppRoute;
  section?: HomeSectionId;
  active: boolean;
  badge?: string;
  icon: React.ReactNode;
}

export const FloatingSidebar: React.FC = () => {
  const { content, route, activeSection, navigate, lang } = useAppStore();
  // Start collapsed as a sleek 64px rail so it never crowds content; click chevron to expand to 220px
  const [rail, setRail] = useState(true);

  const items = useMemo<NavEntry[]>(
    () => [
      {
        key: 'home',
        label: content.nav.home,
        targetRoute: 'home',
        section: 'home',
        active: route === 'home' && activeSection === 'home',
        icon: (
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <path d="M3 8.2 9 3.2l6 5V15h-3.8v-3.8H6.8V15H3z" />
          </svg>
        ),
      },
      {
        key: 'about',
        label: content.nav.about,
        targetRoute: 'home',
        section: 'about',
        active: route === 'home' && activeSection === 'about',
        icon: (
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <circle cx="9" cy="6.2" r="2.7" />
            <path d="M3.6 15a5.4 5.4 0 0 1 10.8 0" />
          </svg>
        ),
      },
      {
        key: 'honor',
        label: '3D Honor',
        targetRoute: 'honor',
        active: route === 'honor',
        icon: (
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <path d="M9 2.5 14.8 5.8v6.4L9 15.5 3.2 12.2V5.8z" />
            <path d="M3.2 5.8 9 9l5.8-3.2M9 9v6.5" />
          </svg>
        ),
      },
      {
        key: 'achievements',
        label: content.nav.achievements,
        targetRoute: 'home',
        section: 'achievements',
        active: route === 'home' && activeSection === 'achievements',
        icon: (
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <path d="M5.5 3.2h7v4.3a3.5 3.5 0 0 1-7 0zM5.5 4.6H3.2v1.6a2.3 2.3 0 0 0 2.3 2.3M12.5 4.6h2.3v1.6a2.3 2.3 0 0 1-2.3 2.3M9 11v3.5M6.2 14.5h5.6" />
          </svg>
        ),
      },
      {
        key: 'contact',
        label: content.nav.contact,
        targetRoute: 'home',
        section: 'contact',
        active: route === 'home' && activeSection === 'contact',
        icon: (
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <rect x="2.6" y="4" width="12.8" height="10" rx="2" />
            <path d="m3.3 5 5.7 4.4L14.7 5" />
          </svg>
        ),
      },
      {
        key: 'faq',
        label: content.nav.faq,
        targetRoute: 'faq',
        active: route === 'faq',
        icon: (
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <circle cx="9" cy="9" r="6.3" />
            <path d="M7.3 7.1a1.9 1.9 0 0 1 3.5.9c0 1.2-1.8 1.4-1.8 2.6M9 13h.01" />
          </svg>
        ),
      },
      {
        key: 'community',
        label: content.nav.community,
        targetRoute: 'community',
        active: route === 'community',
        badge: 'LIVE',
        icon: (
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <path d="M3.2 4.5h11.6a1.2 1.2 0 0 1 1.2 1.2v6.6a1.2 1.2 0 0 1-1.2 1.2H7l-3.8 2.2v-2.2a1.2 1.2 0 0 1-1.2-1.2V5.7a1.2 1.2 0 0 1 1.2-1.2z" />
          </svg>
        ),
      },
      {
        key: 'games',
        label: content.nav.games,
        targetRoute: 'games',
        active: route === 'games',
        icon: (
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <rect x="2.5" y="5.5" width="13" height="7.5" rx="3.5" />
            <path d="M6.2 7.8v2.8M4.8 9.2h2.8M11.7 8.6h.01M13.2 9.8h.01" />
          </svg>
        ),
      },
    ],
    [activeSection, content.nav, route]
  );

  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.active)
  );

  return (
    <div
      className={`f3-sb-wrap hidden xl:block ${rail ? 'is-rail' : ''}`}
      aria-label="Quick navigation sidebar"
    >
      <aside className="f3-sb">
        <div className="f3-sb-hd">
          <img
            src={`${ASSET_BASE}/F3DN%20logo.jpg`}
            alt="F3DN"
            className="f3-sb-mk"
          />
          <b className="f3-sb-lb">F3DN · 25152</b>
        </div>

        <ul className="f3-sb-nav">
          <li
            className="f3-sb-pl"
            aria-hidden="true"
            style={{ '--py': `${activeIndex * 40}px` } as React.CSSProperties}
          />
          {items.map((item, idx) => (
            <li key={item.key}>
              <button
                type="button"
                title={item.label}
                aria-current={item.active ? 'page' : undefined}
                onClick={() => navigate(item.targetRoute, item.section)}
                className="f3-sb-it"
              >
                {item.icon}
                <span className="f3-sb-lb">
                  <LangRoll index={idx}>{item.label}</LangRoll>
                </span>
                {item.badge && (
                  <span className="f3-sb-bd" aria-hidden="true">
                    {rail ? '•' : item.badge}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>

        <button
          type="button"
          className="f3-sb-tg"
          aria-expanded={!rail}
          aria-label={
            rail
              ? lang === 'Vietnamese'
                ? 'Mở rộng thanh bên'
                : 'Expand sidebar'
              : lang === 'Vietnamese'
                ? 'Thu gọn thanh bên'
                : 'Collapse sidebar'
          }
          onClick={() => setRail((prev) => !prev)}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="M7.5 2.5 4 6l3.5 3.5" />
          </svg>
        </button>
      </aside>
    </div>
  );
};
