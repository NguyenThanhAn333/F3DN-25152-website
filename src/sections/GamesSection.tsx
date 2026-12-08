import React, { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';

interface LeaderboardEntry {
  username: string;
  displayName: string;
  bestScore: number;
  gamesPlayed: number;
  updatedAt: string;
}

const LB_STORAGE_KEY = 'f3dn_arcade_leaderboard_v1';
const LB_CHANNEL_NAME = 'f3dn_arcade_lb_sync';
const F3SIM_URL = 'https://sim.25152.vn/#giai/00d65244';

const DEFAULT_LEADERBOARD: LeaderboardEntry[] = [
  { username: 'f3dn_driver', displayName: 'F3DN Drive Captain', bestScore: 340, gamesPlayed: 14, updatedAt: '2026-03-10' },
  { username: 'auto_coder', displayName: 'Auto Vision Lead', bestScore: 285, gamesPlayed: 11, updatedAt: '2026-03-09' },
  { username: 'cad_architect', displayName: 'CAD & Mechanics', bestScore: 245, gamesPlayed: 9, updatedAt: '2026-03-08' },
  { username: 'pit_chief', displayName: 'Pit Crew #25152', bestScore: 195, gamesPlayed: 7, updatedAt: '2026-03-06' },
  { username: 'rookie_ftc', displayName: 'STEM Rookie', bestScore: 140, gamesPlayed: 5, updatedAt: '2026-03-05' },
];

function loadLeaderboard(): LeaderboardEntry[] {
  if (typeof window === 'undefined') return DEFAULT_LEADERBOARD;
  try {
    const raw = window.localStorage.getItem(LB_STORAGE_KEY);
    if (!raw) return DEFAULT_LEADERBOARD;
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_LEADERBOARD;
  } catch {
    return DEFAULT_LEADERBOARD;
  }
}

function saveLeaderboard(entries: LeaderboardEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LB_STORAGE_KEY, JSON.stringify(entries));
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(LB_CHANNEL_NAME);
      ch.postMessage(entries);
      ch.close();
    }
  } catch {
    // ignore storage quota errors
  }
}

export const GamesSection: React.FC = () => {
  const { lang, user, setAuthModalOpen, pushToast } = useAppStore();
  const isVi = lang === 'Vietnamese';

  const [simFullscreen, setSimFullscreen] = useState(false);
  const [simReloadKey, setSimReloadKey] = useState(0);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() => loadLeaderboard());
  const [scoreInput, setScoreInput] = useState('');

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

  // Sync leaderboard across browser tabs
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined;
    const ch = new BroadcastChannel(LB_CHANNEL_NAME);
    ch.onmessage = (ev: MessageEvent<LeaderboardEntry[]>) => {
      if (Array.isArray(ev.data)) setLeaderboard(ev.data);
    };
    return () => ch.close();
  }, []);

  const sortedLeaderboard = useMemo(
    () => [...leaderboard].sort((a, b) => b.bestScore - a.bestScore || b.gamesPlayed - a.gamesPlayed),
    [leaderboard]
  );

  const userRank = useMemo(() => {
    if (!user) return null;
    const idx = sortedLeaderboard.findIndex((e) => e.username.toLowerCase() === user.username.toLowerCase());
    return idx >= 0 ? { rank: idx + 1, entry: sortedLeaderboard[idx] } : null;
  }, [sortedLeaderboard, user]);

  const handleSubmitScore = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const val = Math.round(Number(scoreInput));
    if (!Number.isFinite(val) || val <= 0 || val > 9999) {
      pushToast({
        type: 'error',
        title: isVi ? 'Điểm không hợp lệ' : 'Invalid score',
        message: isVi ? 'Vui lòng nhập điểm trận F3Sim từ 1 đến 9999.' : 'Enter a valid F3Sim score (1–9999).',
      });
      return;
    }

    const uname = user.username.toLowerCase();
    let isNewBest = false;
    setLeaderboard((prev) => {
      const existing = prev.find((entry) => entry.username.toLowerCase() === uname);
      let next: LeaderboardEntry[];
      if (existing) {
        isNewBest = val > existing.bestScore;
        next = prev.map((entry) =>
          entry.username.toLowerCase() === uname
            ? {
                ...entry,
                displayName: user.displayName || user.username,
                bestScore: Math.max(entry.bestScore, val),
                gamesPlayed: entry.gamesPlayed + 1,
                updatedAt: new Date().toISOString().slice(0, 10),
              }
            : entry
        );
      } else {
        isNewBest = true;
        next = [
          ...prev,
          {
            username: user.username,
            displayName: user.displayName || user.username,
            bestScore: val,
            gamesPlayed: 1,
            updatedAt: new Date().toISOString().slice(0, 10),
          },
        ];
      }
      saveLeaderboard(next);
      return next;
    });

    setScoreInput('');
    pushToast({
      type: 'success',
      title: isVi ? `Đã ghi nhận ${val} điểm F3Sim!` : `Logged ${val} F3Sim pts!`,
      message: isNewBest
        ? isVi
          ? 'Kỷ lục cá nhân mới đã lên Bảng xếp hạng F3DN!'
          : 'New personal best updated on the F3DN Leaderboard!'
        : undefined,
    });
  };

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
          title: 'Tranh hạng Cộng đồng F3DN',
          desc: 'Đăng nhập tài khoản để mở khóa F3Sim 1.0, lưu kỷ lục cá nhân và đua top trên Bảng xếp hạng.',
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
          title: 'Community Leaderboard',
          desc: 'Sign in with your account to unlock F3Sim 1.0, log personal bests, and climb the live Leaderboard.',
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
                  F3DN #25152 · {isVi ? 'MÔ PHỎNG 3D & BẢNG XẾP HẠNG' : '3D SIMULATOR & LEADERBOARD'}
                </p>
                <h2
                  className="f3-display m-0"
                  style={{ fontSize: 'clamp(34px, 4.4vw, 52px)', lineHeight: 1.08, color: 'var(--fg)' }}
                >
                  {isVi ? 'Đấu trường 3D F3Sim 1.0' : 'F3Sim 1.0 · 3D FTC Arena'}
                </h2>
                <p className="text-sm sm:text-base m-0" style={{ color: 'var(--fg-muted)' }}>
                  {isVi
                    ? 'Nền tảng mô phỏng giải đấu Robotics 3D của đội tuyển F3DN giúp bạn trải nghiệm cảm giác lái robot FTC, luyện tập chiến thuật và tranh hạng cùng cộng đồng.'
                    : 'F3DN’s 3D FTC tournament simulator built for hands-on robot driving practice, strategy testing, and community leaderboard competition.'}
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

          {/* Main Interactive Area: Left F3Sim 1.0 Simulator + Right Live Leaderboard */}
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_350px] gap-6 lg:gap-8 items-start">
            {/* Left: F3Sim 1.0 Embedded 3D Simulator */}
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
                    : 'relative w-full aspect-[16/10] min-h-[420px] rounded-2xl overflow-hidden border bg-[#02122f]'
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
                          ? 'Đăng nhập tài khoản F3DN để trực tiếp trải nghiệm giải đấu mô phỏng 3D và ghi điểm lên Bảng xếp hạng.'
                          : 'Sign in with your F3DN account to launch the 3D tournament simulator and post scores to the Leaderboard.'}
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

            {/* Right: Live F3DN Leaderboard */}
            <aside
              className="rounded-3xl p-5 sm:p-6 border space-y-5"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', boxShadow: 'var(--shadow-2)' }}
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--line)' }}>
                <div>
                  <p className="f3-eyebrow m-0 text-[10px]">
                    {isVi ? 'BẢNG XẾP HẠNG F3SIM' : 'F3SIM RANKINGS'}
                  </p>
                  <h3 className="f3-display text-2xl m-0 mt-0.5" style={{ color: 'var(--fg)' }}>
                    Leaderboard
                  </h3>
                </div>
                <span
                  className="px-2.5 py-1 rounded-full font-mono text-[11px] border"
                  style={{ background: 'var(--accent-soft)', borderColor: 'var(--line)', color: 'var(--fg)' }}
                >
                  TOP {Math.min(8, sortedLeaderboard.length)}
                </span>
              </div>

              <ol className="list-none m-0 p-0 space-y-2">
                {sortedLeaderboard.slice(0, 8).map((entry, idx) => {
                  const isMe = user && entry.username.toLowerCase() === user.username.toLowerCase();
                  const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
                  return (
                    <li
                      key={entry.username}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border transition-colors"
                      style={{
                        background: isMe ? 'var(--accent-soft)' : 'var(--bg-high)',
                        borderColor: isMe ? 'var(--accent)' : 'var(--line)',
                      }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-7 text-center font-mono text-xs font-bold shrink-0"
                          style={{ color: idx < 3 ? 'var(--fg)' : 'var(--fg-faint)' }}
                        >
                          {medal}
                        </span>
                        <div className="min-w-0">
                          <p className="m-0 text-sm font-semibold truncate" style={{ color: 'var(--fg)' }}>
                            {entry.displayName}
                            {isMe && (
                              <span
                                className="ml-1.5 px-1.5 py-0.5 rounded font-mono text-[10px]"
                                style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                              >
                                {isVi ? 'Bạn' : 'You'}
                              </span>
                            )}
                          </p>
                          <p className="m-0 font-mono text-[11px] truncate" style={{ color: 'var(--fg-faint)' }}>
                            @{entry.username} · {entry.gamesPlayed} {isVi ? 'trận' : 'runs'}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold tabular-nums shrink-0" style={{ color: 'var(--fg)' }}>
                        {entry.bestScore}
                      </span>
                    </li>
                  );
                })}
              </ol>

              {/* Log F3Sim Match Score */}
              {user ? (
                <form onSubmit={handleSubmitScore} className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--line)' }}>
                  <label className="block font-mono text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                    {isVi ? 'Ghi điểm trận F3Sim của bạn:' : 'Log your F3Sim match score:'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={9999}
                      value={scoreInput}
                      onChange={(e) => setScoreInput(e.target.value)}
                      placeholder={isVi ? 'VD: 260' : 'e.g. 260'}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border text-xs font-mono outline-none"
                      style={{
                        background: 'var(--bg-high)',
                        borderColor: 'var(--line-strong)',
                        color: 'var(--fg)',
                      }}
                    />
                    <button type="submit" className="f3-btn f3-btn-primary text-xs py-2 px-3.5 shrink-0">
                      {isVi ? 'Lưu điểm' : 'Submit'}
                    </button>
                  </div>
                  {userRank && (
                    <div className="flex items-center justify-between text-[11px] font-mono pt-1" style={{ color: 'var(--fg-muted)' }}>
                      <span>
                        {isVi ? 'Hạng của bạn:' : 'Your rank:'}{' '}
                        <strong style={{ color: 'var(--fg)' }}>#{userRank.rank}</strong>
                      </span>
                      <span style={{ color: 'var(--accent)' }}>Best: {userRank.entry.bestScore}</span>
                    </div>
                  )}
                </form>
              ) : (
                <div
                  className="rounded-2xl p-3.5 border text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
                >
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="w-full border-0 bg-transparent p-0 text-xs font-semibold cursor-pointer underline underline-offset-2"
                    style={{ color: 'var(--accent)' }}
                  >
                    {isVi ? 'Đăng nhập để chơi & lưu hạng →' : 'Sign in to play & rank →'}
                  </button>
                </div>
              )}
            </aside>
          </div>
        </div>
      </div>
    </section>
  );
};
