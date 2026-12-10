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

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  symbol?: string;
  color: string;
}

const STEM_SYMBOLS = ['π', 'Σ', 'λ', '✦', '∂', 'f(x)', '★'];

export const TurtleCursorFollower: React.FC = () => {
  const { theme, route } = useAppStore();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!finePointer || reduced || route === 'honor') return undefined;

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

    // Turtle physics state
    const mouse = {
      x: width * 0.55,
      y: height * 0.45,
      active: false,
      lastMove: performance.now(),
    };
    const turtle = {
      x: width * 0.5,
      y: height * 0.5,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 4,
      swimPhase: 0,
      orbitAngle: 0,
      boost: 0,
    };

    const ripples: Ripple[] = [];
    const sparks: Spark[] = [];
    let lastRippleAt = 0;
    let lastSparkAt = 0;
    let rafId = 0;
    let lastTs = performance.now();

    const isDark = theme === 'dark';

    const spawnRipple = (x: number, y: number, maxR = 44, gold = false) => {
      ripples.push({ x, y, r: 6, maxR, alpha: gold ? 0.55 : 0.34, gold });
      if (ripples.length > 26) ripples.shift();
    };

    const spawnSpark = (x: number, y: number, angle: number, burst = false) => {
      const spread = (Math.random() - 0.5) * (burst ? Math.PI * 2 : 1.1);
      const backAngle = angle + Math.PI + spread;
      const spd = burst ? 28 + Math.random() * 52 : 12 + Math.random() * 24;
      const useSymbol = Math.random() < 0.32;
      const palette = isDark
        ? ['#F5D76E', '#9AE6B4', '#8BA3C5', '#F0ECDD']
        : ['#2F855A', '#D69E2E', '#3182CE', '#1C3A6E'];
      sparks.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(backAngle) * spd,
        vy: Math.sin(backAngle) * spd - 4,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.75,
        size: useSymbol ? 9 + Math.random() * 3.5 : 1.8 + Math.random() * 2.4,
        symbol: useSymbol ? STEM_SYMBOLS[Math.floor(Math.random() * STEM_SYMBOLS.length)] : undefined,
        color: palette[Math.floor(Math.random() * palette.length)],
      });
      if (sparks.length > 70) sparks.shift();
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
      spawnRipple(e.clientX, e.clientY, 64, true);
      for (let i = 0; i < 6; i += 1) {
        spawnSpark(e.clientX, e.clientY, Math.random() * Math.PI * 2, true);
      }
    };

    const drawChibiTurtle = (
      x: number,
      y: number,
      angle: number,
      phase: number,
      speedNorm: number
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);

      const ink = '#172B3A';
      const flap = Math.sin(phase) * (0.38 + speedNorm * 0.25);
      const backFlap = Math.sin(phase - 1.2) * 0.26;
      const tailWag = Math.sin(phase * 1.35) * 0.32;

      // Soft ambient water glow under turtle
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
      glow.addColorStop(0, isDark ? 'rgba(152, 216, 139, 0.22)' : 'rgba(72, 168, 96, 0.16)');
      glow.addColorStop(1, 'rgba(152, 216, 139, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Cute wiggling tail (back: -x)
      ctx.save();
      ctx.translate(-15, 0);
      ctx.rotate(tailWag);
      ctx.fillStyle = '#89CF7D';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(2, -3.5);
      ctx.quadraticCurveTo(-7, 0, -9.5, 0);
      ctx.quadraticCurveTo(-7, 0, 2, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Back flippers
      [-1, 1].forEach((side) => {
        ctx.save();
        ctx.translate(-10, side * 11);
        ctx.rotate(side * (0.65 + backFlap));
        ctx.fillStyle = '#89CF7D';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, side * 3.5, 5.2, 3.3, side * 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });

      // Front flippers (animated swimming strokes)
      [-1, 1].forEach((side) => {
        ctx.save();
        ctx.translate(6, side * 12);
        ctx.rotate(side * (-0.35 + flap));
        ctx.fillStyle = '#98D88B';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.ellipse(2, side * 5, 8.2, 4.3, side * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });

      // Shell outer rim (dark jade) + inner carapace
      const shellGrad = ctx.createRadialGradient(-2, -3, 3, -1, 0, 17);
      shellGrad.addColorStop(0, '#7FD074');
      shellGrad.addColorStop(0.65, '#4FA356');
      shellGrad.addColorStop(1, '#2F6F42');
      ctx.fillStyle = shellGrad;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(-1, 0, 15.5, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Shell scute lines (clean geometric hexagon + ribs)
      ctx.strokeStyle = 'rgba(23, 43, 58, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(-1, 0, 8.2, 6.2, 0, 0, Math.PI * 2);
      ctx.moveTo(-1, -6.2);
      ctx.lineTo(-1, -12.6);
      ctx.moveTo(-1, 6.2);
      ctx.lineTo(-1, 12.6);
      ctx.moveTo(7.2, 0);
      ctx.lineTo(14.2, 0);
      ctx.moveTo(-9.2, 0);
      ctx.lineTo(-16.2, 0);
      ctx.stroke();

      // Shell highlight glint
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.ellipse(2, -4.5, 4.5, 2.2, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // Cute F3DN Chibi Head (front: +x)
      const headGrad = ctx.createRadialGradient(17, -2, 2, 16, 0, 11);
      headGrad.addColorStop(0, '#B4E8A3');
      headGrad.addColorStop(1, '#84CC78');
      ctx.fillStyle = headGrad;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.ellipse(16.5, 0, 9.2, 9.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Signature 2 darker green forehead spots from F3DN mascot
      ctx.fillStyle = '#4B9B54';
      ctx.beginPath();
      ctx.arc(14.2, -4.2, 2.1, 0, Math.PI * 2);
      ctx.arc(12.2, -1.2, 1.3, 0, Math.PI * 2);
      ctx.fill();

      // Cute dot eyes
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(20.6, -4.3, 1.45, 0, Math.PI * 2);
      ctx.arc(20.6, 4.3, 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Rosy peach blush cheeks (#F49B82)
      ctx.fillStyle = 'rgba(244, 155, 130, 0.85)';
      ctx.beginPath();
      ctx.ellipse(18.6, -6.7, 1.9, 1.25, 0.2, 0, Math.PI * 2);
      ctx.ellipse(18.6, 6.7, 1.9, 1.25, -0.2, 0, Math.PI * 2);
      ctx.fill();

      // Mini golden Vietnamese Nón Lá perched playfully on the shell/head junction
      ctx.save();
      ctx.translate(10.5, 0);
      ctx.rotate(Math.sin(phase * 0.5) * 0.06);
      const hatGrad = ctx.createRadialGradient(1, -1, 1, 0, 0, 8.5);
      hatGrad.addColorStop(0, '#FCE38A');
      hatGrad.addColorStop(1, '#E2B44B');
      ctx.fillStyle = hatGrad;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Nón lá concentric weave ring + tip
      ctx.strokeStyle = 'rgba(130, 90, 22, 0.42)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#C89228';
      ctx.beginPath();
      ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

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

      // Compute target point: chase cursor when moving, orbit gracefully when idle
      const idleSec = (now - mouse.lastMove) / 1000;
      turtle.orbitAngle += dt * 1.15;
      let tx = mouse.x;
      let ty = mouse.y;
      if (!mouse.active || idleSec > 0.65) {
        const orbitR = 54;
        tx = mouse.x + Math.cos(turtle.orbitAngle) * orbitR;
        ty = mouse.y + Math.sin(turtle.orbitAngle) * orbitR;
      } else {
        // Keep a friendly ~34px trailing distance so turtle never obscures what you click
        const dx0 = mouse.x - turtle.x;
        const dy0 = mouse.y - turtle.y;
        const dist0 = Math.hypot(dx0, dy0);
        if (dist0 > 1) {
          tx = mouse.x - (dx0 / dist0) * 34;
          ty = mouse.y - (dy0 / dist0) * 34;
        }
      }

      const dx = tx - turtle.x;
      const dy = ty - turtle.y;
      const dist = Math.hypot(dx, dy);

      turtle.boost = Math.max(0, turtle.boost - dt * 1.8);
      const desiredSpeed = Math.min(290, Math.max(46, dist * 2.4)) * (1 + turtle.boost * 0.55);

      if (dist > 3) {
        const desiredAngle = Math.atan2(dy, dx);
        let diff = desiredAngle - turtle.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        turtle.angle += diff * Math.min(1, dt * 6.2);
      }

      const speed = Math.min(desiredSpeed, Math.max(36, dist * 2.8));
      turtle.vx = Math.cos(turtle.angle) * speed;
      turtle.vy = Math.sin(turtle.angle) * speed;
      turtle.x += turtle.vx * dt;
      turtle.y += turtle.vy * dt;

      // Keep inside viewport bounds softly
      turtle.x = Math.max(24, Math.min(width - 24, turtle.x));
      turtle.y = Math.max(24, Math.min(height - 24, turtle.y));

      const speedNorm = Math.min(1, speed / 260);
      turtle.swimPhase += dt * (5.2 + speedNorm * 8.5);

      // Spawn subtle ripples & sparkles
      if (now - lastRippleAt > (speedNorm > 0.45 ? 240 : 520)) {
        lastRippleAt = now;
        spawnRipple(
          turtle.x - Math.cos(turtle.angle) * 8,
          turtle.y - Math.sin(turtle.angle) * 8,
          30 + speedNorm * 22
        );
      }
      if (now - lastSparkAt > (speedNorm > 0.35 ? 65 : 140)) {
        lastSparkAt = now;
        spawnSpark(
          turtle.x - Math.cos(turtle.angle) * 14,
          turtle.y - Math.sin(turtle.angle) * 14,
          turtle.angle
        );
      }

      // Draw expanding water ripples
      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const rp = ripples[i];
        rp.r += dt * (rp.gold ? 68 : 34);
        rp.alpha -= dt * (rp.gold ? 0.55 : 0.32);
        if (rp.alpha <= 0.01 || rp.r >= rp.maxR) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.strokeStyle = rp.gold
          ? `rgba(245, 215, 110, ${rp.alpha.toFixed(3)})`
          : isDark
            ? `rgba(139, 163, 197, ${rp.alpha.toFixed(3)})`
            : `rgba(47, 133, 90, ${(rp.alpha * 0.8).toFixed(3)})`;
        ctx.lineWidth = rp.gold ? 1.5 : 1.1;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Draw floating STEM sparks & water motes
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const sp = sparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= 0.96;
        sp.vy *= 0.96;
        const t = sp.life / sp.maxLife;
        const alpha = (1 - t) * (sp.symbol ? 0.72 : 0.85);

        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = sp.color;
        if (sp.symbol) {
          ctx.font = `700 ${sp.size.toFixed(1)}px "IBM Plex Mono", ui-monospace, monospace`;
          ctx.fillText(sp.symbol, sp.x, sp.y);
        } else {
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size * (1 - t * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw our F3DN Chibi Turtle!
      drawChibiTurtle(turtle.x, turtle.y, turtle.angle, turtle.swimPhase, speedNorm);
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
