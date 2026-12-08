import React, { useEffect, useRef } from 'react';

interface Wave {
  x: number;
  y: number;
  t: number;
  a: number;
}

// Lucian #363 Interactive Dot-Grid Wave Background for Light Mode (Moonlight & Storm)
export const LightDotWaveBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return undefined;
    const cx = cv.getContext('2d');
    if (!cx) return undefined;

    const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const GAP = 24;
    let W = window.innerWidth;
    let H = window.innerHeight;
    let dots: Array<[number, number]> = [];
    let waves: Wave[] = [];
    let lastAdd = 0;
    let raf = 0;

    const rebuildGrid = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth;
      H = window.innerHeight;
      cv.width = Math.max(1, Math.floor(W * dpr));
      cv.height = Math.max(1, Math.floor(H * dpr));
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);

      dots = [];
      for (let y = GAP; y < H - 4; y += GAP) {
        for (let x = GAP; x < W - 4; x += GAP) {
          dots.push([x, y]);
        }
      }
    };

    const draw = (now: number) => {
      cx.clearRect(0, 0, W, H);
      waves = waves.filter((w) => now - w.t < 2600);

      for (let i = 0; i < dots.length; i += 1) {
        const d = dots[i];
        let h = 0;
        for (let j = 0; j < waves.length; j += 1) {
          const w = waves[j];
          const age = (now - w.t) / 1000;
          const dist = Math.hypot(d[0] - w.x, d[1] - w.y);
          const front = age * 170;
          const k = dist - front;
          if (k > 0 || k < -90) continue;
          h += Math.sin(k / 14) * Math.exp(k / 60) * w.a * Math.exp(-age * 1.3);
        }

        const m = Math.max(-1, Math.min(1.6, h));
        const r = 1.45 + Math.max(0, m) * 3.1;
        const calm = Math.abs(m) < 0.04;

        if (calm) {
          cx.globalAlpha = 0.24;
          cx.fillStyle = '#495B7D';
        } else {
          const hue = 222 - Math.max(0, m) * 65;
          const light = 46 - Math.min(0, m) * 10;
          cx.globalAlpha = Math.min(0.88, 0.32 + Math.abs(m) * 0.55);
          cx.fillStyle = `hsl(${hue.toFixed(0)} 68% ${light.toFixed(0)}%)`;
        }

        cx.beginPath();
        cx.arc(d[0], d[1] - m * 3, r, 0, Math.PI * 2);
        cx.fill();
      }

      cx.globalAlpha = 1;
    };

    const frame = (now: number) => {
      raf = 0;
      if (document.hidden) return;
      draw(now);
      if (waves.length > 0 && !rm) {
        raf = window.requestAnimationFrame(frame);
      }
    };

    const scheduleFrame = () => {
      if (rm) {
        draw(performance.now() + 260);
        return;
      }
      if (!raf && !document.hidden) {
        raf = window.requestAnimationFrame(frame);
      }
    };

    const addWave = (x: number, y: number, a: number) => {
      waves.push({ x, y, t: performance.now(), a });
      if (waves.length > 14) waves.shift();
      scheduleFrame();
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastAdd < 110) return;
      lastAdd = now;
      addWave(e.clientX, e.clientY, 0.55);
    };

    const onPointerDown = (e: PointerEvent) => {
      addWave(e.clientX, e.clientY, 1.5);
    };

    const onResize = () => {
      rebuildGrid();
      draw(performance.now());
    };

    rebuildGrid();
    draw(performance.now());

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none"
      style={{ zIndex: 0 }}
    />
  );
};
