import React, { useRef, useState } from 'react';

interface TagChipsInputProps {
  tags: string[];
  onChange: (next: string[]) => void;
  suggestions: string[];
  max?: number;
  label?: string;
  placeholder?: string;
  isVi?: boolean;
}

const PALETTE = ['#8BA3C5', '#4F8EF7', '#10B981', '#D6731E', '#7B61FF', '#E0457B'];

function colorOf(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) {
    h = (h * 31 + s.charCodeAt(i)) >>> 0;
  }
  return PALETTE[h % PALETTE.length];
}

// Lucian UX/UI Prompt #029 — Animated Tag Chips Input with Spring Pop, Arm-on-Backspace & Suggestions
export const TagChipsInput: React.FC<TagChipsInputProps> = ({
  tags,
  onChange,
  suggestions,
  max = 6,
  label,
  placeholder,
  isVi = true,
}) => {
  const [draft, setDraft] = useState('');
  const [armedTag, setArmedTag] = useState<string | null>(null);
  const [exitingTag, setExitingTag] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; warn: boolean }>({ text: '', warn: false });
  const [shakeTick, setShakeTick] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<number>(0);

  const say = (text: string, warn = false) => {
    setMsg({ text, warn });
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setMsg({ text: '', warn: false });
    }, 1800);
  };

  const addTag = (raw: string): boolean => {
    const v = raw.trim().replace(/^#/, '');
    if (!v) return false;
    if (tags.length >= max) {
      say(isVi ? `Tối đa ${max} thẻ cho mỗi bài viết` : `You can add up to ${max} tags`, true);
      setShakeTick((n) => n + 1);
      return false;
    }
    if (tags.some((t) => t.toLowerCase() === v.toLowerCase())) {
      say(isVi ? `Thẻ #${v} đã tồn tại` : `That tag already exists`, true);
      return false;
    }
    setArmedTag(null);
    onChange([...tags, v]);
    say(isVi ? `Đã thêm #${v}` : `Added #${v}`);
    return true;
  };

  const removeTag = (val: string) => {
    if (exitingTag === val) return;
    setExitingTag(val);
    setArmedTag(null);
    say(isVi ? `Đã xoá #${val}` : `Removed #${val}`);
    window.setTimeout(() => {
      onChange(tags.filter((t) => t !== val));
      setExitingTag((curr) => (curr === val ? null : curr));
    }, 240);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (addTag(draft)) setDraft('');
    } else if (e.key === 'Backspace' && !draft) {
      const last = tags[tags.length - 1];
      if (!last) return;
      if (armedTag === last) {
        removeTag(last);
      } else {
        setArmedTag(last);
      }
    } else {
      setArmedTag(null);
    }
  };

  return (
    <div className="f3-u029">
      <div className="f3-u029-head">
        <b>{label ?? (isVi ? 'Thẻ bài viết' : 'Post tags')}</b>
        <span className={`f3-u029-n ${tags.length >= max ? 'full' : ''}`}>
          {tags.length} / {max}
        </span>
      </div>

      <div
        key={shakeTick > 0 ? `shake-${shakeTick}` : 'steady'}
        className={`f3-u029-field ${shakeTick > 0 ? 'shake' : ''}`}
        onClick={(e) => {
          if (e.target === e.currentTarget) inputRef.current?.focus();
        }}
      >
        {tags.map((tag) => (
          <span
            key={tag}
            className={`f3-u029-tag ${exitingTag === tag ? 'out' : ''} ${armedTag === tag ? 'armed' : ''}`}
            style={{ ['--c' as string]: colorOf(tag) }}
          >
            <span>#{tag}</span>
            <button
              type="button"
              className="f3-u029-x"
              aria-label={isVi ? `Xoá thẻ ${tag}` : `Remove tag ${tag}`}
              onClick={() => {
                removeTag(tag);
                inputRef.current?.focus();
              }}
            >
              <svg viewBox="0 0 10 10" aria-hidden="true">
                <path d="M2 2l6 6M8 2L2 8" />
              </svg>
            </button>
          </span>
        ))}

        <input
          ref={inputRef}
          className="f3-u029-in"
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => setArmedTag(null)}
          placeholder={placeholder ?? (isVi ? 'Nhập thẻ, bấm Enter...' : 'Type a tag, press Enter...')}
          aria-label={isVi ? 'Thêm thẻ' : 'Add tag'}
          autoComplete="off"
        />
      </div>

      <p className={`f3-u029-msg ${msg.warn ? 'warn' : ''}`} aria-live="polite">
        {msg.text}
      </p>

      <div className="f3-u029-sg-row" role="group" aria-label={isVi ? 'Thẻ gợi ý' : 'Suggested tags'}>
        {suggestions.map((sg) => {
          const used = tags.some((t) => t.toLowerCase() === sg.toLowerCase());
          return (
            <button
              key={sg}
              type="button"
              className={`f3-u029-sg ${used ? 'used' : ''}`}
              aria-label={isVi ? `Thêm thẻ ${sg}` : `Add tag ${sg}`}
              onClick={() => addTag(sg)}
            >
              <svg viewBox="0 0 12 12" aria-hidden="true">
                <path d="M6 2v8M2 6h8" />
              </svg>
              <span>{sg}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
