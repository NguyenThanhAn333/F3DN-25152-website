import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  browserSupportsWebAuthn,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
} from '@simplewebauthn/browser';
import { renderSVG } from 'uqr';
import { ASSET_BASE } from '../data/content';
import { ApiError, apiClient } from '../services/apiClient';
import { useAppStore } from '../store/appStore';
import {
  compressAvatarFile,
  DISPLAY_NAME_COOLDOWN_DAYS,
  getCooldownInfo,
  USERNAME_COOLDOWN_DAYS,
} from '../utils/profileUtils';
import { TactileSearchBar } from './TactileSearchBar';
import { FullScreenMenuSheet } from '../ui/FullScreenMenuSheet';
import { isWebsiteOwner } from '../pages/OwnerDashboardPage';

export const AppNavbar: React.FC = () => {
  const {
    content,
    lang,
    setLang,
    theme,
    toggleTheme,
    route,
    navigate,
    user,
    setAuthModalOpen,
    updateUserProfile,
    refreshUser,
    signOut,
    pushToast,
  } = useAppStore();
  const [langOpen, setLangOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpTab, setHelpTab] = useState<'security' | 'guide'>('security');
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [passkeys, setPasskeys] = useState<Array<{ id: string; deviceName: string; createdAt: string }>>([]);
  const [passkeyBusy, setPasskeyBusy] = useState(false);

  // Two-Factor Authentication (2FA · TOTP Authenticator) state
  const [tfaSetup, setTfaSetup] = useState<{ secret: string; otpauthUri: string; qrSvg: string } | null>(null);
  const [tfaCode, setTfaCode] = useState('');
  const [tfaDisableOpen, setTfaDisableOpen] = useState(false);
  const [tfaDisableCode, setTfaDisableCode] = useState('');
  const [tfaBackupCodes, setTfaBackupCodes] = useState<string[] | null>(null);
  const [tfaBusy, setTfaBusy] = useState(false);
  const [tfaErr, setTfaErr] = useState('');
  const [openHelpIdx, setOpenHelpIdx] = useState<number | null>(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsName, setSettingsName] = useState('');
  const [settingsUsername, setSettingsUsername] = useState('');
  const [settingsAvatar, setSettingsAvatar] = useState<string | null | undefined>(undefined);
  const [settingsBio, setSettingsBio] = useState('');
  const [settingsErr, setSettingsErr] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const settingsAvatarRef = useRef<HTMLInputElement>(null);
  const [headerSolid, setHeaderSolid] = useState(false);
  const [headerHidden, setHeaderHidden] = useState(false);
  const langWrapRef = useRef<HTMLDivElement>(null);
  const accountWrapRef = useRef<HTMLDivElement>(null);
  const accountBtnRef = useRef<HTMLButtonElement>(null);
  const accountItemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const progressBarRef = useRef<HTMLSpanElement>(null);
  const isVi = lang === 'Vietnamese';

  useEffect(() => {
    if (!helpOpen || helpTab !== 'security' || !user) return undefined;
    let active = true;
    apiClient
      .listPasskeys()
      .then((res) => {
        if (active) setPasskeys(res.passkeys || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [helpOpen, helpTab, user]);

  const handleAddPasskey = async () => {
    if (!browserSupportsWebAuthn()) {
      pushToast({
        type: 'warning',
        title: isVi ? 'Trình duyệt chưa hỗ trợ Passkey' : 'Browser does not support Passkeys',
      });
      return;
    }
    setPasskeyBusy(true);
    try {
      const { options } = await apiClient.getPasskeyRegisterOptions();
      const attestation = await startRegistration({
        optionsJSON: options as PublicKeyCredentialCreationOptionsJSON,
      });
      const ua = navigator.userAgent || '';
      const deviceName = /iPhone|iPad/i.test(ua)
        ? 'iPhone / iPad Passkey'
        : /Android/i.test(ua)
          ? 'Android Passkey'
          : /Mac/i.test(ua)
            ? 'Mac Touch ID'
            : /Windows/i.test(ua)
              ? 'Windows Hello'
              : 'Passkey thiết bị này';
      const res = await apiClient.verifyPasskeyRegister(attestation, deviceName);
      setPasskeys((prev) => [...prev, res.passkey]);
      pushToast({
        type: 'success',
        title: isVi ? 'Đã thêm Passkey thành công!' : 'Passkey added!',
        message: isVi
          ? 'Lần sau bạn có thể đăng nhập nhanh bằng vân tay / Face ID / Windows Hello.'
          : 'You can now sign in with biometrics on this device.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/NotAllowedError|AbortError/i.test(msg)) {
        pushToast({
          type: 'error',
          title: msg || (isVi ? 'Không thể thêm Passkey' : 'Failed to add Passkey'),
        });
      }
    } finally {
      setPasskeyBusy(false);
    }
  };

  const handleRemovePasskey = async (id: string) => {
    setPasskeyBusy(true);
    try {
      await apiClient.deletePasskey(id);
      setPasskeys((prev) => prev.filter((p) => p.id !== id));
      pushToast({
        type: 'info',
        title: isVi ? 'Đã xóa Passkey' : 'Passkey removed',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: err instanceof Error ? err.message : 'Không thể xóa Passkey',
      });
    } finally {
      setPasskeyBusy(false);
    }
  };

  // Lucian #212: smart auto-hide on scroll down, reveal on scroll up + 2px reading progress bar
  useEffect(() => {
    let lastY = window.scrollY || 0;
    let acc = 0;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const d = y - lastY;
      lastY = y;
      acc = (d > 0) === (acc > 0) ? acc + d : d;

      setHeaderSolid(y > 20 || route !== 'home');

      if (y < 80 || langOpen || accountOpen || menuOpen) {
        setHeaderHidden(false);
      } else if (acc > 10) {
        setHeaderHidden(true);
      } else if (acc < -6) {
        setHeaderHidden(false);
      }

      if (progressBarRef.current) {
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const pct = Math.min(100, Math.max(0, (y / max) * 100));
        progressBarRef.current.style.width = `${pct.toFixed(1)}%`;
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [accountOpen, langOpen, route]);

  useEffect(() => {
    if (!langOpen) return undefined;
    const onPointerDown = (e: MouseEvent) => {
      if (langWrapRef.current && !langWrapRef.current.contains(e.target as Node)) {
        setLangOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLangOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [langOpen]);

  // Lucian #408: click outside closes account popover
  useEffect(() => {
    if (!accountOpen) return undefined;
    const onPointerDown = (e: PointerEvent) => {
      if (accountWrapRef.current && !accountWrapRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [accountOpen]);

  const closeAccount = (returnFocus = false) => {
    setAccountOpen(false);
    if (returnFocus) {
      accountBtnRef.current?.focus({ preventScroll: true });
    }
  };

  const openAccountAt = (focusAt?: number) => {
    setAccountOpen(true);
    if (focusAt !== undefined) {
      window.requestAnimationFrame(() => {
        const items = accountItemRefs.current.filter(Boolean) as HTMLButtonElement[];
        if (items.length > 0) {
          items[(focusAt + items.length) % items.length]?.focus({ preventScroll: true });
        }
      });
    }
  };

  const handleAccountMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = accountItemRefs.current.filter(Boolean) as HTMLButtonElement[];
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeAccount(true);
    } else if (e.key === 'Tab') {
      closeAccount(false);
    }
  };

  return (
    <header
      className={`f3-header ${headerSolid ? 'is-solid' : ''} ${headerHidden ? 'is-hide' : ''}`}
    >
      <div className="f3-container h-full flex items-center justify-between gap-2 sm:gap-3 md:grid md:grid-cols-[1fr_auto_1fr] md:items-center">
        {/* Brand */}
        <button
          type="button"
          onClick={() => navigate('home', 'home')}
          className="flex items-center gap-2 sm:gap-2.5 border-0 bg-transparent p-0 cursor-pointer shrink-0 justify-self-start"
          aria-label="F3DN 25152 Home"
        >
          <img
            src={`${ASSET_BASE}/F3DN%20logo.jpg`}
            alt="F3DN 25152 Logo"
            className="h-9 w-9 sm:h-10 sm:w-10 rounded-full object-cover border"
            style={{ borderColor: 'var(--line-strong)' }}
          />
          <div className="text-left leading-tight">
            <div className="text-sm font-bold tracking-wide" style={{ color: 'var(--fg)' }}>
              F3DN
            </div>
            <div className="font-mono text-[10px] sm:text-[11px]" style={{ color: 'var(--fg-faint)' }}>
              FTC #25152
            </div>
          </div>
        </button>

        {/* Dead-Centered Tactile 3D Keycap Search Bar (Lucian #471) — desktop/tablet */}
        <div className="hidden md:flex justify-center px-4 min-w-0 md:flex-none md:justify-self-center">
          <TactileSearchBar />
        </div>

        {/* Right Controls: Theme, Lang, Login */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 justify-self-end">
          {/* Theme toggle — Lucian #219 circular ripple + spring icon */}
          <button
            type="button"
            data-mode={theme}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              toggleTheme({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
            }}
            className="f3-theme-tg"
            aria-label={theme === 'dark' ? content.ui.switchToLight : content.ui.switchToDark}
            aria-pressed={theme === 'dark'}
            title={theme === 'dark' ? 'Moonlight (Light)' : 'Oxford Blue (Dark)'}
          >
            <svg className="f3-tg-sun" viewBox="0 0 16 16" aria-hidden="true">
              <circle cx="8" cy="8" r="3" fill="currentColor" />
              <g stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <path d="M8 1.5v1.4M8 13.1v1.4M1.5 8h1.4M13.1 8h1.4M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" />
              </g>
            </svg>
            <svg className="f3-tg-moon" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M13.5 9.8A5.6 5.6 0 0 1 6.2 2.5a5.6 5.6 0 1 0 7.3 7.3z" fill="currentColor" />
            </svg>
          </button>

          {/* VI / EN Globe Dropdown — Lucian #267 */}
          <div ref={langWrapRef} className="f3-lang-wrap" data-open={langOpen ? 'true' : 'false'}>
            <button
              type="button"
              className="f3-lang-btn"
              aria-haspopup="listbox"
              aria-expanded={langOpen}
              aria-label={lang === 'Vietnamese' ? 'Tiếng Việt' : 'English'}
              onClick={() => setLangOpen((prev) => !prev)}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
                <path
                  d="M1.5 7h11M7 1.5c1.8 1.6 1.8 9.4 0 11M7 1.5c-1.8 1.6-1.8 9.4 0 11"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.3"
                />
              </svg>
              <span>{lang === 'Vietnamese' ? 'VI' : 'EN'}</span>
            </button>

            <div className="f3-lang-dd" role="listbox" aria-label="Choose language">
              {[
                { code: 'Vietnamese' as const, flag: '🇻🇳', label: 'Tiếng Việt' },
                { code: 'English' as const, flag: '🇺🇸', label: 'English' },
              ].map((opt) => {
                const active = lang === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    role="option"
                    aria-selected={active}
                    data-active={active ? 'true' : 'false'}
                    className="f3-lang-op"
                    onClick={() => {
                      setLangOpen(false);
                      setLang(opt.code);
                    }}
                  >
                    <span aria-hidden="true" className="text-sm">{opt.flag}</span>
                    <span>{opt.label}</span>
                    <svg viewBox="0 0 14 14" aria-hidden="true">
                      <path
                        d="M2.5 7.5l3 3 6-6.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Login button (logged out) OR Lucian #408 Avatar Account Popover Menu (logged in) */}
          {user ? (
            <div
              ref={accountWrapRef}
              className={`f3-u408 ${accountOpen ? 'is-open' : ''}`}
            >
              <button
                ref={accountBtnRef}
                type="button"
                className="f3-u408-av"
                aria-label={isVi ? 'Mở menu tài khoản' : 'Open account menu'}
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                aria-controls="f3-account-menu"
                onClick={() => (accountOpen ? closeAccount() : openAccountAt())}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault();
                    openAccountAt(e.key === 'ArrowDown' ? 0 : -1);
                  } else if (e.key === 'Escape' && accountOpen) {
                    e.stopPropagation();
                    closeAccount();
                  }
                }}
              >
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover rounded-full"
                  />
                ) : (
                  <svg viewBox="0 0 46 46" aria-hidden="true">
                    <rect width="46" height="46" fill="#FFE1CC" />
                    <path d="M7 46c1.6-8.6 7.6-13 16-13s14.4 4.4 16 13z" fill="#495B7D" />
                    <path d="M19.6 29h6.8v5.4a3.4 3.4 0 0 1-6.8 0z" fill="#E9B08C" />
                    <circle cx="23" cy="21" r="9" fill="#F6C6A4" />
                    <path d="M13.6 21.6c-.8-7 3.6-11.6 9.6-11.6s10.2 4.4 9.4 11c-3-.6-5.8-2.6-7.4-5.2-2.6 3.2-7 5.2-11.6 5.8z" fill="#02122F" />
                    <circle cx="19.6" cy="22.6" r="1" fill="#02122F" />
                    <circle cx="26.4" cy="22.6" r="1" fill="#02122F" />
                    <path d="M20.8 25.8c1.3 1 3.1 1 4.4 0" fill="none" stroke="#02122F" strokeWidth="1.2" strokeLinecap="round" />
                    <circle cx="17.4" cy="25" r="1.4" fill="#F49B8A" opacity=".55" />
                    <circle cx="28.6" cy="25" r="1.4" fill="#F49B8A" opacity=".55" />
                  </svg>
                )}
              </button>
              <span className="f3-u408-dot" aria-hidden="true" />

              <div
                id="f3-account-menu"
                className="f3-u408-m"
                role="menu"
                aria-label={isVi ? 'Menu tài khoản' : 'Account menu'}
                onKeyDown={handleAccountMenuKeyDown}
              >
                <div className="f3-u408-hd" style={{ ['--i' as string]: 0 }}>
                  <b>{user.displayName}</b>
                  <span>
                    @{user.username}
                    {user.uid ? ` · UID ${user.uid}` : ''}
                  </span>
                </div>

                {isWebsiteOwner(user) && (
                  <button
                    type="button"
                    className="f3-u408-it"
                    role="menuitem"
                    tabIndex={-1}
                    style={{ ['--i' as string]: 0 }}
                    onClick={() => {
                      closeAccount(true);
                      navigate('owner');
                    }}
                  >
                    <svg viewBox="0 0 18 18" aria-hidden="true">
                      <path d="M9 2.2 15 4.6v4.3c0 3.7-2.6 6.1-6 6.9-3.4-.8-6-3.2-6-6.9V4.6L9 2.2Z" />
                      <path d="M6.8 9.1 8.3 10.6 11.4 7.5" />
                    </svg>
                    <span>{isVi ? 'Quản trị Web (Owner)' : 'Web Owner Panel'}</span>
                  </button>
                )}

                <button
                  ref={(el) => {
                    accountItemRefs.current[0] = el;
                  }}
                  type="button"
                  className="f3-u408-it"
                  role="menuitem"
                  tabIndex={-1}
                  style={{ ['--i' as string]: 1 }}
                  onClick={() => {
                    closeAccount(true);
                    try {
                      window.sessionStorage.setItem('f3dn_community_open_profile', '1');
                    } catch {
                      // ignore
                    }
                    window.dispatchEvent(new CustomEvent('f3dn:open-profile'));
                    navigate('community');
                  }}
                >
                  <svg viewBox="0 0 18 18" aria-hidden="true">
                    <circle cx="9" cy="6.2" r="3.2" />
                    <path d="M3 16c.6-3.2 3-5 6-5s5.4 1.8 6 5" />
                  </svg>
                  <span>{isVi ? 'Hồ sơ' : 'Profile'}</span>
                </button>

                <button
                  ref={(el) => {
                    accountItemRefs.current[1] = el;
                  }}
                  type="button"
                  className="f3-u408-it"
                  role="menuitem"
                  tabIndex={-1}
                  style={{ ['--i' as string]: 2 }}
                  onClick={() => {
                    closeAccount(false);
                    setHelpTab('security');
                    setPwError('');
                    setCurPw('');
                    setNewPw('');
                    setConfirmPw('');
                    setHelpOpen(true);
                  }}
                >
                  <svg viewBox="0 0 18 18" aria-hidden="true">
                    <circle cx="9" cy="9" r="7" />
                    <path d="M7 7a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.3v.4" />
                    <path d="M9 12.8v.1" />
                  </svg>
                  <span>{isVi ? 'Trợ giúp' : 'Help'}</span>
                </button>

                <button
                  ref={(el) => {
                    accountItemRefs.current[2] = el;
                  }}
                  type="button"
                  className="f3-u408-it"
                  role="menuitem"
                  tabIndex={-1}
                  style={{ ['--i' as string]: 3 }}
                  onClick={() => {
                    closeAccount(false);
                    setSettingsName(user.displayName);
                    setSettingsUsername(user.username);
                    setSettingsAvatar(undefined);
                    setSettingsErr('');
                    setSettingsBio(
                      user.bio || 'FPT 3 Da Nang · FTC Team #25152 — Robotics, STEM & Innovation'
                    );
                    setSettingsOpen(true);
                  }}
                >
                  <svg viewBox="0 0 18 18" aria-hidden="true">
                    <circle cx="9" cy="9" r="2.5" />
                    <path d="M9 1.8v2M9 14.2v2M1.8 9h2M14.2 9h2M3.9 3.9l1.4 1.4M12.7 12.7l1.4 1.4M3.9 14.1l1.4-1.4M12.7 5.3l1.4-1.4" />
                  </svg>
                  <span>{isVi ? 'Cài đặt' : 'Settings'}</span>
                </button>

                <div className="f3-u408-hr" role="separator" style={{ ['--i' as string]: 4 }} />

                <button
                  ref={(el) => {
                    accountItemRefs.current[3] = el;
                  }}
                  type="button"
                  className="f3-u408-it is-out"
                  role="menuitem"
                  tabIndex={-1}
                  style={{ ['--i' as string]: 5 }}
                  onClick={() => {
                    closeAccount(false);
                    signOut();
                    pushToast({
                      title: isVi ? 'Đã đăng xuất' : 'Signed out',
                      type: 'info',
                    });
                  }}
                >
                  <svg viewBox="0 0 18 18" aria-hidden="true">
                    <path d="M7 3H4.5A1.5 1.5 0 0 0 3 4.5v9A1.5 1.5 0 0 0 4.5 15H7" />
                    <path d="M11.5 12.5 15 9l-3.5-3.5M15 9H7.5" />
                  </svg>
                  <span>{isVi ? 'Đăng xuất' : 'Log out'}</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 px-3.5 rounded-full text-xs font-semibold border cursor-pointer transition hover:brightness-110"
              style={{
                background: 'var(--bg-glass)',
                borderColor: 'var(--line-strong)',
                color: 'var(--fg)',
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                <polyline points="10 17 15 12 10 7" />
                <line x1="15" y1="12" x2="3" y2="12" />
              </svg>
              <span>{isVi ? 'Đăng nhập' : 'Sign in'}</span>
            </button>
          )}

          {/* Lucian #045 Full-Screen Circular Clip-Path Menu */}
          <FullScreenMenuSheet onOpenChange={setMenuOpen} />
        </div>
      </div>

      {/* Scroll Progress Hairline */}
      <span ref={progressBarRef} className="f3-header-pg" aria-hidden="true" />

      {helpOpen &&
        user &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] grid place-items-center p-4"
            data-lenis-prevent
            style={{ background: 'rgba(2, 12, 30, 0.72)', backdropFilter: 'blur(6px)' }}
            onClick={() => setHelpOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={isVi ? 'Trợ giúp & Bảo mật tài khoản' : 'Account Help & Security'}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[500px] rounded-3xl border overflow-hidden"
              style={{
                background: 'var(--bg-raised)',
                borderColor: 'var(--line-strong)',
                boxShadow: '0 28px 64px -20px rgba(0, 0, 0, 0.75)',
              }}
            >
              {/* Modal Header */}
              <div
                className="flex items-center justify-between px-5 py-4 border-b"
                style={{ borderColor: 'var(--line)' }}
              >
                <div>
                  <p className="f3-eyebrow text-[10px]">
                    {isVi ? 'TÀI KHOẢN & BẢO MẬT' : 'ACCOUNT & SECURITY'}
                  </p>
                  <h2 className="f3-display text-2xl" style={{ color: 'var(--fg)' }}>
                    {isVi ? 'Trợ giúp tài khoản' : 'Account Help'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setHelpOpen(false)}
                  aria-label={isVi ? 'Đóng' : 'Close'}
                  className="w-8 h-8 rounded-full border grid place-items-center text-sm cursor-pointer"
                  style={{
                    background: 'transparent',
                    borderColor: 'var(--line-strong)',
                    color: 'var(--fg-muted)',
                  }}
                >
                  ✕
                </button>
              </div>

              {/* Tab Switcher */}
              <div
                className="grid grid-cols-2 gap-2 px-5 pt-4 pb-2"
                role="tablist"
                aria-label={isVi ? 'Mục trợ giúp tài khoản' : 'Account help tabs'}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={helpTab === 'security'}
                  onClick={() => setHelpTab('security')}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold border cursor-pointer transition"
                  style={{
                    background: helpTab === 'security' ? 'var(--fg)' : 'transparent',
                    color: helpTab === 'security' ? 'var(--bg)' : 'var(--fg-muted)',
                    borderColor: helpTab === 'security' ? 'var(--fg)' : 'var(--line-strong)',
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="11" width="18" height="11" rx="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <span>{isVi ? 'Bảo mật & Đổi mật khẩu' : 'Security & Password'}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={helpTab === 'guide'}
                  onClick={() => setHelpTab('guide')}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold border cursor-pointer transition"
                  style={{
                    background: helpTab === 'guide' ? 'var(--fg)' : 'transparent',
                    color: helpTab === 'guide' ? 'var(--bg)' : 'var(--fg-muted)',
                    borderColor: helpTab === 'guide' ? 'var(--fg)' : 'var(--line-strong)',
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" />
                    <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                    <path d="M12 17h.01" />
                  </svg>
                  <span>{isVi ? 'Hướng dẫn & Hỗ trợ' : 'Guides & Support'}</span>
                </button>
              </div>

              <div className="p-5 space-y-4 max-h-[72vh] overflow-y-auto" data-lenis-prevent>
                {helpTab === 'security' ? (
                  <>
                    {/* Account Security Status Card */}
                    <div
                      className="rounded-2xl p-3.5 border space-y-2 text-xs"
                      style={{
                        background: 'var(--bg)',
                        borderColor: 'var(--line-strong)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold" style={{ color: 'var(--fg)' }}>
                          {user.displayName} (@{user.username})
                        </span>
                        <span
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full font-mono text-[10px] border"
                          style={{
                            background: 'var(--accent-soft)',
                            borderColor: 'var(--line-strong)',
                            color: 'var(--fg)',
                          }}
                        >
                          <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--green)' }} />
                          {isWebsiteOwner(user)
                            ? isVi
                              ? 'Owner · Toàn quyền Web'
                              : 'Owner · Full Web Access'
                            : user.role === 'admin'
                              ? isVi
                                ? 'Admin Cộng đồng'
                                : 'Community Admin'
                              : user.role === 'guest'
                                ? isVi
                                  ? 'Tài khoản nhanh'
                                  : 'Quick guest'
                                : isVi
                                  ? 'Thành viên'
                                  : 'Member'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2" style={{ color: 'var(--fg-faint)' }}>
                        <span>{user.email || (isVi ? 'Chưa liên kết email' : 'No email linked')}</span>
                        <span className="font-mono text-[10px]">
                          {isVi ? 'Phiên bảo mật HttpOnly' : 'HttpOnly session active'}
                        </span>
                      </div>
                    </div>

                    {/* Change Password Form */}
                    <form
                      className="space-y-3"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setPwError('');
                        if (!curPw) {
                          setPwError(isVi ? 'Vui lòng nhập mật khẩu hiện tại.' : 'Please enter your current password.');
                          return;
                        }
                        if (newPw.length < 8 || !/\d/.test(newPw) || !/[^A-Za-z0-9\s]/.test(newPw)) {
                          setPwError(
                            isVi
                              ? 'Mật khẩu mới cần ít nhất 8 ký tự, gồm 1 chữ số và 1 ký tự đặc biệt.'
                              : 'New password must be 8+ chars with 1 digit and 1 special character.'
                          );
                          return;
                        }
                        if (newPw !== confirmPw) {
                          setPwError(
                            isVi ? 'Mật khẩu xác nhận không khớp.' : 'Confirmation password does not match.'
                          );
                          return;
                        }
                        setPwSaving(true);
                        try {
                          await apiClient.changePassword({
                            currentPassword: curPw,
                            newPassword: newPw,
                          });
                          setCurPw('');
                          setNewPw('');
                          setConfirmPw('');
                          pushToast({
                            title: isVi ? 'Đổi mật khẩu thành công!' : 'Password updated!',
                            message: isVi
                              ? 'Phiên đăng nhập bảo mật của bạn đã được làm mới.'
                              : 'Your secure session has been refreshed.',
                            type: 'success',
                          });
                        } catch (err) {
                          if (err instanceof ApiError) {
                            setPwError(err.message);
                          } else {
                            setPwError(
                              isVi
                                ? 'Không thể kết nối máy chủ để đổi mật khẩu.'
                                : 'Unable to reach server to change password.'
                            );
                          }
                        } finally {
                          setPwSaving(false);
                        }
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                          {isVi ? 'Đổi mật khẩu' : 'Change password'}
                        </h3>
                        <button
                          type="button"
                          onClick={() => setShowPw((v) => !v)}
                          className="border-0 bg-transparent p-0 text-xs font-mono cursor-pointer underline underline-offset-4"
                          style={{ color: 'var(--accent)' }}
                        >
                          {showPw ? (isVi ? 'Ẩn mật khẩu' : 'Hide') : isVi ? 'Hiện mật khẩu' : 'Show'}
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="f3-pw-cur"
                          className="block text-xs font-semibold"
                          style={{ color: 'var(--fg-muted)' }}
                        >
                          {isVi ? 'Mật khẩu hiện tại' : 'Current password'}
                        </label>
                        <input
                          id="f3-pw-cur"
                          type={showPw ? 'text' : 'password'}
                          value={curPw}
                          onChange={(e) => setCurPw(e.target.value)}
                          autoComplete="current-password"
                          placeholder="••••••••"
                          className="w-full px-3.5 py-2 rounded-xl border text-sm outline-none"
                          style={{
                            background: 'var(--bg)',
                            borderColor: 'var(--line-strong)',
                            color: 'var(--fg)',
                          }}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="f3-pw-new"
                          className="block text-xs font-semibold"
                          style={{ color: 'var(--fg-muted)' }}
                        >
                          {isVi ? 'Mật khẩu mới' : 'New password'}
                        </label>
                        <input
                          id="f3-pw-new"
                          type={showPw ? 'text' : 'password'}
                          value={newPw}
                          onChange={(e) => setNewPw(e.target.value)}
                          autoComplete="new-password"
                          placeholder={isVi ? 'Ít nhất 8 ký tự, có số & ký tự đặc biệt' : '8+ chars, 1 digit & 1 symbol'}
                          className="w-full px-3.5 py-2 rounded-xl border text-sm outline-none"
                          style={{
                            background: 'var(--bg)',
                            borderColor: 'var(--line-strong)',
                            color: 'var(--fg)',
                          }}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="f3-pw-confirm"
                          className="block text-xs font-semibold"
                          style={{ color: 'var(--fg-muted)' }}
                        >
                          {isVi ? 'Xác nhận mật khẩu mới' : 'Confirm new password'}
                        </label>
                        <input
                          id="f3-pw-confirm"
                          type={showPw ? 'text' : 'password'}
                          value={confirmPw}
                          onChange={(e) => setConfirmPw(e.target.value)}
                          autoComplete="new-password"
                          placeholder={isVi ? 'Nhập lại mật khẩu mới' : 'Re-enter new password'}
                          className="w-full px-3.5 py-2 rounded-xl border text-sm outline-none"
                          style={{
                            background: 'var(--bg)',
                            borderColor: 'var(--line-strong)',
                            color: 'var(--fg)',
                          }}
                        />
                      </div>

                      {/* Live Password Checklist */}
                      <div className="flex flex-wrap gap-2 pt-0.5 text-[11px] font-mono">
                        <span style={{ color: newPw.length >= 8 ? 'var(--green)' : 'var(--fg-faint)' }}>
                          {newPw.length >= 8 ? '✓' : '○'} ≥8 {isVi ? 'ký tự' : 'chars'}
                        </span>
                        <span style={{ color: /\d/.test(newPw) ? 'var(--green)' : 'var(--fg-faint)' }}>
                          {/\d/.test(newPw) ? '✓' : '○'} {isVi ? 'Có chữ số' : '1 digit'}
                        </span>
                        <span style={{ color: /[^A-Za-z0-9\s]/.test(newPw) ? 'var(--green)' : 'var(--fg-faint)' }}>
                          {/[^A-Za-z0-9\s]/.test(newPw) ? '✓' : '○'} {isVi ? 'Ký tự đặc biệt' : '1 symbol'}
                        </span>
                        <span style={{ color: confirmPw && newPw === confirmPw ? 'var(--green)' : 'var(--fg-faint)' }}>
                          {confirmPw && newPw === confirmPw ? '✓' : '○'} {isVi ? 'Khớp xác nhận' : 'Matches'}
                        </span>
                      </div>

                      {pwError && (
                        <p className="text-xs font-medium" style={{ color: '#f87171' }} role="alert">
                          {pwError}
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setHelpOpen(false);
                            signOut();
                            pushToast({
                              title: isVi ? 'Đã đăng xuất khỏi phiên hiện tại' : 'Signed out of this session',
                              type: 'info',
                            });
                          }}
                          className="text-xs font-semibold border-0 bg-transparent p-0 cursor-pointer hover:underline"
                          style={{ color: '#f87171' }}
                        >
                          {isVi ? 'Đăng xuất phiên này' : 'Sign out this session'}
                        </button>
                        <button
                          type="submit"
                          disabled={pwSaving}
                          className="f3-btn f3-btn-primary text-xs py-2 px-4 disabled:opacity-50"
                        >
                          {pwSaving
                            ? isVi
                              ? 'Đang cập nhật...'
                              : 'Updating...'
                            : isVi
                              ? 'Cập nhật mật khẩu'
                              : 'Update password'}
                        </button>
                      </div>
                    </form>

                    {/* Real WebAuthn Passkey Management */}
                    <div
                      className="rounded-2xl border p-3.5 space-y-2.5"
                      style={{ background: 'var(--bg)', borderColor: 'var(--line-strong)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold" style={{ color: 'var(--fg)' }}>
                            {isVi ? 'Passkey (Face ID · Touch ID · Windows Hello)' : 'Passkeys (Biometric Sign-In)'}
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                            {isVi
                              ? 'Đăng nhập không cần mật khẩu bằng bảo mật sinh trắc học của thiết bị.'
                              : 'Sign in passwordlessly using your device biometrics.'}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={passkeyBusy}
                          onClick={() => void handleAddPasskey()}
                          className="px-3 py-1.5 rounded-xl border-0 text-xs font-bold cursor-pointer shrink-0 disabled:opacity-50"
                          style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                        >
                          {passkeyBusy ? '...' : isVi ? '+ Thêm Passkey' : '+ Add Passkey'}
                        </button>
                      </div>

                      {passkeys.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          {passkeys.map((pk) => (
                            <div
                              key={pk.id}
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs"
                              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                            >
                              <div className="min-w-0">
                                <div className="font-semibold truncate" style={{ color: 'var(--fg)' }}>
                                  {pk.deviceName}
                                </div>
                                <div className="font-mono text-[10px]" style={{ color: 'var(--fg-faint)' }}>
                                  {new Date(pk.createdAt).toLocaleDateString('vi-VN')}
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={passkeyBusy}
                                onClick={() => void handleRemovePasskey(pk.id)}
                                className="px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer"
                                style={{ borderColor: 'rgba(239,68,68,0.4)', color: '#f87171', background: 'transparent' }}
                              >
                                {isVi ? 'Xóa' : 'Remove'}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Two-Factor Authentication (2FA · TOTP Authenticator App) */}
                    <div
                      className="rounded-2xl border p-3.5 space-y-3"
                      style={{ background: 'var(--bg)', borderColor: 'var(--line-strong)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold" style={{ color: 'var(--fg)' }}>
                              {isVi ? 'Xác thực 2 bước (2FA · Authenticator)' : 'Two-Factor Auth (2FA · TOTP)'}
                            </span>
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase"
                              style={
                                user.totpEnabled
                                  ? { background: 'rgba(34,197,94,0.18)', color: '#4ade80' }
                                  : { background: 'var(--bg-raised)', color: 'var(--fg-faint)' }
                              }
                            >
                              {user.totpEnabled ? (isVi ? 'Đang bật' : 'Active') : isVi ? 'Chưa bật' : 'Off'}
                            </span>
                          </div>
                          <div className="text-[11px] mt-0.5" style={{ color: 'var(--fg-faint)' }}>
                            {user.totpEnabled
                              ? isVi
                                ? `Bảo vệ tài khoản bằng Google Authenticator / Authy · Còn ${user.totpBackupCodesLeft ?? 0} mã dự phòng.`
                                : `Protected via Authenticator app · ${user.totpBackupCodesLeft ?? 0} backup codes left.`
                              : isVi
                                ? 'Quét mã QR bằng Google Authenticator, Authy hoặc Apple Passwords.'
                                : 'Scan QR with Google Authenticator, Authy, or Apple Passwords.'}
                          </div>
                        </div>

                        {!user.totpEnabled && !tfaSetup && (
                          <button
                            type="button"
                            disabled={tfaBusy}
                            onClick={async () => {
                              setTfaBusy(true);
                              setTfaErr('');
                              try {
                                const res = await apiClient.setup2fa();
                                const qrSvg = renderSVG(res.otpauthUri, { border: 2, ecc: 'M' });
                                setTfaSetup({ ...res, qrSvg });
                                setTfaCode('');
                              } catch (err) {
                                setTfaErr(err instanceof Error ? err.message : 'Không thể khởi tạo 2FA.');
                              } finally {
                                setTfaBusy(false);
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl border-0 text-xs font-bold cursor-pointer shrink-0 disabled:opacity-50"
                            style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                          >
                            {tfaBusy ? '...' : isVi ? 'Bật 2FA' : 'Enable 2FA'}
                          </button>
                        )}

                        {user.totpEnabled && !tfaDisableOpen && (
                          <button
                            type="button"
                            onClick={() => {
                              setTfaDisableOpen(true);
                              setTfaDisableCode('');
                              setTfaErr('');
                            }}
                            className="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer shrink-0"
                            style={{ borderColor: 'rgba(239,68,68,0.45)', color: '#f87171', background: 'transparent' }}
                          >
                            {isVi ? 'Tắt 2FA' : 'Disable'}
                          </button>
                        )}
                      </div>

                      {/* 2FA Setup QR & Verification Step */}
                      {tfaSetup && !user.totpEnabled && (
                        <div className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--line)' }}>
                          <div className="flex flex-col sm:flex-row items-center gap-3.5">
                            <div
                              className="w-36 h-36 rounded-2xl p-2 bg-white shrink-0 border overflow-hidden [&_svg]:w-full [&_svg]:h-full"
                              dangerouslySetInnerHTML={{ __html: tfaSetup.qrSvg }}
                            />
                            <div className="space-y-2 text-xs min-w-0 flex-1">
                              <p className="m-0 leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                                {isVi
                                  ? '1. Mở ứng dụng Authenticator và quét mã QR (hoặc nhập khóa thủ công bên dưới).'
                                  : '1. Scan this QR code in your Authenticator app (or enter the key manually).'}
                              </p>
                              <div className="flex items-center gap-1.5">
                                <code
                                  className="px-2 py-1 rounded-lg border text-[11px] font-mono break-all flex-1"
                                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--fg)' }}
                                >
                                  {tfaSetup.secret}
                                </code>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(tfaSetup.secret).catch(() => {});
                                    pushToast({ title: isVi ? 'Đã sao chép khóa 2FA' : 'Copied 2FA key', type: 'info' });
                                  }}
                                  className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer shrink-0"
                                  style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                                >
                                  {isVi ? 'Chép' : 'Copy'}
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={tfaCode}
                              onChange={(e) => setTfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              placeholder={isVi ? 'Nhập mã 6 số để xác nhận' : 'Enter 6-digit code'}
                              className="flex-1 min-w-[160px] px-3 py-2 rounded-xl border text-xs font-mono tracking-widest outline-none"
                              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setTfaSetup(null);
                                setTfaErr('');
                              }}
                              className="px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                              style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}
                            >
                              {isVi ? 'Huỷ' : 'Cancel'}
                            </button>
                            <button
                              type="button"
                              disabled={tfaBusy || tfaCode.length !== 6}
                              onClick={async () => {
                                setTfaBusy(true);
                                setTfaErr('');
                                try {
                                  const res = await apiClient.enable2fa(tfaCode);
                                  setTfaSetup(null);
                                  setTfaCode('');
                                  setTfaBackupCodes(res.backupCodes);
                                  await refreshUser();
                                  pushToast({
                                    title: isVi ? 'Đã bật xác thực 2 bước (2FA)!' : '2FA enabled!',
                                    message: isVi ? 'Hãy lưu lại 8 mã dự phòng bên dưới.' : 'Save your 8 backup codes below.',
                                    type: 'success',
                                  });
                                } catch (err) {
                                  setTfaErr(err instanceof Error ? err.message : 'Mã xác nhận không đúng.');
                                } finally {
                                  setTfaBusy(false);
                                }
                              }}
                              className="px-3.5 py-2 rounded-xl border-0 text-xs font-bold cursor-pointer disabled:opacity-50"
                              style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                            >
                              {tfaBusy ? '...' : isVi ? 'Xác nhận bật' : 'Confirm'}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Backup Codes Display (shown once after enabling) */}
                      {tfaBackupCodes && tfaBackupCodes.length > 0 && (
                        <div
                          className="rounded-xl border p-3 space-y-2"
                          style={{ background: 'var(--bg-raised)', borderColor: 'var(--accent)' }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold" style={{ color: 'var(--fg)' }}>
                              {isVi ? '8 Mã dự phòng một lần (Hãy lưu lại ngay!)' : '8 One-time Backup Codes (Save now!)'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(tfaBackupCodes.join('\n')).catch(() => {});
                                pushToast({ title: isVi ? 'Đã sao chép 8 mã dự phòng' : 'Copied backup codes', type: 'success' });
                              }}
                              className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer"
                              style={{ background: 'var(--fg)', color: 'var(--bg)', borderColor: 'var(--fg)' }}
                            >
                              {isVi ? 'Chép tất cả' : 'Copy all'}
                            </button>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono text-xs">
                            {tfaBackupCodes.map((c) => (
                              <div
                                key={c}
                                className="px-2 py-1 rounded-lg border text-center"
                                style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--fg)' }}
                              >
                                {c}
                              </div>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => setTfaBackupCodes(null)}
                            className="text-[11px] border-0 bg-transparent p-0 cursor-pointer underline"
                            style={{ color: 'var(--fg-faint)' }}
                          >
                            {isVi ? 'Tôi đã lưu xong, ẩn mã này' : 'I saved them, hide codes'}
                          </button>
                        </div>
                      )}

                      {/* Disable 2FA confirmation */}
                      {tfaDisableOpen && user.totpEnabled && (
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--line)' }}>
                          <input
                            type="text"
                            maxLength={16}
                            value={tfaDisableCode}
                            onChange={(e) => setTfaDisableCode(e.target.value.toUpperCase())}
                            placeholder={isVi ? 'Nhập mã 6 số hoặc mã dự phòng' : 'Enter 6-digit or backup code'}
                            className="flex-1 min-w-[160px] px-3 py-2 rounded-xl border text-xs font-mono outline-none"
                            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setTfaDisableOpen(false);
                              setTfaErr('');
                            }}
                            className="px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                            style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}
                          >
                            {isVi ? 'Huỷ' : 'Cancel'}
                          </button>
                          <button
                            type="button"
                            disabled={tfaBusy || !tfaDisableCode.trim()}
                            onClick={async () => {
                              setTfaBusy(true);
                              setTfaErr('');
                              try {
                                await apiClient.disable2fa(tfaDisableCode.trim());
                                setTfaDisableOpen(false);
                                setTfaDisableCode('');
                                await refreshUser();
                                pushToast({
                                  title: isVi ? 'Đã tắt xác thực 2 bước (2FA)' : '2FA disabled',
                                  type: 'info',
                                });
                              } catch (err) {
                                setTfaErr(err instanceof Error ? err.message : 'Mã không chính xác.');
                              } finally {
                                setTfaBusy(false);
                              }
                            }}
                            className="px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-50"
                            style={{ borderColor: 'rgba(239,68,68,0.55)', background: 'rgba(239,68,68,0.16)', color: '#f87171' }}
                          >
                            {tfaBusy ? '...' : isVi ? 'Xác nhận tắt' : 'Confirm disable'}
                          </button>
                        </div>
                      )}

                      {tfaErr && (
                        <p className="text-xs font-medium m-0" style={{ color: '#f87171' }} role="alert">
                          {tfaErr}
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="space-y-3">
                    {(isVi
                      ? [
                          {
                            q: 'Quên mật khẩu hoặc không đăng nhập được?',
                            a: 'Nếu bạn quên mật khẩu tài khoản thành viên F3DN, hãy gửi email từ địa chỉ đã đăng ký tới f3dn43.25152@gmail.com kèm @username để Admin hỗ trợ đặt lại mật khẩu an toàn.',
                          },
                          {
                            q: 'Tài khoản đăng nhập nhanh / Google có đổi mật khẩu được không?',
                            a: 'Mật khẩu chỉ áp dụng cho tài khoản đăng ký bằng Email & Mật khẩu trên máy chủ F3DN. Với tài khoản Google/nhanh, bạn nên quản lý bảo mật trực tiếp qua Google hoặc đăng ký tài khoản thành viên chính thức.',
                          },
                          {
                            q: 'Cách bảo vệ tài khoản khi dùng máy tính chung',
                            a: 'Luôn nhấn "Đăng xuất" sau khi sử dụng tại phòng lab hoặc máy tính công cộng, đặt mật khẩu có ít nhất 8 ký tự gồm chữ số và ký tự đặc biệt, và không chia sẻ Admin Key F3DN.',
                          },
                          {
                            q: 'Đổi tên hiển thị, tiểu sử hoặc yêu cầu xóa tài khoản',
                            a: 'Bạn có thể cập nhật tên hiển thị & tiểu sử ngay trong mục Cài đặt. Nếu cần xóa hoàn toàn tài khoản & dữ liệu bài viết, hãy liên hệ Admin qua email chính thức của đội.',
                          },
                        ]
                      : [
                          {
                            q: 'Forgot your password or locked out?',
                            a: 'Email f3dn43.25152@gmail.com from your registered address with your @username so an F3DN Admin can safely reset your access.',
                          },
                          {
                            q: 'Can quick/Google accounts change passwords here?',
                            a: 'Password changes apply to accounts registered with Email & Password on the F3DN backend. For Google/quick sessions, manage security directly in Google or register a member account.',
                          },
                          {
                            q: 'Keeping your account safe on shared lab computers',
                            a: 'Always click Log out after using a shared PC, use an 8+ character password with digits and symbols, and never share the F3DN Admin Key.',
                          },
                          {
                            q: 'Updating profile info or requesting account deletion',
                            a: 'You can edit your display name and bio anytime in Settings. For full account and data deletion, contact the team Admin email below.',
                          },
                        ]
                    ).map((item, idx) => {
                      const open = openHelpIdx === idx;
                      return (
                        <div
                          key={item.q}
                          className="rounded-2xl border overflow-hidden"
                          style={{ background: 'var(--bg)', borderColor: 'var(--line-strong)' }}
                        >
                          <button
                            type="button"
                            onClick={() => setOpenHelpIdx(open ? null : idx)}
                            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left text-xs sm:text-sm font-semibold border-0 bg-transparent cursor-pointer"
                            style={{ color: 'var(--fg)' }}
                          >
                            <span>{item.q}</span>
                            <span className="font-mono text-xs shrink-0" style={{ color: 'var(--accent)' }}>
                              {open ? '−' : '+'}
                            </span>
                          </button>
                          {open && (
                            <div
                              className="px-4 pb-3.5 text-xs leading-relaxed border-t pt-2.5"
                              style={{ borderColor: 'var(--line)', color: 'var(--fg-muted)' }}
                            >
                              {item.a}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setHelpOpen(false);
                          setSettingsName(user.displayName);
                          setSettingsBio(
                            user.bio || 'FPT 3 Da Nang · FTC Team #25152 — Robotics, STEM & Innovation'
                          );
                          setSettingsOpen(true);
                        }}
                        className="f3-btn f3-btn-line text-xs py-2 px-3.5"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <circle cx="12" cy="12" r="3" />
                          <path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M2 12h3M19 12h3M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12" />
                        </svg>
                        <span>{isVi ? 'Mở Cài đặt hồ sơ' : 'Open Settings'}</span>
                      </button>
                      <a
                        href="mailto:f3dn43.25152@gmail.com?subject=%5BF3DN%20Account%20Help%5D%20H%E1%BB%97%20tr%E1%BB%A3%20t%C3%A0i%20kho%E1%BA%A3n"
                        className="f3-btn f3-btn-primary text-xs py-2 px-3.5"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="2" y="4" width="20" height="16" rx="2" />
                          <path d="m22 7-10 6L2 7" />
                        </svg>
                        <span>{isVi ? 'Liên hệ Admin F3DN' : 'Email F3DN Admin'}</span>
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {settingsOpen &&
        user &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] grid place-items-center p-4"
            data-lenis-prevent
            style={{ background: 'rgba(2, 12, 30, 0.72)', backdropFilter: 'blur(6px)' }}
            onClick={() => setSettingsOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={isVi ? 'Cài đặt tài khoản' : 'Account settings'}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[460px] rounded-3xl border overflow-hidden"
              style={{
                background: 'var(--bg-raised)',
                borderColor: 'var(--line-strong)',
                boxShadow: '0 28px 64px -20px rgba(0, 0, 0, 0.75)',
              }}
            >
              <div
                className="flex items-center justify-between px-5 py-4 border-b"
                style={{ borderColor: 'var(--line)' }}
              >
                <div>
                  <p className="f3-eyebrow text-[10px]">F3DN · #{25152}</p>
                  <h2 className="f3-display text-2xl" style={{ color: 'var(--fg)' }}>
                    {isVi ? 'Cài đặt' : 'Settings'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  aria-label={isVi ? 'Đóng' : 'Close'}
                  className="w-8 h-8 rounded-full border grid place-items-center text-sm cursor-pointer"
                  style={{
                    background: 'transparent',
                    borderColor: 'var(--line-strong)',
                    color: 'var(--fg-muted)',
                  }}
                >
                  ✕
                </button>
              </div>

              <form
                className="p-5 space-y-4 max-h-[75vh] overflow-y-auto"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSavingSettings(true);
                  setSettingsErr('');
                  try {
                    const displayCooldown = getCooldownInfo(
                      user.displayNameChangedAt,
                      DISPLAY_NAME_COOLDOWN_DAYS
                    );
                    const usernameCooldown = getCooldownInfo(
                      user.usernameChangedAt,
                      USERNAME_COOLDOWN_DAYS
                    );
                    const payload: {
                      displayName?: string;
                      username?: string;
                      bio?: string;
                      avatarUrl?: string | null;
                    } = { bio: settingsBio.trim() };
                    if (!displayCooldown.locked && settingsName.trim() && settingsName.trim() !== user.displayName) {
                      payload.displayName = settingsName.trim();
                    }
                    if (!usernameCooldown.locked && settingsUsername.trim() && settingsUsername.trim() !== user.username) {
                      payload.username = settingsUsername.trim();
                    }
                    if (settingsAvatar !== undefined) {
                      payload.avatarUrl = settingsAvatar;
                    }
                    const res = await updateUserProfile(payload);
                    if (!res.ok) {
                      setSettingsErr(res.error || (isVi ? 'Không thể lưu cài đặt' : 'Could not save settings'));
                      return;
                    }
                    pushToast({
                      title: isVi ? 'Đã lưu cài đặt' : 'Settings saved',
                      type: 'success',
                    });
                    setSettingsOpen(false);
                  } finally {
                    setSavingSettings(false);
                  }
                }}
              >
                <div className="space-y-3">
                  {/* Avatar */}
                  <div className="flex items-center gap-3">
                    <div
                      className="w-12 h-12 rounded-full grid place-items-center text-sm font-bold border shrink-0 overflow-hidden"
                      style={{ background: 'var(--accent-soft)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    >
                      {(settingsAvatar === undefined ? user.avatarUrl : settingsAvatar) ? (
                        <img
                          src={(settingsAvatar === undefined ? user.avatarUrl : settingsAvatar) || ''}
                          alt="Avatar"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        (settingsName || user.displayName || 'F').slice(0, 1).toUpperCase()
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={settingsAvatarRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          try {
                            const compressed = await compressAvatarFile(file);
                            setSettingsAvatar(compressed);
                            setSettingsErr('');
                          } catch (err) {
                            setSettingsErr(err instanceof Error ? err.message : 'Lỗi tải ảnh.');
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => settingsAvatarRef.current?.click()}
                        className="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer"
                        style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                      >
                        {isVi ? 'Đổi ảnh đại diện' : 'Change avatar'}
                      </button>
                      {(settingsAvatar === undefined ? user.avatarUrl : settingsAvatar) && (
                        <button
                          type="button"
                          onClick={() => setSettingsAvatar(null)}
                          className="px-2.5 py-1.5 rounded-xl border text-xs font-medium cursor-pointer"
                          style={{ background: 'transparent', borderColor: 'var(--line)', color: 'var(--fg-faint)' }}
                        >
                          {isVi ? 'Xoá ảnh' : 'Remove'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Display Name (7 days/time) */}
                  {(() => {
                    const displayCooldown = getCooldownInfo(
                      user.displayNameChangedAt,
                      DISPLAY_NAME_COOLDOWN_DAYS
                    );
                    const usernameCooldown = getCooldownInfo(
                      user.usernameChangedAt,
                      USERNAME_COOLDOWN_DAYS
                    );
                    return (
                      <>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor="f3-settings-name"
                              className="block text-xs font-semibold"
                              style={{ color: 'var(--fg-muted)' }}
                            >
                              {isVi ? 'Tên hiển thị' : 'Display name'}
                            </label>
                            <span className="text-[11px]" style={{ color: displayCooldown.locked ? '#f59e0b' : 'var(--fg-faint)' }}>
                              {displayCooldown.locked
                                ? isVi
                                  ? `Còn ${displayCooldown.daysLeft} ngày (sau ${displayCooldown.unlockDateStr})`
                                  : `${displayCooldown.daysLeft}d left (after ${displayCooldown.unlockDateStr})`
                                : isVi
                                  ? '7 ngày/lần'
                                  : 'Once every 7 days'}
                            </span>
                          </div>
                          <input
                            id="f3-settings-name"
                            type="text"
                            value={settingsName}
                            disabled={displayCooldown.locked}
                            onChange={(e) => setSettingsName(e.target.value)}
                            maxLength={48}
                            className="w-full px-3.5 py-2 rounded-xl border text-sm outline-none disabled:opacity-55"
                            style={{
                              background: 'var(--bg)',
                              borderColor: 'var(--line-strong)',
                              color: 'var(--fg)',
                            }}
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor="f3-settings-username"
                              className="block text-xs font-semibold"
                              style={{ color: 'var(--fg-muted)' }}
                            >
                              Username (@handle)
                            </label>
                            <span className="text-[11px]" style={{ color: usernameCooldown.locked ? '#f59e0b' : 'var(--fg-faint)' }}>
                              {usernameCooldown.locked
                                ? isVi
                                  ? `Còn ${usernameCooldown.daysLeft} ngày (sau ${usernameCooldown.unlockDateStr})`
                                  : `${usernameCooldown.daysLeft}d left (after ${usernameCooldown.unlockDateStr})`
                                : isVi
                                  ? '3 tháng/lần (90 ngày)'
                                  : 'Once every 3 months'}
                            </span>
                          </div>
                          <input
                            id="f3-settings-username"
                            type="text"
                            value={settingsUsername}
                            disabled={usernameCooldown.locked}
                            onChange={(e) =>
                              setSettingsUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))
                            }
                            maxLength={32}
                            className="w-full px-3.5 py-2 rounded-xl border text-sm font-mono outline-none disabled:opacity-55"
                            style={{
                              background: 'var(--bg)',
                              borderColor: 'var(--line-strong)',
                              color: 'var(--fg)',
                            }}
                          />
                        </div>
                      </>
                    );
                  })()}

                  <div className="space-y-1.5">
                    <label
                      htmlFor="f3-settings-bio"
                      className="block text-xs font-semibold"
                      style={{ color: 'var(--fg-muted)' }}
                    >
                      {isVi ? 'Tiểu sử' : 'Bio'}
                    </label>
                    <textarea
                      id="f3-settings-bio"
                      rows={2}
                      value={settingsBio}
                      onChange={(e) => setSettingsBio(e.target.value)}
                      maxLength={240}
                      className="w-full px-3.5 py-2 rounded-xl border text-sm outline-none resize-none"
                      style={{
                        background: 'var(--bg)',
                        borderColor: 'var(--line-strong)',
                        color: 'var(--fg)',
                      }}
                    />
                  </div>
                  {settingsErr && (
                    <p className="text-xs font-medium" style={{ color: '#ef4444' }}>
                      {settingsErr}
                    </p>
                  )}
                </div>

                <div
                  className="pt-4 border-t space-y-3"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold" style={{ color: 'var(--fg)' }}>
                        {isVi ? 'Giao diện' : 'Appearance'}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--fg-faint)' }}>
                        {theme === 'dark'
                          ? isVi
                            ? 'Chế độ tối (Oxford Blue)'
                            : 'Dark mode (Oxford Blue)'
                          : isVi
                            ? 'Chế độ sáng (Moonlight)'
                            : 'Light mode (Moonlight)'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => toggleTheme({ x: e.clientX, y: e.clientY })}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition hover:brightness-110"
                      style={{
                        background: 'var(--accent-soft)',
                        borderColor: 'var(--line-strong)',
                        color: 'var(--fg)',
                      }}
                    >
                      {theme === 'dark' ? (
                        <>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <circle cx="12" cy="12" r="4" />
                            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                          </svg>
                          <span>{isVi ? 'Chuyển sáng' : 'Light'}</span>
                        </>
                      ) : (
                        <>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                          </svg>
                          <span>{isVi ? 'Chuyển tối' : 'Dark'}</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold" style={{ color: 'var(--fg)' }}>
                        {isVi ? 'Ngôn ngữ' : 'Language'}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--fg-faint)' }}>
                        {isVi ? 'Tiếng Việt' : 'English'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setLang('Vietnamese')}
                        className="px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer"
                        style={{
                          background: isVi ? 'var(--fg)' : 'transparent',
                          color: isVi ? 'var(--bg)' : 'var(--fg-muted)',
                          borderColor: isVi ? 'var(--fg)' : 'var(--line-strong)',
                        }}
                      >
                        VI
                      </button>
                      <button
                        type="button"
                        onClick={() => setLang('English')}
                        className="px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer"
                        style={{
                          background: !isVi ? 'var(--fg)' : 'transparent',
                          color: !isVi ? 'var(--bg)' : 'var(--fg-muted)',
                          borderColor: !isVi ? 'var(--fg)' : 'var(--line-strong)',
                        }}
                      >
                        EN
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(false)}
                    className="f3-btn f3-btn-line text-xs py-2 px-4"
                  >
                    {isVi ? 'Hủy' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="f3-btn f3-btn-primary text-xs py-2 px-4 disabled:opacity-50"
                  >
                    {savingSettings
                      ? isVi
                        ? 'Đang lưu...'
                        : 'Saving...'
                      : isVi
                        ? 'Lưu thay đổi'
                        : 'Save changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </header>
  );
};
