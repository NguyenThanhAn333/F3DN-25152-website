import React from 'react';
import { ASSET_BASE } from '../data/content';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';

export const ContactSection: React.FC = () => {
  const { content, pushToast } = useAppStore();
  const c = content.contact;

  const copyEmail = () => {
    navigator.clipboard?.writeText(c.email).catch(() => {});
    pushToast({
      title: c.emailCopiedNotice,
      message: c.email,
      type: 'success',
    });
  };

  const socials = [
    { name: 'YouTube', url: c.youtube, icon: `${ASSET_BASE}/Contact%20us/Youtube%20logo.png` },
    { name: 'Facebook', url: c.facebook, icon: `${ASSET_BASE}/Contact%20us/Facebook%20logo.png` },
    { name: 'TikTok', url: c.tiktok, icon: `${ASSET_BASE}/Contact%20us/Tiktok%20logo.png` },
    { name: 'Instagram', url: c.instagram, icon: `${ASSET_BASE}/Contact%20us/Instagram%20logo.png` },
  ];

  return (
    <section
      id="contact"
      className="py-20 sm:py-28 border-t"
      style={{ borderColor: 'var(--line)' }}
    >
      <div className="f3-container space-y-12">
        <Reveal className="text-center space-y-2">
          <p className="f3-eyebrow m-0">{content.nav.contact}</p>
          <h2 className="f3-display m-0" style={{ fontSize: 'var(--text-3xl)' }}>
            {c.title}
          </h2>
        </Reveal>

        <div className="max-w-3xl mx-auto space-y-4">
          {/* Email Row */}
          <Reveal delay={0.05}>
            <div className="f3-surface rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex items-center gap-3.5 sm:min-w-[180px]">
                <img
                  src={`${ASSET_BASE}/Contact%20us/Email%20logo.png`}
                  alt="Email"
                  className="w-12 h-12 rounded-full object-cover border shrink-0"
                  style={{ borderColor: 'var(--line-strong)' }}
                />
                <span className="font-bold text-base">{c.emailLabel}</span>
              </div>
              <div className="flex-1 flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-sm sm:text-base break-all">{c.email}</span>
                <button type="button" onClick={copyEmail} className="f3-btn f3-btn-primary text-xs">
                  {content.ui.copyEmail}
                </button>
              </div>
            </div>
          </Reveal>

          {/* Address Row */}
          <Reveal delay={0.1}>
            <a
              href={c.addressUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="f3-surface rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4 transition hover:scale-[1.01]"
            >
              <div className="flex items-center gap-3.5 sm:min-w-[180px]">
                <img
                  src={`${ASSET_BASE}/Contact%20us/Address%20logo.png`}
                  alt="Address"
                  className="w-12 h-12 rounded-full object-cover border shrink-0"
                  style={{ borderColor: 'var(--line-strong)' }}
                />
                <span className="font-bold text-base">{c.addressLabel}</span>
              </div>
              <div className="flex-1 text-sm sm:text-base leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                {c.address}
              </div>
            </a>
          </Reveal>
        </div>

        {/* Social Links */}
        <Reveal delay={0.14} className="text-center space-y-6 pt-4">
          <h3 className="f3-display text-2xl m-0">{c.socialTitle}</h3>
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
            {socials.map((s) => (
              <a
                key={s.name}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={s.name}
                className="f3-surface group flex items-center gap-3 px-4 py-2.5 rounded-full transition hover:-translate-y-1"
              >
                <img
                  src={s.icon}
                  alt={s.name}
                  className="w-9 h-9 rounded-full object-cover"
                />
                <span className="text-sm font-semibold pr-1">{s.name}</span>
              </a>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
};
