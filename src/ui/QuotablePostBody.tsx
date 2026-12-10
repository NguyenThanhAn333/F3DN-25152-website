import React, { useEffect, useMemo, useRef, useState } from 'react';
import './quotable-post-u220.css';

interface QuotablePostBodyProps {
  text: string;
  isVi: boolean;
  onToast?: (msg: string) => void;
}

export const QuotablePostBody: React.FC<QuotablePostBodyProps> = ({ text, isVi, onToast }) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [highlighted, setHighlighted] = useState<Record<number, boolean>>({});
  const [tipPos, setTipPos] = useState<{ left: number; top: number } | null>(null);
  const [copiedOk, setCopiedOk] = useState(false);

  const sentences = useMemo(() => {
    const parts = text.match(/[^.!?\n]+[.!?\n]*/g);
    if (!parts || parts.length === 0) return [text];
    return parts.filter((s) => s.length > 0);
  }, [text]);

  useEffect(() => {
    if (selectedIdx === null) return undefined;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setSelectedIdx(null);
        setTipPos(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedIdx(null);
        setTipPos(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [selectedIdx]);

  const placeToolbar = (rect: DOMRect, idx: number) => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const r = wrap.getBoundingClientRect();
    const maxW = Math.max(120, r.width - 56);
    const left = Math.max(56, Math.min(maxW, rect.left + rect.width / 2 - r.left));
    const top = Math.max(10, rect.top - r.top);
    setTipPos({ left, top });
    setSelectedIdx(idx);
    setCopiedOk(false);
  };

  const activeText = selectedIdx !== null ? (sentences[selectedIdx] || '').trim() : '';

  const handleHighlight = () => {
    if (selectedIdx === null) return;
    setHighlighted((prev) => ({ ...prev, [selectedIdx]: !prev[selectedIdx] }));
    setSelectedIdx(null);
    setTipPos(null);
  };

  const handleCopy = () => {
    if (!activeText) return;
    navigator.clipboard?.writeText(`“${activeText}”`).catch(() => {});
    setCopiedOk(true);
    onToast?.(isVi ? 'Đã sao chép trích dẫn' : 'Quote copied');
    window.setTimeout(() => {
      setSelectedIdx(null);
      setTipPos(null);
    }, 650);
  };

  const handleShare = () => {
    if (!activeText) return;
    if (navigator.share) {
      navigator.share({ text: `“${activeText}”` }).catch(() => {});
      setSelectedIdx(null);
      setTipPos(null);
    } else {
      handleCopy();
    }
  };

  return (
    <div ref={wrapRef} className="f3-u220-wrap">
      <p
        className="f3-u220-p"
        onMouseUp={() => {
          const sel = window.getSelection?.();
          if (!sel || sel.isCollapsed || !wrapRef.current?.contains(sel.anchorNode)) return;
          const anchorEl =
            sel.anchorNode?.nodeType === 1
              ? (sel.anchorNode as HTMLElement)
              : sel.anchorNode?.parentElement;
          const span = anchorEl?.closest('[data-u220-idx]') as HTMLElement | null;
          if (!span) return;
          const idx = Number(span.getAttribute('data-u220-idx'));
          const rg = sel.getRangeAt(0);
          const rect = rg.getClientRects()[0] || rg.getBoundingClientRect();
          placeToolbar(rect, idx);
        }}
      >
        {sentences.map((s, idx) => (
          <span
            key={idx}
            data-u220-idx={idx}
            className={`f3-u220-s ${highlighted[idx] ? 'is-hl' : ''} ${
              selectedIdx === idx ? 'is-sel' : ''
            }`}
            onClick={(e) => {
              e.stopPropagation();
              const sel = window.getSelection?.();
              if (sel && !sel.isCollapsed && wrapRef.current?.contains(sel.anchorNode)) return;
              if (selectedIdx === idx) {
                setSelectedIdx(null);
                setTipPos(null);
                return;
              }
              const rs = e.currentTarget.getClientRects();
              placeToolbar(rs[0] || e.currentTarget.getBoundingClientRect(), idx);
            }}
          >
            {s}
          </span>
        ))}
      </p>

      <div
        className={`f3-u220-tip ${selectedIdx !== null && tipPos ? 'is-on' : ''}`}
        style={tipPos ? { left: `${tipPos.left}px`, top: `${tipPos.top}px` } : undefined}
        role="toolbar"
        aria-label={isVi ? 'Công cụ trích dẫn' : 'Quote tools'}
      >
        <button
          type="button"
          aria-label={isVi ? 'Đánh dấu nổi bật' : 'Highlight'}
          title={isVi ? 'Highlight' : 'Highlight'}
          onClick={handleHighlight}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M9.5 2.5l4 4-6 6H3.5v-4z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path d="M2 14.5h12" stroke="#FDE047" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>

        <button
          type="button"
          aria-label={isVi ? 'Sao chép trích dẫn' : 'Copy quote'}
          title={isVi ? 'Sao chép' : 'Copy'}
          onClick={handleCopy}
        >
          {copiedOk ? (
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M3 8.5l3.2 3.2L13 5"
                fill="none"
                stroke="#4ADE80"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <rect
                x="5"
                y="5"
                width="8.5"
                height="8.5"
                rx="2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <path
                d="M10.5 3.2V3a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              />
            </svg>
          )}
        </button>

        <button
          type="button"
          aria-label={isVi ? 'Chia sẻ trích dẫn' : 'Share quote'}
          title={isVi ? 'Chia sẻ' : 'Share'}
          onClick={handleShare}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M8 10V2.5M5 5.5l3-3 3 3M3 9v3.5A1.5 1.5 0 0 0 4.5 14h7a1.5 1.5 0 0 0 1.5-1.5V9"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </div>
  );
};
