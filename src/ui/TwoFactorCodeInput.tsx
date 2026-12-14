import React, { useEffect, useRef, useState } from 'react';
import './two-factor-u026.css';

interface TwoFactorCodeInputProps {
  value: string;
  onChange: (next: string) => void;
  onComplete?: (code: string) => void;
  status?: 'idle' | 'checking' | 'ok' | 'bad';
  statusText?: string;
  title?: string;
  subtitle?: React.ReactNode;
  disabled?: boolean;
  autoFocus?: boolean;
  showIcon?: boolean;
  ariaLabel?: string;
}

export const TwoFactorCodeInput: React.FC<TwoFactorCodeInputProps> = ({
  value,
  onChange,
  onComplete,
  status = 'idle',
  statusText,
  title,
  subtitle,
  disabled = false,
  autoFocus = false,
  showIcon = true,
  ariaLabel = '6-digit verification code',
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const lastCompletedRef = useRef('');
  const digits = value.replace(/\D/g, '').slice(0, 6);

  useEffect(() => {
    if (autoFocus) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 80);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [autoFocus]);

  useEffect(() => {
    if (digits.length < 6) {
      lastCompletedRef.current = '';
      return;
    }
    if (digits.length === 6 && onComplete && lastCompletedRef.current !== digits) {
      lastCompletedRef.current = digits;
      onComplete(digits);
    }
  }, [digits, onComplete]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const clean = e.target.value.replace(/\D/g, '').slice(0, 6);
    onChange(clean);
  };

  const stateClass =
    status === 'checking'
      ? 'is-check'
      : status === 'ok'
        ? 'is-ok'
        : status === 'bad'
          ? 'is-bad'
          : '';

  return (
    <div className={`f3-u026 ${stateClass}`}>
      {showIcon && (
        <div className="f3-u026-ico" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <rect x="6" y="2.5" width="12" height="19" rx="3" />
            <path d="M10.5 18.5h3" />
          </svg>
        </div>
      )}

      {title && <p className="f3-u026-t">{title}</p>}
      {subtitle && <p className="f3-u026-sub">{subtitle}</p>}

      <div
        className="f3-u026-box"
        onClick={() => inputRef.current?.focus()}
      >
        <input
          ref={inputRef}
          type="text"
          className="f3-u026-inp"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          disabled={disabled}
          value={digits}
          onChange={handleChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          aria-label={ariaLabel}
        />

        {[0, 1, 2, 3, 4, 5].map((i) => {
          const ch = digits[i] || '';
          const isCurrent = focused && !disabled && status !== 'checking' && status !== 'ok' && i === Math.min(digits.length, 5) && (digits.length < 6 || i === 5 && !ch);
          return (
            <React.Fragment key={i}>
              {i === 3 && <span className="f3-u026-dash" aria-hidden="true" />}
              <div
                className={`f3-u026-s${ch ? ' is-pop' : ''}${isCurrent ? ' is-cur' : ''}`}
                style={{ '--i': i } as React.CSSProperties}
                aria-hidden="true"
              >
                <span key={`${i}-${ch}`}>{ch}</span>
              </div>
            </React.Fragment>
          );
        })}
      </div>

      {statusText && (
        <div className="f3-u026-st" role={status === 'bad' ? 'alert' : 'status'} aria-live="polite">
          {statusText}
        </div>
      )}
    </div>
  );
};
