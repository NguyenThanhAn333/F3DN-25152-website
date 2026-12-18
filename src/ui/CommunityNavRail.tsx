import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ASSET_BASE } from '../data/content';
import type { CommunityUser } from '../types';
import './community-nav-rail-u040.css';

export type RailNavView =
  | 'for-you'
  | 'search'
  | 'messages'
  | 'rooms'
  | 'following'
  | 'saved'
  | 'liked'
  | 'activity'
  | 'profile'
  | 'insights'
  | 'admin-users';

interface CommunityNavRailProps {
  isVi: boolean;
  navView: RailNavView;
  isAdminUser: boolean;
  user: CommunityUser | null;
  unreadActivityCount?: number;
  customWidth?: number | null;
  isResizing?: boolean;
  onWidthChange?: (w: number) => void;
  onSelectView: (view: RailNavView) => void;
  onOpenComposer: () => void;
  onOpenAuth: () => void;
}

interface RailItem {
  id: RailNavView;
  label: string;
  badge?: string;
  secondary?: boolean;
  icon: React.ReactNode;
}

export const CommunityNavRail: React.FC<CommunityNavRailProps> = ({
  isVi,
  navView,
  isAdminUser,
  user,
  unreadActivityCount = 0,
  customWidth,
  isResizing,
  onWidthChange,
  onSelectView,
  onOpenComposer,
  onOpenAuth,
}) => {
  const [wide, setWide] = useState(true);
  const effectiveWide = customWidth != null ? customWidth >= 140 : wide;
  const hlRef = useRef<HTMLLIElement>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const items = useMemo<RailItem[]>(() => {
    const primary: RailItem[] = [
      {
        id: 'for-you',
        label: isVi ? 'Dành cho bạn' : 'For you',
        icon: (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 11l8-6.5 8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z" />
          </svg>
        ),
      },
      {
        id: 'search',
        label: isVi ? 'Tìm kiếm' : 'Search',
        icon: (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
        ),
      },
      {
        id: 'messages',
        label: isVi ? 'Tin nhắn' : 'Messages',
        icon: (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M22 2 11 13" />
            <path d="m22 2-7 20-4-9-9-4 20-7Z" />
          </svg>
        ),
      },
      {
        id: 'rooms',
        label: isVi ? 'Nhóm & Giao lưu' : 'Groups & Scrimmage',
        icon: (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        ),
      },
      {
        id: 'activity',
        label: isVi ? 'Hoạt động & Chat' : 'Activity & Chat',
        badge: unreadActivityCount > 0 ? String(unreadActivityCount) : undefined,
        icon: (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
          </svg>
        ),
      },
      {
        id: 'profile',
        label: isVi ? 'Trang cá nhân' : 'Profile',
        icon: (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 20c1.2-4 4.2-6 8-6s6.8 2 8 6" />
          </svg>
        ),
      },
      {
        id: 'insights',
        label: isVi ? 'Thông tin chi tiết' : 'Insights',
        icon: (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="3" />
            <path d="M8 16v-4M12 16V8M16 16v-6" />
          </svg>
        ),
      },
      ...(isAdminUser
        ? [
            {
              id: 'admin-users' as const,
              label: isVi ? 'Quản lý UID' : 'Manage UIDs',
              icon: (
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              ),
            },
          ]
        : []),
    ];

    const secondary: RailItem[] = [
      {
        id: 'following',
        label: isVi ? 'Đang theo dõi' : 'Following',
        secondary: true,
        icon: (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M19 8v6M22 11h-6" />
          </svg>
        ),
      },
      {
        id: 'saved',
        label: isVi ? 'Đã lưu' : 'Saved',
        secondary: true,
        icon: (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 4h12a1 1 0 0 1 1 1v15l-7-4-7 4V5a1 1 0 0 1 1-1Z" />
          </svg>
        ),
      },
      {
        id: 'liked',
        label: isVi ? 'Đã thích' : 'Liked',
        secondary: true,
        icon: (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 10v11M2 10h4v11H2zM7 10l3.2-6.4A2 2 0 0 1 12 2.5a2.2 2.2 0 0 1 2.2 2.2V9h4.6a2 2 0 0 1 2 2.3l-1.1 7.2a2 2 0 0 1-2 1.7H7" />
          </svg>
        ),
      },
    ];

    return [...primary, ...secondary];
  }, [isAdminUser, isVi, unreadActivityCount]);

  const syncHighlight = () => {
    const activeBtn = itemRefs.current[navView];
    const li = activeBtn?.parentElement;
    if (hlRef.current && li) {
      hlRef.current.style.setProperty('--y', `${li.offsetTop}px`);
    }
  };

  useLayoutEffect(() => {
    syncHighlight();
  }, [navView, effectiveWide, isAdminUser]);

  useEffect(() => {
    window.addEventListener('resize', syncHighlight);
    return () => window.removeEventListener('resize', syncHighlight);
  });

  const firstSecondaryIdx = items.findIndex((i) => i.secondary);

  return (
    <aside className="hidden lg:block sticky top-24">
      <nav
        className={`f3-u040 ${effectiveWide ? 'is-wide' : ''}`}
        style={
          customWidth != null
            ? ({
                '--rw': `${customWidth}px`,
                ...(isResizing ? { transition: 'none' } : {}),
              } as React.CSSProperties)
            : undefined
        }
        aria-label={isVi ? 'Điều hướng Cộng đồng F3DN' : 'F3DN Community navigation'}
      >
        <div>
          {/* Top Brand + Toggle Chevron */}
          <div className="f3-u040-top">
            <img
              src={`${ASSET_BASE}/F3DN%20logo.jpg`}
              alt="F3DN"
              className="f3-u040-logo"
            />
            <div className="f3-u040-brand">
              <span className="f3-u040-name">F3DN Threads</span>
              <span className="f3-u040-live">LIVE</span>
            </div>
          </div>

          <button
            type="button"
            className="f3-u040-tog"
            aria-expanded={effectiveWide}
            aria-label={
              effectiveWide
                ? isVi
                  ? 'Thu gọn thanh điều hướng'
                  : 'Collapse menu'
                : isVi
                  ? 'Mở rộng thanh điều hướng'
                  : 'Expand menu'
            }
            onClick={() => {
              const nextWide = !effectiveWide;
              setWide(nextWide);
              onWidthChange?.(nextWide ? 236 : 76);
            }}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M6 3.5L10.5 8 6 12.5" />
            </svg>
          </button>

          {/* Sliding Highlight + Nav Items */}
          <ul className="f3-u040-nav">
            <li ref={hlRef} className="f3-u040-hl" role="presentation" />
            {items.map((item, idx) => {
              const active = navView === item.id;
              return (
                <React.Fragment key={item.id}>
                  {idx === firstSecondaryIdx && <li className="f3-u040-sep" role="separator" />}
                  <li>
                    <button
                      ref={(el) => {
                        itemRefs.current[item.id] = el;
                      }}
                      type="button"
                      className="f3-u040-it"
                      style={{ '--i': idx } as React.CSSProperties}
                      aria-current={active ? 'page' : undefined}
                      title={!wide ? item.label : undefined}
                      onClick={() => onSelectView(item.id)}
                      onKeyDown={(e) => {
                        const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
                        if (!d) return;
                        e.preventDefault();
                        const nextItem = items[(idx + d + items.length) % items.length];
                        itemRefs.current[nextItem.id]?.focus();
                      }}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                      {item.badge && (
                        <em
                          className="f3-u040-bd"
                          aria-label={isVi ? `${item.badge} hoạt động mới` : `${item.badge} new items`}
                        >
                          {item.badge}
                        </em>
                      )}
                    </button>
                  </li>
                </React.Fragment>
              );
            })}
          </ul>
        </div>

        {/* Footer: + Thread mới + User Pill */}
        <div className="f3-u040-foot">
          <button
            type="button"
            className="f3-u040-cta"
            title={!wide ? (isVi ? 'Thread mới' : 'New thread') : undefined}
            onClick={onOpenComposer}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span>{isVi ? 'Thread mới' : 'New thread'}</span>
          </button>

          <button
            type="button"
            className="f3-u040-me"
            onClick={() => (user ? onSelectView('profile') : onOpenAuth())}
            title={!wide ? user?.displayName || (isVi ? 'Đăng nhập' : 'Sign in') : undefined}
          >
            <span className="f3-u040-me-av" aria-hidden="true">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.displayName} />
              ) : (
                (user?.displayName || 'F3').slice(0, 2).toUpperCase()
              )}
            </span>
            <span className="f3-u040-me-tx">
              {user ? user.displayName : isVi ? 'Khách F3DN' : 'F3DN Guest'}
              <small>
                {user
                  ? user.role === 'admin'
                    ? 'Admin · F3DN'
                    : `@${user.username}`
                  : isVi
                    ? 'Nhấn để đăng nhập'
                    : 'Click to sign in'}
              </small>
            </span>
          </button>
        </div>
      </nav>
    </aside>
  );
};
