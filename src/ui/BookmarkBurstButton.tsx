import React, { useId, useRef, useState } from 'react';
import './community-micro-interactions.css';

interface BookmarkBurstButtonProps {
  bookmarked: boolean;
  onToggle: () => void;
  ariaLabel: string;
}

const CONFETTI = [
  { a: '0deg', c: '#FFC14D' },
  { a: '45deg', c: '#FF6B6B' },
  { a: '90deg', c: '#8B6CFF' },
  { a: '135deg', c: '#22C3A6' },
  { a: '180deg', c: '#FFC14D' },
  { a: '225deg', c: '#FF6B6B' },
  { a: '270deg', c: '#3D8BFF' },
  { a: '315deg', c: '#FF9F5A' },
];

export const BookmarkBurstButton: React.FC<BookmarkBurstButtonProps> = ({
  bookmarked,
  onToggle,
  ariaLabel,
}) => {
  const gradId = useId();
  const [bursting, setBursting] = useState(false);
  const timerRef = useRef<number>(0);

  const handleClick = () => {
    const nextOn = !bookmarked;
    onToggle();
    window.clearTimeout(timerRef.current);
    setBursting(false);
    if (nextOn) {
      window.requestAnimationFrame(() => {
        setBursting(true);
        timerRef.current = window.setTimeout(() => setBursting(false), 820);
      });
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={bookmarked}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`f3-u012 ${bookmarked ? 'is-on' : ''} ${bursting ? 'is-burst' : ''}`}
    >
      <span className="f3-u012-ring" aria-hidden="true" />
      <span className="f3-u012-icon" aria-hidden="true">
        <svg viewBox="0 0 44 56">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#FFC14D" />
              <stop offset="1" stopColor="#FF6B6B" />
            </linearGradient>
          </defs>
          <path
            className="f3-u012-in"
            style={{ fill: `url(#${gradId})` }}
            d="M6 4h32a2 2 0 0 1 2 2v46l-18-12L4 52V6a2 2 0 0 1 2-2z"
          />
          <path
            className="f3-u012-out"
            d="M6 4h32a2 2 0 0 1 2 2v46l-18-12L4 52V6a2 2 0 0 1 2-2z"
          />
        </svg>
      </span>
      {CONFETTI.map((p) => (
        <span
          key={p.a}
          className="f3-u012-p"
          style={{ '--a': p.a, '--c': p.c } as React.CSSProperties}
          aria-hidden="true"
        />
      ))}
    </button>
  );
};
