import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { ToastItem } from '../types';
import { useAppStore } from '../store/appStore';

const ToastRow: React.FC<{ toast: ToastItem; onDismiss: (id: string) => void }> = ({
  toast,
  onDismiss,
}) => {
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(toast.id), 4000);
    return () => window.clearTimeout(timer);
  }, [toast.id, onDismiss]);

  const accentVar =
    toast.type === 'success'
      ? 'var(--green)'
      : toast.type === 'warning'
        ? 'var(--amber)'
        : toast.type === 'error'
          ? 'var(--danger)'
          : 'var(--accent)';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 14, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.96 }}
      transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
      role="status"
      aria-live="polite"
      className="pointer-events-auto relative flex w-full max-w-[350px] items-start gap-3 overflow-hidden rounded-xl border px-4 py-3"
      style={{
        backgroundColor: 'var(--bg-raised)',
        borderColor: 'var(--line-strong)',
        boxShadow: 'var(--shadow-2)',
      }}
    >
      <span
        aria-hidden="true"
        className="absolute top-0 bottom-0 left-0 w-[3px]"
        style={{ backgroundColor: accentVar }}
      />
      <div className="min-w-0 flex-1 pl-1">
        <p className="m-0 text-sm font-semibold" style={{ color: 'var(--fg)' }}>
          {toast.title}
        </p>
        {toast.message ? (
          <p className="mt-0.5 mb-0 text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
            {toast.message}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Close"
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-0 bg-transparent cursor-pointer"
        style={{ color: 'var(--fg-faint)' }}
      >
        ×
      </button>
    </motion.div>
  );
};

export const ToastStack: React.FC = () => {
  const { toasts, dismissToast } = useAppStore();

  return (
    <div
      aria-label="Notifications"
      className="pointer-events-none fixed right-4 bottom-4 z-[95] flex w-[calc(100%-2rem)] max-w-[350px] flex-col gap-2.5 sm:right-6 sm:bottom-6"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <ToastRow key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </AnimatePresence>
    </div>
  );
};
