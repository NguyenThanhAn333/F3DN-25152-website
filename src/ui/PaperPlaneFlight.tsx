import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import './paper-plane-flight.css';

export type PaperPlanePhase = 'idle' | 'fly' | 'done' | 'back';

export interface PaperPlaneFlightController {
  stageRef: React.RefObject<HTMLDivElement | null>;
  btnRef: React.RefObject<HTMLButtonElement | null>;
  skySvgRef: React.RefObject<SVGSVGElement | null>;
  trailPathRef: React.RefObject<SVGPathElement | null>;
  maskPathRef: React.RefObject<SVGPathElement | null>;
  maskId: string;
  phase: PaperPlanePhase;
  launch: () => Promise<void>;
}

const FLYING_PLANE_SVG =
  '<svg viewBox="0 0 28 24">' +
  '<path d="M1 3 27 12 10 13Z" fill="#fff"/>' +
  '<path d="M10 13 27 12 6 22Z" fill="#D8E0FF"/>' +
  '<path d="M10 13 27 12 12.5 17Z" fill="#A3B4FF"/>' +
  '<path d="M1 3 27 12 10 13Z" fill="none" stroke="#7B61FF" stroke-width=".8" stroke-linejoin="round"/>' +
  '<path d="M10 13 27 12 6 22Z" fill="none" stroke="#7B61FF" stroke-width=".8" stroke-linejoin="round"/>' +
  '</svg>';

export function usePaperPlaneFlight(): PaperPlaneFlightController {
  const rawId = useId();
  const maskId = `f3-u005-m-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const skySvgRef = useRef<SVGSVGElement | null>(null);
  const trailPathRef = useRef<SVGPathElement | null>(null);
  const maskPathRef = useRef<SVGPathElement | null>(null);
  const timersRef = useRef<number[]>([]);

  const [phase, setPhase] = useState<PaperPlanePhase>('idle');

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const launch = useCallback((): Promise<void> => {
    clearTimers();
    const stage = stageRef.current;
    const btn = btnRef.current;
    const svg = skySvgRef.current;
    const tr = trailPathRef.current;
    const mk = maskPathRef.current;

    const rm =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const dur = rm ? 0 : 1450;

    return new Promise((resolve) => {
      setPhase('fly');

      if (!rm && stage && btn && svg && tr && mk) {
        const sr = stage.getBoundingClientRect();
        const br = btn.getBoundingClientRect();
        const W = Math.max(stage.offsetWidth || sr.width || 340, 200);
        const H = Math.max(stage.offsetHeight || sr.height || 320, 200);
        const k = sr.width ? W / sr.width : 1;

        const x = (br.left - sr.left + br.width / 2) * k;
        const y = (br.top - sr.top + br.height / 2) * k;
        const sx = Math.min(1.45, Math.max(0.85, (W - 40) / 280));
        const sy = Math.min(1.35, Math.max(0.85, (H - 40) / 260));

        const d =
          `M${x} ${y} ` +
          `C${x - 30 * sx} ${y - 60 * sy} ${x - 150 * sx} ${y - 70 * sy} ${x - 150 * sx} ${y - 140 * sy} ` +
          `C${x - 150 * sx} ${y - 205 * sy} ${x - 70 * sx} ${y - 215 * sy} ${x - 60 * sx} ${y - 165 * sy} ` +
          `C${x - 50 * sx} ${y - 120 * sy} ${x - 125 * sx} ${y - 110 * sy} ${x - 120 * sx} ${y - 170 * sy} ` +
          `C${x - 115 * sx} ${y - 235 * sy} ${x - 10 * sx} ${y - 280 * sy} ${x + 90 * sx} ${y - 330 * sy}`;

        svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
        tr.setAttribute('d', d);
        mk.setAttribute('d', d);
        tr.style.opacity = '';

        const fp = document.createElement('div');
        fp.className = 'f3-u005-fp';
        fp.innerHTML = FLYING_PLANE_SVG;
        stage.appendChild(fp);

        const ease = 'cubic-bezier(.45,0,.3,1)';
        const canPath =
          typeof window !== 'undefined' &&
          Boolean(window.CSS?.supports?.('offset-path', 'path("M0 0L1 1")'));

        if (canPath && typeof fp.animate === 'function') {
          fp.style.offsetPath = `path("${d}")`;
          fp.style.offsetRotate = 'auto';
          fp.animate(
            [
              { offsetDistance: '0%', transform: 'scale(.75)' },
              { offsetDistance: '35%', transform: 'scale(1.25)', offset: 0.35 },
              { offsetDistance: '100%', transform: 'scale(.7)' },
            ],
            { duration: dur, easing: ease, fill: 'forwards' }
          );
        } else if (typeof fp.animate === 'function') {
          fp.animate(
            [
              { transform: `translate(${x - 17}px,${y - 15}px)` },
              { transform: `translate(${x + 70 * sx}px,${y - 310 * sy}px) rotate(-40deg)` },
            ],
            { duration: dur, easing: ease, fill: 'forwards' }
          );
        }

        if (typeof mk.animate === 'function') {
          mk.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
            duration: dur,
            easing: ease,
            fill: 'forwards',
          });
        }

        const cleanTimer = window.setTimeout(() => {
          fp.remove();
          if (tr) tr.style.opacity = '0';
        }, dur + 80);
        timersRef.current.push(cleanTimer);
      }

      const doneTimer = window.setTimeout(
        () => {
          setPhase('done');
          resolve();
        },
        dur ? dur - 100 : 0
      );
      timersRef.current.push(doneTimer);

      const backTimer = window.setTimeout(
        () => {
          setPhase('back');
          const idleTimer = window.setTimeout(() => setPhase('idle'), rm ? 0 : 620);
          timersRef.current.push(idleTimer);
        },
        rm ? 300 : dur + 850
      );
      timersRef.current.push(backTimer);
    });
  }, [clearTimers]);

  return {
    stageRef,
    btnRef,
    skySvgRef,
    trailPathRef,
    maskPathRef,
    maskId,
    phase,
    launch,
  };
}

export const PaperPlaneSky: React.FC<{ controller: PaperPlaneFlightController }> = ({
  controller,
}) => (
  <svg
    ref={controller.skySvgRef}
    className="f3-u005-sky"
    viewBox="0 0 340 320"
    aria-hidden="true"
  >
    <defs>
      <mask
        id={controller.maskId}
        maskUnits="userSpaceOnUse"
        x="-120"
        y="-240"
        width="1200"
        height="1000"
      >
        <path
          ref={controller.maskPathRef}
          fill="none"
          stroke="#fff"
          strokeWidth="10"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray="1 1"
          strokeDashoffset={1}
        />
      </mask>
    </defs>
    <path
      ref={controller.trailPathRef}
      className="f3-u005-tr"
      mask={`url(#${controller.maskId})`}
    />
  </svg>
);

export const PaperPlaneSendButton: React.FC<{
  controller: PaperPlaneFlightController;
  type?: 'button' | 'submit';
  disabled?: boolean;
  ariaLabel: string;
  onClick?: () => void;
}> = ({ controller, type = 'button', disabled = false, ariaLabel, onClick }) => {
  const phaseCls = controller.phase === 'idle' ? '' : ` ${controller.phase}`;
  return (
    <button
      ref={controller.btnRef}
      type={type}
      disabled={disabled || controller.phase === 'fly'}
      className={`f3-u005-btn${phaseCls}`}
      aria-label={ariaLabel}
      onClick={onClick}
    >
      <svg className="f3-u005-rg" viewBox="0 0 50 50" aria-hidden="true">
        <circle cx="25" cy="25" r="23" />
      </svg>
      <svg className="f3-u005-pl" viewBox="0 0 28 24" aria-hidden="true">
        <path d="M1 3 27 12 10 13Z" fill="#fff" />
        <path d="M10 13 27 12 6 22Z" fill="#D8E0FF" />
        <path d="M10 13 27 12 12.5 17Z" fill="#A3B4FF" />
      </svg>
      <svg className="f3-u005-ck" viewBox="0 0 20 20" aria-hidden="true">
        <path d="M4 10.5 8.3 14.5 16 6" />
      </svg>
    </button>
  );
};
