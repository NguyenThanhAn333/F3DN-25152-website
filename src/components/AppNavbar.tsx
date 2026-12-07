import React, { useEffect, useRef, useState } from 'react';
import { ASSET_BASE } from '../data/content';
import { useAppStore } from '../store/appStore';
import { TactileSearchBar } from './TactileSearchBar';

export const AppNavbar: React.FC = () => {
  const {
    content,
    lang,
    setLang,
    theme,
    toggleTheme,
    route,
    navigate,
    user,
    setAuthModalOpen,
    signOut,
  } = useAppStore();
  const [langOpen, setLangOpen] = useState(false);
  const [headerSolid, setHeaderSolid] = useState(false);
  const [headerHidden, setHeaderHidden] = useState(false);
  const langWrapRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLSpanElement>(null);

  // Lucian #212: smart auto-hide on scroll down, reveal on scroll up + 2px reading progress bar
  useEffect(() => {
    let lastY = window.scrollY || 0;
    let acc = 0;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const d = y - lastY;
      lastY = y;
      acc = (d > 0) === (acc > 0) ? acc + d : d;

      setHeaderSolid(y > 20 || route !== 'home');

      if (y < 80 || langOpen) {
        setHeaderHidden(false);
      } else if (acc > 10) {
        setHeaderHidden(true);
      } else if (acc < -6) {
        setHeaderHidden(false);
      }

      if (progressBarRef.current) {
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const pct = Math.min(100, Math.max(0, (y / max) * 100));
        progressBarRef.current.style.width = `${pct.toFixed(1)}%`;
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [langOpen, route]);

  useEffect(() => {
    if (!langOpen) return undefined;
    const onPointerDown = (e: MouseEvent) => {
      if (langWrapRef.current && !langWrapRef.current.contains(e.target as Node)) {
        setLangOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLangOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [langOpen]);

  return (
    <header
      className={`f3-header ${headerSolid ? 'is-solid' : ''} ${headerHidden ? 'is-hide' : ''}`}
    >
      <div className="f3-container h-full flex items-center justify-between gap-3">
        {/* Brand */}
        <button
          type="button"
          onClick={() => navigate('home', 'home')}
          className="flex items-center gap-2.5 border-0 bg-transparent p-0 cursor-pointer shrink-0"
          aria-label="F3DN 25152 Home"
        >
          <img
            src={`${ASSET_BASE}/F3DN%20logo.jpg`}
            alt="F3DN 25152 Logo"
            className="h-10 w-10 rounded-full object-cover border"
            style={{ borderColor: 'var(--line-strong)' }}
          />
          <div className="text-left leading-tight">
            <div className="text-sm font-bold tracking-wide" style={{ color: 'var(--fg)' }}>
              F3DN
            </div>
            <div className="font-mono text-[11px]" style={{ color: 'var(--fg-faint)' }}>
              FTC #25152
            </div>
          </div>
        </button>

        {/* Centered Tactile 3D Keycap Search Bar (Lucian #471) */}
        <div className="flex-1 flex justify-center px-2 sm:px-4 min-w-0">
          <TactileSearchBar />
        </div>

        {/* Right Controls: Theme, Lang, Login */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Theme toggle — Lucian #219 circular ripple + spring icon */}
          <button
            type="button"
            data-mode={theme}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              toggleTheme({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
            }}
            className="f3-theme-tg"
            aria-label={theme === 'dark' ? content.ui.switchToLight : content.ui.switchToDark}
            aria-pressed={theme === 'dark'}
            title={theme === 'dark' ? 'Moonlight (Light)' : 'Oxford Blue (Dark)'}
          >
            <svg className="f3-tg-sun" viewBox="0 0 16 16" aria-hidden="true">
              <circle cx="8" cy="8" r="3" fill="currentColor" />
              <g stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <path d="M8 1.5v1.4M8 13.1v1.4M1.5 8h1.4M13.1 8h1.4M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" />
              </g>
            </svg>
            <svg className="f3-tg-moon" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M13.5 9.8A5.6 5.6 0 0 1 6.2 2.5a5.6 5.6 0 1 0 7.3 7.3z" fill="currentColor" />
            </svg>
          </button>

          {/* VI / EN Globe Dropdown — Lucian #267 */}
          <div ref={langWrapRef} className="f3-lang-wrap" data-open={langOpen ? 'true' : 'false'}>
            <button
              type="button"
              className="f3-lang-btn"
              aria-haspopup="listbox"
              aria-expanded={langOpen}
              aria-label={lang === 'Vietnamese' ? 'Tiếng Việt' : 'English'}
              onClick={() => setLangOpen((prev) => !prev)}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
                <path
                  d="M1.5 7h11M7 1.5c1.8 1.6 1.8 9.4 0 11M7 1.5c-1.8 1.6-1.8 9.4 0 11"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.3"
                />
              </svg>
              <span>{lang === 'Vietnamese' ? 'VI' : 'EN'}</span>
            </button>

            <div className="f3-lang-dd" role="listbox" aria-label="Choose language">
              {[
                { code: 'Vietnamese' as const, flag: '🇻🇳', label: 'Tiếng Việt' },
                { code: 'English' as const, flag: '🇺🇸', label: 'English' },
              ].map((opt) => {
                const active = lang === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    role="option"
                    aria-selected={active}
                    data-active={active ? 'true' : 'false'}
                    className="f3-lang-op"
                    onClick={() => {
                      setLangOpen(false);
                      setLang(opt.code);
                    }}
                  >
                    <span aria-hidden="true" className="text-sm">{opt.flag}</span>
                    <span>{opt.label}</span>
                    <svg viewBox="0 0 14 14" aria-hidden="true">
                      <path
                        d="M2.5 7.5l3 3 6-6.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Login / Account button (replaces hamburger menu button) */}
          <button
            type="button"
            onClick={() => (user ? signOut() : setAuthModalOpen(true))}
            className="inline-flex h-9 items-center gap-1.5 px-3.5 rounded-full text-xs font-semibold border cursor-pointer transition hover:brightness-110"
            style={{
              background: user ? 'var(--accent-soft)' : 'var(--bg-glass)',
              borderColor: user ? 'var(--accent)' : 'var(--line-strong)',
              color: 'var(--fg)',
            }}
            title={user ? (lang === 'Vietnamese' ? 'Bấm để đăng xuất' : 'Click to sign out') : undefined}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {user ? (
                <>
                  <circle cx="12" cy="8" r="4" />
                  <path d="M5 20a7 7 0 0 1 14 0" />
                </>
              ) : (
                <>
                  <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                  <polyline points="10 17 15 12 10 7" />
                  <line x1="15" y1="12" x2="3" y2="12" />
                </>
              )}
            </svg>
            <span>{user ? `@${user.username}` : lang === 'Vietnamese' ? 'Đăng nhập' : 'Sign in'}</span>
          </button>
        </div>
      </div>

      {/* Scroll Progress Hairline */}
      <span ref={progressBarRef} className="f3-header-pg" aria-hidden="true" />
    </header>
  );
};
