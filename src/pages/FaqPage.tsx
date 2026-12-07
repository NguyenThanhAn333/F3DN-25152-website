import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';

export const FaqPage: React.FC = () => {
  const { content, navigate } = useAppStore();
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const page = content.faqPage;

  return (
    <section className="min-h-[82vh] py-28 sm:py-32">
      <div className="f3-container max-w-3xl space-y-10">
        <Reveal className="space-y-3 text-center">
          <p className="f3-eyebrow m-0">{page.eyebrow}</p>
          <h1 className="f3-display m-0" style={{ fontSize: 'var(--text-3xl)' }}>
            {page.title}
          </h1>
          <p className="text-base m-0" style={{ color: 'var(--fg-muted)' }}>
            {page.subtitle}
          </p>
        </Reveal>

        <div className="space-y-3">
          {page.items.map((item, idx) => {
            const open = openIdx === idx;
            return (
              <Reveal key={idx} delay={idx * 0.05}>
                <div className="f3-surface rounded-2xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenIdx(open ? null : idx)}
                    aria-expanded={open}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 border-0 bg-transparent text-left cursor-pointer"
                    style={{ color: 'var(--fg)' }}
                  >
                    <span className="font-semibold text-base">{item.q}</span>
                    <span className="font-mono text-lg shrink-0" style={{ color: 'var(--accent)' }}>
                      {open ? '−' : '+'}
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden"
                      >
                        <p
                          className="px-5 pb-5 pt-0 m-0 text-sm sm:text-base leading-relaxed"
                          style={{ color: 'var(--fg-muted)' }}
                        >
                          {item.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </Reveal>
            );
          })}
        </div>

        <div className="text-center pt-2">
          <button
            type="button"
            onClick={() => navigate('home', 'contact')}
            className="f3-btn f3-btn-primary"
          >
            {content.nav.contact}
          </button>
        </div>
      </div>
    </section>
  );
};
