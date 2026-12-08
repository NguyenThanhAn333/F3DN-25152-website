import React, { useCallback, useEffect, useId, useRef, useState } from 'react';

interface GhostTextareaProps {
  value: string;
  onChange: (next: string) => void;
  suggestions: string[];
  placeholder?: string;
  rows?: number;
  required?: boolean;
  ariaLabel?: string;
  variant?: 'card' | 'inline';
  className?: string;
}

const PAUSE_MS = 380;

export const GhostTextarea: React.FC<GhostTextareaProps> = ({
  value,
  onChange,
  suggestions,
  placeholder,
  rows = 3,
  required = false,
  ariaLabel,
  variant = 'card',
  className = '',
}) => {
  const hintId = useId();
  const taRef = useRef<HTMLTextAreaElement>(null);
  const ovRef = useRef<HTMLDivElement>(null);
  const pauseTimerRef = useRef<number>(0);
  const hideTimerRef = useRef<number>(0);
  const takeTimerRef = useRef<number>(0);

  const [ghost, setGhost] = useState('');
  const [shown, setShown] = useState(false);
  const [taking, setTaking] = useState(false);
  const dismissedRef = useRef(false);

  useEffect(
    () => () => {
      window.clearTimeout(pauseTimerRef.current);
      window.clearTimeout(hideTimerRef.current);
      window.clearTimeout(takeTimerRef.current);
    },
    []
  );

  const findSuggestion = useCallback(
    (text: string): string => {
      const ta = taRef.current;
      if (text.length < 2) return '';
      if (ta && (ta.selectionStart !== text.length || ta.selectionEnd !== text.length)) {
        return '';
      }
      const lower = text.toLowerCase();
      for (let i = 0; i < suggestions.length; i += 1) {
        const s = suggestions[i];
        if (s.length > text.length && s.toLowerCase().startsWith(lower)) {
          return s.slice(text.length);
        }
      }
      return '';
    },
    [suggestions]
  );

  const hideGhost = useCallback(() => {
    window.clearTimeout(pauseTimerRef.current);
    setShown(false);
    window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      setGhost('');
    }, 260);
  }, []);

  const scheduleGhost = useCallback(
    (nextVal: string) => {
      window.clearTimeout(pauseTimerRef.current);
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      pauseTimerRef.current = window.setTimeout(() => {
        if (dismissedRef.current) return;
        const g = findSuggestion(nextVal);
        if (g) {
          window.clearTimeout(hideTimerRef.current);
          setGhost(g);
          setShown(true);
        }
      }, reduced ? 0 : PAUSE_MS);
    },
    [findSuggestion]
  );

  const acceptGhost = useCallback(() => {
    if (!shown || taking || !ghost) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTaking(true);
    const full = value + ghost;
    window.clearTimeout(takeTimerRef.current);
    takeTimerRef.current = window.setTimeout(() => {
      onChange(full);
      setShown(false);
      setGhost('');
      setTaking(false);
      window.requestAnimationFrame(() => {
        const ta = taRef.current;
        if (ta) {
          ta.focus();
          ta.setSelectionRange(full.length, full.length);
        }
      });
    }, reduced ? 0 : 420);
  }, [ghost, onChange, shown, taking, value]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (taking) return;
    const nextVal = e.target.value;
    dismissedRef.current = false;
    onChange(nextVal);

    const g = findSuggestion(nextVal);
    if (shown && g && g.length < ghost.length) {
      setGhost(g);
      return;
    }
    hideGhost();
    scheduleGhost(nextVal);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = taRef.current;
    if (e.key === 'Tab' && !e.shiftKey && shown && ghost) {
      e.preventDefault();
      acceptGhost();
    } else if (
      e.key === 'ArrowRight' &&
      shown &&
      ghost &&
      ta &&
      ta.selectionStart === value.length
    ) {
      e.preventDefault();
      acceptGhost();
    } else if (e.key === 'Escape' && shown) {
      e.preventDefault();
      e.stopPropagation();
      dismissedRef.current = true;
      hideGhost();
    }
  };

  const handleScroll = () => {
    if (ovRef.current && taRef.current) {
      ovRef.current.scrollTop = taRef.current.scrollTop;
    }
  };

  const minH = rows * 24;

  return (
    <div
      className={`f3-u456 ${variant === 'inline' ? 'f3-u456--inline' : ''} ${
        shown ? 'is-ghost' : ''
      } ${taking ? 'is-take' : ''} ${className}`}
    >
      <div
        className="f3-u456-box"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) {
            e.preventDefault();
            taRef.current?.focus({ preventScroll: true });
          }
        }}
      >
        <div
          ref={ovRef}
          className="f3-u456-ov"
          aria-hidden="true"
          style={{ minHeight: `${minH}px` }}
        >
          <span>{value}</span>
          {ghost && (
            <span className="f3-u456-gh">
              <span className="f3-u456-gt">{ghost}</span>
              <kbd className="f3-u456-kb">Tab</kbd>
            </span>
          )}
        </div>

        <textarea
          ref={taRef}
          required={required}
          rows={rows}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onScroll={handleScroll}
          onClick={() => {
            const ta = taRef.current;
            if (shown && ta && ta.selectionStart !== value.length) hideGhost();
          }}
          onBlur={() => {
            if (shown && !taking) hideGhost();
          }}
          aria-label={ariaLabel}
          aria-describedby={hintId}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          className="f3-u456-ta"
          style={{ minHeight: `${minH}px` }}
        />
      </div>

      <span id={hintId} className="sr-only">
        Press Tab or Right Arrow to accept inline suggestion, or Esc to dismiss.
      </span>
    </div>
  );
};
