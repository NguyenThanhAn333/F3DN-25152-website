import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '../store/appStore';

const VISIT_CACHE_KEY = 'f3dn_site_visits_cache';
const VISIT_SESSION_KEY = 'f3dn_site_visit_counted';
const DIGITS_STRIP = '01234567890123456789'.split('');

interface OdometerValueProps {
  value: string;
  revealed: boolean;
  spinNonce: number;
}

const OdometerValue: React.FC<OdometerValueProps> = ({ value, revealed, spinNonce }) => {
  const [phase, setPhase] = useState<'reset' | 'rolled'>('reset');

  useEffect(() => {
    if (!revealed) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setPhase('rolled');
      return;
    }
    setPhase('reset');
    const id = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setPhase('rolled'));
    });
    return () => window.cancelAnimationFrame(id);
  }, [revealed, spinNonce, value]);

  let digitIdx = 0;

  return (
    <span className="f3-u426-n" aria-hidden="true">
      {Array.from(value).map((ch, idx) => {
        if (/\d/.test(ch)) {
          const d = Number(ch);
          const k = digitIdx;
          digitIdx += 1;
          const offset = phase === 'rolled' ? d + 10 : spinNonce > 0 ? d : 0;
          return (
            <span key={`${idx}-${k}`} className="f3-u426-col">
              <span
                className={phase === 'reset' ? 'no-tr' : ''}
                style={{ '--d': offset, '--k': k } as React.CSSProperties}
              >
                {DIGITS_STRIP.map((dig, di) => (
                  <b key={di}>{dig}</b>
                ))}
              </span>
            </span>
          );
        }
        return (
          <i key={`s-${idx}`} className={ch === '★' ? 'st' : undefined}>
            {ch}
          </i>
        );
      })}
    </span>
  );
};

export const SiteStatsBar: React.FC = () => {
  const { content, lang, visitorCount } = useAppStore();
  const isVi = lang === 'Vietnamese';
  const rootRef = useRef<HTMLDivElement>(null);

  const [visits, setVisits] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    const cached = Number(window.localStorage.getItem(VISIT_CACHE_KEY));
    return Number.isFinite(cached) && cached > 0 ? cached : 1;
  });
  const [liveSynced, setLiveSynced] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [spinCounts, setSpinCounts] = useState<Record<string, number>>({});
  const lastHoverRef = useRef<Record<string, number>>({});

  const memberCount = useMemo(
    () => content.members.filter((m) => m.name.trim() !== '').length,
    [content.members]
  );

  const photoCount = useMemo(
    () => content.achievements.categories.reduce((sum, cat) => sum + cat.images.length, 0),
    [content.achievements.categories]
  );

  // Trigger odometer roll when scrolled into view
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setRevealed(true);
          io.disconnect();
        }
      },
      { threshold: 0.3 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Prefer live backend visitorCount from appStore when available
  useEffect(() => {
    if (typeof visitorCount === 'number' && visitorCount > 0) {
      setVisits(visitorCount);
      setLiveSynced(true);
      window.localStorage.setItem(VISIT_CACHE_KEY, String(visitorCount));
      window.sessionStorage.setItem(VISIT_SESSION_KEY, '1');
    }
  }, [visitorCount]);

  // Fallback global visit counter when backend API is unavailable
  useEffect(() => {
    if (typeof visitorCount === 'number' && visitorCount > 0) return undefined;
    let active = true;
    const alreadyCounted = window.sessionStorage.getItem(VISIT_SESSION_KEY) === '1';
    const endpoint = alreadyCounted
      ? 'https://abacus.jasoncameron.dev/get/f3dn-25152-website/visits'
      : 'https://abacus.jasoncameron.dev/hit/f3dn-25152-website/visits';

    fetch(endpoint)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { value?: number } | null) => {
        if (!active || !data || typeof data.value !== 'number') return;
        setVisits(data.value);
        setLiveSynced(true);
        window.localStorage.setItem(VISIT_CACHE_KEY, String(data.value));
        window.sessionStorage.setItem(VISIT_SESSION_KEY, '1');
      })
      .catch(() => {
        if (!alreadyCounted && active) {
          setVisits((prev) => {
            const next = prev + 1;
            window.localStorage.setItem(VISIT_CACHE_KEY, String(next));
            return next;
          });
          window.sessionStorage.setItem(VISIT_SESSION_KEY, '1');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const triggerHoverRoll = (key: string) => {
    const now = Date.now();
    if (!revealed || now - (lastHoverRef.current[key] ?? 0) < 950) return;
    lastHoverRef.current[key] = now;
    setSpinCounts((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + 1 }));
  };

  const stats = [
    {
      key: 'visits',
      label: isVi ? 'Lượt truy cập' : 'Total Visits',
      value: `${visits.toLocaleString('en-US')}+`,
      sub: liveSynced
        ? isVi
          ? 'Đếm trực tuyến toàn cầu'
          : 'Live global counter'
        : isVi
          ? 'Đang đồng bộ...'
          : 'Syncing...',
      live: true,
    },
    {
      key: 'members',
      label: isVi ? 'Thành viên F3DN' : 'Team Roster',
      value: String(memberCount),
      sub: 'FTC #25152',
    },
    {
      key: 'photos',
      label: isVi ? 'Ảnh kho lưu trữ' : 'Archive Photos',
      value: `${photoCount}+`,
      sub: isVi ? '5 bộ sưu tập' : '5 collections',
    },
    {
      key: 'sim',
      label: isVi ? 'Mô phỏng 3D' : '3D Simulator',
      value: 'F3Sim 1.0',
      sub: 'sim.25152.vn',
    },
    {
      key: 'uptime',
      label: isVi ? 'Độ ổn định' : 'Uptime',
      value: '99.9%',
      sub: 'v2.0 · Online',
    },
  ];

  return (
    <div
      ref={rootRef}
      className="rounded-3xl p-4 sm:p-5 border mb-8"
      style={{
        background: 'var(--bg-raised)',
        borderColor: 'var(--line-strong)',
        boxShadow: 'var(--shadow-1)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b" style={{ borderColor: 'var(--line)' }}>
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span
              className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
              style={{ background: 'var(--green)' }}
            />
            <span
              className="relative inline-flex rounded-full h-2.5 w-2.5"
              style={{ background: 'var(--green)' }}
            />
          </span>
          <span className="f3-eyebrow text-[10px]">
            {isVi ? 'THÔNG SỐ WEBSITE TRỰC TIẾP · F3DN TELEMETRY' : 'LIVE WEBSITE TELEMETRY · F3DN #25152'}
          </span>
        </div>
        <span className="font-mono text-[11px]" style={{ color: 'var(--fg-faint)' }}>
          f3dn-25152-website.vercel.app
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {stats.map((item) => (
          <div
            key={item.key}
            aria-label={`${item.value} ${item.label}`}
            onPointerEnter={() => triggerHoverRoll(item.key)}
            className="rounded-2xl px-3.5 py-3 border space-y-1 cursor-default transition-colors hover:border-[var(--accent)]"
            style={{
              background: 'var(--bg-high)',
              borderColor: 'var(--line)',
            }}
          >
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] truncate" style={{ color: 'var(--fg-faint)' }}>
              {item.label}
            </p>
            <OdometerValue
              value={item.value}
              revealed={revealed}
              spinNonce={spinCounts[item.key] ?? 0}
            />
            <p className="font-mono text-[10px] truncate" style={{ color: item.live ? 'var(--green)' : 'var(--fg-muted)' }}>
              {item.sub}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};
