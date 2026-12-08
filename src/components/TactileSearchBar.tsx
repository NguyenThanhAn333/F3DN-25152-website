import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '../store/appStore';

interface SearchResultItem {
  id: string;
  kind: 'page' | 'honor' | 'action' | 'person';
  title: string;
  meta: string;
  keywords: string;
  run: () => void;
}

function renderHighlighted(text: string, query: string): React.ReactNode {
  const q = query.trim().toLowerCase();
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q);
  if (idx < 0) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark>{text.slice(idx, idx + q.length)}</mark>
      {text.slice(idx + q.length)}
    </>
  );
}

export const TactileSearchBar: React.FC = () => {
  const {
    lang,
    content,
    theme,
    toggleTheme,
    toggleLang,
    navigate,
    pushToast,
  } = useAppStore();

  const wrapRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const ksRef = useRef<HTMLSpanElement>(null);

  const isMac = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    const plat =
      (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
      navigator.platform ||
      navigator.userAgent ||
      '';
    return /mac|iphone|ipad|ipod/i.test(plat);
  }, []);

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  // Tactile mechanical keycap states (Lucian #471)
  const [btnHit, setBtnHit] = useState(false);
  const [btnPop, setBtnPop] = useState(false);
  const [modDown, setModDown] = useState(false);
  const [keyDown, setKeyDown] = useState(false);
  const [keyAsk, setKeyAsk] = useState(false);
  const [ripples, setRipples] = useState<Array<{ id: number; x: number; y: number }>>([]);

  const fireAnswer = () => {
    const box = boxRef.current;
    const ks = ksRef.current;
    if (box && ks) {
      const br = box.getBoundingClientRect();
      const kr = ks.getBoundingClientRect();
      const x = kr.left + kr.width / 2 - br.left;
      const y = kr.top + kr.height / 2 - br.top;
      const id = Date.now() + Math.random();
      setRipples((prev) => [...prev.slice(-2), { id, x, y }]);
      window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 800);
    }
    setBtnHit(true);
    setBtnPop(false);
    window.requestAnimationFrame(() => setBtnPop(true));
    window.setTimeout(() => setBtnHit(false), 420);
    window.setTimeout(() => setBtnPop(false), 600);
  };

  const catalog = useMemo<SearchResultItem[]>(() => {
    const isVi = lang === 'Vietnamese';
    return [
      {
        id: 'sec-home',
        kind: 'page',
        title: content.nav.home,
        meta: '#home',
        keywords: 'home trang chu hero f3dn',
        run: () => navigate('home', 'home'),
      },
      {
        id: 'sec-about',
        kind: 'person',
        title: content.nav.about,
        meta: '#about',
        keywords: 'about ve chung toi team members thanh vien 15',
        run: () => navigate('home', 'about'),
      },
      {
        id: 'page-honor',
        kind: 'honor',
        title: '3D Honor Gallery',
        meta: '#/honor',
        keywords: '3d honor gallery three thanh vien xoay',
        run: () => navigate('honor'),
      },
      {
        id: 'sec-achievements',
        kind: 'page',
        title: content.nav.achievements,
        meta: '#achievements',
        keywords: 'achievements thanh tich giai thuong anh marquee',
        run: () => navigate('home', 'achievements'),
      },
      {
        id: 'page-community',
        kind: 'page',
        title: content.nav.community,
        meta: '#/community',
        keywords: 'community cong dong feed chat dien dan',
        run: () => navigate('community'),
      },
      {
        id: 'page-faq',
        kind: 'page',
        title: content.nav.faq,
        meta: '#/faq',
        keywords: 'faq hoi dap cau hoi ftc',
        run: () => navigate('home', 'faq'),
      },
      {
        id: 'page-games',
        kind: 'page',
        title: content.nav.games,
        meta: '#/games',
        keywords: 'games tro choi mini game robotics',
        run: () => navigate('games'),
      },
      {
        id: 'sec-contact',
        kind: 'page',
        title: content.nav.contact,
        meta: '#contact',
        keywords: 'contact lien he email facebook youtube tiktok instagram',
        run: () => navigate('home', 'contact'),
      },
      {
        id: 'act-theme',
        kind: 'action',
        title: theme === 'dark' ? content.ui.switchToLight : content.ui.switchToDark,
        meta: theme === 'dark' ? 'Light' : 'Dark',
        keywords: 'theme dark light sang toi moonlight oxford',
        run: () => toggleTheme(),
      },
      {
        id: 'act-lang',
        kind: 'action',
        title: content.ui.switchLang,
        meta: isVi ? 'EN' : 'VI',
        keywords: 'language ngon ngu tieng viet english vi en',
        run: () => toggleLang(),
      },
      {
        id: 'act-email',
        kind: 'action',
        title: content.ui.copyEmail,
        meta: 'Copy',
        keywords: 'copy email sao chep mail f3dn',
        run: () => {
          navigator.clipboard?.writeText(content.contact.email).catch(() => {});
          pushToast({
            title: content.contact.emailCopiedNotice,
            message: content.contact.email,
            type: 'success',
          });
        },
      },
    ];
  }, [content, lang, navigate, pushToast, theme, toggleLang, toggleTheme]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return catalog.slice(0, 5);
    return catalog
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.meta.toLowerCase().includes(q) ||
          item.keywords.includes(q)
      )
      .sort((a, b) => {
        const aStarts = a.title.toLowerCase().startsWith(q) ? 0 : 1;
        const bStarts = b.title.toLowerCase().startsWith(q) ? 0 : 1;
        return aStarts - bStarts;
      })
      .slice(0, 6);
  }, [catalog, query]);

  useEffect(() => {
    const isModKey = (e: KeyboardEvent) =>
      e.key === 'Meta' || e.key === 'Control' || e.key === 'OS';

    const onKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement;
      const inOtherInput =
        active &&
        active !== inputRef.current &&
        (active.getAttribute('contenteditable') === 'true' ||
          /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName));

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        setKeyAsk(false);
        setModDown(true);
        setKeyDown(true);
        fireAnswer();
        setOpen(true);
        setActiveIdx(0);
        inputRef.current?.focus({ preventScroll: true });
        inputRef.current?.select();
        window.setTimeout(() => {
          setKeyDown(false);
          setModDown(false);
        }, 180);
        return;
      }

      if (!inOtherInput && isModKey(e) && !e.repeat) {
        setModDown(true);
        setKeyAsk(true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (isModKey(e)) {
        setModDown(false);
        setKeyAsk(false);
      }
    };

    const onBlur = () => {
      setModDown(false);
      setKeyDown(false);
      setKeyAsk(false);
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const choose = (item: SearchResultItem | undefined) => {
    if (!item) return;
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
    item.run();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && results.length) {
      e.preventDefault();
      if (!open) setOpen(true);
      setActiveIdx((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp' && results.length) {
      e.preventDefault();
      if (!open) setOpen(true);
      setActiveIdx((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Enter' && open && results[activeIdx]) {
      e.preventDefault();
      choose(results[activeIdx]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  const renderIcon = (item: SearchResultItem) => {
    if (item.kind === 'person') {
      return (
        <span className="f3-u429-ic is-av" aria-hidden="true">
          F3
        </span>
      );
    }
    if (item.kind === 'honor') {
      return (
        <span className="f3-u429-ic" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M12 3 20 7.5v9L12 21 4 16.5v-9zM4 7.5 12 12l8-4.5M12 12v9" />
          </svg>
        </span>
      );
    }
    if (item.kind === 'action') {
      return (
        <span className="f3-u429-ic" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
          </svg>
        </span>
      );
    }
    return (
      <span className="f3-u429-ic" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M14 3H7.5A2.5 2.5 0 0 0 5 5.5v13A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V8z" />
          <path d="M14 3v5h5M9 13h6M9 17h4" />
        </svg>
      </span>
    );
  };

  return (
    <div ref={wrapRef} className={`f3-u429 ${open ? 'is-open' : ''}`}>
      <div
        ref={boxRef}
        className={`f3-u471-b ${btnHit || open ? 'is-hit' : ''} ${btnPop ? 'is-pop' : ''}`}
        onClick={() => {
          inputRef.current?.focus();
          setOpen(true);
        }}
      >
        {ripples.map((r) => (
          <span
            key={r.id}
            className="f3-u471-rp"
            style={{ left: `${r.x}px`, top: `${r.y}px` }}
            aria-hidden="true"
          />
        ))}

        <svg className="f3-u471-ic" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m15.5 15.5 4.5 4.5" />
        </svg>

        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-label="Search"
          autoComplete="off"
          spellCheck={false}
          className="f3-u429-in"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIdx(0);
            setOpen(true);
          }}
          onKeyDown={handleInputKeyDown}
          placeholder={
            lang === 'Vietnamese'
              ? 'Tìm kiếm trang, thành viên, lệnh...'
              : 'Search pages, members, commands...'
          }
        />

        <span ref={ksRef} className="f3-u471-ks hidden sm:flex" aria-hidden="true">
          <kbd className={`f3-u471-k ${!isMac ? 'is-wide' : ''} ${modDown ? 'is-down' : ''}`}>
            <span className="f3-u471-t">{isMac ? '⌘' : 'Ctrl'}</span>
          </kbd>
          <kbd className={`f3-u471-k ${keyDown ? 'is-down' : ''} ${keyAsk ? 'is-ask' : ''}`}>
            <span className="f3-u471-t">K</span>
          </kbd>
        </span>
      </div>

      {/* Lucian #429 Live Autocomplete Dropdown */}
      <div className="f3-u429-dd" onMouseDown={(e) => e.preventDefault()}>
        <i
          className="f3-u429-pill"
          aria-hidden="true"
          style={
            {
              '--py': `${Math.max(0, activeIdx) * 40}px`,
              '--po': results.length > 0 ? 1 : 0,
            } as React.CSSProperties
          }
        />
        <div className="f3-u429-lb" role="listbox">
          {results.length > 0 ? (
            results.map((item, idx) => (
              <div
                key={item.id}
                role="option"
                aria-selected={idx === activeIdx}
                className="f3-u429-o"
                style={{ '--i': idx } as React.CSSProperties}
                onPointerEnter={() => setActiveIdx(idx)}
                onClick={() => choose(item)}
              >
                {renderIcon(item)}
                <span className="f3-u429-t">{renderHighlighted(item.title, query)}</span>
                <span className="f3-u429-m">{item.meta}</span>
                <span className="f3-u429-en" aria-hidden="true">
                  ↵
                </span>
              </div>
            ))
          ) : (
            <div className="f3-u429-no">{content.ui.commandEmpty}</div>
          )}
        </div>
      </div>
    </div>
  );
};
