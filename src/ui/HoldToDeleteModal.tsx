import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './hold-to-delete-u003.css';

interface HoldToDeleteModalProps {
  open: boolean;
  isVi: boolean;
  badgeText?: string;
  title: string;
  subtitle: string;
  onConfirmDelete: () => void;
  onUndoDelete: () => void;
  onClose: (committed: boolean) => void;
}

const HOLD_MS = 1200;

export const HoldToDeleteModal: React.FC<HoldToDeleteModalProps> = ({
  open,
  isVi,
  badgeText = 'POST',
  title,
  subtitle,
  onConfirmDelete,
  onUndoDelete,
  onClose,
}) => {
  const btnRef = useRef<HTMLButtonElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  const [holding, setHolding] = useState(false);
  const [deleted, setDeleted] = useState(false);

  const stateRef = useRef({
    p: 0,
    raf: 0,
    last: 0,
    holding: false,
    finished: false,
  });

  useEffect(() => {
    if (!open) {
      window.cancelAnimationFrame(stateRef.current.raf);
      stateRef.current = { p: 0, raf: 0, last: 0, holding: false, finished: false };
      setHolding(false);
      setDeleted(false);
      return undefined;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose(stateRef.current.finished);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.cancelAnimationFrame(stateRef.current.raf);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const reduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const setProgress = (v: number) => {
    stateRef.current.p = v;
    btnRef.current?.style.setProperty('--p', v.toFixed(4));
  };

  const tick = (now: number) => {
    const st = stateRef.current;
    const dt = now - (st.last || now);
    st.last = now;

    if (st.holding) {
      setProgress(Math.min(1, st.p + dt / HOLD_MS));
    } else {
      setProgress(Math.max(0, st.p - dt / (HOLD_MS / 2.4)));
    }

    btnRef.current?.style.setProperty(
      '--shake',
      st.holding && st.p > 0.55 && !reduced ? 'running' : 'paused'
    );

    if (st.p >= 1 && st.holding) {
      st.holding = false;
      st.finished = true;
      st.raf = 0;
      st.last = 0;
      setHolding(false);
      setDeleted(true);
      onConfirmDelete();
      window.requestAnimationFrame(() => undoRef.current?.focus({ preventScroll: true }));
      return;
    }

    if (st.holding || st.p > 0) {
      st.raf = window.requestAnimationFrame(tick);
    } else {
      st.raf = 0;
      st.last = 0;
    }
  };

  const startHold = () => {
    const st = stateRef.current;
    if (st.finished) return;
    st.holding = true;
    setHolding(true);
    if (!st.raf) {
      st.last = 0;
      st.raf = window.requestAnimationFrame(tick);
    }
  };

  const stopHold = () => {
    const st = stateRef.current;
    st.holding = false;
    setHolding(false);
    if (!st.raf && st.p > 0) {
      st.raf = window.requestAnimationFrame(tick);
    }
  };

  const handleUndo = () => {
    const st = stateRef.current;
    st.finished = false;
    setProgress(0);
    setDeleted(false);
    onUndoDelete();
    window.requestAnimationFrame(() => btnRef.current?.focus({ preventScroll: true }));
  };

  return createPortal(
    <div
      className="f3-u003-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'Xác nhận xoá bài viết' : 'Confirm thread deletion'}
      data-lenis-prevent
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose(stateRef.current.finished);
        }
      }}
    >
      <div className="f3-u003-dialog">
        <div className="f3-u003-head">
          <h3>{isVi ? 'Xác nhận xoá bài viết' : 'Confirm deletion'}</h3>
          <button
            type="button"
            className="f3-u003-close"
            aria-label={isVi ? 'Đóng' : 'Close'}
            onClick={() => onClose(stateRef.current.finished)}
          >
            ×
          </button>
        </div>

        <div className={`f3-u003-file ${deleted ? 'is-gone' : ''}`}>
          <span className="f3-u003-ic" data-ext={badgeText} aria-hidden="true" />
          <span className="f3-u003-file-tx">
            <b>{title}</b>
            <small>{subtitle}</small>
          </span>
        </div>

        <div className="f3-u003-row">
          <button
            ref={btnRef}
            type="button"
            className={`f3-u003-btn ${holding ? 'is-holding' : ''} ${deleted ? 'is-gone' : ''}`}
            tabIndex={deleted ? -1 : 0}
            aria-label={isVi ? `Nhấn giữ để xoá ${title}` : `Hold to delete ${title}`}
            onPointerDown={(e) => {
              if (e.button === 0) {
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
                startHold();
              }
            }}
            onPointerUp={stopHold}
            onPointerCancel={stopHold}
            onLostPointerCapture={stopHold}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                if (!e.repeat) startHold();
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') stopHold();
            }}
            onBlur={stopHold}
            onClick={(e) => e.preventDefault()}
          >
            <span className="f3-u003-lab">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4.5 7h15M9.5 7V4.8h5V7M7 7l.8 12.2h8.4L17 7" />
              </svg>
              {isVi ? 'Nhấn giữ để xoá' : 'Hold to delete'}
            </span>
            <span className="f3-u003-lab f3-u003-fill" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M4.5 7h15M9.5 7V4.8h5V7M7 7l.8 12.2h8.4L17 7" />
              </svg>
              {isVi ? 'Nhấn giữ để xoá' : 'Hold to delete'}
            </span>
          </button>

          <div className={`f3-u003-done ${deleted ? 'is-on' : ''}`} role="status">
            <span>{isVi ? 'Đã xoá bài viết' : 'Thread deleted'}</span>
            <button
              ref={undoRef}
              type="button"
              className="f3-u003-undo"
              onClick={handleUndo}
            >
              {isVi ? 'Hoàn tác' : 'Undo'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
