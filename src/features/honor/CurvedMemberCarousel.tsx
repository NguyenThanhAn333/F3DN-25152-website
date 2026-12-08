import React, { useEffect, useMemo, useRef, useState } from 'react';
import { teamMemberImage } from '../../data/content';
import { useAppStore } from '../../store/appStore';
import type { TeamMember } from '../../types';

interface CurvedMemberCarouselProps {
  onOpenHonor?: () => void;
}

export const CurvedMemberCarousel: React.FC<CurvedMemberCarouselProps> = ({ onOpenHonor }) => {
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
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    if (!st.dragging) return;
    const dx = e.clientX - st.lastX;
    st.lastX = e.clientX;
    st.movedDist += Math.abs(dx);
    st.offset -= dx * 1.15;
    st.velocity = -dx * 22;
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    if (!st.dragging) return;
    st.dragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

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

      {/* Bottom Centered Pill CTA (matches Image 2 "Dùng thử ngay") */}
      {onOpenHonor && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={onOpenHonor}
            className="inline-flex items-center gap-2 px-7 py-3 rounded-full text-sm font-bold border-0 cursor-pointer transition hover:brightness-110 active:scale-95"
            style={{
              background: 'var(--accent)',
              color: 'var(--fg-inverse)',
              boxShadow: '0 12px 28px -10px var(--accent)',
            }}
          >
            <span>{isVi ? 'Khám phá phòng 3D Honor ↗' : 'Open 3D Honor Room ↗'}</span>
          </button>
        </div>
      )}

      {/* Member Dossier Modal */}
      {inspecting && (
        <div
          onClick={() => setInspecting(null)}
          className="fixed inset-0 z-[90] grid place-items-center p-4"
          style={{ background: 'rgba(2, 12, 30, 0.76)' }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="f3-surface rounded-3xl p-6 max-w-sm w-full text-center space-y-4"
          >
            <div
              className="w-56 h-56 mx-auto rounded-2xl overflow-hidden border"
              style={{ borderColor: 'var(--line-strong)' }}
            >
              <img
                src={teamMemberImage(inspecting.id)}
                alt={inspecting.name}
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <p className="font-mono text-xs m-0" style={{ color: 'var(--accent)' }}>
                F3DN #25152 · #{String(inspecting.id).padStart(2, '0')}
              </p>
              <h3 className="f3-display text-3xl mt-1 mb-0">{inspecting.name}</h3>
              <p className="text-sm mt-1 mb-0" style={{ color: 'var(--fg-muted)' }}>
                {inspecting.role}
              </p>
            </div>
            <button type="button" onClick={() => setInspecting(null)} className="f3-btn f3-btn-primary">
              {content.ui.close}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
