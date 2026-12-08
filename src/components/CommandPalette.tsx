import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '../store/appStore';

interface PaletteAction {
  id: string;
  label: string;
  hint: string;
  keywords: string;
  run: () => void;
}

export const CommandPalette: React.FC = () => {
  const {
    commandOpen,
    setCommandOpen,
    navigate,
    theme,
    toggleTheme,
    lang,
    toggleLang,
    content,
    pushToast,
  } = useAppStore();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if (event.key === 'Escape') {
        setCommandOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setCommandOpen]);

  useEffect(() => {
    if (!commandOpen) return;
    setQuery('');
    setActiveIndex(0);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  }, [commandOpen]);

  const actions = useMemo<PaletteAction[]>(() => {
    const closeAnd = (fn: () => void) => {
      setCommandOpen(false);
      fn();
    };
    return [
      {
        id: 'go-home',
        label: content.nav.home,
        hint: '#home',
        keywords: 'home trang chu hero',
        run: () => closeAnd(() => navigate('home', 'home')),
      },
      {
        id: 'go-about',
        label: content.nav.about,
        hint: '#about',
        keywords: 'about ve chung toi team members thanh vien',
        run: () => closeAnd(() => navigate('home', 'about')),
      },
      {
        id: 'go-honor',
        label: '3D Honor Gallery',
        hint: '#/honor',
        keywords: 'honor 3d gallery members thanh vien three',
        run: () => closeAnd(() => navigate('honor')),
      },
      {
        id: 'go-achievements',
        label: content.nav.achievements,
        hint: '#achievements',
        keywords: 'achievements thanh tich gallery anh',
        run: () => closeAnd(() => navigate('home', 'achievements')),
      },
      {
        id: 'go-contact',
        label: content.nav.contact,
        hint: '#contact',
        keywords: 'contact lien he email facebook youtube',
        run: () => closeAnd(() => navigate('home', 'contact')),
      },
      {
        id: 'go-faq',
        label: content.nav.faq,
        hint: '#/faq',
        keywords: 'faq hoi dap cau hoi',
        run: () => closeAnd(() => navigate('home', 'faq')),
      },
      {
        id: 'go-community',
        label: content.nav.community,
        hint: '#/community',
        keywords: 'community cong dong stem',
        run: () => closeAnd(() => navigate('community')),
      },
      {
        id: 'go-games',
        label: content.nav.games,
        hint: '#/games',
        keywords: 'games tro choi mini game',
        run: () => closeAnd(() => navigate('games')),
      },
      {
        id: 'open-ftc-ai',
        label:
          lang === 'Vietnamese'
            ? 'Mở Trợ lý AI FTC & F3DN (Free Multi-Model)'
            : 'Open FTC & F3DN AI Assistant (Free Multi-Model)',
        hint: 'Alt+A',
        keywords: 'ai chat assistant bot ftc claude gemini codex gpt hoi dap tro ly',
        run: () =>
          closeAnd(() => {
            if (window.location.hash === '#/honor') navigate('home');
            window.setTimeout(
              () => window.dispatchEvent(new CustomEvent('f3dn:open-ai', { detail: { tab: 'chat' } })),
              40
            );
          }),
      },
      {
        id: 'train-ftc-ai',
        label:
          lang === 'Vietnamese'
            ? 'Tự Train AI FTC (Nạp kiến thức đội)'
            : 'Self-Train FTC AI (Add Team Knowledge)',
        hint: 'AI Studio',
        keywords: 'train ai rag knowledge tu train hoc du lieu ftc',
        run: () =>
          closeAnd(() => {
            if (window.location.hash === '#/honor') navigate('home');
            window.setTimeout(
              () => window.dispatchEvent(new CustomEvent('f3dn:open-ai', { detail: { tab: 'train' } })),
              40
            );
          }),
      },
      {
        id: 'toggle-theme',
        label: theme === 'dark' ? content.ui.switchToLight : content.ui.switchToDark,
        hint: theme === 'dark' ? 'Light' : 'Dark',
        keywords: 'theme dark light sang toi moonlight oxford',
        run: () =>
          closeAnd(() => {
            toggleTheme();
            pushToast({
              title: theme === 'dark' ? 'Moonlight (Light)' : 'Oxford Blue (Dark)',
              type: 'info',
            });
          }),
      },
      {
        id: 'toggle-lang',
        label: content.ui.switchLang,
        hint: lang === 'Vietnamese' ? 'EN' : 'VI',
        keywords: 'language ngon ngu tieng viet english vi en',
        run: () =>
          closeAnd(() => {
            toggleLang();
            pushToast({
              title: lang === 'Vietnamese' ? 'Switched to English' : 'Đã chuyển sang Tiếng Việt',
              type: 'info',
            });
          }),
      },
      {
        id: 'copy-email',
        label: content.ui.copyEmail,
        hint: content.contact.email,
        keywords: 'email copy sao chep mail',
        run: () =>
          closeAnd(() => {
            navigator.clipboard?.writeText(content.contact.email).catch(() => {});
            pushToast({
              title: content.contact.emailCopiedNotice,
              message: content.contact.email,
              type: 'success',
            });
          }),
      },
    ];
  }, [content, lang, navigate, pushToast, setCommandOpen, theme, toggleLang, toggleTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.keywords.includes(q) ||
        a.hint.toLowerCase().includes(q)
    );
  }, [actions, query]);

  if (!commandOpen) return null;

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      (filtered[activeIndex] ?? filtered[0])?.run();
    }
  };

  return (
    <div
      className="cmdp-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) setCommandOpen(false);
      }}
    >
      <div className="cmdp-dialog" role="dialog" aria-modal="true" aria-label="Command Palette">
        <div className="cmdp-input-row">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--fg-faint)' }}>
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            ref={inputRef}
            type="search"
            className="cmdp-input"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={onInputKeyDown}
            placeholder={content.ui.commandPlaceholder}
          />
          <kbd className="cmdp-kbd">Esc</kbd>
        </div>

        <ul className="cmdp-list" role="listbox">
          {filtered.length > 0 ? (
            filtered.map((item, idx) => (
              <li key={item.id} role="option" aria-selected={idx === activeIndex}>
                <button
                  type="button"
                  className="cmdp-item"
                  data-active={idx === activeIndex ? 'true' : undefined}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.run}
                >
                  <span>{item.label}</span>
                  <span className="cmdp-item-hint">{item.hint}</span>
                </button>
              </li>
            ))
          ) : (
            <li className="px-4 py-6 text-center text-sm" style={{ color: 'var(--fg-faint)' }}>
              {content.ui.commandEmpty}
            </li>
          )}
        </ul>
      </div>
    </div>
  );
};
