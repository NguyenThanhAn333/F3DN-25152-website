import React, { useRef, useState } from 'react';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';
import { QuickAiPromptCard } from '../ui/QuickAiPromptCard';

export const FaqPage: React.FC = () => {
  const { content } = useAppStore();
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const page = content.faqPage;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const n = page.items.length;
    let next: number | null = null;
    if (e.key === 'ArrowDown') next = (idx + 1) % n;
    else if (e.key === 'ArrowUp') next = (idx - 1 + n) % n;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = n - 1;
    if (next !== null) {
      e.preventDefault();
      btnRefs.current[next]?.focus();
    }
  };

  return (
    <section id="faq" className="py-24 sm:py-28 scroll-mt-20">
      <div className="f3-container max-w-6xl">
        <div className="f3-stage-panel">
        {/* Editorial Left-Aligned Display Heading + Full-Width Hairline */}
        <Reveal className="pb-7 mb-10 border-b" style={{ borderColor: 'var(--line)' }}>
          <h1
            className="f3-display"
            style={{
              fontSize: 'clamp(36px, 4.6vw, 56px)',
              lineHeight: 1.08,
              color: 'var(--fg)',
            }}
          >
            {page.title}
          </h1>
        </Reveal>

        {/* 2-Column Editorial Layout: Left Hairline Accordion + Right Community Card */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_350px] gap-10 lg:gap-14 items-start">
          {/* Left: Minimalist Hairline Accordion */}
          <Reveal delay={0.05}>
            <ul className="f3-u424-ls">
              {page.items.map((item, idx) => {
                const isOpen = openIdx === idx;
                const qId = `f3-faq-q-${idx}`;
                const aId = `f3-faq-a-${idx}`;
                return (
                  <li key={idx} className={`f3-u424-it ${isOpen ? 'open' : ''}`}>
                    <button
                      ref={(el) => {
                        btnRefs.current[idx] = el;
                      }}
                      id={qId}
                      type="button"
                      className="f3-u424-q"
                      aria-expanded={isOpen}
                      aria-controls={aId}
                      onClick={() => setOpenIdx(isOpen ? null : idx)}
                      onKeyDown={(e) => handleKeyDown(e, idx)}
                    >
                      <span>{item.q}</span>
                      <span className="f3-u424-chev" aria-hidden="true">
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M4 6l4 4 4-4" />
                        </svg>
                      </span>
                    </button>
                    <div
                      id={aId}
                      className="f3-u424-a"
                      role="region"
                      aria-labelledby={qId}
                    >
                      <div>
                        <p>{item.a}</p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Reveal>

          {/* Right: Inline Lucian #233 Quick FTC AI Card */}
          <Reveal delay={0.12} className="lg:sticky lg:top-24">
            <QuickAiPromptCard />
          </Reveal>
        </div>
        </div>
      </div>
    </section>
  );
};
