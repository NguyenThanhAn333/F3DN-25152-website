import React, { useId, useRef, useState } from 'react';
import './community-micro-interactions.css';

interface HeartBurstButtonProps {
  voted: boolean;
  count: number;
  onToggle: () => void;
  ariaLabel?: string;
}

const BURST_DOTS = [
  { a: '0deg', c: '#FF4D6D', c2: '#FFB26B' },
  { a: '51deg', c: '#8B6CFF', c2: '#FF7A93' },
  { a: '103deg', c: '#FFB547', c2: '#22C3A6' },
  { a: '154deg', c: '#FF4D6D', c2: '#8B6CFF' },
  { a: '206deg', c: '#22C3A6', c2: '#FFB547' },
  { a: '257deg', c: '#FF7A93', c2: '#3D8BFF' },
  { a: '309deg', c: '#3D8BFF', c2: '#FF4D6D' },
];

export const HeartBurstButton: React.FC<HeartBurstButtonProps> = ({
  voted,
  count,
  onToggle,
  ariaLabel = 'Like',
}) => {
  const gradId = useId();
  const [popping, setPopping] = useState(false);
  const timerRef = useRef<number>(0);

  const handleClick = () => {
    const nextOn = !voted;
    onToggle();
    window.clearTimeout(timerRef.current);
    setPopping(false);
    if (nextOn) {
      window.requestAnimationFrame(() => {
        setPopping(true);
        timerRef.current = window.setTimeout(() => setPopping(false), 820);
      });
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={voted}
      aria-label={ariaLabel}
      className={`f3-u022 ${voted ? 'is-on' : ''} ${popping ? 'is-pop' : ''}`}
    >
      <span className="f3-u022-stage" aria-hidden="true">
        <span className="f3-u022-ring" />
        {BURST_DOTS.map((d) => (
          <span
            key={d.a}
            className="f3-u022-dot"
            style={{ '--a': d.a, '--c': d.c, '--c2': d.c2 } as React.CSSProperties}
          >
            <i />
            <i />
          </span>
        ))}
        <span className="f3-u022-heart">
          <svg viewBox="0 0 52 52">
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#FF7A93" />
                <stop offset="1" stopColor="#F0264D" />
              </linearGradient>
            </defs>
            <path
              className="f3-u022-f"
              style={{ fill: `url(#${gradId})` }}
              d="M26 45S5 33 5 18.5C5 11.6 10.4 7 16.4 7c4.3 0 7.6 2.3 9.6 5.6C28 9.3 31.3 7 35.6 7 41.6 7 47 11.6 47 18.5 47 33 26 45 26 45z"
            />
            <path
              className="f3-u022-o"
              d="M26 45S5 33 5 18.5C5 11.6 10.4 7 16.4 7c4.3 0 7.6 2.3 9.6 5.6C28 9.3 31.3 7 35.6 7 41.6 7 47 11.6 47 18.5 47 33 26 45 26 45z"
            />
          </svg>
        </span>
      </span>
      <span className="f3-u022-roll" aria-live="polite">
        <span key={count}>{count}</span>
      </span>
    </button>
  );
};
