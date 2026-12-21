import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Language } from '../../types';
import { FTC_CARDS, pickText, shuffleArray, type FtcCard } from './ftcDeckData';
import { launchFireworks } from './fireworks';
import { MinimalIllust } from '../../components/MinimalIllustrations';

interface FloatingTarget {
  uid: string;
  card: FtcCard;
  x: number; // percentage 12..88
  y: number; // percentage 18..72
  vx: number; // % per second
  vy: number; // % per second
  state: 'idle' | 'correct' | 'wrong';
}

interface LaserBeam {
  id: number;
  x2: number; // %
  y2: number; // %
  color: string;
}

interface FloatPopup {
  id: number;
  x: number; // %
  y: number; // %
  text: string;
  color: string;
}

interface BlastGameProps {
  cards: FtcCard[];
  lang: Language;
  bestScore: number;
  onComplete: (score: number) => void;
}

function createWave(source: FtcCard[], lastCardId: string | null): {
  promptCard: FtcCard;
  targets: FloatingTarget[];
} {
  const candidates = source.length > 1 && lastCardId
    ? source.filter((c) => c.id !== lastCardId)
    : source;
  const promptCard = candidates[Math.floor(Math.random() * candidates.length)] ?? source[0];

  const distractorPool = source.length >= 5 ? source : FTC_CARDS;
  const distractors = shuffleArray(distractorPool.filter((c) => c.id !== promptCard.id)).slice(0, 4);
  const waveCards = shuffleArray([promptCard, ...distractors]);

  // Well-spaced initial anchor slots so targets don't start stacked on top of each other
  const slots: Array<[number, number]> = shuffleArray([
    [20, 26],
    [50, 22],
    [80, 27],
    [28, 56],
    [72, 56],
  ]);

  const targets: FloatingTarget[] = waveCards.map((card, idx) => {
    const [sx, sy] = slots[idx] ?? [50, 40];
    const angle = Math.random() * Math.PI * 2;
    const speed = 7 + Math.random() * 6; // % per second
    return {
      uid: `${card.id}-${Date.now()}-${idx}`,
      card,
      x: sx + (Math.random() - 0.5) * 6,
      y: sy + (Math.random() - 0.5) * 6,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      state: 'idle',
    };
  });

  return { promptCard, targets };
}

export const BlastGame: React.FC<BlastGameProps> = ({
  cards,
  lang,
  bestScore,
  onComplete,
}) => {
  const isVi = lang === 'Vietnamese';
  const [duration, setDuration] = useState<45 | 60 | 90>(60);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'finished'>('ready');
  const [timeLeft, setTimeLeft] = useState<number>(60);
  const [promptCard, setPromptCard] = useState<FtcCard | null>(null);
  const [targets, setTargets] = useState<FloatingTarget[]>([]);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [blastedCount, setBlastedCount] = useState(0);
  const [shotsCount, setShotsCount] = useState(0);
  const [missedCards, setMissedCards] = useState<FtcCard[]>([]);
  const [cannonDeg, setCannonDeg] = useState(0);
  const [beams, setBeams] = useState<LaserBeam[]>([]);
  const [popups, setPopups] = useState<FloatPopup[]>([]);
  const [isNewRecord, setIsNewRecord] = useState(false);

  const arenaRef = useRef<HTMLDivElement | null>(null);
  const scoreRef = useRef(0);
  const waveLockRef = useRef(false);
  const idCounterRef = useRef(1);
  const nextWaveTimerRef = useRef<number | null>(null);

  scoreRef.current = score;

  // Reset when deck category changes
  useEffect(() => {
    if (nextWaveTimerRef.current) window.clearTimeout(nextWaveTimerRef.current);
    waveLockRef.current = false;
    setPhase('ready');
    setTimeLeft(duration);
    setPromptCard(null);
    setTargets([]);
    setBeams([]);
    setPopups([]);
  }, [cards, duration]);

  useEffect(
    () => () => {
      if (nextWaveTimerRef.current) window.clearTimeout(nextWaveTimerRef.current);
    },
    []
  );

  const startGame = useCallback(() => {
    if (nextWaveTimerRef.current) window.clearTimeout(nextWaveTimerRef.current);
    waveLockRef.current = false;
    const wave = createWave(cards, null);
    setPromptCard(wave.promptCard);
    setTargets(wave.targets);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setBlastedCount(0);
    setShotsCount(0);
    setMissedCards([]);
    setBeams([]);
    setPopups([]);
    setIsNewRecord(false);
    setTimeLeft(duration);
    setPhase('playing');
  }, [cards, duration]);

  // Countdown timer
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 0.1) {
          return 0;
        }
        return Math.max(0, Math.round((prev - 0.1) * 10) / 10);
      });
    }, 100);
    return () => window.clearInterval(interval);
  }, [phase]);

  // Trigger finish when timer reaches 0
  useEffect(() => {
    if (phase === 'playing' && timeLeft <= 0) {
      if (nextWaveTimerRef.current) window.clearTimeout(nextWaveTimerRef.current);
      setPhase('finished');
      const finalScore = scoreRef.current;
      const newRec = finalScore > bestScore && finalScore > 0;
      setIsNewRecord(newRec);
      if (finalScore > 0) {
        launchFireworks(newRec ? 'grand' : 'celebrate');
      }
      onComplete(finalScore);
    }
  }, [phase, timeLeft, bestScore, onComplete]);

  // Smooth 60fps target drift & wall bounce
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      setTargets((prev) =>
        prev.map((t) => {
          if (t.state === 'correct') return t;
          let nx = t.x + t.vx * dt;
          let ny = t.y + t.vy * dt;
          let nvx = t.vx;
          let nvy = t.vy;

          if (nx < 13) {
            nx = 13;
            nvx = Math.abs(nvx);
          } else if (nx > 87) {
            nx = 87;
            nvx = -Math.abs(nvx);
          }

          if (ny < 18) {
            ny = 18;
            nvy = Math.abs(nvy);
          } else if (ny > 73) {
            ny = 73;
            nvy = -Math.abs(nvy);
          }

          return { ...t, x: nx, y: ny, vx: nvx, vy: nvy };
        })
      );

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [phase]);

  const handleArenaPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!arenaRef.current) return;
    const rect = arenaRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.bottom - 36;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    setCannonDeg(Math.max(-76, Math.min(76, deg)));
  };

  const spawnBeamAndPopup = (xPct: number, yPct: number, text: string, color: string) => {
    const id = idCounterRef.current++;
    setBeams((prev) => [...prev, { id, x2: xPct, y2: yPct, color }]);
    setPopups((prev) => [...prev, { id, x: xPct, y: yPct, text, color }]);
    window.setTimeout(() => {
      setBeams((prev) => prev.filter((b) => b.id !== id));
    }, 180);
    window.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 720);
  };

  const handleBlastTarget = (target: FloatingTarget) => {
    if (phase !== 'playing' || !promptCard || waveLockRef.current || target.state === 'correct') {
      return;
    }

    // Aim cannon right at the clicked target (great for touch devices)
    const dx = target.x - 50;
    const dy = target.y - 92;
    const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    setCannonDeg(Math.max(-76, Math.min(76, deg)));
    setShotsCount((n) => n + 1);

    if (target.card.id === promptCard.id) {
      waveLockRef.current = true;
      const nextCombo = combo + 1;
      const mult = Math.min(1 + Math.floor(nextCombo / 3), 4);
      const earned = 100 * mult;

      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
      setBlastedCount((n) => n + 1);
      setScore((s) => s + earned);

      setTargets((prev) =>
        prev.map((t) => (t.uid === target.uid ? { ...t, state: 'correct' } : t))
      );

      spawnBeamAndPopup(target.x, target.y, `+${earned}${mult > 1 ? ` (x${mult})` : ''}`, 'var(--green)');

      if (nextCombo > 0 && nextCombo % 4 === 0) {
        launchFireworks('mini');
      }

      const prevId = promptCard.id;
      nextWaveTimerRef.current = window.setTimeout(() => {
        const nextWave = createWave(cards, prevId);
        setPromptCard(nextWave.promptCard);
        setTargets(nextWave.targets);
        waveLockRef.current = false;
      }, 260);
    } else {
      // Wrong asteroid blasted!
      setCombo(0);
      setTimeLeft((t) => Math.max(0, Math.round((t - 2) * 10) / 10));
      setMissedCards((prev) =>
        prev.some((c) => c.id === promptCard.id) ? prev : [...prev, promptCard]
      );
      setTargets((prev) =>
        prev.map((t) => (t.uid === target.uid ? { ...t, state: 'wrong' } : t))
      );
      spawnBeamAndPopup(target.x, target.y, '-2.0s', 'var(--danger)');

      window.setTimeout(() => {
        setTargets((prev) =>
          prev.map((t) => (t.uid === target.uid && t.state === 'wrong' ? { ...t, state: 'idle' } : t))
        );
      }, 340);
    }
  };

  const accuracy = shotsCount > 0 ? Math.round((blastedCount / shotsCount) * 100) : 100;
  const currentMult = Math.min(1 + Math.floor(combo / 3), 4);

  return (
    <div className="space-y-5">
      {/* HUD bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <span
            className="px-3.5 py-1.5 rounded-full border text-sm font-bold"
            style={{
              background: 'var(--bg-high)',
              borderColor:
                phase === 'playing' && timeLeft <= 10
                  ? 'var(--danger)'
                  : phase === 'playing'
                    ? 'var(--accent)'
                    : 'var(--line-strong)',
              color: phase === 'playing' && timeLeft <= 10 ? 'var(--danger)' : 'var(--fg)',
            }}
          >
            ⏱ {timeLeft.toFixed(1)}s
          </span>

          <span
            className="px-3 py-1.5 rounded-full border"
            style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)' }}
          >
            {isVi ? 'Điểm' : 'Score'}: <strong style={{ color: 'var(--accent)' }}>{score}</strong>
          </span>

          <span
            className="px-3 py-1.5 rounded-full border"
            style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)' }}
          >
            Combo:{' '}
            <strong style={{ color: combo >= 3 ? 'var(--green)' : 'var(--fg)' }}>
              {combo} {currentMult > 1 ? `(x${currentMult})` : ''}
            </strong>
          </span>

          {bestScore > 0 && (
            <span
              className="px-3 py-1.5 rounded-full border"
              style={{ background: 'var(--bg-high)', borderColor: 'var(--line)', color: 'var(--fg-faint)' }}
            >
              {isVi ? 'Kỷ lục' : 'Best'}: {bestScore}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 font-mono text-xs">
          <span style={{ color: 'var(--fg-faint)' }}>{isVi ? 'Thời gian:' : 'Timer:'}</span>
          {([45, 60, 90] as const).map((sec) => (
            <button
              key={sec}
              type="button"
              disabled={phase === 'playing'}
              onClick={() => setDuration(sec)}
              className="px-2.5 py-1 rounded-full border cursor-pointer transition-colors disabled:opacity-50"
              style={{
                background: duration === sec ? 'var(--accent-soft)' : 'transparent',
                borderColor: duration === sec ? 'var(--accent)' : 'var(--line-strong)',
                color: 'var(--fg)',
              }}
            >
              {sec}s
            </button>
          ))}
          {phase === 'playing' && (
            <button
              type="button"
              onClick={startGame}
              className="px-3 py-1 rounded-full border cursor-pointer"
              style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            >
              {isVi ? 'Chơi lại' : 'Restart'}
            </button>
          )}
        </div>
      </div>

      {/* Prompt Banner while playing */}
      {phase === 'playing' && promptCard && (
        <div
          className="rounded-2xl p-4 sm:p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{ background: 'var(--bg-high)', borderColor: 'var(--accent)' }}
        >
          <div className="space-y-1">
            <span className="font-mono text-[11px] uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
              <MinimalIllust name="target" size={14} /> {isVi ? 'Bắn đúng thuật ngữ cho định nghĩa này' : 'Blast the term matching this definition'} ·{' '}
              {promptCard.tag}
            </span>
            <p className="text-sm sm:text-base font-semibold leading-snug">
              {pickText(promptCard.shortDef, lang)}
            </p>
          </div>
          <span
            className="font-mono text-xs px-3 py-1 rounded-full border shrink-0 self-start sm:self-center"
            style={{ borderColor: 'var(--line-strong)', color: 'var(--fg-faint)' }}
          >
            {isVi ? `Đã hạ: ${blastedCount}` : `Blasted: ${blastedCount}`}
          </span>
        </div>
      )}

      {/* Main Arena / Ready / Finished */}
      {phase === 'finished' ? (
        <div
          className="rounded-2xl p-6 sm:p-10 space-y-6 border"
          style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)' }}
        >
          <div className="text-center space-y-2">
            <span
              className="inline-block px-3.5 py-1 rounded-full font-mono text-xs border"
              style={{
                background: isNewRecord
                  ? 'color-mix(in srgb, var(--amber) 18%, transparent)'
                  : 'color-mix(in srgb, var(--green) 14%, transparent)',
                borderColor: isNewRecord ? 'var(--amber)' : 'var(--green)',
                color: isNewRecord ? 'var(--amber)' : 'var(--green)',
              }}
            >
              {isNewRecord
                ? isVi
                  ? '★ KỶ LỤC BLAST MỚI!'
                  : '★ NEW BLAST RECORD!'
                : isVi
                  ? 'HẾT GIỜ · FTC BLAST'
                  : 'TIME UP · FTC BLAST'}
            </span>
            <h3 className="f3-display text-4xl sm:text-5xl">{score} pts</h3>
          </div>

          <div className="grid grid-cols-3 gap-3 max-w-lg mx-auto text-center">
            <div className="rounded-xl p-4 border" style={{ borderColor: 'var(--line)', background: 'var(--bg-raised)' }}>
              <div className="font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Bắn trúng' : 'Blasted'}
              </div>
              <div className="font-mono text-2xl font-bold mt-1" style={{ color: 'var(--green)' }}>
                {blastedCount}
              </div>
            </div>
            <div className="rounded-xl p-4 border" style={{ borderColor: 'var(--line)', background: 'var(--bg-raised)' }}>
              <div className="font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Chính xác' : 'Accuracy'}
              </div>
              <div className="font-mono text-2xl font-bold mt-1" style={{ color: 'var(--accent)' }}>
                {accuracy}%
              </div>
            </div>
            <div className="rounded-xl p-4 border" style={{ borderColor: 'var(--line)', background: 'var(--bg-raised)' }}>
              <div className="font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
                Max Combo
              </div>
              <div className="font-mono text-2xl font-bold mt-1" style={{ color: 'var(--amber)' }}>
                {maxCombo}
              </div>
            </div>
          </div>

          {missedCards.length > 0 && (
            <div className="space-y-3 pt-2">
              <h4 className="font-mono text-xs uppercase tracking-wider" style={{ color: 'var(--amber)' }}>
                {isVi
                  ? `Thuật ngữ bị bắn nhầm (${missedCards.length})`
                  : `Missed Terms to Review (${missedCards.length})`}
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {missedCards.map((card) => (
                  <div
                    key={card.id}
                    className="rounded-xl p-4 border space-y-1"
                    style={{ borderColor: 'var(--line)', background: 'var(--bg-raised)' }}
                  >
                    <div className="font-semibold text-sm">{pickText(card.term, lang)}</div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                      {pickText(card.shortDef, lang)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="text-center pt-2">
            <button type="button" onClick={startGame} className="f3-btn f3-btn-primary">
              <span className="inline-flex items-center gap-1.5">{isVi ? 'Bắn lượt mới' : 'Play Blast Again'} <MinimalIllust name="rocket" size={14} /></span>
            </button>
          </div>
        </div>
      ) : (
        <div
          ref={arenaRef}
          className="f3-blast-arena"
          onPointerMove={handleArenaPointerMove}
        >
          {/* SVG Laser Beams */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            style={{ zIndex: 5 }}
          >
            {beams.map((beam) => (
              <line
                key={beam.id}
                x1="50"
                y1="91"
                x2={beam.x2}
                y2={beam.y2}
                stroke={beam.color}
                strokeWidth="0.9"
                strokeLinecap="round"
                opacity="0.92"
              />
            ))}
          </svg>

          {/* Ready Overlay */}
          {phase === 'ready' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center space-y-4">
              <span
                className="px-3.5 py-1 rounded-full font-mono text-xs border"
                style={{
                  background: 'var(--accent-soft)',
                  borderColor: 'var(--accent)',
                  color: 'var(--fg)',
                }}
              >
                QUIZLET BLAST MODE · FTC EDITION
              </span>
              <h3 className="f3-display text-3xl sm:text-4xl">
                {isVi ? 'Ngắm chuẩn & Bắn hạ thuật ngữ FTC!' : 'Aim & Blast the Matching FTC Term!'}
              </h3>
              <p className="text-sm max-w-md leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                {isVi
                  ? 'Đọc định nghĩa phía trên rồi bấm vào mục tiêu trôi nổi có thuật ngữ đúng để bắn tia năng lượng. Chuỗi combo càng cao điểm càng nhân lớn (tối đa x4), bắn nhầm bị trừ -2.0s!'
                  : 'Read the definition prompt and click the floating asteroid with the matching FTC term. Build streaks for up to x4 score multipliers — wrong hits cost -2.0s!'}
              </p>
              <button type="button" onClick={startGame} className="f3-btn f3-btn-primary">
                <span className="inline-flex items-center gap-1.5">{isVi ? `Bắt đầu bắn (${duration}s)` : `Launch Blast (${duration}s)`} <MinimalIllust name="rocket" size={14} /></span>
              </button>
            </div>
          )}

          {/* Floating Asteroid Targets */}
          {phase === 'playing' &&
            targets.map((target) => {
              const cls = [
                'f3-blast-target',
                target.state === 'correct' ? 'is-hit-correct' : '',
                target.state === 'wrong' ? 'is-hit-wrong' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <button
                  key={target.uid}
                  type="button"
                  onClick={() => handleBlastTarget(target)}
                  className={cls}
                  style={{
                    left: `${target.x}%`,
                    top: `${target.y}%`,
                  }}
                >
                  {pickText(target.card.term, lang)}
                </button>
              );
            })}

          {/* Floating Score Popups */}
          {popups.map((p) => (
            <span
              key={p.id}
              className="f3-blast-float-score"
              style={{ left: `${p.x}%`, top: `${p.y}%`, color: p.color }}
            >
              {p.text}
            </span>
          ))}

          {/* Bottom Plasma Cannon Turret */}
          <div className="f3-blast-cannon" aria-hidden="true">
            <div
              className="f3-blast-cannon-barrel"
              style={{ transform: `rotate(${cannonDeg}deg)` }}
            />
            <div className="f3-blast-cannon-base" />
          </div>
        </div>
      )}
    </div>
  );
};
