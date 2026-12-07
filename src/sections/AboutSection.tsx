import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ASSET_BASE, teamMemberImage } from '../data/content';
import { useAppStore } from '../store/appStore';
import type { TeamMember } from '../types';
import { Reveal } from '../ui/Reveal';
import { ScrollFillText } from '../ui/ScrollFillText';

export const AboutSection: React.FC = () => {
  const { content, navigate, lang } = useAppStore();
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);

  const paragraphs = useMemo(
    () =>
      content.about.intro
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean),
    [content.about.intro]
  );

  const visibleMembers = useMemo(
    () => content.members.filter((m) => m.name.trim() !== '' && m.role.trim() !== ''),
    [content.members]
  );

  const leaders = useMemo(() => visibleMembers.filter((m) => m.id <= 3), [visibleMembers]);
  const others = useMemo(() => visibleMembers.filter((m) => m.id > 3), [visibleMembers]);

  const renderMemberCard = (member: TeamMember, large = false) => (
    <motion.button
      key={member.id}
      type="button"
      onClick={() => setSelectedMember(member)}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
      className="group flex flex-col items-center text-center gap-2.5 p-3 rounded-2xl border cursor-pointer transition"
      style={{
        background: 'var(--bg-glass)',
        borderColor: 'var(--line)',
      }}
    >
      <div
        className={`w-full ${large ? 'max-w-[152px]' : 'max-w-[128px]'} aspect-square rounded-xl overflow-hidden border`}
        style={{ borderColor: 'var(--line-strong)', background: 'var(--bg-high)' }}
      >
        <img
          src={teamMemberImage(member.id)}
          alt={`${member.name} — ${member.role}`}
          loading="lazy"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      </div>
      <div className="space-y-0.5">
        <div className="text-sm font-bold leading-snug" style={{ color: 'var(--fg)' }}>
          {member.name}
        </div>
        <div className="font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
          {member.role}
        </div>
      </div>
    </motion.button>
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

        {/* Team Members Board */}
        <div className="space-y-10">
          <Reveal className="text-center space-y-2.5">
            <h3 className="f3-display m-0" style={{ fontSize: 'var(--text-2xl)' }}>
              {content.about.membersTitle}
            </h3>
            <p className="text-sm m-0" style={{ color: 'var(--fg-muted)' }}>
              {content.about.membersSubtitle}
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => navigate('honor')}
                className="f3-btn f3-btn-primary text-xs"
              >
                {lang === 'Vietnamese'
                  ? '✦ Mở Phòng trưng bày 3D (Honor Gallery)'
                  : '✦ Open 3D Honor Gallery'}
              </button>
            </div>
          </Reveal>

          {leaders.length > 0 && (
            <Reveal delay={0.05} className="space-y-4">
              <p className="f3-eyebrow text-center m-0">{content.about.leadersTitle}</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 max-w-2xl mx-auto">
                {leaders.map((m) => renderMemberCard(m, true))}
              </div>
            </Reveal>
          )}

          {others.length > 0 && (
            <Reveal delay={0.1}>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {others.map((m) => renderMemberCard(m, false))}
              </div>
            </Reveal>
          )}
        </div>
      </div>

      {/* Member Portrait Lightbox */}
      <AnimatePresence>
        {selectedMember && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedMember(null)}
            className="fixed inset-0 z-[85] grid place-items-center p-4"
            style={{
              background: 'rgba(2, 18, 47, 0.72)',
              backdropFilter: 'blur(10px)',
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="f3-surface rounded-3xl p-6 max-w-sm w-full text-center space-y-4"
            >
              <div
                className="w-56 h-56 mx-auto rounded-2xl overflow-hidden border"
                style={{ borderColor: 'var(--line-strong)' }}
              >
                <img
                  src={teamMemberImage(selectedMember.id)}
                  alt={selectedMember.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <h4 className="f3-display text-2xl m-0">{selectedMember.name}</h4>
                <p className="font-mono text-xs mt-1 mb-0" style={{ color: 'var(--fg-faint)' }}>
                  {selectedMember.role} · #{selectedMember.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                className="f3-btn f3-btn-line"
              >
                {content.ui.close}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
