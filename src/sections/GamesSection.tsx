import React, { useEffect, useState } from 'react';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';

const F3SIM_URL = 'https://sim.25152.vn/#giai/00d65244';

export const GamesSection: React.FC = () => {
  const { lang, user, setAuthModalOpen } = useAppStore();
  const isVi = lang === 'Vietnamese';

  const [simFullscreen, setSimFullscreen] = useState(false);
  const [simReloadKey, setSimReloadKey] = useState(0);

  // Lock body scroll & handle ESC while F3Sim is fullscreen
  useEffect(() => {
    if (!simFullscreen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSimFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [simFullscreen]);

  const purposeCards = isVi
    ? [
        {
          num: '01',
          title: 'Mô phỏng 3D F3Sim 1.0',
          desc: 'Trải nghiệm trực tiếp sân đấu & giải đấu FTC 3D do chính đội F3DN phát triển tại sim.25152.vn.',
        },
        {
          num: '02',
          title: 'Luyện phản xạ Driver Team',
          desc: 'Rèn kỹ năng điều khiển robot, tối ưu đường chạy và chiến thuật ghi điểm ngay trên trình duyệt.',
        },
        {
          num: '03',
          title: 'Trải nghiệm dành riêng cho thành viên',
          desc: 'Đăng nhập tài khoản F3DN để mở khóa sân đấu 3D toàn màn hình và luyện tập mọi lúc mọi nơi.',
        },
      ]
    : [
        {
          num: '01',
          title: 'F3Sim 1.0 3D Simulator',
          desc: 'Play F3DN’s official 3D FTC tournament simulator (sim.25152.vn) embedded directly inside our website.',
        },
        {
          num: '02',
          title: 'Driver Reflex Training',
          desc: 'Practice driving paths, scoring cycles, and match strategy right inside your browser.',
        },
        {
          num: '03',
          title: 'Member Arena Access',
          desc: 'Sign in with your F3DN account to unlock the full-screen 3D simulator anytime, anywhere.',
        },
      ];

  return (
    <section
      id="games"
      className="py-24 sm:py-28 border-t scroll-mt-20"
      style={{ borderColor: 'var(--line)' }}
    >
      <div className="f3-container max-w-6xl">
        <div className="f3-stage-panel space-y-10">
          {/* Section Header + Purpose Introduction */}
          <Reveal className="space-y-6">
            <div
              className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b"
              style={{ borderColor: 'var(--line)' }}
            >
              <div className="space-y-2 max-w-2xl">
                <p className="f3-eyebrow m-0">
                  F3DN #25152 · {isVi ? 'MÔ PHỎNG 3D FTC' : '3D FTC SIMULATOR'}
                </p>
                <h2
                  className="f3-display m-0"
                  style={{ fontSize: 'clamp(34px, 4.4vw, 52px)', lineHeight: 1.08, color: 'var(--fg)' }}
                >
                  {isVi ? 'Đấu trường 3D F3Sim 1.0' : 'F3Sim 1.0 · 3D FTC Arena'}
                </h2>
                <p className="text-sm sm:text-base m-0" style={{ color: 'var(--fg-muted)' }}>
                  {isVi
                    ? 'Nền tảng mô phỏng giải đấu Robotics 3D của đội tuyển F3DN giúp bạn trải nghiệm cảm giác lái robot FTC và luyện tập chiến thuật trực tiếp trên web.'
                    : 'F3DN’s 3D FTC tournament simulator built for hands-on robot driving practice and strategy testing right on the web.'}
                </p>
              </div>

              <span
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full font-mono text-xs border self-start md:self-auto"
                style={{
                  background: 'var(--accent-soft)',
                  borderColor: 'var(--line-strong)',
                  color: 'var(--fg)',
                }}
              >
                <span className="w-2 h-2 rounded-full" style={{ background: user ? 'var(--green)' : 'var(--amber)' }} />
                {user
                  ? `${isVi ? 'Người chơi' : 'Player'}: @${user.username}`
                  : isVi
                    ? 'Yêu cầu đăng nhập để chơi'
                    : 'Account required to play'}
              </span>
            </div>

            {/* 3 Purpose Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {purposeCards.map((card) => (
                <div
                  key={card.num}
                  className="rounded-2xl p-5 border space-y-2"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                >
                  <span className="font-mono text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                    {card.num}
                  </span>
                  <h3 className="f3-display text-xl sm:text-2xl m-0" style={{ color: 'var(--fg)' }}>
                    {card.title}
                  </h3>
                  <p className="text-xs sm:text-sm m-0 leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                    {card.desc}
                  </p>
                </div>
              ))}
            </div>
          </Reveal>

          {/* Full-Width F3Sim 1.0 Embedded 3D Simulator */}
          <div
            className="rounded-3xl p-4 sm:p-5 border space-y-4"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', boxShadow: 'var(--shadow-2)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-mono text-xs" style={{ color: 'var(--fg-muted)' }}>
                <span className="w-2 h-2 rounded-full" style={{ background: 'var(--green)' }} />
                <span>F3Sim 1.0 · Giải đấu #00d65244</span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {user && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSimReloadKey((k) => k + 1)}
                      className="f3-btn f3-btn-line text-xs py-1.5 px-3"
                    >
                      ↻ {isVi ? 'Tải lại' : 'Reload'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimFullscreen(true)}
                      className="f3-btn f3-btn-primary text-xs py-1.5 px-3.5"
                    >
                      ⛶ {isVi ? 'Toàn màn hình' : 'Fullscreen'}
                    </button>
                  </>
                )}
                <a
                  href={F3SIM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="f3-btn f3-btn-line text-xs py-1.5 px-3"
                >
                  sim.25152.vn ↗
                </a>
              </div>
            </div>

            <div
              className={
                simFullscreen
                  ? 'fixed inset-0 z-[95] bg-[#02122f] flex flex-col'
                  : 'relative w-full aspect-[16/9] min-h-[460px] rounded-2xl overflow-hidden border bg-[#02122f]'
              }
              style={{ borderColor: 'var(--line-strong)' }}
            >
              {simFullscreen && (
                <div
                  className="flex items-center justify-between gap-3 px-4 py-2.5 border-b shrink-0"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                >
                  <span className="font-mono text-xs font-semibold" style={{ color: 'var(--fg)' }}>
                    🤖 F3Sim 1.0 · sim.25152.vn/#giai/00d65244
                  </span>
                  <div className="flex items-center gap-2">
                    <a
                      href={F3SIM_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="f3-btn f3-btn-line text-xs py-1 px-3"
                    >
                      {isVi ? 'Mở tab mới ↗' : 'New tab ↗'}
                    </a>
                    <button
                      type="button"
                      onClick={() => setSimFullscreen(false)}
                      className="f3-btn f3-btn-primary text-xs py-1 px-3.5"
                    >
                      ✕ {isVi ? 'Thu nhỏ (ESC)' : 'Exit (ESC)'}
                    </button>
                  </div>
                </div>
              )}

              {user ? (
                <iframe
                  key={simReloadKey}
                  src={F3SIM_URL}
                  title="F3Sim 1.0 — F3DN FTC 3D Simulator"
                  className="w-full h-full flex-1 border-0 bg-[#02122f]"
                  allow="fullscreen; gamepad; accelerometer; gyroscope"
                  allowFullScreen
                />
              ) : (
                <div
                  className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-4"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 30%, rgba(139,163,197,0.22), transparent 60%), linear-gradient(160deg, #02122f 0%, #0d2244 100%)',
                  }}
                >
                  <span
                    className="w-12 h-12 rounded-full border grid place-items-center text-lg"
                    style={{
                      background: 'rgba(139, 163, 197, 0.16)',
                      borderColor: 'rgba(240, 236, 221, 0.3)',
                      color: '#f0ecdd',
                    }}
                  >
                    🔒
                  </span>
                  <div className="space-y-1.5 max-w-md">
                    <p className="font-mono text-[11px] uppercase tracking-[0.16em] m-0" style={{ color: '#8ba3c5' }}>
                      F3SIM 1.0 · SIM.25152.VN
                    </p>
                    <h4 className="f3-display text-2xl sm:text-3xl m-0" style={{ color: '#f0ecdd' }}>
                      {isVi ? 'Đăng nhập để mở F3Sim 1.0' : 'Sign in to Launch F3Sim 1.0'}
                    </h4>
                    <p className="text-xs sm:text-sm m-0" style={{ color: '#c2cfe2' }}>
                      {isVi
                        ? 'Đăng nhập tài khoản F3DN để trực tiếp trải nghiệm giải đấu mô phỏng 3D ngay trên website.'
                        : 'Sign in with your F3DN account to launch the 3D tournament simulator right inside the website.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="f3-btn f3-btn-primary px-6 py-2.5 text-sm"
                  >
                    {isVi ? 'Đăng nhập / Đăng ký để chơi →' : 'Sign In / Sign Up to Play →'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
