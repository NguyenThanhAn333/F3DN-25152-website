import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ASSET_BASE } from '../data/content';
import { useAppStore } from '../store/appStore';
import type { AppRoute, HomeSectionId } from '../types';

export const AppNavbar: React.FC = () => {
  const {
    content,
    lang,
    setLang,
    theme,
    toggleTheme,
    route,
    activeSection,
    navigate,
    setCommandOpen,
    user,
    setAuthModalOpen,
    signOut,
  } = useAppStore();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{
    key: string;
    label: string;
    targetRoute: AppRoute;
    section?: HomeSectionId;
    active: boolean;
  }> = [
    { key: 'home', label: content.nav.home, targetRoute: 'home', section: 'home', active: route === 'home' && activeSection === 'home' },
    { key: 'about', label: content.nav.about, targetRoute: 'home', section: 'about', active: route === 'home' && activeSection === 'about' },
    { key: 'honor', label: '3D Honor', targetRoute: 'honor', active: route === 'honor' },
    { key: 'achievements', label: content.nav.achievements, targetRoute: 'home', section: 'achievements', active: route === 'home' && activeSection === 'achievements' },
    { key: 'contact', label: content.nav.contact, targetRoute: 'home', section: 'contact', active: route === 'home' && activeSection === 'contact' },
    { key: 'faq', label: content.nav.faq, targetRoute: 'faq', active: route === 'faq' },
    { key: 'community', label: content.nav.community, targetRoute: 'community', active: route === 'community' },
    { key: 'games', label: content.nav.games, targetRoute: 'games', active: route === 'games' },
  ];

  const handleNav = (targetRoute: AppRoute, section?: HomeSectionId) => {
    setMobileOpen(false);
    navigate(targetRoute, section);
  };

  return (
    <header
      className="fixed top-0 left-0 right-0 z-[60] border-b transition-colors"
      style={{
        height: 'var(--nav-h)',
        background: 'var(--bg-veil)',
        borderColor: 'var(--line)',
        backdropFilter: 'blur(18px)',
        WebkitBackdropFilter: 'blur(18px)',
      }}
    >
      <div className="f3-container h-full flex items-center justify-between gap-3">
        {/* Brand */}
        <button
          type="button"
          onClick={() => handleNav('home', 'home')}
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

        {/* Desktop links */}
        <nav className="hidden lg:flex items-center gap-1" aria-label="Main navigation">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => handleNav(item.targetRoute, item.section)}
              className="relative px-3.5 py-2 rounded-full text-sm font-medium border-0 bg-transparent cursor-pointer transition-colors"
              style={{
                color: item.active ? 'var(--fg)' : 'var(--fg-muted)',
                background: item.active ? 'var(--accent-soft)' : 'transparent',
              }}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Controls: Command Palette, Auth, Theme, Lang, Mobile Menu */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => (user ? signOut() : setAuthModalOpen(true))}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition"
            style={{
              background: user ? 'var(--accent-soft)' : 'var(--bg-glass)',
              borderColor: 'var(--line)',
              color: 'var(--fg)',
            }}
            title={user ? (lang === 'Vietnamese' ? 'Bấm để đăng xuất' : 'Click to sign out') : undefined}
          >
            <span>{user ? `@${user.username}` : lang === 'Vietnamese' ? 'Đăng nhập' : 'Sign in'}</span>
          </button>

          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono border cursor-pointer transition"
            style={{
              background: 'var(--bg-glass)',
              borderColor: 'var(--line)',
              color: 'var(--fg-muted)',
            }}
            title="Command Palette (Ctrl+K)"
          >
            <span>Ctrl K</span>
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

          {/* VI / EN toggle */}
          <div
            className="inline-flex items-center rounded-full p-0.5 border"
            style={{ background: 'var(--bg-glass)', borderColor: 'var(--line)' }}
            role="group"
            aria-label="Language switcher"
          >
            {(['Vietnamese', 'English'] as const).map((code) => {
              const active = lang === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  aria-pressed={active}
                  className="px-2.5 py-1 rounded-full text-xs font-semibold border-0 cursor-pointer transition"
                  style={{
                    background: active ? 'var(--accent-fill)' : 'transparent',
                    color: active ? 'var(--on-accent)' : 'var(--fg-muted)',
                  }}
                >
                  {code === 'Vietnamese' ? 'VI' : 'EN'}
                </button>
              );
            })}
          </div>

          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-full border cursor-pointer"
            style={{
              background: 'var(--bg-glass)',
              borderColor: 'var(--line)',
              color: 'var(--fg)',
            }}
            aria-label="Toggle navigation"
            aria-expanded={mobileOpen}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {mobileOpen ? (
                <>
                  <line x1="5" y1="5" x2="19" y2="19" />
                  <line x1="19" y1="5" x2="5" y2="19" />
                </>
              ) : (
                <>
                  <line x1="4" y1="7" x2="20" y2="7" />
                  <line x1="4" y1="12" x2="20" y2="12" />
                  <line x1="4" y1="17" x2="20" y2="17" />
                </>
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="lg:hidden border-b px-4 py-3"
            style={{
              background: 'var(--bg-raised)',
              borderColor: 'var(--line-strong)',
              boxShadow: 'var(--shadow-2)',
            }}
          >
            <div className="flex flex-col gap-1">
              {navItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleNav(item.targetRoute, item.section)}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium border-0 cursor-pointer"
                  style={{
                    background: item.active ? 'var(--accent-soft)' : 'transparent',
                    color: item.active ? 'var(--fg)' : 'var(--fg-muted)',
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
