import React from 'react';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';

export const CommunityPage: React.FC = () => {
  const { content, navigate } = useAppStore();
  const page = content.communityPage;

  return (
    <section className="min-h-[82vh] py-28 sm:py-32">
      <div className="f3-container space-y-12">
        <Reveal className="max-w-2xl mx-auto text-center space-y-3">
          <span
            className="inline-block px-3.5 py-1 rounded-full font-mono text-xs border"
            style={{
              background: 'var(--accent-soft)',
              borderColor: 'var(--line-strong)',
              color: 'var(--fg)',
            }}
          >
            {page.statusBadge}
          </span>
          <p className="f3-eyebrow m-0">{page.eyebrow}</p>
          <h1 className="f3-display m-0" style={{ fontSize: 'var(--text-3xl)' }}>
            {page.title}
          </h1>
          <p className="text-base m-0" style={{ color: 'var(--fg-muted)' }}>
            {page.subtitle}
          </p>
        </Reveal>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {page.highlights.map((card, idx) => (
            <Reveal key={idx} delay={idx * 0.08}>
              <article className="f3-surface h-full rounded-2xl p-6 space-y-2.5">
                <span className="font-mono text-xs" style={{ color: 'var(--accent)' }}>
                  0{idx + 1}
                </span>
                <h2 className="f3-display text-2xl m-0">{card.title}</h2>
                <p className="text-sm m-0 leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                  {card.body}
                </p>
              </article>
            </Reveal>
          ))}
        </div>

        <div className="text-center">
          <button
            type="button"
            onClick={() => navigate('home', 'contact')}
            className="f3-btn f3-btn-primary"
          >
            {page.ctaSocial}
          </button>
        </div>
      </div>
    </section>
  );
};
