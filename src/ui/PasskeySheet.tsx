import React, { useEffect, useState } from 'react';
import './passkey-u232.css';

interface PasskeySheetProps {
  open: boolean;
  isVi: boolean;
  onCancel: () => void;
  onConfirmed: () => void;
}

const FINGERPRINT_PATHS = [
  'M43 12a31 31 0 0 1 31 31',
  'M12 43a31 31 0 0 1 22-29.7',
  'M20 58a27 27 0 0 1-2-15A25 25 0 0 1 68 43c0 6-1 11-3 16',
  'M27 66a33 33 0 0 1-3-11v-12a19 19 0 0 1 38 0v9',
  'M36 72a40 40 0 0 1-5-19V43a12 12 0 0 1 24 0v13c0 6-1 11-3 15',
  'M43 43v12c0 8 2 14 6 20',
];

export const PasskeySheet: React.FC<PasskeySheetProps> = ({
  open,
  isVi,
  onCancel,
  onConfirmed,
}) => {
  const [litCount, setLitCount] = useState(0);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    if (!open) {
      setLitCount(0);
      setOk(false);
      return undefined;
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timers: number[] = [];

    FINGERPRINT_PATHS.forEach((_, idx) => {
      const delay = reduced ? 40 : 480 + idx * 190;
      timers.push(window.setTimeout(() => setLitCount(idx + 1), delay));
    });

    const okDelay = reduced ? 80 : 480 + FINGERPRINT_PATHS.length * 190 + 180;
    timers.push(window.setTimeout(() => setOk(true), okDelay));
    timers.push(
      window.setTimeout(() => {
        onConfirmed();
      }, okDelay + (reduced ? 120 : 750))
    );

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onCancel, onConfirmed]);

  return (
    <>
      <div
        className={`f3-u232-dim${open ? ' is-open' : ''}`}
        aria-hidden="true"
        onClick={onCancel}
      />
      <div
        className={`f3-u232-sh${open ? ' is-open' : ''}${ok ? ' is-ok' : ''}`}
        role="dialog"
        aria-hidden={!open}
        aria-label={isVi ? 'Xác nhận Passkey' : 'Confirm Passkey'}
      >
        <b>{isVi ? 'Xác nhận trên thiết bị này' : 'Confirm on this device'}</b>
        <div className="f3-u232-fp" aria-hidden="true">
          <svg viewBox="0 0 86 86">
            {FINGERPRINT_PATHS.map((d, i) => (
              <path key={d} d={d} className={i < litCount ? 'is-on' : undefined} />
            ))}
          </svg>
          <span className="ok" />
        </div>
        <small aria-live="polite">
          {ok
            ? isVi
              ? 'Đã xác nhận sinh trắc học'
              : 'Confirmed'
            : isVi
              ? 'Chạm cảm biến vân tay hoặc Face ID…'
              : 'Touch the fingerprint sensor…'}
        </small>
        <button type="button" className="f3-u232-cx" onClick={onCancel}>
          {isVi ? 'Hủy' : 'Cancel'}
        </button>
      </div>
    </>
  );
};
