import React, { useRef, useState } from 'react';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';
import { QuickAiPromptCard } from '../ui/QuickAiPromptCard';

export const FaqPage: React.FC = () => {
  const { content, lang, navigate } = useAppStore();
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const page = content.faqPage;
  const isVi = lang === 'Vietnamese';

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
            className="f3-display m-0"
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

          {/* Right: Inline Lucian #233 Quick FTC AI Card + Community CTA */}
          <Reveal delay={0.12} className="lg:sticky lg:top-24 space-y-5">
            <QuickAiPromptCard />
            <aside className="f3-faq-card space-y-5">
              <h2
                className="f3-display m-0"
                style={{
                  fontSize: 'clamp(26px, 2.4vw, 34px)',
                  lineHeight: 1.18,
                  color: 'var(--fg)',
                }}
              >
                {isVi
                  ? 'Hỏi đáp, Thảo luận & Cộng đồng F3DN'
                  : 'Q&A, Threads & F3DN Community'}
              </h2>
              <p
                className="m-0 text-sm leading-relaxed"
                style={{ color: 'var(--fg-muted)' }}
              >
                {isVi
                  ? 'Không gian trao đổi của cộng đồng robotics FPT 3 Da Nang tích hợp kiểm duyệt AI, đồng bộ thời gian thực và kết nối trực tiếp cùng đội tuyển FTC #25152.'
                  : 'The FPT 3 Da Nang robotics community hub featuring AI moderation, real-time sync, and direct Q&A with FTC Team #25152.'}
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate('community')}
                  className="inline-flex items-center justify-center rounded-full px-6 py-2.5 text-sm font-semibold border-0 cursor-pointer transition hover:brightness-110 active:scale-95"
                  style={{
                    background: 'var(--accent)',
                    color: 'var(--fg-inverse)',
                    boxShadow: '0 10px 26px -10px var(--accent)',
                  }}
                >
                  {isVi ? 'Mở Cộng đồng F3DN' : 'Open F3DN Community'}
                </button>
              </div>
            </aside>
          </Reveal>
        </div>
        </div>
      </div>
    </section>
  );
};
