import React from 'react';
import { motion } from 'motion/react';
import { ASSET_BASE } from '../data/content';
import { useAppStore } from '../store/appStore';
import { LangRoll } from '../ui/LangRoll';

export const HeroSection: React.FC = () => {
  const { content, navigate } = useAppStore();

  return (
    <section
      id="home"
      className="relative min-h-screen flex items-center justify-center overflow-hidden"
      style={{ paddingTop: 'var(--nav-h)' }}
    >
      {/* Background image */}
      <img
        src={`${ASSET_BASE}/Home%20background.jpg`}
        alt="FPT 3 Da Nang Team Background"
        className="absolute inset-0 w-full h-full object-cover object-center"
      />

      {/* Atmospheric Oxford / Storm veil so text is always crisp in both themes */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(2, 18, 47, 0.72) 0%, rgba(35, 53, 77, 0.56) 45%, rgba(2, 18, 47, 0.88) 100%)',
        }}
      />

      <div className="f3-container relative z-10 py-16 text-center flex flex-col items-center gap-5">
        <motion.button
          type="button"
          onClick={() => navigate('home', 'about')}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="group inline-flex items-center gap-2.5 pl-1.5 pr-3.5 py-1 rounded-full border cursor-pointer transition-all duration-300 hover:scale-[1.02]"
          style={{
            background: 'rgba(10, 14, 24, 0.78)',
            borderColor: 'rgba(255, 255, 255, 0.18)',
            color: '#f0ecdd',
            boxShadow: '0 8px 24px -10px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.14)',
          }}
        >
          <span
            className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide text-white"
            style={{
              background: 'linear-gradient(135deg, #6d5dfc 0%, #3b82f6 100%)',
              boxShadow: '0 2px 10px -2px rgba(99, 102, 241, 0.65)',
            }}
          >
            <span className="inline-flex items-center justify-center bg-white rounded-full h-5 px-1.5 overflow-hidden">
              <img
                src={`${ASSET_BASE}/FIRST-logo.jpg`}
                alt="FIRST Robotics"
                className="h-3.5 w-auto object-contain"
              />
            </span>
            <span>FTC</span>
          </span>
          <span className="text-xs sm:text-[13px] font-medium tracking-tight text-white/90">
            <LangRoll index={0}>{content.hero.badge}</LangRoll>
          </span>
          <svg
            width="13"
            height="13"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="text-white/70 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:text-white"
          >
            <path d="M6 3.5 10.5 8 6 12.5" />
          </svg>
        </motion.button>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="m-0 text-lg sm:text-2xl font-medium tracking-wide"
          style={{ color: '#8ba3c5' }}
        >
          <LangRoll index={1} block>{content.nav.homeSubtitle}</LangRoll>
        </motion.p>

        <motion.h1
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.72, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
          className="f3-hero-lockup m-0"
          aria-label="FPT 3 DA NANG"
        >
          <span className="f3-hero-toprow" aria-hidden="true">
            <span className="f3-hero-meta">
              <svg className="f3-hero-barcode" viewBox="0 0 120 22" fill="currentColor">
                <rect x="0" y="0" width="3" height="22" />
                <rect x="6" y="0" width="2" height="22" />
                <rect x="11" y="0" width="5" height="22" />
                <rect x="19" y="0" width="2" height="22" />
                <rect x="24" y="0" width="4" height="22" />
                <rect x="32" y="0" width="2" height="22" />
                <rect x="37" y="0" width="6" height="22" />
                <rect x="46" y="0" width="2" height="22" />
                <rect x="52" y="0" width="3" height="22" />
                <rect x="58" y="0" width="5" height="22" />
                <rect x="66" y="0" width="2" height="22" />
                <rect x="72" y="0" width="4" height="22" />
                <rect x="80" y="0" width="2" height="22" />
                <rect x="85" y="0" width="5" height="22" />
                <rect x="93" y="0" width="2" height="22" />
                <rect x="99" y="0" width="4" height="22" />
                <rect x="107" y="0" width="2" height="22" />
                <rect x="112" y="0" width="5" height="22" />
              </svg>
              <span className="f3-hero-meta-row">
                <span>© ® ™</span>
                <span>
                  FTC #25152
                  <br />
                  ROBOTICS TEAM
                </span>
              </span>
            </span>

            <span className="f3-hero-script">FPT 3</span>
          </span>

          <span className="f3-hero-serif" aria-hidden="true">
            <span className="f3-hero-d-wrap">
              D
              <svg className="f3-hero-sparkle" viewBox="0 0 32 32" fill="currentColor">
                <path d="M16 1 C16.6 10.6 21.4 15.4 31 16 C21.4 16.6 16.6 21.4 16 31 C15.4 21.4 10.6 16.6 1 16 C10.6 15.4 15.4 10.6 16 1 Z" />
              </svg>
            </span>
            a Nang
          </span>
        </motion.h1>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-wrap items-center justify-center gap-3 mt-3"
        >
          <button
            type="button"
            onClick={() => navigate('home', 'about')}
            className="f3-btn f3-btn-primary"
            style={{ background: '#f0ecdd', color: '#02122f' }}
          >
            <LangRoll index={2}>{content.hero.ctaPrimary}</LangRoll>
          </button>
          <button
            type="button"
            onClick={() => navigate('home', 'achievements')}
            className="f3-btn"
            style={{
              background: 'rgba(35, 53, 77, 0.62)',
              color: '#f0ecdd',
              borderColor: 'rgba(240, 236, 221, 0.32)',
              backdropFilter: 'blur(12px)',
            }}
          >
            <LangRoll index={3}>{content.hero.ctaSecondary}</LangRoll>
          </button>
        </motion.div>

        <motion.button
          type="button"
          onClick={() => navigate('home', 'about')}
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.85 }}
          transition={{ delay: 0.55, duration: 0.6 }}
          className="mt-10 border-0 bg-transparent cursor-pointer flex flex-col items-center gap-1.5 font-mono text-xs"
          style={{ color: '#c2cfe2' }}
        >
          <span>{content.hero.scrollHint}</span>
          <span aria-hidden="true">↓</span>
        </motion.button>
      </div>
    </section>
  );
};
