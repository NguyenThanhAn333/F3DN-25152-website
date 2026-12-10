import React, { useMemo, useRef, useState } from 'react';
import './community-micro-interactions.css';

interface ActivityItem {
  id: string;
  handle: string;
  action: string;
  time: string;
  grad: string;
  kind: 'mention' | 'follow' | 'code' | 'system';
  isMention: boolean;
  read: boolean;
  followBack?: boolean;
}

interface ActivityNotificationPanelProps {
  isVi: boolean;
  followed: string[];
  onToggleFollow: (handle: string) => void;
}

export const ActivityNotificationPanel: React.FC<ActivityNotificationPanelProps> = ({
  isVi,
  followed,
  onToggleFollow,
}) => {
  const [filter, setFilter] = useState<'all' | 'mentions'>('all');
  const [ringing, setRinging] = useState(false);
  const [readIds, setReadIds] = useState<Record<string, boolean>>({ 'act-4': true });
  const [optInState, setOptInState] = useState<'prompt' | 'on' | 'later'>(() => {
    try {
      const saved = window.localStorage.getItem('f3dn_notify_optin_v1');
      if (saved === 'on' || saved === 'later') return saved;
    } catch {
      // ignore
    }
    return 'prompt';
  });
  const [previewToast, setPreviewToast] = useState(false);
  const timersRef = useRef<number[]>([]);

  const handleTurnOnNotifications = async () => {
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        await Notification.requestPermission();
      }
    } catch {
      // ignore unsupported browser permission prompt
    }
    setOptInState('on');
    try {
      window.localStorage.setItem('f3dn_notify_optin_v1', 'on');
    } catch {
      // ignore
    }
    triggerBellRing();
    setPreviewToast(true);
    window.setTimeout(() => setPreviewToast(false), 3200);
  };

  const handleLaterNotifications = () => {
    setOptInState('later');
    try {
      window.localStorage.setItem('f3dn_notify_optin_v1', 'later');
    } catch {
      // ignore
    }
  };

  const items = useMemo<ActivityItem[]>(
    () => [
      {
        id: 'act-1',
        handle: 'f3dn.25152',
        action: isVi
          ? ' đã nhắc đến bạn: “@member thử cấu hình PIDF 30s Autonomous mới nhé!”'
          : ' mentioned you: “@member check out the new 30s Autonomous PIDF config!”',
        time: isVi ? 'Vừa xong' : 'Just now',
        grad: 'linear-gradient(140deg, #495B7D, #23354D)',
        kind: 'mention',
        isMention: true,
        read: !!readIds['act-1'],
      },
      {
        id: 'act-2',
        handle: 'f3dn.25152',
        action: isVi ? ' đã bắt đầu theo dõi bạn' : ' started following you',
        time: isVi ? '2 giờ trước' : '2h ago',
        grad: 'linear-gradient(140deg, #64748B, #334155)',
        kind: 'follow',
        isMention: false,
        read: !!readIds['act-2'],
        followBack: true,
      },
      {
        id: 'act-3',
        handle: 'f3dn.25152',
        action: isVi
          ? ' đã chia sẻ đoạn code Field-Centric Mecanum mới trong mục Admin F3DN'
          : ' shared a new Field-Centric Mecanum snippet in F3DN Admin',
        time: isVi ? '5 giờ trước' : '5h ago',
        grad: 'linear-gradient(140deg, #8BA3C5, #23354D)',
        kind: 'code',
        isMention: true,
        read: !!readIds['act-3'],
      },
      {
        id: 'act-4',
        handle: 'f3dn.25152',
        action: isVi
          ? ' Bộ lọc kiểm duyệt AI đang bảo vệ mọi bài đăng và bình luận khỏi spam.'
          : ' AI moderation is actively protecting all threads and comments from spam.',
        time: isVi ? '1 ngày trước' : '1d ago',
        grad: 'linear-gradient(140deg, #334155, #0F172A)',
        kind: 'system',
        isMention: false,
        read: !!readIds['act-4'],
      },
    ],
    [isVi, readIds]
  );

  const unreadCount = items.filter((i) => !i.read).length;
  const visible = filter === 'mentions' ? items.filter((i) => i.isMention) : items;

  const triggerBellRing = () => {
    setRinging(false);
    window.requestAnimationFrame(() => setRinging(true));
  };

  const markRead = (id: string) => {
    setReadIds((prev) => ({ ...prev, [id]: true }));
  };

  const markAllRead = () => {
    const unread = items.filter((i) => !i.read);
    if (unread.length === 0) return;
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
    unread.forEach((item, idx) => {
      const t = window.setTimeout(() => {
        setReadIds((prev) => ({ ...prev, [item.id]: true }));
      }, idx * 110);
      timersRef.current.push(t);
    });
  };

  const renderBadgeIcon = (kind: ActivityItem['kind']) => {
    const props = {
      width: 10,
      height: 10,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 2.4,
      strokeLinecap: 'round' as const,
      strokeLinejoin: 'round' as const,
      'aria-hidden': true as const,
    };
    if (kind === 'mention') {
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="4" />
          <path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" />
        </svg>
      );
    }
    if (kind === 'follow') {
      return (
        <svg {...props}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20c1.2-3.6 4.2-5.5 8-5.5s6.8 1.9 8 5.5" />
        </svg>
      );
    }
    if (kind === 'code') {
      return (
        <svg {...props}>
          <polyline points="16 18 22 12 16 6" />
          <polyline points="8 6 2 12 8 18" />
        </svg>
      );
    }
    return (
      <svg {...props}>
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    );
  };

  return (
    <div className="p-3 sm:p-4 space-y-3">
      {/* Top Notification Controls Bar (Lucian #074) */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-2 pb-2.5 border-b"
        style={{ borderColor: 'var(--line)' }}
      >
        <div className="flex items-center gap-1.5" role="tablist" aria-label={isVi ? 'Lọc thông báo' : 'Filter notifications'}>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            onClick={() => setFilter('all')}
            className="h-8 px-3 rounded-full text-xs font-semibold border-0 cursor-pointer transition"
            style={{
              background: filter === 'all' ? 'var(--fg)' : 'transparent',
              color: filter === 'all' ? 'var(--bg)' : 'var(--fg-faint)',
            }}
          >
            {isVi ? 'Tất cả' : 'All'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'mentions'}
            onClick={() => setFilter('mentions')}
            className="h-8 px-3 rounded-full text-xs font-semibold border-0 cursor-pointer transition"
            style={{
              background: filter === 'mentions' ? 'var(--fg)' : 'transparent',
              color: filter === 'mentions' ? 'var(--bg)' : 'var(--fg-faint)',
            }}
          >
            {isVi ? 'Nhắc đến' : 'Mentions'}
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          {optInState === 'later' && (
            <button
              type="button"
              onClick={() => setOptInState('prompt')}
              className="border-0 bg-transparent p-0 text-xs font-semibold cursor-pointer hover:underline"
              style={{ color: '#f59e0b' }}
            >
              {isVi ? 'Bật thông báo' : 'Enable alerts'}
            </button>
          )}
          <button
            type="button"
            disabled={unreadCount === 0}
            onClick={markAllRead}
            className="border-0 bg-transparent p-0 text-xs font-semibold cursor-pointer transition disabled:opacity-40 disabled:cursor-default"
            style={{ color: unreadCount > 0 ? 'var(--accent)' : 'var(--fg-faint)' }}
          >
            {isVi ? 'Đánh dấu tất cả đã đọc' : 'Mark all read'}
          </button>

          <button
            type="button"
            onClick={triggerBellRing}
            onAnimationEnd={() => setRinging(false)}
            className={`f3-u074-bell ${ringing ? 'is-ring' : ''}`}
            aria-label={
              isVi
                ? `Thông báo, ${unreadCount} chưa đọc`
                : `Notifications, ${unreadCount} unread`
            }
          >
            <svg viewBox="0 0 22 22" aria-hidden="true">
              <path d="M5.5 15V10a5.5 5.5 0 0 1 11 0v5l1.5 1.5h-14zM9 18.5a2 2 0 0 0 4 0" />
            </svg>
            <span className={`f3-u074-badge ${unreadCount === 0 ? 'is-zero' : ''}`} aria-hidden="true">
              {unreadCount}
            </span>
          </button>
        </div>
      </div>

      {/* Lucian #290 Smart Notification Opt-In Banner */}
      {optInState !== 'later' && (
        <div className={`f3-u290 ${optInState === 'on' ? 'is-on' : ''}`}>
          <div className="f3-u290-bl" aria-hidden="true">
            <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              {optInState === 'on' ? (
                <path d="M6 14.5l5 5L22 8.5" />
              ) : (
                <path d="M7 19v-7a7 7 0 0 1 14 0v7l2 2.5H5zM11.5 24a2.6 2.6 0 0 0 5 0" />
              )}
            </svg>
          </div>

          <div className="flex-1 min-w-0 space-y-0.5">
            <p className="text-xs sm:text-sm font-bold" style={{ color: 'var(--fg)' }}>
              {optInState === 'on'
                ? isVi
                  ? 'Đã bật thông báo phản hồi'
                  : 'Reply notifications are on'
                : isVi
                  ? 'Nhận thông báo khi có người trả lời?'
                  : 'Want a heads-up when someone replies?'}
            </p>
            <p className="text-[11px] leading-snug" style={{ color: 'var(--fg-faint)' }}>
              {optInState === 'on'
                ? isVi
                  ? 'Bạn sẽ nhận thông báo ngay khi có tương tác mới tại F3DN Threads.'
                  : 'You will be notified immediately on new replies and mentions.'
                : isVi
                  ? 'Chỉ những tin quan trọng. Có thể tắt bất cứ lúc nào trong Cài đặt.'
                  : 'Only the important stuff. Turn it off anytime in Settings.'}
            </p>
          </div>

          {optInState === 'prompt' && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleLaterNotifications}
                className="px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer"
                style={{
                  background: 'transparent',
                  borderColor: 'var(--line-strong)',
                  color: 'var(--fg-muted)',
                }}
              >
                {isVi ? 'Để sau' : 'Later'}
              </button>
              <button
                type="button"
                onClick={() => void handleTurnOnNotifications()}
                className="px-3 py-1.5 rounded-xl border-0 text-xs font-bold cursor-pointer"
                style={{ background: 'var(--fg)', color: 'var(--bg)' }}
              >
                {isVi ? 'Bật ngay' : 'Turn on'}
              </button>
            </div>
          )}
        </div>
      )}

      {previewToast && (
        <div className="f3-u290-nt" role="status">
          <span
            className="w-7 h-7 rounded-lg grid place-items-center text-[11px] font-bold shrink-0"
            style={{ background: 'var(--accent-soft)', color: 'var(--fg)' }}
            aria-hidden="true"
          >
            F3
          </span>
          <div className="min-w-0 text-xs">
            <b className="block font-bold" style={{ color: 'var(--fg)' }}>
              {isVi ? 'F3DN vừa trả lời' : 'F3DN replied'}
            </b>
            <span className="block truncate" style={{ color: 'var(--fg-muted)' }}>
              {isVi
                ? '“Cấu hình PIDF mới đã sẵn sàng để test trên sân!”'
                : '“New PIDF tuning is ready for field testing!”'}
            </span>
          </div>
        </div>
      )}

      {/* Notification List */}
      <ul className="m-0 p-0 list-none space-y-1" aria-live="polite">
        {visible.map((act) => {
          const isFollowing = followed.includes(act.handle);
          return (
            <li key={act.id}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => markRead(act.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    markRead(act.id);
                  }
                }}
                className={`f3-u074-row ${act.read ? 'is-read' : ''}`}
              >
                <span
                  className="f3-u074-av"
                  style={{ '--g': act.grad } as React.CSSProperties}
                  aria-hidden="true"
                >
                  {act.handle.slice(0, 2).toUpperCase()}
                  <em>{renderBadgeIcon(act.kind)}</em>
                </span>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="text-xs sm:text-[13px] leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                    <strong className="font-bold" style={{ color: 'var(--fg)' }}>
                      {act.handle === 'f3dn.25152' ? 'F3DN' : act.handle}
                    </strong>
                    <span>{act.action}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <small className="font-mono text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                      {act.time}
                    </small>
                    {act.followBack && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFollow(act.handle);
                          markRead(act.id);
                        }}
                        className="px-3 py-1 rounded-full text-[11px] font-semibold border cursor-pointer shrink-0 transition"
                        style={{
                          background: isFollowing ? 'transparent' : 'var(--fg)',
                          color: isFollowing ? 'var(--fg-muted)' : 'var(--bg)',
                          borderColor: 'var(--line-strong)',
                        }}
                      >
                        {isFollowing
                          ? isVi
                            ? 'Đang theo dõi'
                            : 'Following'
                          : isVi
                            ? 'Theo dõi lại'
                            : 'Follow back'}
                      </button>
                    )}
                  </div>
                </div>

                <span className="f3-u074-dot" aria-hidden="true" />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
