import React, { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '../store/appStore';

const VISIT_CACHE_KEY = 'f3dn_site_visits_cache';
const VISIT_SESSION_KEY = 'f3dn_site_visit_counted';
const LB_STORAGE_KEY = 'f3dn_arcade_leaderboard_v1';
const LB_CHANNEL_NAME = 'f3dn_arcade_lb_sync';

function readArcadeRuns(): number {
  if (typeof window === 'undefined') return 46;
  try {
    const raw = window.localStorage.getItem(LB_STORAGE_KEY);
    if (!raw) return 46;
    const parsed = JSON.parse(raw) as Array<{ gamesPlayed?: number }>;
    if (!Array.isArray(parsed) || parsed.length === 0) return 46;
    return parsed.reduce((sum, item) => sum + (Number(item.gamesPlayed) || 0), 0);
  } catch {
    return 46;
  }
}

export const SiteStatsBar: React.FC = () => {
  const { content, lang } = useAppStore();
  const isVi = lang === 'Vietnamese';

  const [visits, setVisits] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    const cached = Number(window.localStorage.getItem(VISIT_CACHE_KEY));
    return Number.isFinite(cached) && cached > 0 ? cached : 1;
  });
  const [liveSynced, setLiveSynced] = useState(false);
  const [arcadeRuns, setArcadeRuns] = useState<number>(() => readArcadeRuns());
  const [sessionSec, setSessionSec] = useState(0);

  const memberCount = useMemo(
    () => content.members.filter((m) => m.name.trim() !== '').length,
    [content.members]
  );

  const photoCount = useMemo(
    () => content.achievements.categories.reduce((sum, cat) => sum + cat.images.length, 0),
    [content.achievements.categories]
  );

  // Fetch & increment real global visit counter (once per browser session)
  useEffect(() => {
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
        // Offline fallback: increment local cache once per session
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

  // Keep Arcade Runs synced live when player finishes a match
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined;
    const ch = new BroadcastChannel(LB_CHANNEL_NAME);
    ch.onmessage = (ev: MessageEvent<Array<{ gamesPlayed?: number }>>) => {
      if (Array.isArray(ev.data)) {
        const total = ev.data.reduce((sum, item) => sum + (Number(item.gamesPlayed) || 0), 0);
        setArcadeRuns(total);
      }
    };
    return () => ch.close();
  }, []);

  // Live session timer
  useEffect(() => {
    const id = window.setInterval(() => setSessionSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
  };

  const stats = [
    {
      label: isVi ? 'Lượt truy cập' : 'Total Visits',
      value: visits.toLocaleString('en-US'),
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
      label: isVi ? 'Thành viên F3DN' : 'Team Roster',
      value: String(memberCount),
      sub: 'FTC #25152',
    },
    {
      label: isVi ? 'Ảnh kho lưu trữ' : 'Archive Photos',
      value: String(photoCount),
      sub: isVi ? '5 bộ sưu tập' : '5 collections',
    },
    {
      label: isVi ? 'Lượt chơi Arcade' : 'Arcade Matches',
      value: arcadeRuns.toLocaleString('en-US'),
      sub: isVi ? 'F3Sim & Cycle Rush' : 'F3Sim & Cycle Rush',
    },
    {
      label: isVi ? 'Phiên đang xem' : 'Active Session',
      value: formatDuration(sessionSec),
      sub: 'v2.0 · Online',
    },
  ];

  return (
    <div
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
            key={item.label}
            className="rounded-2xl px-3.5 py-3 border space-y-1"
            style={{
              background: 'var(--bg-high)',
              borderColor: 'var(--line)',
            }}
          >
            <p className="m-0 font-mono text-[10px] uppercase tracking-[0.12em] truncate" style={{ color: 'var(--fg-faint)' }}>
              {item.label}
            </p>
            <p
              className="m-0 f3-display text-2xl sm:text-3xl font-bold tabular-nums leading-tight"
              style={{ color: 'var(--fg)' }}
            >
              {item.value}
            </p>
            <p className="m-0 font-mono text-[10px] truncate" style={{ color: item.live ? 'var(--green)' : 'var(--fg-muted)' }}>
              {item.sub}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};
