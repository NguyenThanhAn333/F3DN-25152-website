// Lightweight canvas fireworks + confetti celebration for FTC Quizlet games

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  decay: number;
  gravity: number;
  drag: number;
  shape: 'circle' | 'ribbon';
  rotation: number;
  spin: number;
}

const PALETTE = [
  '#f5c85b', // gold
  '#7dd3b0', // emerald
  '#8ba3c5', // frost blue
  '#f0ecdd', // moonlight ivory
  '#fb7185', // coral pink
  '#a78bfa', // soft violet
  '#38bdf8', // sky cyan
];

let activeCanvas: HTMLCanvasElement | null = null;
let activeRaf: number | null = null;
let sparks: Spark[] = [];
const scheduledTimers: number[] = [];

function ensureCanvas(): HTMLCanvasElement {
  if (activeCanvas && document.body.contains(activeCanvas)) {
    return activeCanvas;
  }
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.position = 'fixed';
  canvas.style.inset = '0';
  canvas.style.width = '100vw';
  canvas.style.height = '100vh';
  canvas.style.pointerEvents = 'none';
  canvas.style.zIndex = '9999';
  document.body.appendChild(canvas);

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  activeCanvas = canvas;
  return canvas;
}

function spawnBurst(cx: number, cy: number, count: number, speedScale = 1): void {
  const baseColor = PALETTE[Math.floor(Math.random() * PALETTE.length)];
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
    const speed = (2.8 + Math.random() * 6.5) * speedScale;
    const isRibbon = i % 3 === 0;
    sparks.push({
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.2,
      size: isRibbon ? 4 + Math.random() * 4 : 2 + Math.random() * 2.8,
      color: Math.random() < 0.35 ? baseColor : PALETTE[Math.floor(Math.random() * PALETTE.length)],
      alpha: 1,
      decay: 0.011 + Math.random() * 0.011,
      gravity: isRibbon ? 0.11 : 0.15,
      drag: isRibbon ? 0.965 : 0.975,
      shape: isRibbon ? 'ribbon' : 'circle',
      rotation: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.24,
    });
  }
}

function cleanupCanvas(): void {
  if (activeRaf !== null) {
    cancelAnimationFrame(activeRaf);
    activeRaf = null;
  }
  if (activeCanvas && activeCanvas.parentNode) {
    activeCanvas.parentNode.removeChild(activeCanvas);
  }
  activeCanvas = null;
}

function startLoop(): void {
  if (activeRaf !== null) return;
  const canvas = ensureCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const tick = () => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    ctx.clearRect(0, 0, width, height);

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const p = sparks[i];
      p.vx *= p.drag;
      p.vy = p.vy * p.drag + p.gravity;
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.spin;
      p.alpha -= p.decay;

      if (p.alpha <= 0.02 || p.y > height + 40) {
        sparks.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      if (p.shape === 'ribbon') {
        ctx.rotate(p.rotation);
        ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (sparks.length > 0) {
      activeRaf = requestAnimationFrame(tick);
    } else {
      cleanupCanvas();
    }
  };

  activeRaf = requestAnimationFrame(tick);
}

export function launchFireworks(intensity: 'mini' | 'celebrate' | 'grand' = 'celebrate'): void {
  if (typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const w = window.innerWidth;
  const h = window.innerHeight;

  if (intensity === 'mini') {
    spawnBurst(w * 0.5, h * 0.32, 34, 0.85);
    startLoop();
    return;
  }

  const salvos =
    intensity === 'grand'
      ? [
          { delay: 0, x: 0.25, y: 0.34, count: 54, scale: 1.1 },
          { delay: 160, x: 0.75, y: 0.3, count: 54, scale: 1.1 },
          { delay: 340, x: 0.5, y: 0.24, count: 72, scale: 1.25 },
          { delay: 580, x: 0.35, y: 0.42, count: 48, scale: 1.0 },
          { delay: 760, x: 0.66, y: 0.38, count: 48, scale: 1.0 },
        ]
      : [
          { delay: 0, x: 0.3, y: 0.34, count: 48, scale: 1.0 },
          { delay: 180, x: 0.7, y: 0.32, count: 48, scale: 1.0 },
          { delay: 380, x: 0.5, y: 0.26, count: 60, scale: 1.15 },
        ];

  for (const salvo of salvos) {
    const id = window.setTimeout(() => {
      spawnBurst(w * salvo.x, h * salvo.y, salvo.count, salvo.scale);
      startLoop();
    }, salvo.delay);
    scheduledTimers.push(id);
  }
}

export function clearFireworks(): void {
  while (scheduledTimers.length > 0) {
    const id = scheduledTimers.pop();
    if (id !== undefined) window.clearTimeout(id);
  }
  sparks = [];
  cleanupCanvas();
}
