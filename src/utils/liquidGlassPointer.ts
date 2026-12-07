/* Ported from f_forumv3 — Dynamic Liquid Glass Specular Catchlight */
const GLASS_SELECTOR = ['.f3-surface', '.lg-glass'].join(',');

function applyPointerLight(el: HTMLElement, clientX: number, clientY: number): void {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const x = Math.round(clientX - rect.left);
  const y = Math.round(clientY - rect.top);
  const normX = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width - 0.5) * 2));
  const angle = Math.round(135 + normX * 22);
  el.style.setProperty('--lg-x', `${x}px`);
  el.style.setProperty('--lg-y', `${y}px`);
  el.style.setProperty('--lg-angle', `${angle}deg`);
  if (el.dataset.lgHover !== 'true') {
    el.dataset.lgHover = 'true';
  }
}

let bound = false;

export function initGlobalLiquidGlassPointer(): void {
  if (bound || typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.matchMedia('(pointer: coarse)').matches) return;

  bound = true;
  let activeEl: HTMLElement | null = null;
  let rafId = 0;
  let pendingX = 0;
  let pendingY = 0;
  let pendingTarget: HTMLElement | null = null;

  const flush = () => {
    rafId = 0;
    if (activeEl && activeEl !== pendingTarget) {
      delete activeEl.dataset.lgHover;
      activeEl.style.removeProperty('--lg-angle');
    }
    activeEl = pendingTarget;
    if (activeEl && activeEl.isConnected) {
      applyPointerLight(activeEl, pendingX, pendingY);
    }
  };

  document.addEventListener(
    'pointermove',
    (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>(GLASS_SELECTOR) : null;
      pendingTarget = target;
      pendingX = event.clientX;
      pendingY = event.clientY;
      if (!rafId) rafId = window.requestAnimationFrame(flush);
    },
    { passive: true }
  );

  document.addEventListener(
    'pointerleave',
    () => {
      if (activeEl) {
        delete activeEl.dataset.lgHover;
        activeEl.style.removeProperty('--lg-angle');
        activeEl = null;
      }
    },
    { passive: true }
  );
}
