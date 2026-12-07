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
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border font-mono text-xs"
          style={{
            background: 'rgba(2, 18, 47, 0.58)',
            borderColor: 'rgba(139, 163, 197, 0.42)',
            color: '#f0ecdd',
            backdropFilter: 'blur(12px)',
          }}
        >
          <span className="h-2 w-2 rounded-full" style={{ background: '#8ba3c5' }} />
          <LangRoll index={0}>{content.hero.badge}</LangRoll>
        </motion.div>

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
          className="f3-display m-0"
          style={{
            fontSize: 'var(--text-hero)',
            color: '#f0ecdd',
            textShadow: '0 8px 36px rgba(2, 18, 47, 0.55)',
          }}
        >
          FPT 3 DA NANG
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
