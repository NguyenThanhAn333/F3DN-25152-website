import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

export interface MentionPerson {
  handle: string;
  role: string;
  gradA: string;
  gradB: string;
}

interface MentionCommentBoxProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: (text: string) => void;
  people: MentionPerson[];
  placeholder?: string;
  ariaLabel?: string;
}

const ROW_H = 38;

export const MentionCommentBox: React.FC<MentionCommentBoxProps> = ({
  value,
  onChange,
  onSubmit,
  people,
  placeholder = 'Viết bình luận. Dùng @ để nhắc tên...',
  ariaLabel = 'Comment',
}) => {
  const uid = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const hlRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState(-1);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [popAt, setPopAt] = useState(-1);
  const dismissedRef = useRef(-1);

  const handles = useMemo(() => people.map((p) => p.handle), [people]);

  const mentionRegex = useMemo(() => {
    const escaped = [...handles]
      .sort((a, b) => b.length - a.length)
      .map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (escaped.length === 0) return null;
    return new RegExp(`@(${escaped.join('|')})`, 'g');
  }, [handles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return people;
    return people.filter(
      (p) => p.handle.toLowerCase().includes(q) || p.role.toLowerCase().includes(q)
    );
  }, [people, query]);

  useEffect(() => {
    if (filtered.length === 0) {
      setOpen(false);
    } else if (activeIdx >= filtered.length) {
      setActiveIdx(0);
    }
  }, [activeIdx, filtered.length]);

  const detectMention = (text: string, caret: number) => {
    const slice = text.slice(0, caret);
    const m = /(^|\s)@([^\s@]{0,20})$/.exec(slice);
    if (!m) {
      dismissedRef.current = -1;
      setOpen(false);
      return;
    }
    const a = caret - m[2].length - 1;
    if (a === dismissedRef.current) return;
    const nextQ = m[2];
    const hasMatches = people.some(
      (p) =>
        p.handle.toLowerCase().includes(nextQ.toLowerCase()) ||
        p.role.toLowerCase().includes(nextQ.toLowerCase())
    );
    if (!hasMatches) {
      setOpen(false);
      return;
    }
    if (!open || a !== anchor) {
      setActiveIdx(0);
    }
    setAnchor(a);
    setQuery(nextQ);
    setOpen(true);
  };

  const pickPerson = (person: MentionPerson) => {
    const ta = taRef.current;
    const caret = ta ? ta.selectionStart : value.length;
    const ins = `@${person.handle} `;
    const nextVal = value.slice(0, anchor) + ins + value.slice(caret);
    const nextPos = anchor + ins.length;
    setPopAt(anchor);
    setOpen(false);
    setQuery('');
    onChange(nextVal);
    window.requestAnimationFrame(() => {
      if (taRef.current) {
        taRef.current.focus();
        taRef.current.setSelectionRange(nextPos, nextPos);
      }
    });
  };

  const handleInsertAt = () => {
    const ta = taRef.current;
    const focused = document.activeElement === ta;
    const start = focused && ta ? ta.selectionStart : value.length;
    const end = focused && ta ? ta.selectionEnd : value.length;
    const pre = value.slice(0, start);
    const ins = (pre && !/\s$/.test(pre) ? ' ' : '') + '@';
    const nextVal = pre + ins + value.slice(end);
    const nextPos = start + ins.length;
    dismissedRef.current = -1;
    onChange(nextVal);
    window.requestAnimationFrame(() => {
      if (taRef.current) {
        taRef.current.focus({ preventScroll: true });
        taRef.current.setSelectionRange(nextPos, nextPos);
      }
      detectMention(nextVal, nextPos);
    });
  };

  const handleSend = () => {
    const clean = value.trim();
    if (!clean) return;
    setOpen(false);
    onSubmit(clean);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      setActiveIdx((prev) => (prev + (e.key === 'ArrowDown' ? 1 : -1) + filtered.length) % filtered.length);
      return;
    }
    if (open && (e.key === 'Enter' || e.key === 'Tab')) {
      e.preventDefault();
      if (filtered[activeIdx]) pickPerson(filtered[activeIdx]);
      return;
    }
    if (open && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      dismissedRef.current = anchor;
      setOpen(false);
      return;
    }
    if (!open && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
      return;
    }
    // Atomic deletion of @handle token on Backspace
    const ta = taRef.current;
    if (e.key === 'Backspace' && ta && ta.selectionStart === ta.selectionEnd) {
      const c = ta.selectionStart;
      const before = value.slice(0, c);
      for (let i = 0; i < handles.length; i += 1) {
        const tok = `@${handles[i]}`;
        if (before.endsWith(tok)) {
          e.preventDefault();
          const nextVal = before.slice(0, -tok.length) + value.slice(c);
          const nextPos = c - tok.length;
          onChange(nextVal);
          window.requestAnimationFrame(() => {
            taRef.current?.setSelectionRange(nextPos, nextPos);
          });
          return;
        }
      }
    }
  };

  // Render inline text with highlighted @mention spans
  const renderedHighlight = useMemo(() => {
    if (!mentionRegex || !value) return value;
    const parts: React.ReactNode[] = [];
    let last = 0;
    let m: RegExpExecArray | null;
    mentionRegex.lastIndex = 0;
    while ((m = mentionRegex.exec(value))) {
      if (m.index > last) {
        parts.push(<React.Fragment key={`t-${last}`}>{value.slice(last, m.index)}</React.Fragment>);
      }
      parts.push(
        <span key={`m-${m.index}`} className={`f3-u451-m ${m.index === popAt ? 'is-pop' : ''}`}>
          {m[0]}
        </span>
      );
      last = m.index + m[0].length;
    }
    if (last < value.length) {
      parts.push(<React.Fragment key={`t-${last}`}>{value.slice(last)}</React.Fragment>);
    }
    return parts;
  }, [mentionRegex, popAt, value]);

  return (
    <div ref={rootRef} className={`f3-u451 ${open ? 'is-open' : ''}`}>
      <div
        className="f3-u451-box"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) {
            e.preventDefault();
            taRef.current?.focus({ preventScroll: true });
          }
        }}
      >
        <div className="f3-u451-ed">
          <div ref={hlRef} className="f3-u451-hl" aria-hidden="true">
            {renderedHighlight}
          </div>
          <textarea
            ref={taRef}
            rows={2}
            value={value}
            onChange={(e) => {
              const v = e.target.value;
              onChange(v);
              detectMention(v, e.target.selectionStart);
            }}
            onScroll={() => {
              if (hlRef.current && taRef.current) {
                hlRef.current.scrollTop = taRef.current.scrollTop;
              }
            }}
            onClick={(e) => detectMention(value, e.currentTarget.selectionStart)}
            onKeyDown={handleKeyDown}
            onBlur={() => {
              window.setTimeout(() => setOpen(false), 120);
            }}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={`${uid}-lb`}
            aria-label={ariaLabel}
            placeholder={placeholder}
            spellCheck={false}
            autoComplete="off"
            className="f3-u451-ta"
          />
        </div>

        <div className="f3-u451-ft">
          <button
            type="button"
            className="f3-u451-at"
            aria-label="Nhắc tên thành viên (@)"
            title="@ Mention"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleInsertAt}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="3.7" />
              <path d="M15.7 12v1.3a2.5 2.5 0 0 0 5 0V12a8.7 8.7 0 1 0-3.4 6.9" />
            </svg>
          </button>

          <button
            type="button"
            onClick={handleSend}
            aria-label="Gửi bình luận"
            className={`f3-u451-send ${value.trim() ? 'is-on' : ''}`}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 19V5.5M6 11l6-6 6 6" />
            </svg>
          </button>
        </div>
      </div>

      {/* Floating @mention spring popover */}
      <div
        className="f3-u451-pop"
        onMouseDown={(e) => e.preventDefault()}
      >
        <i
          className="f3-u451-pill"
          aria-hidden="true"
          style={{ '--u451-py': `${activeIdx * ROW_H}px` } as React.CSSProperties}
        />
        <div id={`${uid}-lb`} className="f3-u451-lb" role="listbox" aria-label="Members">
          {filtered.map((person, idx) => (
            <div
              key={person.handle}
              role="option"
              aria-selected={idx === activeIdx}
              className="f3-u451-o"
              onPointerEnter={() => setActiveIdx(idx)}
              onClick={() => pickPerson(person)}
            >
              <span
                className="f3-u451-av"
                aria-hidden="true"
                style={{ '--u451-a': person.gradA, '--u451-b': person.gradB } as React.CSSProperties}
              >
                {person.handle.charAt(0).toUpperCase()}
              </span>
              <span className="f3-u451-nm">@{person.handle}</span>
              <span className="f3-u451-rl">{person.role}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
