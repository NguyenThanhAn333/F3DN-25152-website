import React, { useRef, useState } from 'react';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';

export const FaqPage: React.FC = () => {
  const { content, navigate } = useAppStore();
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

        {/* Lucian #424 Spring Grid Accordion */}
        <Reveal delay={0.06}>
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
                    <i className="f3-u424-pm" aria-hidden="true" />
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
