import React from 'react';
import { useAppStore } from '../store/appStore';

export const NotFoundPage: React.FC = () => {
  const { content, navigate } = useAppStore();

  return (
    <section className="min-h-[82vh] grid place-items-center py-28 px-4">
      <div className="f3-surface rounded-3xl p-8 sm:p-12 max-w-lg w-full text-center space-y-4">
        <p className="font-mono text-xs m-0" style={{ color: 'var(--accent)' }}>
          404 · F3DN #25152
        </p>
        <h1 className="f3-display text-4xl m-0">{content.ui.notFoundTitle}</h1>
        <p className="text-sm sm:text-base m-0" style={{ color: 'var(--fg-muted)' }}>
          {content.ui.notFoundBody}
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={() => navigate('home', 'home')}
            className="f3-btn f3-btn-primary"
          >
            {content.ui.notFoundCta}
          </button>
        </div>
      </div>
    </section>
  );
};
