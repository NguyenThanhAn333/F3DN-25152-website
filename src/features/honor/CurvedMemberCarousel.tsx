import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { teamMemberAltImage, teamMemberImage } from '../../data/content';
import { useAppStore } from '../../store/appStore';
import type { TeamMember } from '../../types';

interface PagePeelPhotoProps {
  member: TeamMember;
  isVi: boolean;
}

const PagePeelPhoto: React.FC<PagePeelPhotoProps> = ({ member, isVi }) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const [peel, setPeel] = useState(0); // 0..1
  const [flipped, setFlipped] = useState(false); // false = Photo 1, true = Photo 2 (same member)
  const [altMissing, setAltMissing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [peelingOff, setPeelingOff] = useState(false);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, moved: 0, lastPeel: 0 });
  const rafRef = useRef<number>(0);

  // Reset state when switching to a different member
  useEffect(() => {
    window.cancelAnimationFrame(rafRef.current);
    setPeel(0);
    setFlipped(false);
    setAltMissing(false);
    setPeelingOff(false);
  }, [member.id]);

  useEffect(() => () => window.cancelAnimationFrame(rafRef.current), []);

  // Animate peel smoothly all the way to 100% (complete sticker peel-off!)
  const animatePeelTo = (from: number, to: number, durationMs: number, onDone?: () => void) => {
    window.cancelAnimationFrame(rafRef.current);
    const startTime = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      // Smooth cubic ease-out for satisfying full sticker peel
      const eased = 1 - Math.pow(1 - t, 3);
      const val = from + (to - from) * eased;
      setPeel(val);
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        onDone?.();
      }
    };
    rafRef.current = window.requestAnimationFrame(step);
  };

  const completePeelOff = (startPeel: number) => {
    setPeelingOff(true);
    animatePeelTo(startPeel, 1.04, Math.max(220, (1 - startPeel) * 420), () => {
      setFlipped((prev) => !prev);
      setPeel(0);
      setPeelingOff(false);
    });
  };

  const snapBack = (startPeel: number) => {
    animatePeelTo(startPeel, 0, 260);
  };

  const effectivePeel = dragging || peelingOff ? peel : hovering ? 0.14 : peel;

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (peelingOff) return;
    window.cancelAnimationFrame(rafRef.current);
    const initial = Math.max(peel, 0.14);
    dragRef.current = { active: true, startX: e.clientX, startY: e.clientY, moved: 0, lastPeel: initial };
    setDragging(true);
    setPeel(initial);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || !boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    // Distance pulled diagonally from top-right toward bottom-left
    const dx = Math.max(0, rect.right - e.clientX);
    const dy = Math.max(0, e.clientY - rect.top);
    dragRef.current.moved = Math.hypot(e.clientX - dragRef.current.startX, e.clientY - dragRef.current.startY);
    // Maps 0 at top-right corner to 1.0 when pulled all the way to bottom-left corner
    const raw = (dx + dy) / (rect.width + rect.height);
    const nextPeel = Math.max(0.06, Math.min(1, raw * 1.05));
    dragRef.current.lastPeel = nextPeel;
    setPeel(nextPeel);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const p = dragRef.current.lastPeel;
    // Must peel past 42% (or tap the curled corner) to peel the whole sticker off!
    if (p >= 0.42 || dragRef.current.moved < 8) {
      completePeelOff(p);
    } else {
      snapBack(p);
    }
  };

  // Exact diagonal sticker geometry in 0..100 coordinate space
  // s ranges 0..200 across (top edge 100 + right edge 100)
  const clamped = Math.max(0, Math.min(1, effectivePeel));
  const s = clamped * 200;

  // Remaining un-peeled sticker clip-path
  const clipPoly =
    s <= 0.2
      ? 'none'
      : s < 100
        ? `polygon(0% 0%, ${(100 - s).toFixed(2)}% 0%, 100% ${s.toFixed(2)}%, 100% 100%, 0% 100%)`
        : s < 199.8
          ? `polygon(0% ${(s - 100).toFixed(2)}%, ${(200 - s).toFixed(2)}% 100%, 0% 100%)`
          : 'polygon(0% 100%, 0% 100%, 0% 100%)';

  // Exact mathematically reflected glossy sticker-back polygon across crease (100 - x) + y = s
  const flapPoints =
    s <= 0.2 || s >= 199.8
      ? ''
      : s <= 100
        ? `${(100 - s).toFixed(2)},0 100,${s.toFixed(2)} ${(100 - s).toFixed(2)},${s.toFixed(2)}`
        : `0,${(s - 100).toFixed(2)} ${(200 - s).toFixed(2)},100 ${(200 - s).toFixed(2)},${s.toFixed(2)} ${(100 - s).toFixed(2)},${s.toFixed(2)} ${(100 - s).toFixed(2)},${(s - 100).toFixed(2)}`;

  // Crease line endpoints for subtle realistic shadow along the peel fold
  const creaseX1 = s <= 100 ? 100 - s : 0;
  const creaseY1 = s <= 100 ? 0 : s - 100;
  const creaseX2 = s <= 100 ? 100 : 200 - s;
  const creaseY2 = s <= 100 ? s : 100;

  const renderFace = (isAlt: boolean) => {
    if (!isAlt) {
      return (
        <img
          src={teamMemberImage(member.id)}
          alt={`${member.name} — 1/2`}
          draggable={false}
          className="w-full h-full object-cover"
        />
      );
    }

    if (!altMissing) {
      return (
        <img
          src={teamMemberAltImage(member.id)}
          alt={`${member.name} — 2/2`}
          draggable={false}
          onError={() => setAltMissing(true)}
          className="w-full h-full object-cover"
        />
      );
    }

    // Stylish alternate view fallback until `{id}-2.png` is uploaded to Team members folder
    return (
      <div
        className="w-full h-full relative flex flex-col items-center justify-center p-6 text-center"
        style={{
          background:
            'radial-gradient(circle at 30% 25%, rgba(139,163,197,0.34), transparent 60%), linear-gradient(155deg, #02122f 0%, #23354d 58%, #495b7d 100%)',
          color: '#f0ecdd',
        }}
      >
        <img
          src={teamMemberImage(member.id)}
          alt={`${member.name} alt`}
          draggable={false}
          className="absolute inset-0 w-full h-full object-cover opacity-25 scale-110"
          style={{ filter: 'saturate(1.3) contrast(1.1)' }}
        />
        <div className="relative z-10 space-y-2">
          <span
            className="inline-block px-3 py-1 rounded-full font-mono text-[10px] uppercase tracking-widest border"
            style={{ background: 'rgba(2,18,47,0.6)', borderColor: 'rgba(139,163,197,0.45)', color: '#add9fa' }}
          >
            {member.id <= 3 ? `LEADER ${String(member.id).padStart(2, '0')}` : `MEMBER ${String(member.id).padStart(2, '0')}`} · {isVi ? 'ẢNH 2/2' : 'PHOTO 2/2'}
          </span>
          <div className="f3-display text-3xl font-bold">{member.name}</div>
          <div className="text-xs opacity-80">{member.role}</div>
          <div className="font-mono text-[10px] opacity-60 pt-2">
            {isVi ? `Thêm ảnh ${member.id}-2.png để hiển thị` : `Add ${member.id}-2.png to customize`}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-2">
      <div
        ref={boxRef}
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => {
          setHovering(false);
          if (!dragRef.current.active && !peelingOff) setPeel(0);
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="relative w-full max-w-[300px] aspect-[4/5] mx-auto rounded-2xl border select-none touch-none cursor-grab active:cursor-grabbing"
        style={{ borderColor: 'var(--line-strong)', boxShadow: 'var(--shadow-2)' }}
        title={isVi ? 'Kéo bóc góc sticker từ trên-phải xuống dưới-trái để lật hết ảnh' : 'Peel sticker corner all the way across'}
      >
        {/* Clipped photo layers inside rounded frame */}
        <div className="absolute inset-0 rounded-2xl overflow-hidden">
          {/* Underneath Layer: Alternate photo of the SAME member */}
          <div className="absolute inset-0">{renderFace(!flipped)}</div>

          {/* Subtle badge peeking on the next photo underneath */}
          <div
            className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full font-mono text-[10px] font-bold pointer-events-none"
            style={{
              background: 'rgba(2, 18, 47, 0.72)',
              color: '#f0ecdd',
              opacity: effectivePeel > 0.08 ? 1 : 0,
              transition: 'opacity 180ms',
            }}
          >
            {flipped ? '1/2' : '2/2'}
          </div>

          {/* Top Sticker Layer: Active photo with live diagonal peel */}
          <div
            className="absolute inset-0"
            style={{
              clipPath: clipPoly,
              WebkitClipPath: clipPoly,
              transition: dragging || peelingOff ? 'none' : 'clip-path 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {renderFace(flipped)}
          </div>
        </div>

        {/* Full-travel Glossy Peeled Sticker Back Flap (overflow-visible so it peels completely off the corner!) */}
        {flapPoints && (
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
            style={{
              opacity: Math.max(0, 1 - Math.max(0, effectivePeel - 0.88) / 0.16),
              filter: 'drop-shadow(-4px 6px 8px rgba(2, 12, 30, 0.42))',
            }}
          >
            <defs>
              <linearGradient id={`f3-sticker-back-${member.id}`} x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#cbd5e1" />
                <stop offset="22%" stopColor="#ffffff" />
                <stop offset="52%" stopColor="#f1f5f9" />
                <stop offset="82%" stopColor="#e2e8f0" />
                <stop offset="100%" stopColor="#94a3b8" />
              </linearGradient>
            </defs>
            <polygon points={flapPoints} fill={`url(#f3-sticker-back-${member.id})`} />
            <line
              x1={creaseX1}
              y1={creaseY1}
              x2={creaseX2}
              y2={creaseY2}
              stroke="rgba(15, 23, 42, 0.22)"
              strokeWidth="0.7"
            />
          </svg>
        )}
      </div>

      <p className="m-0 font-mono text-[11px]" style={{ color: 'var(--fg-faint)' }}>
        {isVi
          ? `Ảnh ${flipped ? '2/2' : '1/2'} · Kéo bóc hết góc sticker để lật ảnh ${flipped ? 'chính' : 'khác'}`
          : `Photo ${flipped ? '2/2' : '1/2'} · Drag to peel sticker all the way off`}
      </p>
    </div>
  );
};

export const CurvedMemberCarousel: React.FC = () => {
  const { content, lang } = useAppStore();
  const isVi = lang === 'Vietnamese';

  const members = useMemo(
    () => content.members.filter((m) => m.name.trim() !== '' && m.role.trim() !== ''),
    [content.members]
  );

  // Triple the list for seamless infinite curved cylinder looping
  const loopMembers = useMemo(() => [...members, ...members, ...members], [members]);

  const stageRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [inspecting, setInspecting] = useState<TeamMember | null>(null);

  const stateRef = useRef({
    offset: 0,
    velocity: 0,
    dragging: false,
    hovering: false,
    startX: 0,
    lastX: 0,
    movedDist: 0,
    singleWidth: 0,
  });

  useEffect(() => {
    const stage = stageRef.current;
    const track = trackRef.current;
    if (!stage || !track || members.length === 0) return undefined;

    const measure = () => {
      const firstCard = cardRefs.current[0];
      if (!firstCard) return;
      const gap = 22;
      const cardW = firstCard.offsetWidth + gap;
      const singleW = cardW * members.length;
      stateRef.current.singleWidth = singleW;
      if (stateRef.current.offset === 0) {
        stateRef.current.offset = singleW;
      }
    };

    measure();
    window.addEventListener('resize', measure, { passive: true });

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const st = stateRef.current;
      if (st.singleWidth <= 0) {
        measure();
        return;
      }

      if (!st.dragging) {
        if (Math.abs(st.velocity) > 0.5) {
          st.offset += st.velocity * dt;
          st.velocity *= Math.pow(0.08, dt);
        } else if (!st.hovering && !reducedMotion && !document.hidden) {
          // Gentle continuous auto-glide (pauses on hover/drag)
          st.offset += 34 * dt;
        }
      }

      // Seamless wrap across middle copy
      if (st.offset >= st.singleWidth * 2) {
        st.offset -= st.singleWidth;
      } else if (st.offset < st.singleWidth * 0.5) {
        st.offset += st.singleWidth;
      }

      track.style.transform = `translate3d(${-st.offset.toFixed(2)}px, 0, 0)`;

      // Apply curved concave 3D perspective to each visible card (exact Image 2 look)
      const stageRect = stage.getBoundingClientRect();
      const centerX = stageRect.left + stageRect.width / 2;
      const halfSpan = Math.max(260, stageRect.width * 0.52);

      for (let i = 0; i < cardRefs.current.length; i += 1) {
        const el = cardRefs.current[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.right < stageRect.left - 340 || rect.left > stageRect.right + 340) {
          continue;
        }
        const cardCenter = rect.left + rect.width / 2;
        const norm = Math.max(-1.45, Math.min(1.45, (cardCenter - centerX) / halfSpan));
        const absN = Math.abs(norm);

        // Concave panoramic wall curve: edges angle inward toward viewer & lift slightly forward
        const rotateY = -norm * 24;
        const translateZ = absN * absN * 78;
        const scale = 0.96 + absN * 0.05;
        const opacity = Math.max(0.35, 1 - absN * 0.24);

        el.style.transform = `translate3d(0, 0, ${translateZ.toFixed(1)}px) rotateY(${rotateY.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
        el.style.opacity = opacity.toFixed(3);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', measure);
    };
  }, [members.length]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    st.dragging = true;
    st.startX = e.clientX;
    st.lastX = e.clientX;
    st.movedDist = 0;
    st.velocity = 0;
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    if (!st.dragging) return;
    const dx = e.clientX - st.lastX;
    st.lastX = e.clientX;
    st.movedDist += Math.abs(dx);
    if (st.movedDist > 6) {
      st.offset -= dx * 1.15;
      st.velocity = -dx * 22;
    }
  };

  const onPointerUp = () => {
    stateRef.current.dragging = false;
  };

  useEffect(() => {
    if (!inspecting) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspecting(null);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const idx = members.findIndex((m) => m.id === inspecting.id);
        if (idx >= 0) {
          const nextIdx =
            e.key === 'ArrowRight'
              ? (idx + 1) % members.length
              : (idx - 1 + members.length) % members.length;
          setInspecting(members[nextIdx]);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspecting, members]);

  const nudge = (dir: -1 | 1) => {
    stateRef.current.velocity = dir * 680;
  };

  return (
    <div className="relative w-full py-4 select-none">
      {/* Curved 3D Perspective Viewport (100% vertically skippable!) */}
      <div
        ref={stageRef}
        className="relative w-full overflow-hidden py-8 cursor-grab active:cursor-grabbing"
        style={{
          perspective: '1150px',
          perspectiveOrigin: '50% 50%',
          maskImage:
            'linear-gradient(90deg, transparent 0%, #000 7%, #000 93%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(90deg, transparent 0%, #000 7%, #000 93%, transparent 100%)',
        }}
        onMouseEnter={() => {
          stateRef.current.hovering = true;
        }}
        onMouseLeave={() => {
          stateRef.current.hovering = false;
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {/* Left / Right quick nudge arrows */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            nudge(-1);
          }}
          aria-label={isVi ? 'Thành viên trước' : 'Previous member'}
          className="hidden sm:grid place-items-center absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full border cursor-pointer transition hover:scale-105"
          style={{
            background: 'var(--bg-raised)',
            borderColor: 'var(--line-strong)',
            color: 'var(--fg)',
            boxShadow: 'var(--shadow-2)',
          }}
        >
          ←
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            nudge(1);
          }}
          aria-label={isVi ? 'Thành viên tiếp theo' : 'Next member'}
          className="hidden sm:grid place-items-center absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full border cursor-pointer transition hover:scale-105"
          style={{
            background: 'var(--bg-raised)',
            borderColor: 'var(--line-strong)',
            color: 'var(--fg)',
            boxShadow: 'var(--shadow-2)',
          }}
        >
          →
        </button>

        {/* 3D Track */}
        <div
          ref={trackRef}
          className="flex items-center gap-[22px] w-max will-change-transform"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {loopMembers.map((member, idx) => {
            const isLeader = member.id <= 3;
            return (
              <button
                key={`${member.id}-${idx}`}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                type="button"
                onClick={() => {
                  if (stateRef.current.movedDist > 10) return;
                  setInspecting(member);
                }}
                className="group relative w-[220px] sm:w-[258px] h-[335px] sm:h-[390px] rounded-[22px] overflow-hidden border p-0 text-left cursor-pointer shrink-0"
                style={{
                  borderColor: 'var(--line-strong)',
                  background: 'var(--bg-raised)',
                  boxShadow: '0 22px 48px -22px rgba(0, 0, 0, 0.72)',
                  transformStyle: 'preserve-3d',
                }}
              >
                <img
                  src={teamMemberImage(member.id)}
                  alt={member.name}
                  loading="lazy"
                  draggable={false}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />

                {/* Bottom Editorial Scrim matching Image 2 */}
                <div
                  className="absolute inset-x-0 bottom-0 p-4 pt-16 flex items-end gap-3"
                  style={{
                    background:
                      'linear-gradient(180deg, transparent 0%, rgba(2, 12, 30, 0.76) 48%, rgba(2, 12, 30, 0.96) 100%)',
                  }}
                >
                  <span
                    className="w-7 h-7 rounded-full border grid place-items-center shrink-0 text-[10px] transition-transform duration-300 group-hover:scale-110"
                    style={{
                      borderColor: 'rgba(240, 236, 221, 0.35)',
                      background: 'rgba(2, 18, 47, 0.55)',
                      color: '#f0ecdd',
                    }}
                    aria-hidden="true"
                  >
                    ▶
                  </span>
                  <div className="min-w-0">
                    <div
                      className="font-mono text-[10px] uppercase tracking-widest truncate"
                      style={{ color: '#8ba3c5' }}
                    >
                      {isLeader
                        ? `LEADER ${String(member.id).padStart(2, '0')}`
                        : `MEMBER ${String(member.id).padStart(2, '0')}`}
                      {' · '}
                      {member.role}
                    </div>
                    <div
                      className="text-sm sm:text-[15px] font-bold truncate mt-0.5"
                      style={{ color: '#f0ecdd' }}
                    >
                      {member.name}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Expanded Member Dossier Lightbox (Animated Spring Pop + Prev/Next) */}
      <AnimatePresence>
        {inspecting && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setInspecting(null)}
            className="fixed inset-0 z-[95] grid place-items-center p-4"
            style={{ background: 'rgba(2, 12, 30, 0.8)' }}
          >
            <motion.div
              key={inspecting.id}
              initial={{ opacity: 0, scale: 0.88, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 12 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              onClick={(e) => e.stopPropagation()}
              className="f3-surface rounded-3xl p-6 sm:p-8 max-w-md w-full text-center space-y-5 relative"
            >
              <button
                type="button"
                onClick={() => setInspecting(null)}
                aria-label={content.ui.close}
                className="absolute top-4 right-4 w-9 h-9 rounded-full border grid place-items-center text-sm cursor-pointer transition hover:scale-105"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              >
                ✕
              </button>

              <PagePeelPhoto member={inspecting} isVi={isVi} />

              <div className="space-y-1">
                <p className="font-mono text-xs m-0 uppercase tracking-widest" style={{ color: 'var(--accent)' }}>
                  F3DN #25152 · {inspecting.id <= 3 ? 'LEADER' : 'MEMBER'} #{String(inspecting.id).padStart(2, '0')}
                </p>
                <h3 className="f3-display text-3xl sm:text-4xl m-0">{inspecting.name}</h3>
                <p className="text-sm m-0" style={{ color: 'var(--fg-muted)' }}>
                  {inspecting.role}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const idx = members.findIndex((m) => m.id === inspecting.id);
                    setInspecting(members[(idx - 1 + members.length) % members.length]);
                  }}
                  className="f3-btn f3-btn-line text-xs px-4 py-2"
                >
                  ← {isVi ? 'Trước' : 'Prev'}
                </button>
                <button
                  type="button"
                  onClick={() => setInspecting(null)}
                  className="f3-btn f3-btn-primary text-xs px-5 py-2"
                >
                  {content.ui.close}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const idx = members.findIndex((m) => m.id === inspecting.id);
                    setInspecting(members[(idx + 1) % members.length]);
                  }}
                  className="f3-btn f3-btn-line text-xs px-4 py-2"
                >
                  {isVi ? 'Sau' : 'Next'} →
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
