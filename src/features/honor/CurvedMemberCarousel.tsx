import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { teamMemberAltImage, teamMemberImage } from '../../data/content';
import { useAppStore } from '../../store/appStore';
import type { TeamMember } from '../../types';

interface PagePeelPhotoProps {
  member: TeamMember;
  isVi: boolean;
}

type Pt = [number, number];

const CARD_W = 300;
const CARD_H = 375;
const CARD_RECT: Pt[] = [
  [0, 0],
  [CARD_W, 0],
  [CARD_W, CARD_H],
  [0, CARD_H],
];

// Clip convex polygon against half-plane defined by point M and unit normal N:
// keepPositive=true keeps s(Q) >= 0; keepPositive=false keeps s(Q) <= 0.
function clipHalfPlaneNormal(
  poly: Pt[],
  mx: number,
  my: number,
  nx: number,
  ny: number,
  keepPositive: boolean
): Pt[] {
  const side = (p: Pt) => (p[0] - mx) * nx + (p[1] - my) * ny;
  const inside = (p: Pt) => (keepPositive ? side(p) >= -1e-3 : side(p) <= 1e-3);
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i += 1) {
    const curr = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const cIn = inside(curr);
    const pIn = inside(prev);
    if (cIn !== pIn) {
      const sPrev = side(prev);
      const sCurr = side(curr);
      const frac = sPrev / (sPrev - sCurr || 1e-6);
      out.push([prev[0] + (curr[0] - prev[0]) * frac, prev[1] + (curr[1] - prev[1]) * frac]);
    }
    if (cIn) out.push(curr);
  }
  return out;
}

const PagePeelPhoto: React.FC<PagePeelPhotoProps> = ({ member, isVi }) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const topLayerRef = useRef<HTMLDivElement>(null);
  const badgeRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const underShadowRef = useRef<SVGPolygonElement>(null);
  const flapPolyRef = useRef<SVGPolygonElement>(null);
  const creaseLineRef = useRef<SVGLineElement>(null);
  const flapGradRef = useRef<SVGLinearGradientElement>(null);
  const shadowGradRef = useRef<SVGLinearGradientElement>(null);

  const [flipped, setFlipped] = useState(false); // false = Photo 1, true = Photo 2 (same member)
  const [altMissing, setAltMissing] = useState(false);
  const [fallingSheets, setFallingSheets] = useState<
    Array<{ id: number; wasAlt: boolean; dir: 'left' | 'down' }>
  >([]);
  const flippedRef = useRef(false);
  const fallingIdRef = useRef(0);

  useEffect(() => {
    flippedRef.current = flipped;
  }, [flipped]);

  // Silky 120fps physics state (no React re-renders during drag/curl)
  const physRef = useRef({
    currX: CARD_W,
    currY: 0,
    targetX: CARD_W,
    targetY: 0,
    dragging: false,
    hovering: false,
    turning: false,
    turnDir: 'left' as 'left' | 'down',
    startClientX: 0,
    startClientY: 0,
    moved: 0,
    lastTime: 0,
    rafId: 0,
  });

  // Reset state when switching to a different member
  useEffect(() => {
    const p = physRef.current;
    p.currX = CARD_W;
    p.currY = 0;
    p.targetX = CARD_W;
    p.targetY = 0;
    p.dragging = false;
    p.hovering = false;
    p.turning = false;
    flippedRef.current = false;
    setFlipped(false);
    setAltMissing(false);
    setFallingSheets([]);
  }, [member.id]);

  // Locked 60/120fps Turn.js / StPageFlip perpendicular-bisector curl engine
  useEffect(() => {
    const p = physRef.current;
    p.lastTime = performance.now();

    const applyGeometry = (px: number, py: number) => {
      const topEl = topLayerRef.current;
      const svgEl = svgRef.current;
      const underEl = underShadowRef.current;
      const flapEl = flapPolyRef.current;
      const creaseEl = creaseLineRef.current;
      const flapGrad = flapGradRef.current;
      const shadowGrad = shadowGradRef.current;
      const badgeEl = badgeRef.current;
      if (!topEl || !svgEl || !underEl || !flapEl || !creaseEl || !flapGrad || !shadowGrad) return;

      const vx = px - CARD_W;
      const vy = py;
      const dist = Math.hypot(vx, vy);

      if (dist < 1.2) {
        topEl.style.clipPath = 'none';
        (topEl.style as CSSStyleDeclaration & { webkitClipPath?: string }).webkitClipPath = 'none';
        svgEl.style.opacity = '0';
        if (badgeEl) badgeEl.style.opacity = '0';
        return;
      }

      const nx = vx / dist;
      const ny = vy / dist;
      const mx = (CARD_W + px) * 0.5;
      const my = py * 0.5;

      const remaining = clipHalfPlaneNormal(CARD_RECT, mx, my, nx, ny, true);
      const peeled = clipHalfPlaneNormal(CARD_RECT, mx, my, nx, ny, false);

      if (remaining.length < 3) {
        topEl.style.clipPath = 'polygon(0% 100%, 0% 100%, 0% 100%)';
        (topEl.style as CSSStyleDeclaration & { webkitClipPath?: string }).webkitClipPath =
          'polygon(0% 100%, 0% 100%, 0% 100%)';
      } else {
        const clipStr = `polygon(${remaining
          .map(([x, y]) => `${((x / CARD_W) * 100).toFixed(2)}% ${((y / CARD_H) * 100).toFixed(2)}%`)
          .join(', ')})`;
        topEl.style.clipPath = clipStr;
        (topEl.style as CSSStyleDeclaration & { webkitClipPath?: string }).webkitClipPath = clipStr;
      }

      if (peeled.length < 3) {
        svgEl.style.opacity = '0';
        return;
      }

      // Exact isometric reflection of peeled region across perpendicular bisector:
      // Q_reflected = Q - 2 * s(Q) * N
      let maxExtent = 1;
      const reflected: Pt[] = peeled.map(([qx, qy]) => {
        const s = (qx - mx) * nx + (qy - my) * ny; // <= 0
        if (-s > maxExtent) maxExtent = -s;
        return [qx - 2 * s * nx, qy - 2 * s * ny];
      });

      // Find crease segment endpoints (vertices of peeled poly lying on s ≈ 0)
      const creasePts = peeled.filter(([qx, qy]) => Math.abs((qx - mx) * nx + (qy - my) * ny) < 0.8);

      const fadeOut = remaining.length < 3 ? 0 : Math.min(1, remaining.length >= 3 ? 1 : 0);
      svgEl.style.opacity = String(fadeOut);
      if (badgeEl) badgeEl.style.opacity = dist > 32 ? '1' : '0';

      // Under-page cast shadow polygon (aligned perpendicular to crease into peeled area)
      underEl.setAttribute(
        'points',
        peeled.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
      );
      const shadowSpan = Math.min(54, Math.max(18, maxExtent * 0.42));
      shadowGrad.setAttribute('x1', mx.toFixed(1));
      shadowGrad.setAttribute('y1', my.toFixed(1));
      shadowGrad.setAttribute('x2', (mx - nx * shadowSpan).toFixed(1));
      shadowGrad.setAttribute('y2', (my - ny * shadowSpan).toFixed(1));

      // Cylindrical glossy paper back polygon (aligned perpendicular to crease along flap)
      flapEl.setAttribute(
        'points',
        reflected.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
      );
      const gradLen = Math.max(24, maxExtent);
      flapGrad.setAttribute('x1', mx.toFixed(1));
      flapGrad.setAttribute('y1', my.toFixed(1));
      flapGrad.setAttribute('x2', (mx + nx * gradLen).toFixed(1));
      flapGrad.setAttribute('y2', (my + ny * gradLen).toFixed(1));

      if (creasePts.length >= 2) {
        creaseEl.setAttribute('x1', creasePts[0][0].toFixed(1));
        creaseEl.setAttribute('y1', creasePts[0][1].toFixed(1));
        creaseEl.setAttribute('x2', creasePts[creasePts.length - 1][0].toFixed(1));
        creaseEl.setAttribute('y2', creasePts[creasePts.length - 1][1].toFixed(1));
        creaseEl.style.opacity = '1';
      } else {
        creaseEl.style.opacity = '0';
      }
    };

    const tick = (now: number) => {
      p.rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - p.lastTime) / 1000));
      p.lastTime = now;

      // Exponential critically-damped follow: super snappy while dragging, silky glide on release/hover
      const stiffness = p.dragging ? 24 : p.turning ? 10.5 : 13;
      const alpha = 1 - Math.exp(-stiffness * dt);
      p.currX += (p.targetX - p.currX) * alpha;
      p.currY += (p.targetY - p.currY) * alpha;

      // Finish page turn once remaining polygon has completely peeled off the card
      if (p.turning) {
        const dx = p.targetX - p.currX;
        const dy = p.targetY - p.currY;
        const vx = p.currX - CARD_W;
        const vy = p.currY;
        const dist = Math.hypot(vx, vy) || 1;
        const nx = vx / dist;
        const ny = vy / dist;
        const mx = (CARD_W + p.currX) * 0.5;
        const my = p.currY * 0.5;
        const remaining = clipHalfPlaneNormal(CARD_RECT, mx, my, nx, ny, true);

        if (remaining.length < 3 || Math.hypot(dx, dy) < 6) {
          const peeledWasAlt = flippedRef.current;
          const exitDir = p.turnDir;
          p.turning = false;
          p.currX = CARD_W;
          p.currY = 0;
          p.targetX = p.hovering ? CARD_W - 58 : CARD_W;
          p.targetY = p.hovering ? 52 : 0;
          fallingIdRef.current += 1;
          const sheetId = fallingIdRef.current;
          setFallingSheets((prev) => [...prev, { id: sheetId, wasAlt: peeledWasAlt, dir: exitDir }]);
          flippedRef.current = !peeledWasAlt;
          setFlipped(!peeledWasAlt);
          applyGeometry(CARD_W, 0);
          return;
        }
      } else if (!p.dragging && !p.hovering && Math.hypot(p.currX - CARD_W, p.currY) < 0.8) {
        p.currX = CARD_W;
        p.currY = 0;
      }

      applyGeometry(p.currX, p.currY);
    };

    p.rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(p.rafId);
  }, []);

  const toCardCoords = (clientX: number, clientY: number): Pt => {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect) return [CARD_W, 0];
    const x = ((clientX - rect.left) / rect.width) * CARD_W;
    const y = ((clientY - rect.top) / rect.height) * CARD_H;
    return [x, y];
  };

  const triggerFullTurn = (fromX: number, fromY: number) => {
    const p = physRef.current;
    p.turning = true;
    // Follow user's natural pull direction: horizontal book-turn (left) or vertical peel-down (bottom)
    const pullDown = fromY > (CARD_W - fromX) * 1.15;
    p.turnDir = pullDown ? 'down' : 'left';
    if (pullDown) {
      p.targetX = CARD_W * 0.35;
      p.targetY = CARD_H * 2.25;
    } else {
      p.targetX = -CARD_W * 1.35;
      p.targetY = Math.max(40, Math.min(CARD_H * 0.75, fromY * 1.15));
    }
  };

  const onPointerMoveHover = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    if (p.dragging || p.turning) return;
    p.hovering = true;
    const [cx, cy] = toCardCoords(e.clientX, e.clientY);
    // Subtle textbook-style corner tracking near top-right while hovering
    const nearX = Math.max(0, Math.min(1, (cx - CARD_W * 0.45) / (CARD_W * 0.55)));
    const nearY = Math.max(0, Math.min(1, 1 - cy / (CARD_H * 0.55)));
    const boost = nearX * nearY;
    p.targetX = CARD_W - (48 + boost * 32);
    p.targetY = 44 + boost * 28;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    if (p.turning) return;
    const [cx, cy] = toCardCoords(e.clientX, e.clientY);
    p.dragging = true;
    p.startClientX = e.clientX;
    p.startClientY = e.clientY;
    p.moved = 0;
    // Clamp initial grab so corner curls immediately under cursor
    p.targetX = Math.min(CARD_W - 28, cx);
    p.targetY = Math.max(24, cy);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    if (!p.dragging) {
      onPointerMoveHover(e);
      return;
    }
    p.moved = Math.hypot(e.clientX - p.startClientX, e.clientY - p.startClientY);
    const [cx, cy] = toCardCoords(e.clientX, e.clientY);
    // Allow dragging freely across and past the left/bottom edges for a full smooth turn
    p.targetX = Math.max(-CARD_W * 1.15, Math.min(CARD_W - 8, cx));
    p.targetY = Math.max(8, Math.min(CARD_H * 1.95, cy));
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    if (!p.dragging) return;
    p.dragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const dragDist = Math.hypot(CARD_W - p.targetX, p.targetY);
    // Past ~38% of card diagonal OR quick tap -> complete smooth Turn.js page flip!
    if (dragDist >= CARD_W * 0.58 || p.moved < 8) {
      triggerFullTurn(p.targetX, p.targetY);
    } else {
      // Silky spring back to flat (or gentle hover curl if cursor still inside)
      p.targetX = p.hovering ? CARD_W - 54 : CARD_W;
      p.targetY = p.hovering ? 48 : 0;
    }
  };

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
        onPointerEnter={() => {
          const p = physRef.current;
          p.hovering = true;
          if (!p.dragging && !p.turning) {
            p.targetX = CARD_W - 56;
            p.targetY = 50;
          }
        }}
        onPointerLeave={() => {
          const p = physRef.current;
          p.hovering = false;
          if (!p.dragging && !p.turning) {
            p.targetX = CARD_W;
            p.targetY = 0;
          }
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="relative w-full max-w-[300px] aspect-[4/5] mx-auto rounded-2xl border select-none touch-none cursor-grab active:cursor-grabbing"
        style={{ borderColor: 'var(--line-strong)', boxShadow: 'var(--shadow-2)' }}
        title={isVi ? 'Rê chuột vào góc trên-phải và kéo để lật ảnh như trang sách' : 'Hover top-right corner and drag to flip like a book page'}
      >
        {/* Clipped photo layers inside rounded frame */}
        <div className="absolute inset-0 rounded-2xl overflow-hidden">
          {/* Underneath Layer: Alternate photo of the SAME member */}
          <div className="absolute inset-0">{renderFace(!flipped)}</div>

          {/* Subtle badge peeking on the next photo underneath */}
          <div
            ref={badgeRef}
            className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full font-mono text-[10px] font-bold pointer-events-none transition-opacity duration-200"
            style={{
              background: 'rgba(2, 18, 47, 0.72)',
              color: '#f0ecdd',
              opacity: 0,
            }}
          >
            {flipped ? '1/2' : '2/2'}
          </div>

          {/* Top Page Layer: 120fps direct-DOM polygon clip-path */}
          <div ref={topLayerRef} className="absolute inset-0 will-change-[clip-path]">
            {renderFace(flipped)}
          </div>
        </div>

        {/* True 4:5 Isometric Page-Curl SVG (under-page cast shadow + cylindrical glossy paper back) */}
        <svg
          ref={svgRef}
          aria-hidden="true"
          viewBox={`0 0 ${CARD_W} ${CARD_H}`}
          className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
          style={{ opacity: 0 }}
        >
          <defs>
            <clipPath id={`f3-card-clip-${member.id}`}>
              <rect x="0" y="0" width={CARD_W} height={CARD_H} rx="16" ry="16" />
            </clipPath>
            <linearGradient
              ref={shadowGradRef}
              id={`f3-under-shadow-${member.id}`}
              gradientUnits="userSpaceOnUse"
              x1="0"
              y1="0"
              x2="1"
              y2="1"
            >
              <stop offset="0%" stopColor="rgba(2, 12, 30, 0.48)" />
              <stop offset="35%" stopColor="rgba(2, 12, 30, 0.18)" />
              <stop offset="100%" stopColor="rgba(2, 12, 30, 0)" />
            </linearGradient>
            <linearGradient
              ref={flapGradRef}
              id={`f3-page-back-${member.id}`}
              gradientUnits="userSpaceOnUse"
              x1="0"
              y1="0"
              x2="1"
              y2="1"
            >
              <stop offset="0%" stopColor="#b8c4d4" />
              <stop offset="10%" stopColor="#ffffff" />
              <stop offset="36%" stopColor="#f8fafc" />
              <stop offset="76%" stopColor="#e6edf5" />
              <stop offset="100%" stopColor="#cbd5e1" />
            </linearGradient>
          </defs>

          {/* Soft cast shadow onto underneath photo along the fold */}
          <polygon
            ref={underShadowRef}
            clipPath={`url(#f3-card-clip-${member.id})`}
            fill={`url(#f3-under-shadow-${member.id})`}
          />

          {/* Folded glossy paper back with realistic drop shadow */}
          <polygon
            ref={flapPolyRef}
            fill={`url(#f3-page-back-${member.id})`}
            style={{ filter: 'drop-shadow(-3px 6px 9px rgba(2, 12, 30, 0.34))' }}
          />

          {/* Crisp subtle crease highlight */}
          <line
            ref={creaseLineRef}
            stroke="rgba(15, 23, 42, 0.18)"
            strokeWidth="1.2"
          />
        </svg>

        {/* Detached Peeled-Off Sheet: Physics-inspired gravity drop + air-flutter sway */}
        {fallingSheets.map((sheet) => {
          const isDown = sheet.dir === 'down';
          return (
            <motion.div
              key={sheet.id}
              aria-hidden="true"
              initial={
                isDown
                  ? { x: -10, y: 62, rotate: -6, rotateX: 26, rotateY: -8, scale: 0.96, opacity: 0.96 }
                  : { x: -68, y: 12, rotate: -14, rotateX: 14, rotateY: -22, scale: 0.96, opacity: 0.96 }
              }
              animate={
                isDown
                  ? {
                      x: [-10, 26, -24, 14],
                      y: [62, 175, 320, 490],
                      rotate: [-6, 10, -14, -26],
                      rotateX: [26, 46, 62, 74],
                      rotateY: [-8, 14, -16, -24],
                      scale: [0.96, 0.93, 0.87, 0.78],
                      opacity: [0.96, 0.92, 0.7, 0],
                    }
                  : {
                      x: [-68, -138, -98, -162],
                      y: [12, 118, 275, 455],
                      rotate: [-14, -28, -16, -40],
                      rotateX: [14, 34, 48, 64],
                      rotateY: [-22, -42, -16, -34],
                      scale: [0.96, 0.93, 0.88, 0.8],
                      opacity: [0.96, 0.92, 0.72, 0],
                    }
              }
              transition={{
                duration: 0.94,
                ease: [0.22, 0.08, 0.72, 0.96],
                times: [0, 0.34, 0.72, 1],
              }}
              onAnimationComplete={() => {
                setFallingSheets((prev) => prev.filter((item) => item.id !== sheet.id));
              }}
              className="pointer-events-none absolute inset-0 z-30 rounded-2xl overflow-hidden border"
              style={{
                transformPerspective: 900,
                borderColor: 'rgba(240, 236, 221, 0.5)',
                boxShadow: '0 26px 42px -12px rgba(2, 12, 30, 0.58)',
              }}
            >
              {renderFace(sheet.wasAlt)}
              {/* Glossy detached-paper sheen */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(255,255,255,0.44) 0%, rgba(241,245,249,0.16) 45%, rgba(148,163,184,0.28) 100%)',
                }}
              />
            </motion.div>
          );
        })}
      </div>

      <p className="m-0 font-mono text-[11px]" style={{ color: 'var(--fg-faint)' }}>
        {isVi
          ? `Ảnh ${flipped ? '2/2' : '1/2'} · Rê góc trên-phải & kéo mượt để lật ảnh như trang sách`
          : `Photo ${flipped ? '2/2' : '1/2'} · Drag top-right corner smoothly to flip like a book page`}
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
