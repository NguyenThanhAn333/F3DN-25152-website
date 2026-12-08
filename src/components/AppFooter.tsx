import React from 'react';
import { useAppStore } from '../store/appStore';
import { SiteStatsBar } from './SiteStatsBar';

export const AppFooter: React.FC = () => {
  const { content, lang, navigate } = useAppStore();
  const isVi = lang === 'Vietnamese';

  return (
    <footer
      className="border-t pt-10 pb-32"
      style={{
        borderColor: 'var(--line)',
        background: 'var(--bg-sunken)',
      }}
    >
      <div className="f3-container">
        <SiteStatsBar />
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <p className="f3-display text-xl m-0" style={{ color: 'var(--fg)' }}>
            FPT 3 Da Nang · FTC #25152
          </p>
          <p className="text-xs mt-1 mb-0" style={{ color: 'var(--fg-faint)' }}>
            {content.ui.footerNote}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs" style={{ color: 'var(--fg-muted)' }}>
          <button type="button" onClick={() => navigate('home', 'home')} className="border-0 bg-transparent p-0 cursor-pointer hover:underline">
            {content.nav.home}
          </button>
          <button type="button" onClick={() => navigate('home', 'about')} className="border-0 bg-transparent p-0 cursor-pointer hover:underline">
            {content.nav.about}
          </button>
          <button type="button" onClick={() => navigate('home', 'achievements')} className="border-0 bg-transparent p-0 cursor-pointer hover:underline">
            {content.nav.achievements}
          </button>
          <button type="button" onClick={() => navigate('home', 'faq')} className="border-0 bg-transparent p-0 cursor-pointer hover:underline">
            {content.nav.faq}
          </button>
          <button type="button" onClick={() => navigate('community')} className="border-0 bg-transparent p-0 cursor-pointer hover:underline">
            {content.nav.community}
          </button>
          <button type="button" onClick={() => navigate('home', 'games')} className="border-0 bg-transparent p-0 cursor-pointer hover:underline">
            {content.nav.games}
          </button>
          <button type="button" onClick={() => navigate('terms')} className="border-0 bg-transparent p-0 cursor-pointer hover:underline">
            {isVi ? 'Điều khoản' : 'Terms'}
          </button>
          <button type="button" onClick={() => navigate('privacy')} className="border-0 bg-transparent p-0 cursor-pointer hover:underline">
            {isVi ? 'Bảo mật' : 'Privacy'}
          </button>
        </div>
        </div>
      </div>
    </footer>
  );
};
