import React, { useEffect, useRef, useState } from 'react';
import './liquid-glass-button.css';

export interface LiquidGlassButtonProps {
  label: string;
  doneLabel: string;
  onAction: () => void;
}

export const LiquidGlassButton: React.FC<LiquidGlassButtonProps> = ({
  label,
  doneLabel,
  onAction,
}) => {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const magRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const [btnState, setBtnState] = useState<'idle' | 'load' | 'ok'>('idle');
  const [liveMsg, setLiveMsg] = useState('');

  useEffect(
    () => () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    },
    []
  );

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const btn = btnRef.current;
    const mag = magRef.current;
    if (!btn || !mag) return;

    const rm =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const r = btn.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const pull = rm ? 0 : Math.max(0, 1 - Math.hypot(dx, dy) / 190);

    mag.style.translate = `${(dx * 0.18 * pull).toFixed(1)}px ${(dy * 0.18 * pull).toFixed(1)}px`;
    btn.style.setProperty('--mx', `${(((e.clientX - r.left) / (r.width || 1)) * 100).toFixed(1)}%`);
    btn.style.setProperty('--my', `${(((e.clientY - r.top) / (r.height || 1)) * 100).toFixed(1)}%`);
  };

  const handlePointerLeave = () => {
    if (magRef.current) {
      magRef.current.style.translate = '0px 0px';
    }
  };

  const handleClick = () => {
    if (btnState === 'load') return;
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];

    const rm =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    setBtnState('load');
    setLiveMsg(label);

    const okTimer = window.setTimeout(() => {
      setBtnState('ok');
      setLiveMsg(doneLabel);
    }, rm ? 80 : 540);

    const navTimer = window.setTimeout(() => {
      onAction();
      setBtnState('idle');
      setLiveMsg('');
    }, rm ? 160 : 1020);

    timersRef.current.push(okTimer, navTimer);
  };

  return (
    <div
      className="f3-u001"
      data-state={btnState}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div className="f3-u001-blobs" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div ref={magRef} className="f3-u001-mag">
        <div className="f3-u001-float">
          <button
            ref={btnRef}
            type="button"
            className="f3-u001-btn"
            aria-busy={btnState === 'load' ? 'true' : undefined}
            onClick={handleClick}
          >
            <span className="f3-u001-sheen" aria-hidden="true" />
            <span className="f3-u001-txt">{label}</span>
            <span className="f3-u001-spin" aria-hidden="true">
              <svg viewBox="0 0 30 30">
                <circle cx="15" cy="15" r="10" />
              </svg>
            </span>
            <span className="f3-u001-done" aria-hidden="true">
              <b>
                <svg viewBox="0 0 16 16">
                  <path d="M3.5 8.4l3 3 6-6.4" />
                </svg>
              </b>
              {doneLabel}
            </span>
          </button>
        </div>
      </div>
      <span className="f3-u001-live" aria-live="polite">
        {liveMsg}
      </span>
    </div>
  );
};
