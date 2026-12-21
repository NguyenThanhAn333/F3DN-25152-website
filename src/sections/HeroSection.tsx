import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ASSET_BASE } from '../data/content';
import { useAppStore } from '../store/appStore';
import { LangRoll } from '../ui/LangRoll';
import { MinimalIllust } from '../components/MinimalIllustrations';

export const HeroSection: React.FC = () => {
  const { content, lang, navigate } = useAppStore();
  const [ctaState, setCtaState] = useState<'idle' | 'go'>('idle');
  const [secOn, setSecOn] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const magRef = useRef<HTMLDivElement>(null);
  const txtRef = useRef<HTMLSpanElement>(null);
  const orbRef = useRef<HTMLSpanElement>(null);
  const timerRef = useRef<number>(0);
  const secTimerRef = useRef<number>(0);

  useEffect(
    () => () => {
      window.clearTimeout(timerRef.current);
      window.clearTimeout(secTimerRef.current);
    },
    []
  );

  const onMagMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const btn = btnRef.current;
    const mag = magRef.current;
    const txt = txtRef.current;
    const orb = orbRef.current;
    if (!btn || !mag || !txt || !orb) return;
    const r = btn.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const p = Math.max(0, 1 - Math.hypot(dx, dy) / 240);
    mag.style.translate = `${(dx * 0.12 * p).toFixed(1)}px ${(dy * 0.22 * p).toFixed(1)}px`;
    txt.style.translate = `${(dx * 0.05 * p).toFixed(1)}px ${(dy * 0.08 * p).toFixed(1)}px`;
    orb.style.translate = `${(dx * 0.1 * p).toFixed(1)}px ${(dy * 0.14 * p).toFixed(1)}px`;
  };

  const onMagLeave = () => {
    if (magRef.current) magRef.current.style.translate = '0px 0px';
    if (txtRef.current) txtRef.current.style.translate = '0px 0px';
    if (orbRef.current) orbRef.current.style.translate = '0px 0px';
  };

  const onPrimaryClick = () => {
    window.clearTimeout(timerRef.current);
    setCtaState('idle');
    window.requestAnimationFrame(() => {
      setCtaState('go');
      navigate('home', 'about');
      timerRef.current = window.setTimeout(() => setCtaState('idle'), 1600);
    });
  };

  const onSecondaryClick = () => {
    window.clearTimeout(secTimerRef.current);
    setSecOn(true);
    navigate('home', 'achievements');
    secTimerRef.current = window.setTimeout(() => setSecOn(false), 1600);
  };

  const renderWaveChars = (text: string) =>
    Array.from(text).map((ch, idx) => {
      const display = ch === ' ' ? '\u00A0' : ch;
      return (
        <span
          key={`${idx}-${ch}`}
          data-c={display}
          style={{ '--i': idx } as React.CSSProperties}
        >
          {display}
        </span>
      );
    });

  return (
    <section
      id="home"
      className="relative min-h-screen flex items-end justify-center overflow-hidden"
      style={{ paddingTop: 'var(--nav-h)' }}
    >
      {/* Background image positioned to keep team members' faces unobstructed */}
      <img
        src={`${ASSET_BASE}/Home%20background.jpg`}
        alt="FPT 3 Đà Nẵng Team Background"
        className="absolute inset-0 w-full h-full object-cover object-[center_22%]"
      />

      {/* Lighter top veil so team faces remain clear; stronger bottom gradient for crisp typography */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(2, 18, 47, 0.34) 0%, rgba(16, 30, 54, 0.38) 42%, rgba(2, 18, 47, 0.88) 78%, rgba(2, 18, 47, 0.96) 100%)',
        }}
      />

      <div className="f3-container relative z-10 pt-44 sm:pt-56 pb-16 sm:pb-24 text-center flex flex-col items-center gap-4">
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
          className="text-lg sm:text-2xl font-medium tracking-wide"
          style={{ color: '#8ba3c5' }}
        >
          <LangRoll index={1} block>{content.nav.homeSubtitle}</LangRoll>
        </motion.p>

        <motion.h1
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.72, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
          className="f3-hero-lockup"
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
              {lang === 'Vietnamese' ? 'Đ' : 'D'}
              <svg className="f3-hero-sparkle" viewBox="0 0 32 32" fill="currentColor">
                <path d="M16 1 C16.6 10.6 21.4 15.4 31 16 C21.4 16.6 16.6 21.4 16 31 C15.4 21.4 10.6 16.6 1 16 C10.6 15.4 15.4 10.6 16 1 Z" />
              </svg>
            </span>
            {lang === 'Vietnamese' ? 'à Nẵng' : 'a Nang'}
          </span>
        </motion.h1>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-wrap items-center justify-center gap-3 mt-3"
        >
          <div
            className="f3-u002"
            data-state={ctaState}
            onPointerMove={onMagMove}
            onPointerLeave={onMagLeave}
          >
            <span className="f3-u002-glow" aria-hidden="true" />
            <div ref={magRef} className="f3-u002-mag">
              <button
                ref={btnRef}
                type="button"
                onClick={onPrimaryClick}
                className="f3-u002-btn"
              >
                <span className="f3-u002-fill" aria-hidden="true" />
                <span ref={txtRef} className="f3-u002-txt">
                  <span>
                    <LangRoll index={2}>{content.hero.ctaPrimary}</LangRoll>
                  </span>
                  <span aria-hidden="true">
                    {lang === 'Vietnamese' ? 'Cùng khám phá!' : "Let's explore!"}
                  </span>
                </span>
                <span ref={orbRef} className="f3-u002-orb" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path d="M5 12h13M13 6l6 6-6 6" />
                  </svg>
                  <svg viewBox="0 0 24 24">
                    <path d="M5 12h13M13 6l6 6-6 6" />
                  </svg>
                </span>
              </button>
            </div>
          </div>

          <div className={`f3-u009 ${secOn ? 'is-on' : ''}`}>
            <button
              type="button"
              onClick={onSecondaryClick}
              aria-pressed={secOn}
              className="f3-u009-btn"
            >
              <span className="f3-u009-fill" aria-hidden="true" />
              <span className="f3-u009-word" aria-hidden="true">
                <span className="f3-u009-face">
                  {renderWaveChars(content.hero.ctaSecondary)}
                </span>
                <span className="f3-u009-face">
                  {renderWaveChars(lang === 'Vietnamese' ? 'Đang mở...' : 'Browsing')}
                </span>
              </span>
              <span className="sr-only">{content.hero.ctaSecondary}</span>
              <span className="f3-u009-orb" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M7 17L17 7M9 7h8v8" />
                </svg>
                <svg viewBox="0 0 24 24">
                  <path d="M7 17L17 7M9 7h8v8" />
                </svg>
              </span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => navigate('community')}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-full text-sm font-bold border cursor-pointer transition-all duration-300 hover:scale-[1.03]"
            style={{
              background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.92), rgba(37, 99, 235, 0.92))',
              borderColor: 'rgba(191, 219, 254, 0.45)',
              color: '#ffffff',
              boxShadow: '0 10px 26px -8px rgba(37, 99, 235, 0.65)',
            }}
          >
            <span className="inline-flex items-center gap-1.5"><MinimalIllust name="chat" size={14} /> {lang === 'Vietnamese' ? 'Mở Cộng đồng F3DN' : 'Open F3DN Community'}</span>
            <span aria-hidden="true">↗</span>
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
