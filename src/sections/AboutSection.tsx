import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef } from 'react';
import { ASSET_BASE } from '../data/content';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';
import { ScrollFillText } from '../ui/ScrollFillText';

const TeamHonorGallery = lazy(() =>
  import('../features/honor/TeamHonorGallery').then((m) => ({ default: m.TeamHonorGallery }))
);

export const AboutSection: React.FC = () => {
  const { content, navigate, lang } = useAppStore();
  const runwayRef = useRef<HTMLDivElement>(null);
  const scrollProgressRef = useRef(0);

  const paragraphs = useMemo(
    () =>
      content.about.intro
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean),
    [content.about.intro]
  );

  const visibleMembersCount = useMemo(
    () => Math.max(1, content.members.filter((m) => m.name.trim() !== '' && m.role.trim() !== '').length),
    [content.members]
  );

  // Track vertical scroll progress across the pinned 3D runway (0 -> 1)
  useEffect(() => {
    let rafId = 0;
    const updateProgress = () => {
      rafId = 0;
      const el = runwayRef.current;
      if (!el) return;
      const navH = 68;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - (window.innerHeight - navH));
      const traveled = navH - rect.top;
      scrollProgressRef.current = Math.max(0, Math.min(1, traveled / scrollable));
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateProgress);
    };

    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const handleJumpToMember = useCallback(
    (idx: number) => {
      const el = runwayRef.current;
      if (!el || visibleMembersCount <= 1) return;
      const navH = 68;
      const runwayTop = el.getBoundingClientRect().top + window.scrollY;
      const scrollable = Math.max(1, el.offsetHeight - (window.innerHeight - navH));
      const ratio = idx / (visibleMembersCount - 1);
      const targetY = runwayTop - navH + ratio * scrollable;
      window.scrollTo({ top: targetY, behavior: 'smooth' });
    },
    [visibleMembersCount]
  );

  return (
    <section id="about" className="pt-20 sm:pt-28">
      <div className="f3-container space-y-16 pb-16">
        {/* Header */}
        <Reveal className="f3-stage-pill space-y-2 text-center max-w-2xl mx-auto">
          <p className="f3-eyebrow m-0">{content.about.eyebrow}</p>
          <h2 className="f3-display m-0" style={{ fontSize: 'var(--text-3xl)' }}>
            {content.about.heading}
          </h2>
        </Reveal>

        {/* Team intro grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <Reveal className="lg:col-span-5" delay={0.05}>
            <div
              className="h-full min-h-[280px] rounded-3xl overflow-hidden border"
              style={{ borderColor: 'var(--line-strong)', boxShadow: 'var(--shadow-2)' }}
            >
              <img
                src={`${ASSET_BASE}/About%20us%20-%20Team%20introduction.png`}
                alt="Team F3DN Introduction"
                className="w-full h-full object-cover"
              />
            </div>
          </Reveal>

          <Reveal className="lg:col-span-7" delay={0.12}>
            <div className="f3-surface h-full rounded-3xl p-7 sm:p-10 flex flex-col justify-center gap-5">
              {paragraphs.map((para, idx) => (
                <ScrollFillText
                  key={idx}
                  text={para}
                  className="m-0 text-base sm:text-lg leading-relaxed"
                  style={{ color: 'var(--fg)' }}
                />
              ))}
            </div>
          </Reveal>
        </div>

        {/* Section intro before entering pinned 3D runway */}
        <Reveal className="f3-stage-pill text-center space-y-2 max-w-2xl mx-auto">
          <h3 className="f3-display m-0" style={{ fontSize: 'var(--text-2xl)' }}>
            {content.about.membersTitle}
          </h3>
          <p className="text-sm m-0" style={{ color: 'var(--fg-muted)' }}>
            {lang === 'Vietnamese'
              ? `Cuộn xuống để lần lượt đi qua tất cả ${visibleMembersCount} thành viên trong không gian 3D.`
              : `Scroll down to glide through all ${visibleMembersCount} team members in 3D.`}
          </p>
        </Reveal>
      </div>

      {/* Tall Sticky Scroll-Pinned 3D Runway: visitor scrolls through all members before moving on */}
      <div
        ref={runwayRef}
        className="relative w-full border-y"
        style={{
          height: `${visibleMembersCount * 32 + 100}vh`,
          borderColor: 'var(--line)',
        }}
      >
        <div
          className="sticky w-full"
          style={{
            top: 'var(--nav-h)',
            height: 'calc(100vh - var(--nav-h))',
          }}
        >
          <Suspense
            fallback={
              <div
                className="w-full h-full grid place-items-center font-mono text-xs"
                style={{ background: 'var(--bg)', color: 'var(--fg-faint)' }}
              >
                {lang === 'Vietnamese' ? 'Đang tải không gian 3D...' : 'Loading 3D gallery...'}
              </div>
            }
          >
            <TeamHonorGallery
              mode="scroll-pinned"
              scrollProgressRef={scrollProgressRef}
              onJumpToMemberIndex={handleJumpToMember}
              onExpandFullscreen={() => navigate('honor')}
            />
          </Suspense>
        </div>
      </div>
    </section>
  );
};
