import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ASSET_BASE } from '../data/content';

const INTRO_SESSION_KEY = 'f3dn_intro_seen_v1';

interface BrandIntroOverlayProps {
  isVi: boolean;
}

export const BrandIntroOverlay: React.FC<BrandIntroOverlayProps> = ({ isVi }) => {
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
      return window.sessionStorage.getItem(INTRO_SESSION_KEY) !== '1';
    } catch {
      return false;
    }
  });

  const dismiss = () => {
    setVisible(false);
    try {
      window.sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!visible) return undefined;
    const timer = window.setTimeout(dismiss, 1650);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        dismiss();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [visible]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-label="F3DN Brand Intro"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
          onClick={dismiss}
          className="fixed inset-0 z-[200] flex flex-col items-center justify-center px-6 cursor-pointer select-none"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(35, 58, 96, 0.96) 0%, rgba(2, 14, 38, 0.99) 70%)',
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.86, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center gap-4"
          >
            <div
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl overflow-hidden border-2 shadow-2xl"
              style={{
                borderColor: 'rgba(139, 163, 197, 0.55)',
                boxShadow: '0 0 48px rgba(99, 102, 241, 0.35)',
              }}
            >
              <img
                src={`${ASSET_BASE}/F3DN%20logo.jpg`}
                alt="F3DN #25152"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="space-y-1">
              <p className="font-mono text-xs tracking-[0.28em] uppercase text-[#8ba3c5]">
                FIRST TECH CHALLENGE · #25152
              </p>
              <h2 className="f3-display text-4xl sm:text-5xl text-[#f0ecdd] tracking-tight">
                FPT 3 Đà Nẵng
              </h2>
            </div>

            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 1.25, ease: [0.16, 1, 0.3, 1] }}
              className="h-0.5 w-44 rounded-full origin-left"
              style={{ background: 'linear-gradient(90deg, #60a5fa, #f0ecdd)' }}
            />
          </motion.div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              dismiss();
            }}
            className="mt-8 px-4 py-1.5 rounded-full text-xs font-mono border cursor-pointer transition hover:bg-white/15"
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              borderColor: 'rgba(255, 255, 255, 0.22)',
              color: 'rgba(240, 236, 221, 0.85)',
            }}
          >
            {isVi ? 'Bỏ qua →' : 'Skip →'}
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
