import React, { useEffect, useMemo, useRef, useState } from 'react';
import './community-micro-interactions.css';
import './activity-swipe-u071.css';

const STORAGE_ACTIVITY_READ = 'f3dn_activity_read_v1';
const STORAGE_ACTIVITY_DELETED = 'f3dn_activity_deleted_v1';
const ALL_ACTIVITY_IDS = ['act-1', 'act-2', 'act-3', 'act-4'] as const;

export function getStoredUnreadActivityCount(): number {
  if (typeof window === 'undefined') return 3;
  try {
    const rawRead = window.localStorage.getItem(STORAGE_ACTIVITY_READ);
    const readMap: Record<string, boolean> = rawRead ? JSON.parse(rawRead) : { 'act-4': true };
    const rawDel = window.localStorage.getItem(STORAGE_ACTIVITY_DELETED);
    const delList: string[] = rawDel ? JSON.parse(rawDel) : [];
    return ALL_ACTIVITY_IDS.filter((id) => !delList.includes(id) && !readMap[id]).length;
  } catch {
    return 3;
  }
}

export interface ActivityNavTarget {
  kind: 'post' | 'profile';
  handle?: string;
  postId?: string;
}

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
  target: ActivityNavTarget;
}

interface ActivityNotificationPanelProps {
  isVi: boolean;
  followed: string[];
  onToggleFollow: (handle: string) => void;
  onUnreadCountChange?: (count: number) => void;
  onNavigateTarget?: (target: ActivityNavTarget) => void;
}

export const ActivityNotificationPanel: React.FC<ActivityNotificationPanelProps> = ({
  isVi,
  followed,
  onToggleFollow,
  onUnreadCountChange,
  onNavigateTarget,
}) => {
  const [filter, setFilter] = useState<'all' | 'mentions'>('all');
  const [ringing, setRinging] = useState(false);
  const [readIds, setReadIds] = useState<Record<string, boolean>>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_ACTIVITY_READ);
      if (saved) return JSON.parse(saved) as Record<string, boolean>;
    } catch {
      // ignore
    }
    return { 'act-4': true };
  });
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
  const [deletedIds, setDeletedIds] = useState<string[]>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_ACTIVITY_DELETED);
      if (saved) return JSON.parse(saved) as string[];
    } catch {
      // ignore
    }
    return [];
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_ACTIVITY_READ, JSON.stringify(readIds));
    } catch {
      // ignore
    }
  }, [readIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_ACTIVITY_DELETED, JSON.stringify(deletedIds));
    } catch {
      // ignore
    }
  }, [deletedIds]);
  const [pendingUndoIds, setPendingUndoIds] = useState<string[]>([]);
  const [undoEpoch, setUndoEpoch] = useState(0);
  const [undoPaused, setUndoPaused] = useState(false);
  const [swipeState, setSwipeState] = useState<{ id: string; dx: number; hot: boolean } | null>(null);
  const dragRef = useRef<{ id: string; startX: number; startY: number; active: boolean; moved: boolean } | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const undoRemRef = useRef(5000);
  const undoStartRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    if (pendingUndoIds.length === 0) return undefined;
    if (undoPaused) {
      if (undoTimerRef.current) {
        window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
      undoRemRef.current = Math.max(250, undoRemRef.current - (Date.now() - undoStartRef.current));
      return undefined;
    }
    undoStartRef.current = Date.now();
    undoTimerRef.current = window.setTimeout(() => {
      setPendingUndoIds([]);
      undoTimerRef.current = null;
    }, undoRemRef.current);
    return () => {
      if (undoTimerRef.current) {
        window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
    };
  }, [pendingUndoIds.length, undoEpoch, undoPaused]);

  const removeNotification = (id: string) => {
    setDeletedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setPendingUndoIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    undoRemRef.current = 5000;
    setUndoPaused(false);
    setUndoEpoch((n) => n + 1);
  };

  const undoRemove = () => {
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    const toRestore = pendingUndoIds;
    setDeletedIds((prev) => prev.filter((id) => !toRestore.includes(id)));
    setPendingUndoIds([]);
  };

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
        target: { kind: 'post', postId: 'seed-4', handle: 'f3dn.25152' },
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
        target: { kind: 'profile', handle: 'f3dn.25152' },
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
        target: { kind: 'post', postId: 'seed-4', handle: 'f3dn.25152' },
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
        target: { kind: 'post', postId: 'seed-1', handle: 'f3dn.25152' },
      },
    ],
    [isVi, readIds]
  );

  const activeItems = items.filter((i) => !deletedIds.includes(i.id));
  const unreadCount = activeItems.filter((i) => !i.read).length;

  useEffect(() => {
    onUnreadCountChange?.(unreadCount);
  }, [unreadCount, onUnreadCountChange]);
  const visible = filter === 'mentions' ? items.filter((i) => i.isMention) : items;
  const activeVisibleCount = visible.filter((i) => !deletedIds.includes(i.id)).length;

  const triggerBellRing = () => {
    setRinging(false);
    window.requestAnimationFrame(() => setRinging(true));
  };

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, []);

  const persistReadMap = (nextMap: Record<string, boolean>, nextDeleted = deletedIds) => {
    try {
      window.localStorage.setItem(STORAGE_ACTIVITY_READ, JSON.stringify(nextMap));
    } catch {
      // ignore
    }
    const nextUnread = ALL_ACTIVITY_IDS.filter((id) => !nextDeleted.includes(id) && !nextMap[id]).length;
    onUnreadCountChange?.(nextUnread);
  };

  const markRead = (id: string) => {
    const nextMap = { ...readIds, [id]: true };
    persistReadMap(nextMap);
    setReadIds(nextMap);
  };

  const markAllRead = () => {
    const unread = items.filter((i) => !i.read);
    if (unread.length === 0) return;
    const allReadMap: Record<string, boolean> = { ...readIds };
    ALL_ACTIVITY_IDS.forEach((id) => {
      allReadMap[id] = true;
    });
    // Persist immediately so leaving the tab mid-animation never reverts read state
    persistReadMap(allReadMap);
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

      {/* Notification List (Lucian #071 Swipe-to-Delete + Undo) */}
      <ul className="m-0 p-0 list-none space-y-1.5" aria-live="polite">
        {visible.map((act) => {
          const isFollowing = followed.includes(act.handle);
          const isDeleted = deletedIds.includes(act.id);
          const isSwiping = swipeState?.id === act.id;
          const dx = isSwiping ? swipeState.dx : 0;
          const isHot = isSwiping && swipeState.hot;
          return (
            <li key={act.id} className={`f3-u071-slot${isDeleted ? ' is-out' : ''}`}>
              <div>
                <div className={`f3-u071-item${isHot ? ' is-hot' : ''}`}>
                  <div className="f3-u071-bg" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M7 7l1 12a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2l1-12" />
                    </svg>
                  </div>
                  <div
                    role="button"
                    tabIndex={isDeleted ? -1 : 0}
                    onPointerDown={(e) => {
                      if ((e.target as HTMLElement).closest('button')) return;
                      dragRef.current = {
                        id: act.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        active: false,
                        moved: false,
                      };
                    }}
                    onPointerMove={(e) => {
                      const d = dragRef.current;
                      if (!d || d.id !== act.id) return;
                      const diffX = e.clientX - d.startX;
                      const diffY = e.clientY - d.startY;
                      if (!d.active) {
                        if (Math.abs(diffY) > 10 && Math.abs(diffY) > Math.abs(diffX)) {
                          dragRef.current = null;
                          return;
                        }
                        if (diffX < -10) {
                          d.active = true;
                          d.moved = true;
                        } else {
                          return;
                        }
                      }
                      const clamped = Math.max(-132, Math.min(0, diffX));
                      setSwipeState({ id: act.id, dx: clamped, hot: clamped <= -76 });
                    }}
                    onPointerUp={() => {
                      const d = dragRef.current;
                      dragRef.current = null;
                      if (d && d.id === act.id && swipeState?.id === act.id) {
                        if (swipeState.hot) {
                          setSwipeState(null);
                          removeNotification(act.id);
                          return;
                        }
                        setSwipeState(null);
                      }
                    }}
                    onPointerCancel={() => {
                      dragRef.current = null;
                      setSwipeState(null);
                    }}
                    onClick={() => {
                      if (dragRef.current?.moved) return;
                      markRead(act.id);
                      onNavigateTarget?.(act.target);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        markRead(act.id);
                        onNavigateTarget?.(act.target);
                      } else if (e.key === 'Delete' || e.key === 'Backspace') {
                        e.preventDefault();
                        removeNotification(act.id);
                      }
                    }}
                    style={dx !== 0 ? { transform: `translateX(${dx}px)` } : undefined}
                    className={`f3-u074-row f3-u071-fg ${act.read ? 'is-read' : ''}${isSwiping ? ' is-drag' : ''}`}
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

                    <button
                      type="button"
                      className="f3-u071-del"
                      aria-label={isVi ? 'Xóa thông báo' : 'Delete notification'}
                      title={isVi ? 'Xóa thông báo (hoặc vuốt sang trái)' : 'Delete notification (or swipe left)'}
                      onClick={(e) => {
                        e.stopPropagation();
                        removeNotification(act.id);
                      }}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M7 7l1 12a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2l1-12" />
                      </svg>
                    </button>

                    <span className="f3-u074-dot" aria-hidden="true" />
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {activeVisibleCount === 0 && (
        <div className="py-8 text-center space-y-2">
          <p className="text-xs font-semibold" style={{ color: 'var(--fg-faint)' }}>
            {isVi ? 'Không còn thông báo nào.' : 'No notifications left.'}
          </p>
          {deletedIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setDeletedIds([]);
                setPendingUndoIds([]);
              }}
              className="px-3.5 py-1.5 rounded-full border text-xs font-bold cursor-pointer"
              style={{ borderColor: 'var(--line-strong)', background: 'transparent', color: 'var(--fg)' }}
            >
              {isVi ? 'Khôi phục thông báo' : 'Restore notifications'}
            </button>
          )}
        </div>
      )}

      {pendingUndoIds.length > 0 && (
        <div className="f3-u071-sb-wrap" role="status" aria-live="polite">
          <div
            className="f3-u071-sb is-on"
            onMouseEnter={() => setUndoPaused(true)}
            onMouseLeave={() => setUndoPaused(false)}
            onFocus={() => setUndoPaused(true)}
            onBlur={() => setUndoPaused(false)}
          >
            <svg className="f3-u071-rg" viewBox="0 0 24 24" aria-hidden="true">
              <circle className="tr" cx="12" cy="12" r="9.5" />
              <circle key={undoEpoch} className="fg" cx="12" cy="12" r="9.5" pathLength={100} />
            </svg>
            <span>
              {pendingUndoIds.length === 1
                ? isVi
                  ? 'Đã xóa thông báo'
                  : 'Notification removed'
                : isVi
                  ? `Đã xóa ${pendingUndoIds.length} thông báo`
                  : `${pendingUndoIds.length} notifications removed`}
            </span>
            <button type="button" className="f3-u071-undo" onClick={undoRemove}>
              {isVi ? 'Hoàn tác' : 'Undo'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
