import React, { useMemo, useRef, useState } from 'react';
import { ASSET_BASE } from '../data/content';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';

export const ContactSection: React.FC = () => {
  const { content, lang, pushToast } = useAppStore();
  const c = content.contact;
  const isVi = lang === 'Vietnamese';

  const copyItems = useMemo(
    () => [
      {
        id: 'email',
        tab: 'Email',
        icon: `${ASSET_BASE}/Contact%20us/Email%20logo.png`,
        value: c.email,
      },
      {
        id: 'team',
        tab: 'FTC ID',
        icon: `${ASSET_BASE}/F3DN%20logo.jpg`,
        value: 'FTC #25152 · FPT 3 Da Nang (F3DN)',
      },
      {
        id: 'address',
        tab: isVi ? 'Địa chỉ' : 'Address',
        icon: `${ASSET_BASE}/Contact%20us/Address%20logo.png`,
        value: c.address,
      },
    ],
    [c.address, c.email, isVi]
  );

  const [tabIdx, setTabIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number>(0);
  const cmdRef = useRef<HTMLSpanElement>(null);

  const activeItem = copyItems[tabIdx] ?? copyItems[0];

  const handleSelectTab = (idx: number) => {
    setTabIdx(idx);
    const el = cmdRef.current;
    if (el && el.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.animate(
        [
          { transform: 'translateY(-60%)', opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 360, easing: 'cubic-bezier(0.34, 1.45, 0.64, 1)' }
      );
    }
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(activeItem.value).catch(() => {});
    window.clearTimeout(timerRef.current);
    setCopied(false);
    window.requestAnimationFrame(() => setCopied(true));
    timerRef.current = window.setTimeout(() => setCopied(false), 1800);
    pushToast({
      title: isVi ? 'Đã sao chép' : 'Copied',
      message: activeItem.value,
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
      <div className="f3-container">
        <div className="f3-stage-panel space-y-10">
        <Reveal className="text-center space-y-2">
          <p className="f3-eyebrow m-0">{content.nav.contact}</p>
          <h2 className="f3-display m-0" style={{ fontSize: 'var(--text-3xl)' }}>
            {c.title}
          </h2>
        </Reveal>

        <div className="max-w-3xl mx-auto space-y-5">
          {/* Lucian #008 Animated Quick Copy Box */}
          <Reveal delay={0.05}>
            <div className={`f3-u008 ${copied ? 'is-copied' : ''}`}>
              <div className="f3-u008-tabs" role="tablist" aria-label="Quick copy contact info">
                {copyItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={tabIdx === idx}
                    className="f3-u008-tab"
                    onClick={() => handleSelectTab(idx)}
                  >
                    {item.tab}
                  </button>
                ))}
              </div>

              <div className="f3-u008-box">
                <img
                  src={activeItem.icon}
                  alt={activeItem.tab}
                  className="w-12 h-12 rounded-full object-cover border shrink-0"
                  style={{ borderColor: 'var(--line-strong)' }}
                />

                <code className="f3-u008-code">
                  <span ref={cmdRef} className="inline-block">
                    {activeItem.value}
                  </span>
                </code>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="f3-u008-btn"
                  aria-label={isVi ? 'Sao chép thông tin' : 'Copy contact info'}
                >
                  <svg className="f3-u008-cp" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
                    <path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
                  </svg>
                  <svg className="f3-u008-ok" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5.5 12.5l4.2 4.2L18.5 8" />
                  </svg>
                </button>

                <span className="f3-u008-tip" role="status">
                  {copied ? (isVi ? 'Đã sao chép' : 'Copied') : ''}
                </span>
              </div>
            </div>
          </Reveal>

          {/* Address Row with Google Maps link */}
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
      </div>
    </section>
  );
};
