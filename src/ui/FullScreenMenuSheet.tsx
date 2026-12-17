import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ASSET_BASE } from '../data/content';
import { useAppStore } from '../store/appStore';
import type { AppRoute, HomeSectionId } from '../types';
import './fullscreen-menu-sheet.css';

interface FullScreenMenuSheetProps {
  onOpenChange?: (open: boolean) => void;
}

export const FullScreenMenuSheet: React.FC<FullScreenMenuSheetProps> = ({ onOpenChange }) => {
  const { lang, route, navigate, user, setAuthModalOpen, content } = useAppStore();
  const isVi = lang === 'Vietnamese';

  const [open, setOpen] = useState(false);
  const [origin, setOrigin] = useState<{ cx: number; cy: number; r: number }>({
    cx: 320,
    cy: 34,
    r: 1400,
  });
  const hamRef = useRef<HTMLButtonElement>(null);

  const computeOrigin = () => {
    const rect = hamRef.current?.getBoundingClientRect();
    const cx = rect ? rect.left + rect.width / 2 : window.innerWidth - 32;
    const cy = rect ? rect.top + rect.height / 2 : 34;
    const maxX = Math.max(cx, window.innerWidth - cx);
    const maxY = Math.max(cy, window.innerHeight - cy);
    const r = Math.ceil(Math.hypot(maxX, maxY) + 24);
    setOrigin({ cx, cy, r });
  };

  const setMenuOpen = (next: boolean) => {
    computeOrigin();
    setOpen(next);
    onOpenChange?.(next);
  };

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenuOpen(false);
        hamRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const navItems: Array<{
    num: string;
    label: string;
    desc: string;
    targetRoute: AppRoute;
    section?: HomeSectionId;
    active: boolean;
  }> = [
    {
      num: '01',
      label: content.nav.home,
      desc: isVi
        ? 'Khởi đầu hành trình FTC #25152 FPT 3 Da Nang'
        : 'Start the FTC #25152 FPT 3 Da Nang journey',
      targetRoute: 'home',
      section: 'home',
      active: route === 'home',
    },
    {
      num: '02',
      label: isVi ? 'Giới thiệu & Đội tuyển' : 'About & Team',
      desc: isVi
        ? 'Con người, sứ mệnh & tinh thần Robotics'
        : 'Members, mission & Robotics spirit',
      targetRoute: 'home',
      section: 'about',
      active: false,
    },
    {
      num: '03',
      label: isVi ? 'Thành tựu & 3D Honor' : 'Achievements & Honor',
      desc: isVi
        ? 'Giải thưởng mùa giải & Phòng trưng bày 3D'
        : 'Season awards & interactive 3D Honor Gallery',
      targetRoute: 'home',
      section: 'achievements',
      active: route === 'honor',
    },
    {
      num: '04',
      label: isVi ? 'Cộng đồng F3DN' : 'F3DN Community',
      desc: isVi
        ? 'Hỏi đáp, Threads & Tin nhắn trực tiếp'
        : 'Q&A, Threads & Private Direct Messages',
      targetRoute: 'community',
      active: route === 'community',
    },
    {
      num: '05',
      label: isVi ? 'Chấm công & Worklog' : 'Attendance & Worklog',
      desc: isVi
        ? 'Vân tay Passkey + Khuôn mặt AI · Ban Tech & Non-Tech'
        : 'Passkey + On-Device Face AI · Tech & Non-Tech',
      targetRoute: 'attendance',
      active: route === 'attendance',
    },
    {
      num: '06',
      label: isVi ? 'Quản lý đội (Team Hub)' : 'Team Management Hub',
      desc: isVi
        ? 'Lịch làm việc 3 ca, Điểm danh, Giao Task & Feedback Mentor'
        : 'Weekly 3-Shift Schedule, Attendance, Tasks & Mentor Feedback',
      targetRoute: 'team',
      active: route === 'team',
    },
    {
      num: '07',
      label: isVi ? 'Đấu trường F3Sim 1.0' : 'F3Sim 1.0 Arena',
      desc: isVi
        ? 'Mô phỏng robot & luyện tập chiến thuật'
        : 'Robot simulator & strategy training',
      targetRoute: 'home',
      section: 'games',
      active: route === 'games',
    },
    {
      num: '08',
      label: isVi ? 'FAQ & Liên hệ' : 'FAQ & Contact',
      desc: isVi
        ? 'Giải đáp thắc mắc & kết nối cùng đội tuyển'
        : 'Quick answers & connect with our team',
      targetRoute: 'home',
      section: 'contact',
      active: route === 'faq',
    },
  ];

  const handleGo = (targetRoute: AppRoute, section?: HomeSectionId) => {
    setMenuOpen(false);
    navigate(targetRoute, section);
  };

  return (
    <>
      <button
        ref={hamRef}
        type="button"
        className={`f3-u045-ham ${open ? 'is-open' : ''}`}
        aria-expanded={open}
        aria-label={open ? (isVi ? 'Đóng menu' : 'Close menu') : isVi ? 'Mở menu' : 'Open menu'}
        onClick={() => setMenuOpen(!open)}
      >
        <i />
        <i />
        <i />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <div
            className={`f3-u045-sheet ${open ? 'is-open' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-label={isVi ? 'Menu điều hướng toàn trang' : 'Full navigation menu'}
            aria-hidden={!open}
            data-lenis-prevent
            style={
              {
                '--cx': `${origin.cx}px`,
                '--cy': `${origin.cy}px`,
                '--r': `${origin.r}px`,
              } as React.CSSProperties
            }
          >
            <div className="f3-u045-inner">
              <div className="f3-u045-top-row">
                <span className="f3-u045-kicker">F3DN · FTC #25152 · MENU</span>
                <button
                  type="button"
                  className="f3-u045-close"
                  tabIndex={open ? 0 : -1}
                  aria-label={isVi ? 'Đóng menu' : 'Close menu'}
                  onClick={() => {
                    setMenuOpen(false);
                    hamRef.current?.focus();
                  }}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <ul className="f3-u045-nav">
                {navItems.map((item, idx) => (
                  <li key={item.num} className="f3-u312-li">
                    <button
                      type="button"
                      className="f3-u045-ln f3-u312-it"
                      style={{ '--i': idx, '--o': 0 } as React.CSSProperties}
                      aria-current={item.active ? 'page' : undefined}
                      aria-label={`${item.label}, ${item.desc}`}
                      tabIndex={open ? 0 : -1}
                      onPointerMove={(e) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        const y = (e.clientY - r.top) / (r.height || 1);
                        const o = 10 + 12 * (1 - Math.min(1, Math.abs(y - 0.5) * 2));
                        e.currentTarget.style.setProperty('--o', o.toFixed(1));
                      }}
                      onPointerLeave={(e) => {
                        if (document.activeElement !== e.currentTarget) {
                          e.currentTarget.style.setProperty('--o', '0');
                        }
                      }}
                      onFocus={(e) => {
                        e.currentTarget.style.setProperty('--o', '18');
                      }}
                      onBlur={(e) => {
                        e.currentTarget.style.setProperty('--o', '0');
                      }}
                      onClick={() => handleGo(item.targetRoute, item.section)}
                    >
                      <span className="f3-u312-d" aria-hidden="true">
                        {item.desc}
                      </span>
                      <span className="f3-u312-h t" aria-hidden="true">
                        {item.label}
                      </span>
                      <span className="f3-u312-h b" aria-hidden="true">
                        {item.label}
                      </span>
                      <span className="f3-u312-n" aria-hidden="true">
                        {item.num}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>

              <div className="f3-u045-foot">
                {[
                  {
                    name: 'Facebook',
                    url: content.contact.facebook,
                    icon: `${ASSET_BASE}/Contact%20us/Facebook%20logo.png`,
                  },
                  {
                    name: 'Instagram',
                    url: content.contact.instagram,
                    icon: `${ASSET_BASE}/Contact%20us/Instagram%20logo.png`,
                  },
                  {
                    name: 'YouTube',
                    url: content.contact.youtube,
                    icon: `${ASSET_BASE}/Contact%20us/Youtube%20logo.png`,
                  },
                  {
                    name: 'TikTok',
                    url: content.contact.tiktok,
                    icon: `${ASSET_BASE}/Contact%20us/Tiktok%20logo.png`,
                  },
                ].map((s) => (
                  <a
                    key={s.name}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="f3-u045-foot-pill"
                    tabIndex={open ? 0 : -1}
                  >
                    <img
                      src={s.icon}
                      alt=""
                      className="w-5 h-5 rounded-full object-cover shrink-0"
                    />
                    <span>{s.name}</span>
                  </a>
                ))}

                {user ? (
                  <button
                    type="button"
                    className="f3-u045-foot-pill is-go"
                    tabIndex={open ? 0 : -1}
                    onClick={() => handleGo('community')}
                  >
                    @{user.username}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="f3-u045-foot-pill is-go"
                    tabIndex={open ? 0 : -1}
                    onClick={() => {
                      setMenuOpen(false);
                      setAuthModalOpen(true);
                    }}
                  >
                    {isVi ? 'Đăng nhập' : 'Sign in'}
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
