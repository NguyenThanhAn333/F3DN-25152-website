import React from 'react';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';
import { LiquidGlassButton } from '../ui/LiquidGlassButton';

export const CommunitySection: React.FC = () => {
  const { lang, navigate } = useAppStore();
  const isVi = lang === 'Vietnamese';

  const channels = isVi
    ? [
        {
          num: '01',
          title: 'Hỏi đáp FTC & Robotics',
          desc: 'Đặt câu hỏi về luật thi đấu, kiểm định robot, cơ khí CAD Onshape và lập trình Java Autonomous.',
          icon: (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M9.5 9.2a2.6 2.6 0 0 1 5 1c0 1.6-2.5 2-2.5 3.3" />
              <path d="M12 17h.01" />
            </svg>
          ),
        },
        {
          num: '02',
          title: 'Trò chuyện & Chat trực tiếp',
          desc: 'Giao lưu cùng thành viên F3DN và các đội bạn qua bảng tin Threads và phòng chat đồng bộ thời gian thực.',
          icon: (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.5 8.6 8.6 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 1 1 16.1-3.8Z" />
            </svg>
          ),
        },
        {
          num: '03',
          title: 'Admin F3DN · Ảnh & Mã nguồn',
          desc: 'Khu vực chính thức nơi Admin F3DN #25152 chia sẻ hình ảnh hoạt động, mã nguồn mẫu và tài liệu mùa giải.',
          icon: (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          ),
        },
      ]
    : [
        {
          num: '01',
          title: 'FTC & Robotics Q&A',
          desc: 'Ask about game rules, robot inspection, Onshape CAD mechanisms, and Java Autonomous programming.',
          icon: (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M9.5 9.2a2.6 2.6 0 0 1 5 1c0 1.6-2.5 2-2.5 3.3" />
              <path d="M12 17h.01" />
            </svg>
          ),
        },
        {
          num: '02',
          title: 'General Threads & Live Chat',
          desc: 'Connect with F3DN members and partner FTC teams via community threads and real-time chat.',
          icon: (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.5 8.6 8.6 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 1 1 16.1-3.8Z" />
            </svg>
          ),
        },
        {
          num: '03',
          title: 'F3DN Admin · Photos & Code',
          desc: 'Official space where F3DN #25152 Admins share team photos, open-source code snippets, and season updates.',
          icon: (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          ),
        },
      ];

  return (
    <section
      id="community"
      className="py-24 sm:py-28 border-t scroll-mt-20"
      style={{ borderColor: 'var(--line)' }}
    >
      <div className="f3-container max-w-6xl">
        <div className="f3-stage-panel space-y-10">
          <Reveal className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b" style={{ borderColor: 'var(--line)' }}>
            <div className="space-y-3 max-w-2xl">
              <p className="f3-eyebrow">
                F3DN #25152 · {isVi ? 'CỘNG ĐỒNG ROBOTICS' : 'ROBOTICS COMMUNITY'}
              </p>
              <h2
                className="f3-display"
                style={{
                  fontSize: 'clamp(34px, 4.4vw, 52px)',
                  lineHeight: 1.08,
                  color: 'var(--fg)',
                }}
              >
                {isVi ? 'Hỏi đáp, Thảo luận & Cộng đồng F3DN' : 'Q&A, Threads & F3DN Community'}
              </h2>
              <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                {isVi
                  ? 'Không gian trao đổi riêng của cộng đồng robotics FPT 3 Da Nang tích hợp kiểm duyệt AI, đồng bộ thời gian thực và kết nối trực tiếp cùng đội tuyển FTC #25152.'
                  : 'The dedicated FPT 3 Da Nang robotics community hub featuring AI moderation, real-time sync, and direct connection with FTC Team #25152.'}
              </p>
            </div>

            <div className="shrink-0">
              <LiquidGlassButton
                label={isVi ? 'Mở Cộng đồng F3DN' : 'Open F3DN Community'}
                doneLabel={isVi ? 'Đang mở!' : 'Opening!'}
                onAction={() => navigate('community')}
              />
            </div>
          </Reveal>

          <Reveal delay={0.08} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {channels.map((ch) => (
              <button
                key={ch.num}
                type="button"
                onClick={() => navigate('community')}
                className="text-left rounded-2xl p-5 border space-y-2.5 cursor-pointer transition hover:-translate-y-0.5"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                    {ch.num}
                  </span>
                  <span style={{ color: 'var(--fg-muted)' }}>{ch.icon}</span>
                </div>
                <h3 className="f3-display text-xl sm:text-2xl" style={{ color: 'var(--fg)' }}>
                  {ch.title}
                </h3>
                <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                  {ch.desc}
                </p>
              </button>
            ))}
          </Reveal>
        </div>
      </div>
    </section>
  );
};
