import React, { useEffect, useRef, useState } from 'react';
import type { ToastItem } from '../types';
import { useAppStore } from '../store/appStore';
import './toast-stack-u435.css';

const TOAST_LIFE_MS = 4500;
const TOAST_H = 58;
const TOAST_GAP = 8;
const MAX_VISIBLE = 3;

interface ToastCardProps {
  toast: ToastItem;
  stackIndex: number; // 0 = frontmost
  expanded: boolean;
  paused: boolean;
  onDismiss: (id: string) => void;
}

const ToastCard: React.FC<ToastCardProps> = ({
  toast,
  stackIndex,
  expanded,
  paused,
  onDismiss,
}) => {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leavingDir, setLeavingDir] = useState<number | null>(null);
  const remainingRef = useRef(TOAST_LIFE_MS);
  const startedAtRef = useRef(Date.now());
  const dragStartRef = useRef(0);
  const samplesRef = useRef<Array<[number, number]>>([]);

  useEffect(() => {
    if (paused || leavingDir !== null) return undefined;
    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      onDismiss(toast.id);
    }, Math.max(300, remainingRef.current));
    return () => {
      window.clearTimeout(timer);
      remainingRef.current = Math.max(300, remainingRef.current - (Date.now() - startedAtRef.current));
    };
  }, [paused, leavingDir, toast.id, onDismiss]);

  const dismissWithSwipe = (dir: number) => {
    setLeavingDir(dir);
    window.setTimeout(() => onDismiss(toast.id), 190);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    setDragging(true);
    dragStartRef.current = e.clientX;
    samplesRef.current = [[e.clientX, e.timeStamp]];
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const nextDx = e.clientX - dragStartRef.current;
    setDx(nextDx);
    samplesRef.current.push([e.clientX, e.timeStamp]);
    if (samplesRef.current.length > 5) samplesRef.current.shift();
  };

  const handlePointerEnd = () => {
    if (!dragging) return;
    setDragging(false);
    const list = samplesRef.current;
    const a = list[0];
    const b = list[list.length - 1];
    const v = b && a && b[1] > a[1] ? (b[0] - a[0]) / (b[1] - a[1]) : 0;
    if (Math.abs(dx) > 80 || Math.abs(v) > 0.6) {
      dismissWithSwipe((Math.abs(v) > 0.6 ? v : dx) > 0 ? 1 : -1);
      return;
    }
    setDx(0);
  };

  const y = expanded ? -stackIndex * (TOAST_H + TOAST_GAP) : -stackIndex * 11;
  const s = expanded ? 1 : Math.max(0.84, 1 - stackIndex * 0.055);
  const visibleOpacity =
    leavingDir !== null
      ? 0
      : stackIndex < MAX_VISIBLE
        ? Math.max(0.35, 1 - Math.abs(dx) / 320)
        : 0;
  const xOffset = leavingDir !== null ? leavingDir * 340 : dx;

  const barColor =
    toast.type === 'success'
      ? 'var(--green, #10b981)'
      : toast.type === 'warning'
        ? 'var(--amber, #f59e0b)'
        : toast.type === 'error'
          ? 'var(--danger, #ef4444)'
          : 'var(--accent, #3b82f6)';

  return (
    <div
      role="status"
      aria-live="polite"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      className={`f3-u435-t${dragging ? ' is-drag' : ''}${!expanded && stackIndex > 0 ? ' is-back' : ''}`}
      style={
        {
          '--x': `${xOffset.toFixed(1)}px`,
          '--y': `${y}px`,
          '--s': s.toFixed(3),
          '--o': visibleOpacity.toFixed(2),
          zIndex: 20 - stackIndex,
        } as React.CSSProperties
      }
    >
      <span className="f3-u435-ic" aria-hidden="true">
        <span className={`is-${toast.type}`}>
          {toast.type === 'success' ? (
            <svg viewBox="0 0 24 24">
              <path d="m6 12.5 4 4 8-9" />
            </svg>
          ) : toast.type === 'error' ? (
            <svg viewBox="0 0 24 24">
              <path d="M7 7l10 10M17 7L7 17" />
            </svg>
          ) : toast.type === 'warning' ? (
            <svg viewBox="0 0 24 24">
              <path d="M12 7v6M12 17h.01" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24">
              <path d="M12 11v6M12 7h.01" />
            </svg>
          )}
        </span>
      </span>

      <span className="f3-u435-tx">
        <b>{toast.title}</b>
        {toast.message ? <small>{toast.message}</small> : null}
      </span>

      <button
        type="button"
        className="f3-u435-x"
        aria-label="Close"
        onClick={() => onDismiss(toast.id)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>

      <span className="f3-u435-pb" aria-hidden="true">
        <i
          style={{
            background: barColor,
            animationDuration: `${TOAST_LIFE_MS}ms`,
          }}
        />
      </span>
    </div>
  );
};

export const ToastStack: React.FC = () => {
  const { toasts, dismissToast } = useAppStore();
  const [expanded, setExpanded] = useState(false);
  const leaveTimerRef = useRef<number>(0);

  if (toasts.length === 0) return null;

  const visibleCount = Math.min(toasts.length, MAX_VISIBLE);
  const regionHeight = expanded && visibleCount > 1
    ? visibleCount * TOAST_H + (visibleCount - 1) * TOAST_GAP
    : TOAST_H + 20;

  return (
    <section
      aria-label="Notifications"
      className={`f3-u435-rg${expanded ? ' is-paused' : ''}`}
      style={{ height: `${regionHeight}px` }}
      onPointerEnter={() => {
        window.clearTimeout(leaveTimerRef.current);
        setExpanded(true);
      }}
      onPointerLeave={() => {
        window.clearTimeout(leaveTimerRef.current);
        leaveTimerRef.current = window.setTimeout(() => setExpanded(false), 120);
      }}
      onFocus={() => setExpanded(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setExpanded(false);
        }
      }}
    >
      {toasts.map((toast, idx) => {
        const stackIndex = toasts.length - 1 - idx;
        return (
          <ToastCard
            key={toast.id}
            toast={toast}
            stackIndex={stackIndex}
            expanded={expanded}
            paused={expanded}
            onDismiss={dismissToast}
          />
        );
      })}
    </section>
  );
};
