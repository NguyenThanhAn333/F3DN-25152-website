import React, { Suspense, lazy, useMemo } from 'react';
import { ASSET_BASE } from '../data/content';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';
import { ScrollFillText } from '../ui/ScrollFillText';

const TeamHonorGallery = lazy(() =>
  import('../features/honor/TeamHonorGallery').then((m) => ({ default: m.TeamHonorGallery }))
);

export const AboutSection: React.FC = () => {
  const { content, navigate, lang } = useAppStore();

  const paragraphs = useMemo(
    () =>
      content.about.intro
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean),
    [content.about.intro]
  );

  return (
    <section id="about" className="py-20 sm:py-28">
      <div className="f3-container space-y-16">
        {/* Header */}
        <Reveal className="space-y-2 text-center max-w-2xl mx-auto">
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

        {/* 3D Interactive Team Members Gallery */}
        <div className="space-y-6">
          <Reveal className="text-center space-y-2">
            <h3 className="f3-display m-0" style={{ fontSize: 'var(--text-2xl)' }}>
              {content.about.membersTitle}
            </h3>
            <p className="text-sm m-0" style={{ color: 'var(--fg-muted)' }}>
              {lang === 'Vietnamese'
                ? 'Kéo xoay vòng trưng bày 3D hoặc bấm vào từng khung ảnh để xem thông tin thành viên.'
                : 'Drag to rotate the 3D team gallery or click any framed portrait to inspect.'}
            </p>
          </Reveal>

          <Reveal delay={0.08}>
            <Suspense
              fallback={
                <div
                  className="f3-surface w-full h-[500px] sm:h-[580px] rounded-3xl grid place-items-center font-mono text-xs"
                  style={{ color: 'var(--fg-faint)' }}
                >
                  {lang === 'Vietnamese' ? 'Đang tải không gian 3D...' : 'Loading 3D gallery...'}
                </div>
              }
            >
              <TeamHonorGallery
                mode="embedded"
                onExpandFullscreen={() => navigate('honor')}
              />
            </Suspense>
          </Reveal>
        </div>
      </div>
    </section>
  );
};
