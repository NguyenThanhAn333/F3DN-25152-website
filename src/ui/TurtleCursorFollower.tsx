import React, { useEffect, useRef } from 'react';
import { useAppStore } from '../store/appStore';

interface Ripple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  gold?: boolean;
}

interface Bubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  isHeart?: boolean;
}

export const TurtleCursorFollower: React.FC = () => {
  const { theme, route } = useAppStore();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!finePointer || reduced || route === 'honor' || window.innerWidth < 768) return undefined;

    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const mouse = {
      x: width * 0.56,
      y: height * 0.46,
      active: false,
      lastMove: performance.now(),
    };
    const turtle = {
      x: width * 0.5,
      y: height * 0.5,
      vx: 0,
      vy: 0,
      facing: 1, // 1 = right, -1 = left (keeps face always upright!)
      tilt: 0,
      swimPhase: 0,
      orbitAngle: 0,
      happyTimer: 0,
      boost: 0,
    };

    const ripples: Ripple[] = [];
    const bubbles: Bubble[] = [];
    let lastRippleAt = 0;
    let lastBubbleAt = 0;
    let rafId = 0;
    let lastTs = performance.now();

    const isDark = theme === 'dark';

    const spawnRipple = (x: number, y: number, maxR = 40, gold = false) => {
      ripples.push({ x, y, r: 6, maxR, alpha: gold ? 0.52 : 0.3, gold });
      if (ripples.length > 22) ripples.shift();
    };

    const spawnBubble = (x: number, y: number, isHeart = false) => {
      bubbles.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * (isHeart ? 42 : 20),
        vy: isHeart ? -26 - Math.random() * 24 : -14 - Math.random() * 20,
        r: isHeart ? 5 + Math.random() * 2.5 : 2.8 + Math.random() * 3.4,
        life: 0,
        maxLife: isHeart ? 0.95 + Math.random() * 0.35 : 0.9 + Math.random() * 0.8,
        isHeart,
      });
      if (bubbles.length > 48) bubbles.shift();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;
      mouse.lastMove = performance.now();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;
      mouse.lastMove = performance.now();
      turtle.boost = 1;
      turtle.happyTimer = 1.25;
      spawnRipple(e.clientX, e.clientY, 56, true);
      for (let i = 0; i < 4; i += 1) {
        spawnBubble(turtle.x, turtle.y - 6, true);
      }
    };

    const drawCuteHeart = (x: number, y: number, size: number, alpha: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = '#F48C82';
      ctx.strokeStyle = '#7A2E3A';
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, size * 0.35);
      ctx.bezierCurveTo(-size, -size * 0.35, -size * 0.9, -size * 1.15, 0, -size * 0.4);
      ctx.bezierCurveTo(size * 0.9, -size * 1.15, size, -size * 0.35, 0, size * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    const drawChibiF3dnTurtle = (
      x: number,
      y: number,
      facing: number,
      tilt: number,
      phase: number,
      happy: boolean
    ) => {
      ctx.save();
      const bobY = Math.sin(phase * 0.9) * 3.2;
      ctx.translate(x, y + bobY);
      ctx.rotate(tilt);
      // Mirror horizontally when swimming right so shell trails behind & face leads forward!
      ctx.scale(facing === -1 ? 1 : -1, 1);

      const ink = '#172B3A';
      const armWave = Math.sin(phase * 1.45) * 0.32;
      const footKick = Math.sin(phase * 1.45 + 1.1) * 0.25;

      // Subtle glow behind chibi mascot
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
      glow.addColorStop(0, isDark ? 'rgba(155, 224, 148, 0.20)' : 'rgba(92, 169, 96, 0.14)');
      glow.addColorStop(1, 'rgba(155, 224, 148, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Back shell peeking on the right side (just like the swimming F3DN chibi turtle)
      ctx.save();
      ctx.translate(11, 7);
      ctx.rotate(0.45);
      ctx.fillStyle = '#4B9B54';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12.5, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Shell rim highlight
      ctx.strokeStyle = '#7ED07A';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -1, 7.5, -Math.PI * 0.75, Math.PI * 0.15);
      ctx.stroke();
      ctx.restore();

      // Back little kicking feet (bottom-right)
      ctx.save();
      ctx.translate(15, 14);
      ctx.rotate(0.25 + footKick);
      ctx.fillStyle = '#9CE090';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.5, 3.2, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(6, 17);
      ctx.rotate(-0.15 - footKick);
      ctx.fillStyle = '#9CE090';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.2, 3.1, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Striped mint-cream belly (center-bottom)
      ctx.save();
      ctx.translate(3, 11.5);
      ctx.rotate(-0.22);
      ctx.fillStyle = '#D2F2C6';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.ellipse(0, 0, 11.5, 8.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 3 signature horizontal green belly stripes
      ctx.strokeStyle = '#5BA860';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-7.5, -3.2);
      ctx.quadraticCurveTo(0, -4.6, 8, -2.5);
      ctx.moveTo(-8.8, 0.5);
      ctx.quadraticCurveTo(0, -0.8, 8.6, 1.2);
      ctx.moveTo(-6.8, 4.2);
      ctx.quadraticCurveTo(0, 3.2, 6.8, 4.6);
      ctx.stroke();
      ctx.restore();

      // Cute stubby front arms waving
      ctx.save();
      ctx.translate(-8.5, 11.5);
      ctx.rotate(-0.35 + armWave);
      ctx.fillStyle = '#A3E296';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(-2.5, 0, 5.4, 3.1, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(10.5, 11);
      ctx.rotate(0.45 - armWave);
      ctx.fillStyle = '#A3E296';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(2.5, 0, 5.2, 3.0, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // BIG ROUND CHIBI HEAD (exact proportions from user's F3DN turtle!)
      const headGrad = ctx.createRadialGradient(-6, -10, 3, -2, -4, 19);
      headGrad.addColorStop(0, '#B9EDA9');
      headGrad.addColorStop(0.7, '#95DB87');
      headGrad.addColorStop(1, '#79C76F');
      ctx.fillStyle = headGrad;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(-3.5, -3.5, 16.5, 13.8, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Signature darker green forehead spots (top of head)
      ctx.fillStyle = '#4B9A54';
      ctx.beginPath();
      ctx.ellipse(-1.5, -14.8, 4.2, 2.2, 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(4.2, -11.4, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-4.2, -11.6, 1.35, 0, Math.PI * 2);
      ctx.fill();

      // Rosy peach blush cheeks (#F49B82)
      ctx.fillStyle = 'rgba(244, 155, 130, 0.9)';
      ctx.beginPath();
      ctx.ellipse(-14.6, 1.2, 2.8, 1.9, 0.15, 0, Math.PI * 2);
      ctx.ellipse(6.2, 0.2, 2.8, 1.9, -0.15, 0, Math.PI * 2);
      ctx.fill();

      // Eyes (happy curved arcs when clicked, cute round dark dots normally!)
      ctx.fillStyle = ink;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      if (happy) {
        ctx.beginPath();
        ctx.arc(-12.5, -0.6, 2.3, Math.PI * 1.1, Math.PI * 1.95);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(4.2, -1.6, 2.3, Math.PI * 1.05, Math.PI * 1.9);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(-12.8, -0.8, 1.85, 2.15, 0, 0, Math.PI * 2);
        ctx.ellipse(4.4, -1.7, 1.85, 2.15, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Signature wide cute V-smile!
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(-9.8, -0.4);
      ctx.lineTo(-4.3, 3.0);
      ctx.lineTo(1.2, -1.0);
      ctx.stroke();

      ctx.restore();
    };

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (document.hidden) {
        lastTs = now;
        return;
      }

      const dt = Math.min(0.035, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      ctx.clearRect(0, 0, width, height);

      const idleSec = (now - mouse.lastMove) / 1000;
      turtle.orbitAngle += dt * 1.05;
      let tx = mouse.x;
      let ty = mouse.y;

      if (!mouse.active || idleSec > 0.75) {
        const orbitR = 52;
        tx = mouse.x + Math.cos(turtle.orbitAngle) * orbitR;
        ty = mouse.y + Math.sin(turtle.orbitAngle) * (orbitR * 0.72);
      } else {
        // Stay ~38px beside/behind cursor so it never covers buttons
        const dx0 = mouse.x - turtle.x;
        const dy0 = mouse.y - turtle.y;
        const dist0 = Math.hypot(dx0, dy0);
        if (dist0 > 1) {
          tx = mouse.x - (dx0 / dist0) * 38;
          ty = mouse.y - (dy0 / dist0) * 38;
        }
      }

      const dx = tx - turtle.x;
      const dy = ty - turtle.y;
      const dist = Math.hypot(dx, dy);

      turtle.boost = Math.max(0, turtle.boost - dt * 1.8);
      turtle.happyTimer = Math.max(0, turtle.happyTimer - dt);

      const speed = Math.min(260, dist * 2.6) * (1 + turtle.boost * 0.5);
      if (dist > 2) {
        const vxTarget = (dx / dist) * speed;
        const vyTarget = (dy / dist) * speed;
        turtle.vx += (vxTarget - turtle.vx) * Math.min(1, dt * 6.5);
        turtle.vy += (vyTarget - turtle.vy) * Math.min(1, dt * 6.5);
      } else {
        turtle.vx *= 0.88;
        turtle.vy *= 0.88;
      }

      turtle.x += turtle.vx * dt;
      turtle.y += turtle.vy * dt;
      turtle.x = Math.max(26, Math.min(width - 26, turtle.x));
      turtle.y = Math.max(26, Math.min(height - 26, turtle.y));

      // Keep turtle upright & face movement direction smoothly
      if (Math.abs(turtle.vx) > 8) {
        turtle.facing = turtle.vx >= 0 ? 1 : -1;
      }
      const desiredTilt = Math.max(-0.28, Math.min(0.28, (turtle.vy / 240) * turtle.facing * 0.35));
      turtle.tilt += (desiredTilt - turtle.tilt) * Math.min(1, dt * 8);

      const speedNorm = Math.min(1, Math.hypot(turtle.vx, turtle.vy) / 220);
      turtle.swimPhase += dt * (4.6 + speedNorm * 6.8);

      // Spawn subtle water ripples + signature cyan chibi bubbles
      if (now - lastRippleAt > (speedNorm > 0.4 ? 320 : 680)) {
        lastRippleAt = now;
        spawnRipple(turtle.x, turtle.y + 6, 28 + speedNorm * 18);
      }
      if (now - lastBubbleAt > (speedNorm > 0.35 ? 140 : 280)) {
        lastBubbleAt = now;
        spawnBubble(turtle.x - turtle.facing * 12, turtle.y + 4, false);
      }

      // Draw water ripples
      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const rp = ripples[i];
        rp.r += dt * (rp.gold ? 64 : 30);
        rp.alpha -= dt * (rp.gold ? 0.55 : 0.3);
        if (rp.alpha <= 0.01 || rp.r >= rp.maxR) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.strokeStyle = rp.gold
          ? `rgba(244, 155, 130, ${rp.alpha.toFixed(3)})`
          : isDark
            ? `rgba(123, 216, 230, ${rp.alpha.toFixed(3)})`
            : `rgba(75, 154, 84, ${(rp.alpha * 0.8).toFixed(3)})`;
        ctx.lineWidth = rp.gold ? 1.6 : 1.1;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Draw cyan outlined chibi bubbles & click hearts
      for (let i = bubbles.length - 1; i >= 0; i -= 1) {
        const b = bubbles[i];
        b.life += dt;
        if (b.life >= b.maxLife) {
          bubbles.splice(i, 1);
          continue;
        }
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vx *= 0.97;
        const t = b.life / b.maxLife;
        const alpha = (1 - t) * 0.9;

        if (b.isHeart) {
          drawCuteHeart(b.x, b.y, b.r * (0.9 + t * 0.3), alpha);
        } else {
          ctx.save();
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.fillStyle = '#8FE3EE';
          ctx.strokeStyle = '#172B3A';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r * (1 - t * 0.25), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Tiny bubble gloss dot
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.beginPath();
          ctx.arc(b.x - b.r * 0.28, b.y - b.r * 0.28, Math.max(0.8, b.r * 0.24), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Draw our upright F3DN Chibi Turtle!
      drawChibiF3dnTurtle(
        turtle.x,
        turtle.y,
        turtle.facing,
        turtle.tilt,
        turtle.swimPhase,
        turtle.happyTimer > 0
      );
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [route, theme]);

  if (route === 'honor') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[45]"
    />
  );
};
