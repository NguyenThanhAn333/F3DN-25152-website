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
    let raf = 0;
    let lastTime = 0;
    let visible = false;

    const hide = () => {
      visible = false;
      mode = '';
      cur.className = 'f3-u314-cur';
      document.documentElement.classList.remove('f3-u314-active');
    };

    const detectTarget = (hit: Element | null): { mode: CursorMode; el: Element | null } => {
      if (!hit) return { mode: '', el: null };
      if (
        hit.closest(
          'iframe, canvas, .f3-u041, .f3-u450-fab, .f3-resizer, [data-cursor="none"]'
        )
      ) {
        return { mode: '', el: null };
      }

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
        return { mode: 'btn', el: btnEl };
      }

      const imgEl = hit.closest('img');
      if (imgEl) {
        const rect = imgEl.getBoundingClientRect();
        if (rect.width >= 140 && rect.height >= 100) {
          return { mode: 'img', el: imgEl };
        }
      }

      return { mode: '', el: null };
    };

    const setMode = (nextMode: CursorMode) => {
      mode = nextMode;
      cur.className = `f3-u314-cur is-on${nextMode ? ` is-${nextMode}` : ''}`;
      cl.textContent = nextMode === 'img' ? (isVi ? 'Xem' : 'View') : nextMode === 'link' ? '→' : '';
    };

    const getTarget = () => {
      if (mode === 'btn') return { x: pos.x, y: pos.y, w: 22, h: 22, r: '999px' };
      if (mode === 'text') return { x: pos.x, y: pos.y, w: 2.5, h: 20, r: '2px' };
      if (mode === 'img') return { x: pos.x, y: pos.y, w: 42, h: 42, r: '999px' };
      if (mode === 'link') return { x: pos.x, y: pos.y, w: 26, h: 26, r: '999px' };
      return { x: pos.x, y: pos.y, w: 12, h: 12, r: '999px' };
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

      if (detected.mode !== mode) {
        setMode(detected.mode);
      }
      kick();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', hide);
    window.addEventListener('blur', hide);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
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
