import React, { useEffect, useId, useRef, useState } from 'react';

export interface ThinkingTraceProps {
  status: 'thinking' | 'done';
  steps: string[];
  durationMs?: number;
  isVi?: boolean;
  defaultExpanded?: boolean;
}

const SPIN_MS = 2400;

function formatDuration(durationMs?: number): string {
  if (!durationMs || durationMs < 100) return '<0.1s';
  const seconds = durationMs / 1000;
  if (seconds < 10) {
    const fixed = Math.max(0.1, seconds).toFixed(1);
    return `${fixed.endsWith('.0') ? fixed.slice(0, -2) : fixed}s`;
  }
  return `${Math.round(seconds)}s`;
}

export const ThinkingTrace: React.FC<ThinkingTraceProps> = ({
  status,
  steps,
  durationMs,
  isVi = true,
  defaultExpanded,
}) => {
  const panelId = useId();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const spinRef = useRef<Animation | null>(null);
  const prevStatusRef = useRef<'thinking' | 'done'>(status);

  const [expanded, setExpanded] = useState<boolean>(
    defaultExpanded ?? status === 'thinking'
  );
  const [visibleCount, setVisibleCount] = useState<number>(
    status === 'done' ? steps.length : 0
  );
  const [liveText, setLiveText] = useState('');

  const secLabel = formatDuration(durationMs);
  const activeLabel = isVi ? 'Đang suy nghĩ…' : 'Thinking…';
  const doneLabel = isVi
    ? `Đã suy nghĩ trong ${secLabel}`
    : `Thought for ${secLabel}`;

  // Handle Lucian #453 Web Animations API sparkle spin & smooth 90-deg settle
  useEffect(() => {
    const svg = svgRef.current;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (status === 'thinking') {
      if (!reduced && svg && typeof svg.animate === 'function') {
        spinRef.current?.cancel();
        spinRef.current = svg.animate(
          [
            { transform: 'rotate(0deg) scale(1)' },
            { transform: 'rotate(180deg) scale(.78)' },
            { transform: 'rotate(360deg) scale(1)' },
          ],
          { duration: SPIN_MS, iterations: Infinity }
        );
      }
    } else if (prevStatusRef.current === 'thinking') {
      setExpanded(false);
      setLiveText(doneLabel);
      const running = spinRef.current;
      spinRef.current = null;
      if (running && !reduced && svg && typeof svg.animate === 'function') {
        const currentTime =
          typeof running.currentTime === 'number' ? running.currentTime : 0;
        const p = (currentTime % SPIN_MS) / SPIN_MS;
        const deg = p * 360;
        const s = p < 0.5 ? 1 - 0.44 * p : 0.78 + 0.44 * (p - 0.5);
        running.cancel();
        svg.animate(
          [
            { transform: `rotate(${deg}deg) scale(${s})` },
            { transform: `rotate(${Math.ceil((deg + 25) / 90) * 90}deg) scale(1)` },
          ],
          {
            duration: 750,
            easing: 'cubic-bezier(.3,1.45,.5,1)',
            fill: 'forwards',
          }
        );
      } else {
        running?.cancel();
      }
    }

    prevStatusRef.current = status;

    return () => {
      if (status === 'thinking') {
        spinRef.current?.cancel();
        spinRef.current = null;
      }
    };
  }, [status, doneLabel]);

  // Staggered progressive line reveal while thinking
  useEffect(() => {
    if (status === 'done') {
      setVisibleCount(steps.length);
      return undefined;
    }

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      setVisibleCount(steps.length);
      return undefined;
    }

    setVisibleCount(0);
    const delays = [120, 650, 1350, 2100, 2900];
    const timers = steps.map((_, idx) =>
      window.setTimeout(() => {
        setVisibleCount((prev) => Math.max(prev, idx + 1));
      }, delays[idx] ?? 120 + idx * 700)
    );

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [status, steps]);

  const isDone = status === 'done';

  return (
    <div className={`f3-u453${isDone ? ' is-done' : ''}`}>
      <button
        type="button"
        className="f3-u453-h"
        aria-expanded={expanded ? 'true' : 'false'}
        aria-controls={panelId}
        onClick={() => setExpanded((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && expanded) {
            e.preventDefault();
            e.stopPropagation();
            setExpanded(false);
          }
        }}
      >
        <span className="f3-u453-ic" aria-hidden="true">
          <svg ref={svgRef} viewBox="0 0 24 24">
            <path d="M12 1.6c.8 5.3 5.1 9.6 10.4 10.4-5.3.8-9.6 5.1-10.4 10.4C11.2 17.1 6.9 12.8 1.6 12 6.9 11.2 11.2 6.9 12 1.6Z" />
          </svg>
        </span>
        <span className="f3-u453-tx">
          <span className="f3-u453-a" aria-hidden={isDone ? 'true' : undefined}>
            {activeLabel}
          </span>
          <span className="f3-u453-b" aria-hidden={isDone ? undefined : 'true'}>
            {doneLabel}
          </span>
        </span>
        <svg className="f3-u453-cv" viewBox="0 0 24 24" aria-hidden="true">
          <path d="m9.5 6 6 6-6 6" />
        </svg>
      </button>

      <div id={panelId} className="f3-u453-pn">
        <div className="f3-u453-in">
          <div className="f3-u453-ls">
            {steps.map((step, idx) => (
              <p
                key={`${idx}-${step.slice(0, 24)}`}
                className={`f3-u453-ln${isDone || idx < visibleCount ? ' is-on' : ''}`}
              >
                <span>
                  <span>{step}</span>
                </span>
              </p>
            ))}
          </div>
        </div>
      </div>

      <p className="f3-u453-live" role="status">
        {liveText}
      </p>
    </div>
  );
};
