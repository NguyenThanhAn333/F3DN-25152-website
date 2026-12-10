import React, { useId, useRef, useState } from 'react';
import './composer-toolbar-u076.css';

interface ComposerFormattingToolbarProps {
  isVi: boolean;
  onFormat: (kind: 'bold' | 'italic' | 'inline-code' | 'link' | 'list' | 'clear') => void;
  showFiles: boolean;
  filesCount: number;
  onToggleFiles: () => void;
  showCode: boolean;
  hasCode: boolean;
  onToggleCode: () => void;
  showTags: boolean;
  onToggleTags: () => void;
  showEmoji: boolean;
  onToggleEmoji: () => void;
}

export const ComposerFormattingToolbar: React.FC<ComposerFormattingToolbarProps> = ({
  isVi,
  onFormat,
  showFiles,
  filesCount,
  onToggleFiles,
  showCode,
  hasCode,
  onToggleCode,
  showTags,
  onToggleTags,
  showEmoji,
  onToggleEmoji,
}) => {
  const uid = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const showTimerRef = useRef<number>(0);
  const hideTimerRef = useRef<number>(0);
  const coolTimerRef = useRef<number>(0);
  const warmRef = useRef(false);

  const [tip, setTip] = useState<{
    on: boolean;
    glide: boolean;
    label: string;
    kbd: string;
    x: number;
    y: number;
    ax: number;
  }>({ on: false, glide: false, label: '', kbd: '', x: 0, y: 0, ax: 16 });

  const placeTip = (btn: HTMLButtonElement, label: string, kbd: string, glide: boolean) => {
    const wrap = wrapRef.current;
    const tipEl = tipRef.current;
    if (!wrap || !tipEl) return;

    const bx = btn.offsetLeft;
    const by = btn.offsetTop;
    const w = tipEl.offsetWidth || 100;
    const h = tipEl.offsetHeight || 30;
    const cx = bx + btn.offsetWidth / 2;
    const x = Math.max(4, Math.min(wrap.clientWidth - w - 4, cx - w / 2));
    const y = by - h - 9;

    setTip({
      on: true,
      glide,
      label,
      kbd,
      x,
      y,
      ax: Math.max(10, Math.min(w - 10, cx - x)),
    });
  };

  const showFor = (btn: HTMLButtonElement, label: string, kbd: string) => {
    window.clearTimeout(hideTimerRef.current);
    window.clearTimeout(coolTimerRef.current);
    window.clearTimeout(showTimerRef.current);

    const run = () => {
      const wasOn = tip.on;
      setTip((prev) => ({ ...prev, label, kbd }));
      window.requestAnimationFrame(() => placeTip(btn, label, kbd, wasOn));
      warmRef.current = true;
    };

    if (warmRef.current) {
      run();
    } else {
      showTimerRef.current = window.setTimeout(run, 320);
    }
  };

  const hideTip = (immediate = false) => {
    window.clearTimeout(showTimerRef.current);
    const run = () => {
      setTip((prev) => ({ ...prev, on: false }));
      coolTimerRef.current = window.setTimeout(() => {
        warmRef.current = false;
      }, 280);
    };
    if (immediate) run();
    else hideTimerRef.current = window.setTimeout(run, 80);
  };

  const bindBtn = (label: string, kbd: string) => ({
    onPointerEnter: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === 'mouse') showFor(e.currentTarget, label, kbd);
    },
    onPointerLeave: () => hideTip(false),
    onFocus: (e: React.FocusEvent<HTMLButtonElement>) => {
      if (e.currentTarget.matches(':focus-visible')) {
        warmRef.current = true;
        showFor(e.currentTarget, label, kbd);
      }
    },
    onBlur: () => hideTip(false),
    'aria-label': label,
    'aria-describedby': tip.on && tip.label === label ? uid : undefined,
  });

  return (
    <div ref={wrapRef} className="f3-u076-wrap pt-1">
      <div className="f3-u076-bar" role="toolbar" aria-label={isVi ? 'Công cụ định dạng' : 'Formatting toolbar'}>
        <button
          type="button"
          className="f3-u076-b"
          {...bindBtn(isVi ? 'In đậm' : 'Bold', '⌘B')}
          onClick={() => {
            onFormat('bold');
            hideTip(true);
          }}
        >
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <path d="M5 3.5h5a3 3 0 0 1 0 6H5zM5 9.5h6a3 3 0 0 1 0 6H5z" />
          </svg>
        </button>

        <button
          type="button"
          className="f3-u076-b"
          {...bindBtn(isVi ? 'In nghiêng' : 'Italic', '⌘I')}
          onClick={() => {
            onFormat('italic');
            hideTip(true);
          }}
        >
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <path d="M11 3.5H7.5M10.5 14.5H7M10 3.5l-2 11" />
          </svg>
        </button>

        <button
          type="button"
          className="f3-u076-b"
          {...bindBtn(isVi ? 'Chèn liên kết' : 'Insert link', '⌘K')}
          onClick={() => {
            onFormat('link');
            hideTip(true);
          }}
        >
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <path d="M7.5 10.5l3-3M8 5.5l1-1a3 3 0 0 1 4.5 4.5l-1 1M10 12.5l-1 1A3 3 0 0 1 4.5 9l1-1" />
          </svg>
        </button>

        <button
          type="button"
          className="f3-u076-b"
          {...bindBtn(isVi ? 'Danh sách' : 'Bullet list', '')}
          onClick={() => {
            onFormat('list');
            hideTip(true);
          }}
        >
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <path d="M7 5h8M7 9h8M7 13h8M3.5 5h.01M3.5 9h.01M3.5 13h.01" />
          </svg>
        </button>

        <button
          type="button"
          className="f3-u076-b"
          {...bindBtn(isVi ? 'Xóa định dạng' : 'Clear formatting', '⌘\\')}
          onClick={() => {
            onFormat('clear');
            hideTip(true);
          }}
        >
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <path d="M4 4h10M9 4l-2.5 10M11 11l4 4M15 11l-4 4" />
          </svg>
        </button>

        <span className="f3-u076-sep" aria-hidden="true" />

        <button
          type="button"
          className="f3-u076-b"
          aria-pressed={showFiles || filesCount > 0}
          {...bindBtn(
            isVi ? `Đính kèm ảnh / tệp${filesCount ? ` (${filesCount})` : ''}` : `Attach files${filesCount ? ` (${filesCount})` : ''}`,
            '⌘⇧A'
          )}
          onClick={() => {
            onToggleFiles();
            hideTip(true);
          }}
        >
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <path d="M14.5 8.5l-5.6 5.6a3.5 3.5 0 0 1-5-5L9.5 3.5a2.3 2.3 0 0 1 3.3 3.3l-5.6 5.6a1.2 1.2 0 0 1-1.7-1.7L10.5 5.7" />
          </svg>
        </button>

        <button
          type="button"
          className="f3-u076-b"
          aria-pressed={showCode || hasCode}
          {...bindBtn(isVi ? 'Khối mã nguồn' : 'Code block', '</>')}
          onClick={() => {
            onToggleCode();
            hideTip(true);
          }}
        >
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <path d="m11.5 5 3.5 4-3.5 4M6.5 5 3 9l3.5 4" />
          </svg>
        </button>

        <button
          type="button"
          className="f3-u076-b"
          aria-pressed={showTags}
          {...bindBtn(isVi ? 'Thẻ chủ đề' : 'Topic tags', '#')}
          onClick={() => {
            onToggleTags();
            hideTip(true);
          }}
        >
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <path d="M3.5 6.8h11M3.5 11.2h11M7.5 3 6 15M12 3l-1.5 12" />
          </svg>
        </button>

        <button
          type="button"
          className="f3-u076-b"
          aria-pressed={showEmoji}
          {...bindBtn('Emoji', '⌘E')}
          onClick={() => {
            onToggleEmoji();
            hideTip(true);
          }}
        >
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <circle cx="9" cy="9" r="6.5" />
            <path d="M6.5 10.5a3 3 0 0 0 5 0M7 7h.01M11 7h.01" />
          </svg>
        </button>
      </div>

      {/* Gliding Spring Tooltip */}
      <div
        ref={tipRef}
        id={uid}
        role="tooltip"
        className={`f3-u076-tip ${tip.on ? 'is-on' : ''} ${tip.glide ? 'is-glide' : ''}`}
        style={
          {
            '--x': `${tip.x}px`,
            '--y': `${tip.y}px`,
          } as React.CSSProperties
        }
      >
        <div className="f3-u076-box">
          <span>{tip.label}</span>
          <kbd>{tip.kbd}</kbd>
        </div>
        <i className="f3-u076-arr" style={{ '--ax': `${tip.ax}px` } as React.CSSProperties} />
      </div>
    </div>
  );
};
