import React, { useMemo, useState } from 'react';
import { ASSET_BASE } from '../data/content';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';
import { ScrollFillText } from '../ui/ScrollFillText';
import { ImageLightboxModal, type LightboxImage } from '../components/ImageLightboxModal';
import { MinimalIllust } from '../components/MinimalIllustrations';

export const AboutSection: React.FC = () => {
  const { content, lang, siteConfig, user, navigate } = useAppStore();
  const isVi = lang === 'Vietnamese';
  const [lightbox, setLightbox] = useState<LightboxImage | null>(null);

  const paragraphs = useMemo(
    () =>
      content.about.intro
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean),
    [content.about.intro]
  );

  const realMembers = useMemo(
    () => (siteConfig.teamMembers || []).filter((m) => m.name.trim() && m.role.trim()),
    [siteConfig.teamMembers]
  );

  const introImgSrc = `${ASSET_BASE}/About%20us%20-%20Team%20introduction.png`;

  return (
    <section id="about" className="pt-20 sm:pt-28 pb-16 sm:pb-24">
      <div className="f3-container space-y-16 pb-6">
        {/* Header */}
        <Reveal className="f3-stage-pill space-y-2 text-center max-w-2xl mx-auto">
          <p className="f3-eyebrow">{content.about.eyebrow}</p>
          <h2 className="f3-display" style={{ fontSize: 'var(--text-3xl)' }}>
            {content.about.heading}
          </h2>
        </Reveal>

        {/* Team intro grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <Reveal className="lg:col-span-5" delay={0.05}>
            <button
              type="button"
              onClick={() =>
                setLightbox({
                  src: introImgSrc,
                  alt: isVi ? 'Tập thể đội tuyển F3DN #25152' : 'Team F3DN #25152 Introduction',
                  caption: isVi ? 'Tập thể F3DN · FTC #25152 — THPT FPT Đà Nẵng' : 'Team F3DN · FTC #25152 — FPT High School Da Nang',
                })
              }
              className="group relative block w-full h-full min-h-[280px] rounded-3xl overflow-hidden border p-0 cursor-zoom-in text-left bg-transparent"
              style={{ borderColor: 'var(--line-strong)', boxShadow: 'var(--shadow-2)' }}
            >
              <img
                src={introImgSrc}
                alt="Team F3DN Introduction"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <span
                className="absolute bottom-3 right-3 px-3 py-1 rounded-full text-xs font-semibold border transition-opacity"
                style={{
                  background: 'rgba(2, 18, 47, 0.78)',
                  borderColor: 'rgba(255,255,255,0.24)',
                  color: '#f0ecdd',
                }}
              >
                <MinimalIllust name="search" size={13} /> {isVi ? 'Xem ảnh lớn' : 'View full photo'}
              </span>
            </button>
          </Reveal>

          <Reveal className="lg:col-span-7" delay={0.12}>
            <div className="f3-surface h-full rounded-3xl p-7 sm:p-10 flex flex-col justify-center gap-5">
              {paragraphs.map((para, idx) => (
                <ScrollFillText
                  key={idx}
                  text={para}
                  className="text-base sm:text-lg leading-relaxed"
                  style={{ color: 'var(--fg)' }}
                />
              ))}
            </div>
          </Reveal>
        </div>

        {/* Members Section Header */}
        <Reveal className="f3-stage-pill text-center space-y-2 max-w-2xl mx-auto">
          <h3 className="f3-display" style={{ fontSize: 'var(--text-2xl)' }}>
            {content.about.membersTitle}
          </h3>
          <p className="text-sm" style={{ color: 'var(--fg-muted)' }}>
            {realMembers.length > 0
              ? isVi
                ? `Đội hình chính thức gồm ${realMembers.length} thành viên F3DN #25152 — bấm vào từng ảnh để xem rõ hơn.`
                : `Official roster of ${realMembers.length} F3DN #25152 members — click any photo to zoom in.`
              : isVi
                ? 'Hồ sơ thành viên mùa giải DECODE 2025–2026 đang được đội ngũ F3DN cập nhật.'
                : 'DECODE 2025–2026 member profiles are currently being updated by Team F3DN.'}
          </p>
        </Reveal>

        {/* Dynamic Real Team Members Grid OR Clean Overview Card (no 15 empty placeholder cards) */}
        {realMembers.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {realMembers.map((member) => (
              <div
                key={member.id}
                className="rounded-3xl overflow-hidden border flex flex-col transition-all duration-300 hover:-translate-y-1"
                style={{
                  background: 'var(--bg-raised)',
                  borderColor: 'var(--line-strong)',
                  boxShadow: 'var(--shadow-1)',
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    member.avatarUrl &&
                    setLightbox({
                      src: member.avatarUrl,
                      alt: member.name,
                      caption: member.name,
                      subtitle: member.role,
                    })
                  }
                  className="relative aspect-[4/3] w-full overflow-hidden p-0 border-0 bg-transparent flex items-center justify-center"
                  style={{
                    background: 'var(--bg-high)',
                    cursor: member.avatarUrl ? 'zoom-in' : 'default',
                  }}
                >
                  {member.avatarUrl ? (
                    <img
                      src={member.avatarUrl}
                      alt={member.name}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                    />
                  ) : (
                    <div
                      className="w-16 h-16 rounded-2xl flex items-center justify-center font-mono text-2xl font-bold"
                      style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      {member.name.trim().charAt(0).toUpperCase()}
                    </div>
                  )}
                  {member.group === 'leader' && (
                    <span
                      className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase tracking-wider"
                      style={{
                        background: 'rgba(59, 130, 246, 0.9)',
                        color: '#ffffff',
                      }}
                    >
                      {isVi ? 'Ban điều hành' : 'Leadership'}
                    </span>
                  )}
                </button>
                <div className="p-5 space-y-1.5 flex-1 flex flex-col justify-between">
                  <div>
                    <h4 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
                      {member.name}
                    </h4>
                    <p className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                      {member.role}
                    </p>
                    {member.bio && (
                      <p className="text-xs mt-2 leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                        {member.bio}
                      </p>
                    )}
                  </div>
                  {member.avatarUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setLightbox({
                          src: member.avatarUrl!,
                          alt: member.name,
                          caption: member.name,
                          subtitle: member.role,
                        })
                      }
                      className="mt-3 self-start f3-btn f3-btn-line text-xs py-1 px-3"
                    >
                      {isVi ? 'Xem ảnh' : 'View'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Reveal>
            <div
              className="f3-surface rounded-3xl p-6 sm:p-9 border max-w-4xl mx-auto space-y-6"
              style={{ borderColor: 'var(--line-strong)', boxShadow: 'var(--shadow-2)' }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b" style={{ borderColor: 'var(--line)' }}>
                <div className="space-y-1">
                  <span
                    className="inline-flex items-center gap-2 px-3 py-1 rounded-full font-mono text-[11px] font-semibold border"
                    style={{
                      background: 'var(--accent-soft)',
                      borderColor: 'var(--line-strong)',
                      color: 'var(--accent)',
                    }}
                  >
                    ● {isVi ? 'Đang cập nhật hồ sơ thành viên mùa 2025–2026' : 'Updating 2025–2026 Member Profiles'}
                  </span>
                  <h4 className="f3-display text-2xl sm:text-3xl pt-1" style={{ color: 'var(--fg)' }}>
                    {isVi ? 'Cơ cấu tổ chức đội tuyển F3DN #25152' : 'F3DN #25152 Team Structure'}
                  </h4>
                </div>
                {user?.isOwner && (
                  <button
                    type="button"
                    onClick={() => navigate('owner')}
                    className="f3-btn f3-btn-primary text-xs py-2 px-4 shrink-0"
                  >
                    + {isVi ? 'Thêm thành viên (Owner)' : 'Manage Members (Owner)'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div
                  className="rounded-2xl p-5 border space-y-2"
                  style={{ background: 'var(--bg-high)', borderColor: 'var(--line)' }}
                >
                  <p className="font-mono text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                    {isVi ? 'Ban Kỹ thuật (Tech · 9 thành viên)' : 'Technical Division (Tech · 9 Members)'}
                  </p>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                    {isVi
                      ? 'Phụ trách thiết kế cơ khí CAD 3D (Onshape), gia công lắp ráp khung Mecanum, hệ thống điện REV Control Hub và lập trình Java Autonomous / TeleOp.'
                      : 'Handles 3D Onshape CAD, Mecanum mechanical fabrication, REV Control Hub wiring, and Java Autonomous / TeleOp software.'}
                  </p>
                </div>
                <div
                  className="rounded-2xl p-5 border space-y-2"
                  style={{ background: 'var(--bg-high)', borderColor: 'var(--line)' }}
                >
                  <p className="font-mono text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                    {isVi ? 'Ban Truyền thông & Đối ngoại (Non-Tech · 5 thành viên)' : 'Outreach & Media (Non-Tech · 5 Members)'}
                  </p>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                    {isVi
                      ? 'Phụ trách hồ sơ Engineering Portfolio, chuỗi dự án STEM Outreach (FANROC, FTC News, SEA+, CAD Hope School), truyền thông số và kết nối nhà tài trợ.'
                      : 'Leads Engineering Portfolio documentation, STEM Outreach (FANROC, FTC News, SEA+, Hope School CAD), digital media, and sponsorships.'}
                  </p>
                </div>
              </div>
            </div>
          </Reveal>
        )}
      </div>

      <ImageLightboxModal image={lightbox} onClose={() => setLightbox(null)} isVi={isVi} />
    </section>
  );
};
