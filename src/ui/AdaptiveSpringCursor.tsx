import React, { useEffect, useRef } from 'react';
import { useAppStore } from '../store/appStore';
import './adaptive-cursor-u314.css';

type CursorMode = '' | 'btn' | 'text' | 'img' | 'link';

export const AdaptiveSpringCursor: React.FC = () => {
  const { lang, route } = useAppStore();
  const curRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const isVi = lang === 'Vietnamese';

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!finePointer || reduced || route === 'honor') {
      document.documentElement.classList.remove('f3-u314-active');
      return undefined;
    }

    const cur = curRef.current;
    const cl = labelRef.current;
    if (!cur || !cl) return undefined;

    const pos = { x: -100, y: -100 };
    const sp = { x: -100, y: -100 };
    const vel = { x: 0, y: 0 };
    let mode: CursorMode = '';
    let box: { x: number; y: number; w: number; h: number; rad: string } | null = null;
    let lastEl: Element | null = null;
    let raf = 0;
    let lastTime = 0;
    let visible = false;

    const hide = () => {
      visible = false;
      mode = '';
      box = null;
      lastEl = null;
      cur.className = 'f3-u314-cur';
      document.documentElement.classList.remove('f3-u314-active');
    };

    const detectTarget = (hit: Element | null): { mode: CursorMode; el: Element | null } => {
      if (!hit) return { mode: '', el: null };
      if (hit.closest('iframe, canvas')) return { mode: '', el: null };

      const explicit = hit.closest('[data-cursor]');
      if (explicit) {
        const k = explicit.getAttribute('data-cursor') as CursorMode;
        if (k === 'btn' || k === 'text' || k === 'img' || k === 'link') {
          return { mode: k, el: explicit };
        }
      }

      const textEl = hit.closest(
        'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="file"]), textarea, [contenteditable="true"]'
      );
      if (textEl) return { mode: 'text', el: textEl };

      const linkEl = hit.closest('a[href]');
      if (linkEl) return { mode: 'link', el: linkEl };

      const btnEl = hit.closest('button, [role="button"], [role="tab"], [role="menuitem"]');
      if (btnEl) {
        const rect = btnEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && rect.width <= 280 && rect.height <= 90) {
          return { mode: 'btn', el: btnEl };
        }
      }

      const imgEl = hit.closest('img');
      if (imgEl) {
        const rect = imgEl.getBoundingClientRect();
        if (rect.width >= 96 && rect.height >= 72) {
          return { mode: 'img', el: imgEl };
        }
      }

      return { mode: '', el: null };
    };

    const setMode = (nextMode: CursorMode, el: Element | null) => {
      mode = nextMode;
      cur.className = `f3-u314-cur is-on${nextMode ? ` is-${nextMode}` : ''}`;
      box = null;
      if (nextMode === 'btn' && el) {
        const b = el.getBoundingClientRect();
        box = {
          x: b.left,
          y: b.top,
          w: b.width,
          h: b.height,
          rad: window.getComputedStyle(el).borderRadius || '12px',
        };
      }
      cl.textContent = nextMode === 'img' ? (isVi ? 'Xem' : 'View') : nextMode === 'link' ? '→' : '';
    };

    const getTarget = () => {
      if (mode === 'btn' && box) {
        const cxp = box.x + box.w / 2;
        const cyp = box.y + box.h / 2;
        return {
          x: cxp + (pos.x - cxp) * 0.15,
          y: cyp + (pos.y - cyp) * 0.15,
          w: box.w + 8,
          h: box.h + 8,
          r: box.rad,
        };
      }
      if (mode === 'text') return { x: pos.x, y: pos.y, w: 3, h: 22, r: '2px' };
      if (mode === 'img') return { x: pos.x, y: pos.y, w: 58, h: 58, r: '999px' };
      if (mode === 'link') return { x: pos.x, y: pos.y, w: 30, h: 30, r: '999px' };
      return { x: pos.x, y: pos.y, w: 14, h: 14, r: '999px' };
    };

    const frame = (now: number) => {
      raf = 0;
      if (!visible) return;
      const dt = Math.min(0.033, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const t = getTarget();
      vel.x += ((t.x - sp.x) * 420 - vel.x * 30) * dt;
      vel.y += ((t.y - sp.y) * 420 - vel.y * 30) * dt;
      sp.x += vel.x * dt;
      sp.y += vel.y * dt;

      cur.style.width = `${t.w}px`;
      cur.style.height = `${t.h}px`;
      cur.style.borderRadius = t.r;
      cur.style.transform = `translate3d(${(sp.x - t.w / 2).toFixed(1)}px, ${(sp.y - t.h / 2).toFixed(1)}px, 0)`;

      if (Math.abs(t.x - sp.x) + Math.abs(t.y - sp.y) > 0.25 || Math.abs(vel.x) + Math.abs(vel.y) > 1) {
        raf = window.requestAnimationFrame(frame);
      }
    };

    const kick = () => {
      if (!raf) {
        lastTime = performance.now();
        raf = window.requestAnimationFrame(frame);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') {
        hide();
        return;
      }
      const hitEl = document.elementFromPoint(e.clientX, e.clientY);
      if (hitEl?.closest('iframe, canvas')) {
        hide();
        return;
      }

      pos.x = e.clientX;
      pos.y = e.clientY;

      const detected = detectTarget(hitEl);
      if (!detected.mode) {
        if (visible) hide();
        return;
      }

      if (!visible) {
        visible = true;
        sp.x = pos.x;
        sp.y = pos.y;
        vel.x = 0;
        vel.y = 0;
        document.documentElement.classList.add('f3-u314-active');
      }

      if (detected.mode !== mode || (detected.mode === 'btn' && detected.el !== lastEl)) {
        lastEl = detected.el;
        setMode(detected.mode, detected.el);
      }
      kick();
    };

    const onScroll = () => {
      if (mode === 'btn' && lastEl) {
        const b = lastEl.getBoundingClientRect();
        box = {
          x: b.left,
          y: b.top,
          w: b.width,
          h: b.height,
          rad: window.getComputedStyle(lastEl).borderRadius || '12px',
        };
        kick();
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('mouseleave', hide);
    window.addEventListener('blur', hide);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('mouseleave', hide);
      window.removeEventListener('blur', hide);
      if (raf) window.cancelAnimationFrame(raf);
      document.documentElement.classList.remove('f3-u314-active');
    };
  }, [isVi, route]);

  return (
    <div ref={curRef} className="f3-u314-cur" aria-hidden="true">
      <span ref={labelRef} />
    </div>
  );
};
