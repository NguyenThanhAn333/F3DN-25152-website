import React, { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../store/appStore';
import './back-to-top.css';

export const BackToTopButton: React.FC = () => {
  const { content } = useAppStore();
  const ringRef = useRef<SVGCircleElement>(null);
  const flyTimerRef = useRef<number>(0);
  const [shown, setShown] = useState(false);
  const [flying, setFlying] = useState(false);

  useEffect(() => {
    let rafId = 0;
    const update = () => {
      rafId = 0;
      const doc = document.documentElement;
      const max = Math.max(0, doc.scrollHeight - window.innerHeight);
      const y = window.scrollY || doc.scrollTop || 0;
      const p = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;

      if (ringRef.current) {
        ringRef.current.style.setProperty('--btt-p', p.toFixed(4));
      }
      const nextShown = max > 120 && (p > 0.06 || y > 240);
      setShown((prev) => (prev === nextShown ? prev : nextShown));
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(flyTimerRef.current);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced) {
      window.clearTimeout(flyTimerRef.current);
      setFlying(false);
      window.requestAnimationFrame(() => setFlying(true));
      flyTimerRef.current = window.setTimeout(() => setFlying(false), 740);
    }
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={content.ui.backToTop}
      title={content.ui.backToTop}
      data-shown={shown ? 'true' : 'false'}
      className={`ff-btt${flying ? ' is-fly' : ''}`}
    >
      <svg className="ff-btt__ringSvg" viewBox="0 0 44 44" aria-hidden="true">
        <circle className="ff-btt__track" cx="22" cy="22" r="19.5" />
        <circle ref={ringRef} className="ff-btt__ring" cx="22" cy="22" r="19.5" />
      </svg>
      <svg className="ff-btt__arrow" viewBox="0 0 18 18" aria-hidden="true">
        <path
          d="M9 14.5V4M4.5 8 9 3.5 13.5 8"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
};
