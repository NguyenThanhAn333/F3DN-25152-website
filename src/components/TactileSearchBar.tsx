import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '../store/appStore';
import { LangRoll } from '../ui/LangRoll';

export const TactileSearchBar: React.FC = () => {
  const { lang, setCommandOpen } = useAppStore();
  const btnRef = useRef<HTMLButtonElement>(null);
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

  const [btnDown, setBtnDown] = useState(false);
  const [btnHit, setBtnHit] = useState(false);
  const [btnPop, setBtnPop] = useState(false);
  const [modDown, setModDown] = useState(false);
  const [keyDown, setKeyDown] = useState(false);
  const [keyAsk, setKeyAsk] = useState(false);
  const [ripples, setRipples] = useState<Array<{ id: number; x: number; y: number }>>([]);

  const fireAnswer = () => {
    const btn = btnRef.current;
    const ks = ksRef.current;
    if (btn && ks) {
      const br = btn.getBoundingClientRect();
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

  useEffect(() => {
    const isModKey = (e: KeyboardEvent) =>
      e.key === 'Meta' || e.key === 'Control' || e.key === 'OS';

    const onKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement;
      if (active && (active.getAttribute('contenteditable') === 'true' || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName))) {
        return;
      }
      if (isModKey(e) && !e.repeat) {
        setModDown(true);
        setKeyAsk(true);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !e.altKey && !e.shiftKey) {
        setKeyAsk(false);
        setModDown(true);
        setKeyDown(true);
        fireAnswer();
        window.setTimeout(() => {
          setKeyDown(false);
          setModDown(false);
        }, 180);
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
      setBtnDown(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    setBtnDown(true);
    setModDown(true);
    window.setTimeout(() => setKeyDown(true), 45);
  };

  const handleRelease = () => {
    setBtnDown(false);
    setKeyDown(false);
    window.setTimeout(() => setModDown(false), 40);
  };

  const handleClick = () => {
    fireAnswer();
    window.setTimeout(() => setCommandOpen(true), 120);
  };

  return (
    <button
      ref={btnRef}
      type="button"
      className={`f3-u471-b ${btnDown ? 'is-down' : ''} ${btnHit ? 'is-hit' : ''} ${btnPop ? 'is-pop' : ''}`}
      aria-label="Search (Ctrl+K)"
      aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
      onPointerDown={handlePointerDown}
      onPointerUp={handleRelease}
      onPointerLeave={handleRelease}
      onPointerCancel={handleRelease}
      onClick={handleClick}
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

      <span className="f3-u471-l">
        <LangRoll index={0}>
          {lang === 'Vietnamese'
            ? 'Tìm kiếm trang, thành viên...'
            : 'Search pages, members...'}
        </LangRoll>
      </span>

      <span ref={ksRef} className="f3-u471-ks hidden sm:flex" aria-hidden="true">
        <kbd className={`f3-u471-k ${!isMac ? 'is-wide' : ''} ${modDown ? 'is-down' : ''}`}>
          <span className="f3-u471-t">{isMac ? '⌘' : 'Ctrl'}</span>
        </kbd>
        <kbd className={`f3-u471-k ${keyDown ? 'is-down' : ''} ${keyAsk ? 'is-ask' : ''}`}>
          <span className="f3-u471-t">K</span>
        </kbd>
      </span>
    </button>
  );
};
