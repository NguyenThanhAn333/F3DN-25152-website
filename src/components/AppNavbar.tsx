import React, { useEffect, useRef, useState } from 'react';
import { ASSET_BASE } from '../data/content';
import { useAppStore } from '../store/appStore';
import { TactileSearchBar } from './TactileSearchBar';
import { FullScreenMenuSheet } from '../ui/FullScreenMenuSheet';
import { isWebsiteOwner } from '../pages/OwnerDashboardPage';
import { SettingsModal, type SettingsTabId } from './SettingsModal';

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
    pushToast,
  } = useAppStore();
  const [langOpen, setLangOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTabId>('account');
  const [headerSolid, setHeaderSolid] = useState(false);
  const [headerHidden, setHeaderHidden] = useState(false);
  const langWrapRef = useRef<HTMLDivElement>(null);
  const accountWrapRef = useRef<HTMLDivElement>(null);
  const accountBtnRef = useRef<HTMLButtonElement>(null);
  const accountItemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const progressBarRef = useRef<HTMLSpanElement>(null);
  const isVi = lang === 'Vietnamese';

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

      if (y < 80 || langOpen || accountOpen || menuOpen) {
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
  }, [accountOpen, langOpen, menuOpen, route]);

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

  // Lucian #408: click outside closes account popover
  useEffect(() => {
    if (!accountOpen) return undefined;
    const onPointerDown = (e: PointerEvent) => {
      if (accountWrapRef.current && !accountWrapRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [accountOpen]);

  const closeAccount = (returnFocus = false) => {
    setAccountOpen(false);
    if (returnFocus) {
      accountBtnRef.current?.focus({ preventScroll: true });
    }
  };

  const openAccountAt = (focusAt?: number) => {
    setAccountOpen(true);
    if (focusAt !== undefined) {
      window.requestAnimationFrame(() => {
        const items = accountItemRefs.current.filter(Boolean) as HTMLButtonElement[];
        if (items.length > 0) {
          items[(focusAt + items.length) % items.length]?.focus({ preventScroll: true });
        }
      });
    }
  };

  const handleAccountMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = accountItemRefs.current.filter(Boolean) as HTMLButtonElement[];
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeAccount(true);
    } else if (e.key === 'Tab') {
      closeAccount(false);
    }
  };

  return (
    <header
      className={`f3-header ${headerSolid ? 'is-solid' : ''} ${headerHidden ? 'is-hide' : ''}`}
    >
      <div className="f3-container h-full flex items-center justify-between gap-2 sm:gap-3 md:grid md:grid-cols-[1fr_auto_1fr] md:items-center">
        {/* Brand */}
        <button
          type="button"
          onClick={() => navigate('home', 'home')}
          className="flex items-center gap-2 sm:gap-2.5 border-0 bg-transparent p-0 cursor-pointer shrink-0 justify-self-start"
          aria-label="F3DN 25152 Home"
        >
          <img
            src={`${ASSET_BASE}/F3DN%20logo.jpg`}
            alt="F3DN 25152 Logo"
            className="h-9 w-9 sm:h-10 sm:w-10 rounded-full object-cover border"
            style={{ borderColor: 'var(--line-strong)' }}
          />
          <div className="text-left leading-tight">
            <div className="text-sm font-bold tracking-wide" style={{ color: 'var(--fg)' }}>
              F3DN
            </div>
            <div className="font-mono text-[10px] sm:text-[11px]" style={{ color: 'var(--fg-faint)' }}>
              FTC #25152
            </div>
          </div>
        </button>

        {/* Dead-Centered Tactile 3D Keycap Search Bar (Lucian #471) — desktop/tablet */}
        <div className="hidden md:flex justify-center px-4 min-w-0 md:flex-none md:justify-self-center">
          <TactileSearchBar />
        </div>

        {/* Right Controls: Attendance shortcut, Theme, Lang, Login */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 justify-self-end">
          <button
            type="button"
            onClick={() => navigate('team')}
            className="hidden lg:inline-flex h-9 items-center gap-1.5 px-3 rounded-full text-xs font-semibold border cursor-pointer transition hover:brightness-110"
            style={{
              background: route === 'team' ? 'var(--accent-fill)' : 'var(--bg-glass)',
              borderColor: route === 'team' ? 'var(--accent)' : 'var(--line-strong)',
              color: route === 'team' ? 'var(--on-accent)' : 'var(--fg)',
            }}
            aria-current={route === 'team' ? 'page' : undefined}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="9" cy="8" r="3" />
              <circle cx="16.5" cy="9" r="2.2" />
              <path d="M3.5 19c.6-3.1 2.8-4.8 5.5-4.8s4.9 1.7 5.5 4.8" />
              <path d="M15.2 14.6c2.1.2 3.8 1.6 4.3 4.4" />
            </svg>
            <span>{content.nav.team}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('attendance')}
            className="hidden sm:inline-flex h-9 items-center gap-1.5 px-3 rounded-full text-xs font-semibold border cursor-pointer transition hover:brightness-110"
            style={{
              background: route === 'attendance' ? 'var(--accent-fill)' : 'var(--bg-glass)',
              borderColor: route === 'attendance' ? 'var(--accent)' : 'var(--line-strong)',
              color: route === 'attendance' ? 'var(--on-accent)' : 'var(--fg)',
            }}
            aria-current={route === 'attendance' ? 'page' : undefined}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 11a4 4 0 0 0-4 4v2" />
              <path d="M16 17v-2a4 4 0 0 0-1-2.6" />
              <path d="M8 7.5A6.5 6.5 0 0 1 18.5 12v5" />
              <path d="M5.5 17v-5A6.5 6.5 0 0 1 12 5.5" />
            </svg>
            <span>{content.nav.attendance}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('learn')}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition hover:opacity-90"
            style={{
              background: route === 'learn' ? 'var(--accent-fill)' : 'var(--bg-glass)',
              borderColor: route === 'learn' ? 'var(--accent)' : 'var(--line-strong)',
              color: route === 'learn' ? 'var(--on-accent)' : 'var(--fg)',
            }}
            aria-current={route === 'learn' ? 'page' : undefined}
          >
            <span aria-hidden="true">📚</span>
            <span>{isVi ? 'Học tập STEM' : 'STEM Hub'}</span>
          </button>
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

          {/* Login button (logged out) OR Lucian #408 Avatar Account Popover Menu (logged in) */}
          {user ? (
            <div
              ref={accountWrapRef}
              className={`f3-u408 ${accountOpen ? 'is-open' : ''}`}
            >
              <button
                ref={accountBtnRef}
                type="button"
                className="f3-u408-av"
                aria-label={isVi ? 'Mở menu tài khoản' : 'Open account menu'}
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                aria-controls="f3-account-menu"
                onClick={() => (accountOpen ? closeAccount() : openAccountAt())}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault();
                    openAccountAt(e.key === 'ArrowDown' ? 0 : -1);
                  } else if (e.key === 'Escape' && accountOpen) {
                    e.stopPropagation();
                    closeAccount();
                  }
                }}
              >
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover rounded-full"
                  />
                ) : (
                  <svg viewBox="0 0 46 46" aria-hidden="true">
                    <rect width="46" height="46" fill="#FFE1CC" />
                    <path d="M7 46c1.6-8.6 7.6-13 16-13s14.4 4.4 16 13z" fill="#495B7D" />
                    <path d="M19.6 29h6.8v5.4a3.4 3.4 0 0 1-6.8 0z" fill="#E9B08C" />
                    <circle cx="23" cy="21" r="9" fill="#F6C6A4" />
                    <path d="M13.6 21.6c-.8-7 3.6-11.6 9.6-11.6s10.2 4.4 9.4 11c-3-.6-5.8-2.6-7.4-5.2-2.6 3.2-7 5.2-11.6 5.8z" fill="#02122F" />
                    <circle cx="19.6" cy="22.6" r="1" fill="#02122F" />
                    <circle cx="26.4" cy="22.6" r="1" fill="#02122F" />
                    <path d="M20.8 25.8c1.3 1 3.1 1 4.4 0" fill="none" stroke="#02122F" strokeWidth="1.2" strokeLinecap="round" />
                    <circle cx="17.4" cy="25" r="1.4" fill="#F49B8A" opacity=".55" />
                    <circle cx="28.6" cy="25" r="1.4" fill="#F49B8A" opacity=".55" />
                  </svg>
                )}
              </button>
              <span className="f3-u408-dot" aria-hidden="true" />

              <div
                id="f3-account-menu"
                className="f3-u408-m"
                role="menu"
                aria-label={isVi ? 'Menu tài khoản' : 'Account menu'}
                onKeyDown={handleAccountMenuKeyDown}
              >
                <div className="f3-u408-hd" style={{ ['--i' as string]: 0 }}>
                  <b>{user.displayName}</b>
                  <span>
                    @{user.username}
                    {user.uid ? ` · UID ${user.uid}` : ''}
                  </span>
                </div>

                {isWebsiteOwner(user) && (
                  <button
                    type="button"
                    className="f3-u408-it"
                    role="menuitem"
                    tabIndex={-1}
                    style={{ ['--i' as string]: 0 }}
                    onClick={() => {
                      closeAccount(true);
                      navigate('owner');
                    }}
                  >
                    <svg viewBox="0 0 18 18" aria-hidden="true">
                      <path d="M9 2.2 15 4.6v4.3c0 3.7-2.6 6.1-6 6.9-3.4-.8-6-3.2-6-6.9V4.6L9 2.2Z" />
                      <path d="M6.8 9.1 8.3 10.6 11.4 7.5" />
                    </svg>
                    <span>{isVi ? 'Quản trị Web (Owner)' : 'Web Owner Panel'}</span>
                  </button>
                )}

                <button
                  type="button"
                  className="f3-u408-it"
                  role="menuitem"
                  tabIndex={-1}
                  style={{ ['--i' as string]: 1 }}
                  onClick={() => {
                    closeAccount(true);
                    navigate('attendance');
                  }}
                >
                  <svg viewBox="0 0 18 18" aria-hidden="true">
                    <circle cx="9" cy="9" r="6.5" />
                    <path d="M9 5.5v3.8l2.5 1.5" />
                  </svg>
                  <span>{isVi ? 'Chấm công & Worklog' : 'Attendance & Worklog'}</span>
                </button>

                <button
                  ref={(el) => {
                    accountItemRefs.current[0] = el;
                  }}
                  type="button"
                  className="f3-u408-it"
                  role="menuitem"
                  tabIndex={-1}
                  style={{ ['--i' as string]: 1 }}
                  onClick={() => {
                    closeAccount(true);
                    try {
                      window.sessionStorage.setItem('f3dn_community_open_profile', '1');
                    } catch {
                      // ignore
                    }
                    window.dispatchEvent(new CustomEvent('f3dn:open-profile'));
                    navigate('community');
                  }}
                >
                  <svg viewBox="0 0 18 18" aria-hidden="true">
                    <circle cx="9" cy="6.2" r="3.2" />
                    <path d="M3 16c.6-3.2 3-5 6-5s5.4 1.8 6 5" />
                  </svg>
                  <span>{isVi ? 'Hồ sơ' : 'Profile'}</span>
                </button>

                <button
                  ref={(el) => {
                    accountItemRefs.current[1] = el;
                  }}
                  type="button"
                  className="f3-u408-it"
                  role="menuitem"
                  tabIndex={-1}
                  style={{ ['--i' as string]: 2 }}
                  onClick={() => {
                    closeAccount(false);
                    setSettingsTab('help');
                    setSettingsOpen(true);
                  }}
                >
                  <svg viewBox="0 0 18 18" aria-hidden="true">
                    <circle cx="9" cy="9" r="7" />
                    <path d="M7 7a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.3v.4" />
                    <path d="M9 12.8v.1" />
                  </svg>
                  <span>{isVi ? 'Trợ giúp' : 'Help'}</span>
                </button>

                <button
                  ref={(el) => {
                    accountItemRefs.current[2] = el;
                  }}
                  type="button"
                  className="f3-u408-it"
                  role="menuitem"
                  tabIndex={-1}
                  style={{ ['--i' as string]: 3 }}
                  onClick={() => {
                    closeAccount(false);
                    setSettingsTab('account');
                    setSettingsOpen(true);
                  }}
                >
                  <svg viewBox="0 0 18 18" aria-hidden="true">
                    <circle cx="9" cy="9" r="2.5" />
                    <path d="M9 1.8v2M9 14.2v2M1.8 9h2M14.2 9h2M3.9 3.9l1.4 1.4M12.7 12.7l1.4 1.4M3.9 14.1l1.4-1.4M12.7 5.3l1.4-1.4" />
                  </svg>
                  <span>{isVi ? 'Cài đặt' : 'Settings'}</span>
                </button>

                <div className="f3-u408-hr" role="separator" style={{ ['--i' as string]: 4 }} />

                <button
                  ref={(el) => {
                    accountItemRefs.current[3] = el;
                  }}
                  type="button"
                  className="f3-u408-it is-out"
                  role="menuitem"
                  tabIndex={-1}
                  style={{ ['--i' as string]: 5 }}
                  onClick={() => {
                    closeAccount(false);
                    signOut();
                    pushToast({
                      title: isVi ? 'Đã đăng xuất' : 'Signed out',
                      type: 'info',
                    });
                  }}
                >
                  <svg viewBox="0 0 18 18" aria-hidden="true">
                    <path d="M7 3H4.5A1.5 1.5 0 0 0 3 4.5v9A1.5 1.5 0 0 0 4.5 15H7" />
                    <path d="M11.5 12.5 15 9l-3.5-3.5M15 9H7.5" />
                  </svg>
                  <span>{isVi ? 'Đăng xuất' : 'Log out'}</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 px-3.5 rounded-full text-xs font-semibold border cursor-pointer transition hover:brightness-110"
              style={{
                background: 'var(--bg-glass)',
                borderColor: 'var(--line-strong)',
                color: 'var(--fg)',
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                <polyline points="10 17 15 12 10 7" />
                <line x1="15" y1="12" x2="3" y2="12" />
              </svg>
              <span>{isVi ? 'Đăng nhập' : 'Sign in'}</span>
            </button>
          )}

          {/* Lucian #045 Full-Screen Circular Clip-Path Menu */}
          <FullScreenMenuSheet onOpenChange={setMenuOpen} />
        </div>
      </div>

      {/* Scroll Progress Hairline */}
      <span ref={progressBarRef} className="f3-header-pg" aria-hidden="true" />

      <SettingsModal
        open={settingsOpen}
        initialTab={settingsTab}
        onClose={() => setSettingsOpen(false)}
      />
    </header>
  );
};
