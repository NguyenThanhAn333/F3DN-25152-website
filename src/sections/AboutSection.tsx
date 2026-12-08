import React, { useMemo } from 'react';
import { ASSET_BASE } from '../data/content';
import { CurvedMemberCarousel } from '../features/honor/CurvedMemberCarousel';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';
import { ScrollFillText } from '../ui/ScrollFillText';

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

  const visibleMembersCount = useMemo(
    () => Math.max(1, content.members.filter((m) => m.name.trim() !== '' && m.role.trim() !== '').length),
    [content.members]
  );

  return (
    <section id="about" className="pt-20 sm:pt-28 pb-16 sm:pb-24">
      <div className="f3-container space-y-16 pb-10">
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

        {/* Members Section Header */}
        <Reveal className="f3-stage-pill text-center space-y-2 max-w-2xl mx-auto">
          <h3 className="f3-display m-0" style={{ fontSize: 'var(--text-2xl)' }}>
            {content.about.membersTitle}
          </h3>
          <p className="text-sm m-0" style={{ color: 'var(--fg-muted)' }}>
            {lang === 'Vietnamese'
              ? `Kéo ngang hoặc bấm vào từng thẻ để xem chi tiết ${visibleMembersCount} thành viên F3DN — bạn có thể cuộn xuống bỏ qua bất cứ lúc nào.`
              : `Drag horizontally or click any card to inspect all ${visibleMembersCount} F3DN members — scroll past freely anytime.`}
          </p>
        </Reveal>
      </div>

      {/* Curved 3D Perspective Horizontal Carousel (Image 2 style, 100% vertically skippable) */}
      <CurvedMemberCarousel onOpenHonor={() => navigate('honor')} />
    </section>
  );
};
