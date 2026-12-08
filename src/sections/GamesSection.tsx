import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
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

interface Collectible {
  x: number;
  y: number;
  r: number;
  kind: 'sample' | 'core';
  pulse: number;
}

interface Hazard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

const ARENA_W = 720;
const ARENA_H = 420;
const MATCH_SECONDS = 35;
const F3SIM_URL = 'https://sim.25152.vn/#giai/00d65244';

export const GamesSection: React.FC = () => {
  const { lang, user, setAuthModalOpen, pushToast } = useAppStore();
  const isVi = lang === 'Vietnamese';

  const [activeMode, setActiveMode] = useState<'f3sim' | 'arcade'>('f3sim');
  const [simFullscreen, setSimFullscreen] = useState(false);
  const [simReloadKey, setSimReloadKey] = useState(0);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() => loadLeaderboard());
  const [phase, setPhase] = useState<'ready' | 'playing' | 'finished'>('ready');
  const [hud, setHud] = useState({ score: 0, combo: 1, timeLeft: MATCH_SECONDS, collected: 0 });
  const [lastResult, setLastResult] = useState<{ score: number; collected: number; isNewBest: boolean } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef({
    running: false,
    score: 0,
    combo: 1,
    comboTimer: 0,
    collected: 0,
    timeLeft: MATCH_SECONDS,
    botX: ARENA_W * 0.5,
    botY: ARENA_H * 0.5,
    targetX: ARENA_W * 0.5,
    targetY: ARENA_H * 0.5,
    pointerActive: false,
    keys: new Set<string>(),
    invuln: 0,
    items: [] as Collectible[],
    hazards: [] as Hazard[],
    particles: [] as Particle[],
    rafId: 0,
    lastTime: 0,
  });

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

  const recordScore = useCallback(
    (finalScore: number, collectedCount: number) => {
      if (!user) return;
      const uname = user.username.toLowerCase();
      let isNewBest = false;
      setLeaderboard((prev) => {
        const existing = prev.find((e) => e.username.toLowerCase() === uname);
        let next: LeaderboardEntry[];
        if (existing) {
          isNewBest = finalScore > existing.bestScore;
          next = prev.map((e) =>
            e.username.toLowerCase() === uname
              ? {
                  ...e,
                  displayName: user.displayName || user.username,
                  bestScore: Math.max(e.bestScore, finalScore),
                  gamesPlayed: e.gamesPlayed + 1,
                  updatedAt: new Date().toISOString().slice(0, 10),
                }
              : e
          );
        } else {
          isNewBest = finalScore > 0;
          next = [
            ...prev,
            {
              username: user.username,
              displayName: user.displayName || user.username,
              bestScore: finalScore,
              gamesPlayed: 1,
              updatedAt: new Date().toISOString().slice(0, 10),
            },
          ];
        }
        saveLeaderboard(next);
        return next;
      });
      setLastResult({ score: finalScore, collected: collectedCount, isNewBest });
      pushToast({
        type: 'success',
        title: isVi
          ? `Hoàn thành trận đấu: ${finalScore} điểm!`
          : `Match complete: ${finalScore} pts!`,
        message: isNewBest
          ? isVi
            ? 'Kỷ lục mới đã được cập nhật lên Bảng xếp hạng F3DN!'
            : 'New personal best recorded on the F3DN Leaderboard!'
          : undefined,
      });
    },
    [isVi, pushToast, user]
  );

  const spawnItem = (avoidX: number, avoidY: number): Collectible => {
    for (let tries = 0; tries < 10; tries += 1) {
      const x = 44 + Math.random() * (ARENA_W - 88);
      const y = 44 + Math.random() * (ARENA_H - 88);
      if (Math.hypot(x - avoidX, y - avoidY) > 95) {
        const isCore = Math.random() < 0.24;
        return { x, y, r: isCore ? 15 : 12, kind: isCore ? 'core' : 'sample', pulse: Math.random() * Math.PI * 2 };
      }
    }
    return { x: 80, y: 80, r: 12, kind: 'sample', pulse: 0 };
  };

  const startGame = () => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const g = gameRef.current;
    g.running = true;
    g.score = 0;
    g.combo = 1;
    g.comboTimer = 0;
    g.collected = 0;
    g.timeLeft = MATCH_SECONDS;
    g.botX = ARENA_W * 0.5;
    g.botY = ARENA_H * 0.5;
    g.targetX = ARENA_W * 0.5;
    g.targetY = ARENA_H * 0.5;
    g.invuln = 0;
    g.particles = [];
    g.items = [
      spawnItem(g.botX, g.botY),
      spawnItem(g.botX, g.botY),
      spawnItem(g.botX, g.botY),
      spawnItem(g.botX, g.botY),
    ];
    g.hazards = [
      { x: 90, y: 90, vx: 135, vy: 105, r: 17 },
      { x: ARENA_W - 90, y: ARENA_H - 90, vx: -125, vy: -115, r: 17 },
      { x: ARENA_W - 110, y: 95, vx: -110, vy: 130, r: 16 },
    ];
    g.lastTime = performance.now();
    setLastResult(null);
    setHud({ score: 0, combo: 1, timeLeft: MATCH_SECONDS, collected: 0 });
    setPhase('playing');
  };

  // Keyboard listeners while playing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!gameRef.current.running) return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) {
        e.preventDefault();
        gameRef.current.keys.add(k);
        gameRef.current.pointerActive = false;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      gameRef.current.keys.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Main 60fps Canvas Render & Physics Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let hudTick = 0;

    const drawArenaBackground = () => {
      const grad = ctx.createLinearGradient(0, 0, ARENA_W, ARENA_H);
      grad.addColorStop(0, '#041430');
      grad.addColorStop(1, '#0d2244');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      // FTC foam tile grid (6x4 tiles feel)
      ctx.strokeStyle = 'rgba(139, 163, 197, 0.14)';
      ctx.lineWidth = 1;
      for (let x = 60; x < ARENA_W; x += 60) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, ARENA_H);
        ctx.stroke();
      }
      for (let y = 60; y < ARENA_H; y += 60) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(ARENA_W, y);
        ctx.stroke();
      }

      // Center FTC arena ring
      ctx.strokeStyle = 'rgba(139, 163, 197, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ARENA_W / 2, ARENA_H / 2, 66, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle team watermark
      ctx.fillStyle = 'rgba(240, 236, 221, 0.08)';
      ctx.font = '700 18px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('F3DN · #25152', ARENA_W / 2, ARENA_H / 2);
    };

    const emitBurst = (x: number, y: number, color: string, count: number) => {
      const g = gameRef.current;
      for (let i = 0; i < count; i += 1) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 65 + Math.random() * 145;
        g.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.45 + Math.random() * 0.2,
          color,
        });
      }
    };

    const frame = (now: number) => {
      const g = gameRef.current;
      g.rafId = window.requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0.001, (now - g.lastTime) / 1000));
      g.lastTime = now;

      drawArenaBackground();

      if (g.running) {
        g.timeLeft = Math.max(0, g.timeLeft - dt);
        if (g.invuln > 0) g.invuln = Math.max(0, g.invuln - dt);
        if (g.comboTimer > 0) {
          g.comboTimer = Math.max(0, g.comboTimer - dt);
          if (g.comboTimer === 0) g.combo = 1;
        }

        // Robot movement (keyboard or smooth pointer follow)
        const speed = 340;
        let mx = 0;
        let my = 0;
        if (g.keys.has('arrowleft') || g.keys.has('a')) mx -= 1;
        if (g.keys.has('arrowright') || g.keys.has('d')) mx += 1;
        if (g.keys.has('arrowup') || g.keys.has('w')) my -= 1;
        if (g.keys.has('arrowdown') || g.keys.has('s')) my += 1;

        if (mx !== 0 || my !== 0) {
          const len = Math.hypot(mx, my) || 1;
          g.botX += (mx / len) * speed * dt;
          g.botY += (my / len) * speed * dt;
        } else if (g.pointerActive) {
          const dx = g.targetX - g.botX;
          const dy = g.targetY - g.botY;
          const alpha = 1 - Math.exp(-14 * dt);
          g.botX += dx * alpha;
          g.botY += dy * alpha;
        }

        g.botX = Math.max(24, Math.min(ARENA_W - 24, g.botX));
        g.botY = Math.max(24, Math.min(ARENA_H - 24, g.botY));

        // Update collectibles & check pickup
        for (let i = 0; i < g.items.length; i += 1) {
          const it = g.items[i];
          it.pulse += dt * 4.5;
          if (Math.hypot(g.botX - it.x, g.botY - it.y) < 22 + it.r) {
            const pts = (it.kind === 'core' ? 25 : 10) * g.combo;
            g.score += pts;
            g.collected += 1;
            g.combo = Math.min(4, g.combo + 1);
            g.comboTimer = 2.6;
            emitBurst(it.x, it.y, it.kind === 'core' ? '#00ffcf' : '#f0cf85', 10);
            g.items[i] = spawnItem(g.botX, g.botY);
          }
        }

        // Update patrolling defense bots
        const paceBoost = 1 + ((MATCH_SECONDS - g.timeLeft) / MATCH_SECONDS) * 0.45;
        for (let i = 0; i < g.hazards.length; i += 1) {
          const h = g.hazards[i];
          h.x += h.vx * paceBoost * dt;
          h.y += h.vy * paceBoost * dt;
          if (h.x < h.r + 8 || h.x > ARENA_W - h.r - 8) h.vx *= -1;
          if (h.y < h.r + 8 || h.y > ARENA_H - h.r - 8) h.vy *= -1;
          h.x = Math.max(h.r + 8, Math.min(ARENA_W - h.r - 8, h.x));
          h.y = Math.max(h.r + 8, Math.min(ARENA_H - h.r - 8, h.y));

          if (g.invuln <= 0 && Math.hypot(g.botX - h.x, g.botY - h.y) < 20 + h.r) {
            g.score = Math.max(0, g.score - 15);
            g.combo = 1;
            g.comboTimer = 0;
            g.invuln = 1.05;
            emitBurst(g.botX, g.botY, '#f28b82', 14);
          }
        }

        // Particles
        for (let i = g.particles.length - 1; i >= 0; i -= 1) {
          const pt = g.particles[i];
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.life -= dt;
          if (pt.life <= 0) g.particles.splice(i, 1);
        }

        hudTick += dt;
        if (hudTick >= 0.08 || g.timeLeft <= 0) {
          hudTick = 0;
          setHud({
            score: g.score,
            combo: g.combo,
            timeLeft: Math.ceil(g.timeLeft),
            collected: g.collected,
          });
        }

        if (g.timeLeft <= 0) {
          g.running = false;
          setPhase('finished');
          recordScore(g.score, g.collected);
        }
      }

      // Draw Collectibles
      for (const it of g.items) {
        const glow = 1 + Math.sin(it.pulse) * 0.14;
        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.scale(glow, glow);
        if (it.kind === 'core') {
          ctx.fillStyle = '#00ffcf';
          ctx.shadowColor = '#00ffcf';
          ctx.shadowBlur = 16;
          ctx.beginPath();
          ctx.moveTo(0, -it.r);
          ctx.lineTo(it.r, 0);
          ctx.lineTo(0, it.r);
          ctx.lineTo(-it.r, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = '#f0cf85';
          ctx.shadowColor = '#f0cf85';
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(0, 0, it.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw Hazards (Red Defense Bots)
      for (const h of g.hazards) {
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.fillStyle = 'rgba(242, 139, 130, 0.22)';
        ctx.beginPath();
        ctx.arc(0, 0, h.r + 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f28b82';
        ctx.strokeStyle = '#fff1f2';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-h.r + 2, -h.r + 2, (h.r - 2) * 2, (h.r - 2) * 2, 6);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Draw Particles
      for (const pt of g.particles) {
        ctx.globalAlpha = Math.max(0, pt.life * 1.8);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Draw F3DN Player Robot
      ctx.save();
      ctx.translate(g.botX, g.botY);
      if (g.invuln > 0 && Math.floor(g.invuln * 14) % 2 === 0) {
        ctx.globalAlpha = 0.45;
      }
      ctx.shadowColor = '#8ba3c5';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#f0ecdd';
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-20, -20, 40, 40, 10);
      ctx.fill();
      ctx.stroke();

      // Robot number plate
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#02122f';
      ctx.font = '700 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('25152', 0, 1);
      ctx.restore();
    };

    gameRef.current.lastTime = performance.now();
    gameRef.current.rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(gameRef.current.rafId);
  }, [recordScore, activeMode]);

  const updatePointerTarget = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !gameRef.current.running) return;
    const rect = canvas.getBoundingClientRect();
    gameRef.current.targetX = ((e.clientX - rect.left) / rect.width) * ARENA_W;
    gameRef.current.targetY = ((e.clientY - rect.top) / rect.height) * ARENA_H;
    gameRef.current.pointerActive = true;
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
          desc: 'Rèn kỹ năng điều khiển robot trên F3Sim 1.0 hoặc thử thách phản xạ nhanh với Cycle Rush 35 giây.',
        },
        {
          num: '03',
          title: 'Tranh hạng Cộng đồng F3DN',
          desc: 'Đăng nhập tài khoản để mở khóa sân đấu, lưu kỷ lục cá nhân và ghi tên lên Bảng xếp hạng trực tiếp.',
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
          desc: 'Practice driving strategies in F3Sim 1.0 or sharpen your cycle reflexes in 35s Cycle Rush Arcade.',
        },
        {
          num: '03',
          title: 'Community Leaderboard',
          desc: 'Sign in with your account to unlock the arena, save personal bests, and climb the live Leaderboard.',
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
                  F3DN #25152 · {isVi ? 'TRÒ CHƠI & BẢNG XẾP HẠNG' : 'ARCADE & LEADERBOARD'}
                </p>
                <h2
                  className="f3-display m-0"
                  style={{ fontSize: 'clamp(34px, 4.4vw, 52px)', lineHeight: 1.08, color: 'var(--fg)' }}
                >
                  {isVi ? 'Đấu trường Mini-Game FTC' : 'FTC Cycle Rush Arcade'}
                </h2>
                <p className="text-sm sm:text-base m-0" style={{ color: 'var(--fg-muted)' }}>
                  {isVi
                    ? 'Trò chơi nhỏ được đội F3DN thiết kế để giới thiệu tinh thần thi đấu Robotics, rèn luyện phản xạ điều khiển robot và kết nối cộng đồng qua bảng xếp hạng.'
                    : 'Built by Team F3DN to introduce FTC robotics strategy, sharpen driver reflexes, and bring our community together on a live leaderboard.'}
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

          {/* Mode Switcher: F3Sim 1.0 (3D Simulator) vs Cycle Rush Arcade */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="inline-flex items-center p-1 rounded-full border"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
            >
              <button
                type="button"
                onClick={() => setActiveMode('f3sim')}
                className="px-4 py-2 rounded-full text-xs sm:text-sm font-semibold border-0 cursor-pointer transition-all"
                style={{
                  background: activeMode === 'f3sim' ? 'var(--accent-fill)' : 'transparent',
                  color: activeMode === 'f3sim' ? 'var(--on-accent)' : 'var(--fg-muted)',
                }}
              >
                🤖 F3Sim 1.0 ({isVi ? 'Giải đấu 3D' : '3D Match'})
              </button>
              <button
                type="button"
                onClick={() => setActiveMode('arcade')}
                className="px-4 py-2 rounded-full text-xs sm:text-sm font-semibold border-0 cursor-pointer transition-all"
                style={{
                  background: activeMode === 'arcade' ? 'var(--accent-fill)' : 'transparent',
                  color: activeMode === 'arcade' ? 'var(--on-accent)' : 'var(--fg-muted)',
                }}
              >
                ⚡ Cycle Rush ({isVi ? 'Đua điểm 35s' : '35s Arcade'})
              </button>
            </div>

            {activeMode === 'f3sim' && (
              <div className="flex items-center gap-2">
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
            )}
          </div>

          {/* Main Interactive Area: Left Game/Simulator Arena + Right Live Leaderboard */}
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_360px] gap-6 lg:gap-8 items-start">
            {/* Left: F3Sim 1.0 Embedded 3D Simulator OR Cycle Rush Canvas */}
            <div
              className="rounded-3xl p-4 sm:p-5 border space-y-4"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', boxShadow: 'var(--shadow-2)' }}
            >
              {activeMode === 'f3sim' ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-mono text-xs" style={{ color: 'var(--fg-muted)' }}>
                      <span className="w-2 h-2 rounded-full" style={{ background: 'var(--green)' }} />
                      <span>F3Sim 1.0 · Giải đấu #00d65244</span>
                    </div>
                    <span className="font-mono text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                      {isVi ? 'Nhấn Toàn màn hình để lái mượt nhất' : 'Use Fullscreen for best driving experience'}
                    </span>
                  </div>

                  <div
                    className={
                      simFullscreen
                        ? 'fixed inset-0 z-[95] bg-[#02122f] flex flex-col'
                        : 'relative w-full aspect-[16/10] min-h-[380px] rounded-2xl overflow-hidden border bg-[#02122f]'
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
                              ? 'Đăng nhập tài khoản F3DN để trực tiếp trải nghiệm giải đấu mô phỏng 3D và lưu thành tích trên Bảng xếp hạng.'
                              : 'Sign in with your F3DN account to launch the 3D tournament simulator and track scores on the Leaderboard.'}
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
                </>
              ) : (
                <>
                  {/* Live Match HUD */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <div
                    className="px-3.5 py-1.5 rounded-full border font-mono text-xs tabular-nums"
                    style={{ background: 'var(--bg-high)', borderColor: 'var(--line)', color: 'var(--fg)' }}
                  >
                    {isVi ? 'ĐIỂM' : 'SCORE'}: <strong>{hud.score}</strong>
                  </div>
                  <div
                    className="px-3 py-1.5 rounded-full border font-mono text-xs tabular-nums"
                    style={{
                      background: hud.combo > 1 ? 'var(--accent-soft)' : 'var(--bg-high)',
                      borderColor: hud.combo > 1 ? 'var(--accent)' : 'var(--line)',
                      color: 'var(--fg)',
                    }}
                  >
                    COMBO <strong>×{hud.combo}</strong>
                  </div>
                  <div
                    className="px-3.5 py-1.5 rounded-full border font-mono text-xs tabular-nums"
                    style={{
                      background: hud.timeLeft <= 7 && phase === 'playing' ? 'rgba(242,139,130,0.18)' : 'var(--bg-high)',
                      borderColor: hud.timeLeft <= 7 && phase === 'playing' ? 'var(--danger)' : 'var(--line)',
                      color: 'var(--fg)',
                    }}
                  >
                    ⏱ <strong>{hud.timeLeft}s</strong>
                  </div>
                </div>

                {user && phase === 'playing' && (
                  <button
                    type="button"
                    onClick={startGame}
                    className="f3-btn f3-btn-line text-xs py-1.5 px-3.5"
                  >
                    ↻ {isVi ? 'Chơi lại' : 'Restart'}
                  </button>
                )}
              </div>

              {/* Arena Canvas Stage + Account Gate / Start / Result Overlays */}
              <div
                className="relative w-full aspect-[12/7] rounded-2xl overflow-hidden border select-none touch-none"
                style={{ borderColor: 'var(--line-strong)' }}
              >
                <canvas
                  ref={canvasRef}
                  width={ARENA_W}
                  height={ARENA_H}
                  onPointerDown={updatePointerTarget}
                  onPointerMove={updatePointerTarget}
                  className="w-full h-full block cursor-crosshair"
                />

                {/* Account Required Gate */}
                {!user && (
                  <div
                    className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-4"
                    style={{
                      background: 'rgba(2, 14, 38, 0.78)',
                      backdropFilter: 'blur(8px)',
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
                      <h4 className="f3-display text-2xl sm:text-3xl m-0" style={{ color: '#f0ecdd' }}>
                        {isVi ? 'Đăng nhập để bước vào sân đấu' : 'Sign in to Enter the Arena'}
                      </h4>
                      <p className="text-xs sm:text-sm m-0" style={{ color: '#c2cfe2' }}>
                        {isVi
                          ? 'Bạn cần có tài khoản F3DN để tham gia chơi, lưu kỷ lục cá nhân và đua top trên Bảng xếp hạng.'
                          : 'An F3DN account is required to play, save your personal best, and compete on the Leaderboard.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAuthModalOpen(true)}
                      className="f3-btn f3-btn-primary px-6 py-2.5 text-sm"
                    >
                      {isVi ? 'Đăng nhập / Đăng ký ngay →' : 'Sign In / Sign Up to Play →'}
                    </button>
                  </div>
                )}

                {/* Ready Overlay (Logged In) */}
                {user && phase === 'ready' && (
                  <div
                    className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-4"
                    style={{
                      background: 'rgba(2, 14, 38, 0.68)',
                      backdropFilter: 'blur(6px)',
                    }}
                  >
                    <div className="space-y-1.5 max-w-md">
                      <p className="font-mono text-[11px] uppercase tracking-[0.16em] m-0" style={{ color: '#8ba3c5' }}>
                        FTC DECODE · CYCLE RUSH
                      </p>
                      <h4 className="f3-display text-2xl sm:text-3xl m-0" style={{ color: '#f0ecdd' }}>
                        {isVi ? `Sẵn sàng chưa, ${user.displayName || user.username}?` : `Ready, ${user.displayName || user.username}?`}
                      </h4>
                      <p className="text-xs sm:text-sm m-0" style={{ color: '#c2cfe2' }}>
                        {isVi
                          ? 'Rê chuột / chạm hoặc dùng WASD để lái robot #25152 ăn chấm vàng (+10), lõi xanh (+25) và né robot đỏ (-15).'
                          : 'Move with Mouse/Touch or WASD to grab Gold Samples (+10), Cyan Cores (+25), and dodge Red Bots (-15).'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={startGame}
                      className="f3-btn f3-btn-primary px-7 py-2.5 text-sm"
                    >
                      ▶ {isVi ? 'Bắt đầu trận đấu (35s)' : 'Start 35s Match'}
                    </button>
                  </div>
                )}

                {/* Match Finished Overlay */}
                {user && phase === 'finished' && lastResult && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-4"
                    style={{
                      background: 'rgba(2, 14, 38, 0.82)',
                      backdropFilter: 'blur(8px)',
                    }}
                  >
                    {lastResult.isNewBest && (
                      <span
                        className="px-3 py-1 rounded-full font-mono text-[11px] uppercase tracking-widest border"
                        style={{
                          background: 'rgba(125, 211, 176, 0.18)',
                          borderColor: 'rgba(125, 211, 176, 0.5)',
                          color: '#7dd3b0',
                        }}
                      >
                        ✦ {isVi ? 'Kỷ lục cá nhân mới!' : 'New Personal Best!'}
                      </span>
                    )}
                    <div className="space-y-1">
                      <p className="font-mono text-xs m-0" style={{ color: '#8ba3c5' }}>
                        {isVi ? 'HẾT GIỜ · ĐIỂM CỦA BẠN' : 'TIME UP · FINAL SCORE'}
                      </p>
                      <div className="f3-display text-5xl sm:text-6xl font-bold" style={{ color: '#f0ecdd' }}>
                        {lastResult.score}
                      </div>
                      <p className="text-xs m-0" style={{ color: '#c2cfe2' }}>
                        {isVi
                          ? `Đã thu thập ${lastResult.collected} vật phẩm · Đã cập nhật Bảng xếp hạng`
                          : `Collected ${lastResult.collected} elements · Leaderboard updated`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={startGame}
                      className="f3-btn f3-btn-primary px-6 py-2.5 text-sm"
                    >
                      ↻ {isVi ? 'Chơi ván mới' : 'Play Again'}
                    </button>
                  </motion.div>
                )}
              </div>

                  {/* Compact Legend */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono" style={{ color: 'var(--fg-faint)' }}>
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: '#f0cf85' }} />
                        Sample +10
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rotate-45 inline-block" style={{ background: '#00ffcf' }} />
                        Core +25
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: '#f28b82' }} />
                        Bot -15
                      </span>
                    </div>
                    <span>{isVi ? 'Điều khiển: Chuột / Chạm / WASD' : 'Controls: Mouse / Touch / WASD'}</span>
                  </div>
                </>
              )}
            </div>

            {/* Right: Live F3DN Leaderboard */}
            <aside
              className="rounded-3xl p-5 sm:p-6 border space-y-5"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', boxShadow: 'var(--shadow-2)' }}
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--line)' }}>
                <div>
                  <p className="f3-eyebrow m-0 text-[10px]">
                    {isVi ? 'BẢNG XẾP HẠNG TRỰC TIẾP' : 'LIVE RANKINGS'}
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
                            @{entry.username} · {entry.gamesPlayed} {isVi ? 'ván' : 'runs'}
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

              {/* Current Player Summary Footer */}
              <div
                className="rounded-2xl p-3.5 border text-xs flex items-center justify-between gap-2"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)', color: 'var(--fg-muted)' }}
              >
                {user ? (
                  userRank ? (
                    <>
                      <span>
                        {isVi ? 'Hạng của bạn:' : 'Your rank:'}{' '}
                        <strong style={{ color: 'var(--fg)' }}>#{userRank.rank}</strong>
                      </span>
                      <span className="font-mono" style={{ color: 'var(--accent)' }}>
                        Best: {userRank.entry.bestScore}
                      </span>
                    </>
                  ) : (
                    <span>
                      {isVi ? 'Chơi ván đầu tiên để ghi tên lên bảng!' : 'Play your first match to join the board!'}
                    </span>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="w-full border-0 bg-transparent p-0 text-xs font-semibold cursor-pointer underline underline-offset-2"
                    style={{ color: 'var(--accent)' }}
                  >
                    {isVi ? 'Đăng nhập để lưu hạng của bạn →' : 'Sign in to track your rank →'}
                  </button>
                )}
              </div>
            </aside>
          </div>
        </div>
      </div>
    </section>
  );
};
