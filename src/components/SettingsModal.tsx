import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  browserSupportsWebAuthn,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
} from '@simplewebauthn/browser';
import { renderSVG } from 'uqr';
import { ApiError, apiClient } from '../services/apiClient';
import { useAppStore } from '../store/appStore';
import { PasswordResetPanel } from './PasswordResetPanel';
import { TwoFactorCodeInput } from '../ui/TwoFactorCodeInput';
import '../ui/qr-scanner-u478.css';
import {
  compressAvatarFile,
  DISPLAY_NAME_COOLDOWN_DAYS,
  getCooldownInfo,
  USERNAME_COOLDOWN_DAYS,
} from '../utils/profileUtils';

export type SettingsTabId = 'account' | 'profile' | 'privacy' | 'appearance' | 'help';

interface SettingsModalProps {
  open: boolean;
  initialTab?: SettingsTabId;
  onClose: () => void;
}

function maskEmail(email?: string): string {
  if (!email || !email.includes('@')) return '—';
  const [local, domain] = email.split('@');
  const maskedLocal = '*'.repeat(Math.max(8, Math.min(16, local.length + 4)));
  return `${maskedLocal}@${domain}`;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialTab = 'account',
  onClose,
}) => {
  const {
    user,
    lang,
    setLang,
    theme,
    toggleTheme,
    updateUserProfile,
    refreshUser,
    signOut,
    pushToast,
  } = useAppStore();
  const isVi = lang === 'Vietnamese';

  const [tab, setTab] = useState<SettingsTabId>(initialTab);
  const [search, setSearch] = useState('');
  const [revealEmail, setRevealEmail] = useState(false);

  // Inline editors in Account tab
  const [editingField, setEditingField] = useState<'username' | 'displayName' | 'password' | null>(null);
  const [inlineUsername, setInlineUsername] = useState('');
  const [inlineDisplayName, setInlineDisplayName] = useState('');
  const [inlineBusy, setInlineBusy] = useState(false);
  const [inlineErr, setInlineErr] = useState('');

  // Change Password
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);

  // 2FA (TOTP)
  const [tfaPanelOpen, setTfaPanelOpen] = useState(false);
  const [tfaSetup, setTfaSetup] = useState<{ secret: string; otpauthUri: string; qrSvg: string } | null>(null);
  const [tfaCode, setTfaCode] = useState('');
  const [tfaDisableOpen, setTfaDisableOpen] = useState(false);
  const [tfaDisableCode, setTfaDisableCode] = useState('');
  const [tfaBackupCodes, setTfaBackupCodes] = useState<string[] | null>(null);
  const [tfaBusy, setTfaBusy] = useState(false);
  const [tfaErr, setTfaErr] = useState('');
  const [tfaCopied, setTfaCopied] = useState(false);
  const [showPwReset, setShowPwReset] = useState(false);

  // Passkeys
  const [passkeyPanelOpen, setPasskeyPanelOpen] = useState(false);
  const [passkeys, setPasskeys] = useState<Array<{ id: string; deviceName: string; createdAt: string }>>([]);
  const [passkeyBusy, setPasskeyBusy] = useState(false);

  // Profile tab
  const [profileAvatar, setProfileAvatar] = useState<string | null | undefined>(undefined);
  const [profileBio, setProfileBio] = useState('');
  const [profileInterests, setProfileInterests] = useState<string[]>([]);
  const [profileInterestInput, setProfileInterestInput] = useState('');
  const [profileWebsite, setProfileWebsite] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const avatarFileRef = useRef<HTMLInputElement>(null);

  // Privacy tab
  const [showRecentViews, setShowRecentViews] = useState(true);
  const [isPrivateProfile, setIsPrivateProfile] = useState(false);
  const [exportingData, setExportingData] = useState(false);

  // Danger zone (deactivate / delete)
  const [dangerBusy, setDangerBusy] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const accountSecRef = useRef<HTMLDivElement>(null);
  const securitySecRef = useRef<HTMLDivElement>(null);
  const statusSecRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !user) return;
    setTab(initialTab);
    setSearch('');
    setRevealEmail(false);
    setEditingField(null);
    setInlineErr('');
    setInlineUsername(user.username);
    setInlineDisplayName(user.displayName);
    setProfileAvatar(undefined);
    setProfileBio(user.bio || 'FPT 3 Da Nang · FTC Team #25152 — Robotics, STEM & Innovation');
    setProfileInterests(user.interests || []);
    setProfileWebsite(user.websiteUrl || '');
    setShowRecentViews(user.showRecentViews !== false);
    setIsPrivateProfile(Boolean(user.isPrivateProfile));
    setTfaPanelOpen(false);
    setPasskeyPanelOpen(false);
    setTfaSetup(null);
    setTfaErr('');
    apiClient
      .listPasskeys()
      .then((res) => setPasskeys(res.passkeys || []))
      .catch(() => {});
  }, [open, initialTab, user]);

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const navGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const match = (text: string) => !q || text.toLowerCase().includes(q);
    return {
      account: match(isVi ? 'tài khoản mật khẩu bảo mật 2fa passkey email uid' : 'account password security 2fa passkey email uid'),
      profile: match(isVi ? 'hồ sơ avatar ảnh đại diện tiểu sử bio liên kết' : 'profile avatar bio link interests'),
      privacy: match(isVi ? 'dữ liệu bảo mật quyền riêng tư xuất sao lưu' : 'data privacy export backup'),
      appearance: match(isVi ? 'hiển thị giao diện sáng tối ngôn ngữ tiếng việt english' : 'appearance theme dark light language'),
      help: match(isVi ? 'trợ giúp hỏi đáp faq hướng dẫn' : 'help faq support guide'),
    };
  }, [search, isVi]);

  if (!open || !user) return null;

  const displayCooldown = getCooldownInfo(user.displayNameChangedAt, DISPLAY_NAME_COOLDOWN_DAYS);
  const usernameCooldown = getCooldownInfo(user.usernameChangedAt, USERNAME_COOLDOWN_DAYS);

  const handleAddPasskey = async () => {
    if (!browserSupportsWebAuthn()) {
      pushToast({
        title: isVi ? 'Trình duyệt chưa hỗ trợ Passkey' : 'Browser does not support Passkeys',
        type: 'warning',
      });
      return;
    }
    setPasskeyBusy(true);
    try {
      const { options } = await apiClient.getPasskeyRegisterOptions();
      const attestation = await startRegistration({
        optionsJSON: options as PublicKeyCredentialCreationOptionsJSON,
      });
      const ua = navigator.userAgent;
      const deviceName = /iPhone|iPad/.test(ua)
        ? 'iPhone / iPad Passkey'
        : /Android/.test(ua)
          ? 'Android Passkey'
          : /Windows/.test(ua)
            ? 'Windows Hello Passkey'
            : /Mac/.test(ua)
              ? 'Mac Touch ID Passkey'
              : 'Device Passkey';
      const res = await apiClient.verifyPasskeyRegister(attestation, deviceName);
      setPasskeys((prev) => [...prev, res.passkey]);
      await refreshUser();
      pushToast({ title: isVi ? 'Đã thêm Passkey thành công!' : 'Passkey added!', type: 'success' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/abort|cancel|notallowed/i.test(msg)) {
        pushToast({ title: msg || (isVi ? 'Không thể thêm Passkey' : 'Failed to add Passkey'), type: 'error' });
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
      await refreshUser();
      pushToast({ title: isVi ? 'Đã xóa Passkey' : 'Passkey removed', type: 'info' });
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Lỗi xóa Passkey', type: 'error' });
    } finally {
      setPasskeyBusy(false);
    }
  };

  const tabTitles: Record<SettingsTabId, string> = {
    account: isVi ? 'Tài Khoản' : 'My Account',
    profile: isVi ? 'Hồ Sơ' : 'Profiles',
    privacy: isVi ? 'Dữ Liệu & Bảo Mật' : 'Data & Privacy',
    appearance: isVi ? 'Hiển Thị & Ngôn Ngữ' : 'Appearance & Language',
    help: isVi ? 'Trợ Giúp & Hỏi Đáp' : 'Help & FAQ',
  };

  const scrollAccountAnchor = (ref: React.RefObject<HTMLDivElement | null>) => {
    setTab('account');
    window.requestAnimationFrame(() => {
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const previewAvatar = profileAvatar === undefined ? user.avatarUrl : profileAvatar;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'Cài đặt tài khoản' : 'User Settings'}
      data-lenis-prevent
      data-lenis-prevent-wheel
      data-lenis-prevent-touch
      onClick={onClose}
      className="fixed inset-0 z-[120] grid place-items-center p-2 sm:p-5 overscroll-contain"
      style={{ background: 'rgba(2, 8, 18, 0.8)', backdropFilter: 'blur(12px)' }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        data-lenis-prevent
        data-lenis-prevent-wheel
        data-lenis-prevent-touch
        className="w-full max-w-[960px] h-[min(88dvh,720px)] rounded-2xl border overflow-hidden flex flex-col md:flex-row shadow-2xl"
        style={{
          background: 'var(--bg)',
          borderColor: 'var(--line-strong)',
          boxShadow: '0 32px 80px -16px rgba(0,0,0,0.85)',
        }}
      >
        {/* LEFT SIDEBAR (Discord-style) */}
        <aside
          className="md:w-[252px] shrink-0 border-b md:border-b-0 md:border-r flex flex-col min-h-0"
          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
        >
          {/* User Profile Mini-Card */}
          <div className="p-3.5 flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-full grid place-items-center text-sm font-bold border shrink-0 overflow-hidden"
              style={{ background: 'var(--accent-soft)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            >
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                user.displayName.slice(0, 1).toUpperCase()
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold truncate" style={{ color: 'var(--fg)' }}>
                  {user.displayName}
                </span>
                {(user.isOwner || user.role === 'admin') && (
                  <span
                    className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase shrink-0"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {user.isOwner ? 'OWNER' : 'ADMIN'}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setTab('profile')}
                className="text-xs border-0 bg-transparent p-0 cursor-pointer flex items-center gap-1 hover:underline"
                style={{ color: 'var(--fg-faint)' }}
              >
                <span>{isVi ? 'Sửa Hồ Sơ' : 'Edit Profile'}</span>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="md:hidden w-8 h-8 rounded-full border grid place-items-center text-xs cursor-pointer"
              style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}
            >
              ✕
            </button>
          </div>

          {/* Search box */}
          <div className="px-3 pb-3 hidden md:block">
            <div
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs"
              style={{ background: 'var(--bg)', borderColor: 'var(--line-strong)', color: 'var(--fg-faint)' }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isVi ? 'Tìm kiếm' : 'Search'}
                className="w-full bg-transparent border-0 outline-none text-xs"
                style={{ color: 'var(--fg)' }}
              />
            </div>
          </div>

          {/* Sidebar Nav Items */}
          <nav
            data-lenis-prevent
            onWheel={(e) => e.stopPropagation()}
            className="px-2.5 pb-2.5 flex md:flex-col gap-1 overflow-x-auto md:overflow-y-auto md:flex-1 min-h-0 overscroll-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          >
            {navGroups.account && (
              <div className="shrink-0 md:shrink space-y-0.5">
                <button
                  type="button"
                  onClick={() => setTab('account')}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold border-0 cursor-pointer transition text-left"
                  style={{
                    background: tab === 'account' ? 'var(--accent-soft)' : 'transparent',
                    color: tab === 'account' ? 'var(--fg)' : 'var(--fg-muted)',
                  }}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="8" r="4" />
                    <path d="M4 20c1.2-4 4.2-6 8-6s6.8 2 8 6" />
                  </svg>
                  <span>{isVi ? 'Tài Khoản' : 'My Account'}</span>
                </button>
                {tab === 'account' && (
                  <div className="hidden md:block ml-5 pl-3 border-l space-y-0.5 py-1" style={{ borderColor: 'var(--line-strong)' }}>
                    {[
                      { label: isVi ? 'Thông Tin Tài Khoản' : 'Account Info', ref: accountSecRef },
                      { label: isVi ? 'Mật Khẩu & Bảo Mật' : 'Password & Security', ref: securitySecRef },
                      { label: isVi ? 'Trạng Thái Tài Khoản' : 'Account Standing', ref: statusSecRef },
                    ].map((sub) => (
                      <button
                        key={sub.label}
                        type="button"
                        onClick={() => scrollAccountAnchor(sub.ref)}
                        className="w-full text-left px-2 py-1.5 rounded-md text-xs border-0 bg-transparent cursor-pointer transition hover:brightness-125"
                        style={{ color: 'var(--fg-faint)' }}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {navGroups.profile && (
              <button
                type="button"
                onClick={() => setTab('profile')}
                className="shrink-0 md:shrink w-auto md:w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold border-0 cursor-pointer transition text-left"
                style={{
                  background: tab === 'profile' ? 'var(--accent-soft)' : 'transparent',
                  color: tab === 'profile' ? 'var(--fg)' : 'var(--fg-muted)',
                }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="4" width="18" height="16" rx="3" />
                  <circle cx="9" cy="10" r="2" />
                  <path d="M15 9h3M15 13h3M7 16c.8-1.5 2-2 4-2" />
                </svg>
                <span>{isVi ? 'Hồ Sơ' : 'Profiles'}</span>
              </button>
            )}

            {navGroups.privacy && (
              <button
                type="button"
                onClick={() => setTab('privacy')}
                className="shrink-0 md:shrink w-auto md:w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold border-0 cursor-pointer transition text-left"
                style={{
                  background: tab === 'privacy' ? 'var(--accent-soft)' : 'transparent',
                  color: tab === 'privacy' ? 'var(--fg)' : 'var(--fg-muted)',
                }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                </svg>
                <span>{isVi ? 'Dữ Liệu & Bảo Mật' : 'Data & Privacy'}</span>
              </button>
            )}

            <div className="hidden md:block my-2 border-t" style={{ borderColor: 'var(--line)' }} />
            <div className="hidden md:block px-3 pb-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--fg-faint)' }}>
              {isVi ? 'Trải Nghiệm' : 'Experience'}
            </div>

            {navGroups.appearance && (
              <button
                type="button"
                onClick={() => setTab('appearance')}
                className="shrink-0 md:shrink w-auto md:w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold border-0 cursor-pointer transition text-left"
                style={{
                  background: tab === 'appearance' ? 'var(--accent-soft)' : 'transparent',
                  color: tab === 'appearance' ? 'var(--fg)' : 'var(--fg-muted)',
                }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                </svg>
                <span>{isVi ? 'Hiển Thị' : 'Appearance'}</span>
              </button>
            )}

            {navGroups.help && (
              <button
                type="button"
                onClick={() => setTab('help')}
                className="shrink-0 md:shrink w-auto md:w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold border-0 cursor-pointer transition text-left"
                style={{
                  background: tab === 'help' ? 'var(--accent-soft)' : 'transparent',
                  color: tab === 'help' ? 'var(--fg)' : 'var(--fg-muted)',
                }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.4-1.2 1-1.2 1.8M12 17h.01" />
                </svg>
                <span>{isVi ? 'Trợ Giúp' : 'Help'}</span>
              </button>
            )}
          </nav>

          {/* Bottom Sign Out */}
          <div className="hidden md:block p-2.5 border-t" style={{ borderColor: 'var(--line)' }}>
            <button
              type="button"
              onClick={() => {
                onClose();
                void signOut();
                pushToast({ title: isVi ? 'Đã đăng xuất' : 'Signed out', type: 'info' });
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold border-0 bg-transparent cursor-pointer transition hover:bg-red-500/10"
              style={{ color: '#f87171' }}
            >
              <span>{isVi ? 'Đăng Xuất' : 'Log Out'}</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
              </svg>
            </button>
          </div>
        </aside>

        {/* RIGHT MAIN CONTENT */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Top Header */}
          <div
            className="px-6 py-4 border-b flex items-center justify-between shrink-0"
            style={{ borderColor: 'var(--line)' }}
          >
            <h2 className="text-base font-bold m-0" style={{ color: 'var(--fg)' }}>
              {tabTitles[tab]}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-mono cursor-pointer transition hover:brightness-125"
              style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg-faint)' }}
            >
              <span>ESC</span>
              <span>✕</span>
            </button>
          </div>

          {/* Scrollable Body */}
          <div
            data-lenis-prevent
            data-lenis-prevent-wheel
            data-lenis-prevent-touch
            onWheel={(e) => e.stopPropagation()}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-8 py-6 space-y-8 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            {/* ==================== TAB 1: ACCOUNT ==================== */}
            {tab === 'account' && (
              <>
                {/* Thông Tin Tài Khoản */}
                <section ref={accountSecRef} className="space-y-4">
                  <h3 className="text-lg font-bold m-0" style={{ color: 'var(--fg)' }}>
                    {isVi ? 'Thông Tin Tài Khoản' : 'Account Information'}
                  </h3>

                  <div className="space-y-4">
                    {/* Row: Username */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-sm font-medium" style={{ color: 'var(--fg-muted)' }}>
                          {isVi ? 'Tên đăng nhập' : 'Username'}
                        </span>
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-sm font-mono truncate" style={{ color: 'var(--fg)' }}>
                            {user.username}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingField(editingField === 'username' ? null : 'username');
                              setInlineUsername(user.username);
                              setInlineErr('');
                            }}
                            className="px-3.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer shrink-0 transition hover:brightness-125"
                            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                          >
                            {editingField === 'username' ? (isVi ? 'Đóng' : 'Close') : isVi ? 'Chỉnh sửa' : 'Edit'}
                          </button>
                        </div>
                      </div>

                      {editingField === 'username' && (
                        <div
                          className="rounded-xl border p-3.5 space-y-2.5"
                          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span style={{ color: 'var(--fg-muted)' }}>{isVi ? 'Username mới' : 'New username'}</span>
                            <span style={{ color: usernameCooldown.locked ? '#f59e0b' : 'var(--fg-faint)' }}>
                              {usernameCooldown.locked
                                ? isVi
                                  ? `Còn ${usernameCooldown.daysLeft} ngày (sau ${usernameCooldown.unlockDateStr})`
                                  : `${usernameCooldown.daysLeft}d left`
                                : isVi
                                  ? 'Giới hạn 3 tháng/lần (90 ngày)'
                                  : 'Once every 90 days'}
                            </span>
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              disabled={usernameCooldown.locked}
                              value={inlineUsername}
                              onChange={(e) =>
                                setInlineUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))
                              }
                              maxLength={32}
                              className="flex-1 px-3 py-2 rounded-lg border text-sm font-mono outline-none disabled:opacity-50"
                              style={{ background: 'var(--bg)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                            />
                            <button
                              type="button"
                              disabled={inlineBusy || usernameCooldown.locked || !inlineUsername.trim()}
                              onClick={async () => {
                                setInlineBusy(true);
                                setInlineErr('');
                                const res = await updateUserProfile({ username: inlineUsername.trim() });
                                setInlineBusy(false);
                                if (!res.ok) {
                                  setInlineErr(res.error || 'Không thể đổi username.');
                                  return;
                                }
                                setEditingField(null);
                                pushToast({ title: isVi ? 'Đã cập nhật tên đăng nhập!' : 'Username updated!', type: 'success' });
                              }}
                              className="px-4 py-2 rounded-lg border-0 text-xs font-bold cursor-pointer disabled:opacity-50"
                              style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                            >
                              {inlineBusy ? '...' : isVi ? 'Lưu' : 'Save'}
                            </button>
                          </div>
                          {inlineErr && <p className="text-xs m-0" style={{ color: '#f87171' }}>{inlineErr}</p>}
                        </div>
                      )}
                    </div>

                    {/* Row: Display Name */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-sm font-medium" style={{ color: 'var(--fg-muted)' }}>
                          {isVi ? 'Tên hiển thị' : 'Display Name'}
                        </span>
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-sm truncate" style={{ color: 'var(--fg)' }}>
                            {user.displayName}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingField(editingField === 'displayName' ? null : 'displayName');
                              setInlineDisplayName(user.displayName);
                              setInlineErr('');
                            }}
                            className="px-3.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer shrink-0 transition hover:brightness-125"
                            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                          >
                            {editingField === 'displayName' ? (isVi ? 'Đóng' : 'Close') : isVi ? 'Chỉnh sửa' : 'Edit'}
                          </button>
                        </div>
                      </div>

                      {editingField === 'displayName' && (
                        <div
                          className="rounded-xl border p-3.5 space-y-2.5"
                          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span style={{ color: 'var(--fg-muted)' }}>{isVi ? 'Tên hiển thị mới' : 'New display name'}</span>
                            <span style={{ color: displayCooldown.locked ? '#f59e0b' : 'var(--fg-faint)' }}>
                              {displayCooldown.locked
                                ? isVi
                                  ? `Còn ${displayCooldown.daysLeft} ngày (sau ${displayCooldown.unlockDateStr})`
                                  : `${displayCooldown.daysLeft}d left`
                                : isVi
                                  ? 'Giới hạn 7 ngày/lần'
                                  : 'Once every 7 days'}
                            </span>
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              disabled={displayCooldown.locked}
                              value={inlineDisplayName}
                              onChange={(e) => setInlineDisplayName(e.target.value)}
                              maxLength={48}
                              className="flex-1 px-3 py-2 rounded-lg border text-sm outline-none disabled:opacity-50"
                              style={{ background: 'var(--bg)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                            />
                            <button
                              type="button"
                              disabled={inlineBusy || displayCooldown.locked || !inlineDisplayName.trim()}
                              onClick={async () => {
                                setInlineBusy(true);
                                setInlineErr('');
                                const res = await updateUserProfile({ displayName: inlineDisplayName.trim() });
                                setInlineBusy(false);
                                if (!res.ok) {
                                  setInlineErr(res.error || 'Không thể đổi tên hiển thị.');
                                  return;
                                }
                                setEditingField(null);
                                pushToast({ title: isVi ? 'Đã cập nhật tên hiển thị!' : 'Display name updated!', type: 'success' });
                              }}
                              className="px-4 py-2 rounded-lg border-0 text-xs font-bold cursor-pointer disabled:opacity-50"
                              style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                            >
                              {inlineBusy ? '...' : isVi ? 'Lưu' : 'Save'}
                            </button>
                          </div>
                          {inlineErr && <p className="text-xs m-0" style={{ color: '#f87171' }}>{inlineErr}</p>}
                        </div>
                      )}
                    </div>

                    {/* Row: Email (masked with blue "Hiển thị" toggle!) */}
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-sm font-medium" style={{ color: 'var(--fg-muted)' }}>
                        Email
                      </span>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-sm font-mono truncate" style={{ color: 'var(--fg)' }}>
                          {revealEmail ? user.email || '—' : maskEmail(user.email)}
                        </span>
                        {user.email && (
                          <button
                            type="button"
                            onClick={() => setRevealEmail((v) => !v)}
                            className="text-xs font-semibold border-0 bg-transparent p-0 cursor-pointer hover:underline shrink-0"
                            style={{ color: '#60a5fa' }}
                          >
                            {revealEmail ? (isVi ? 'Ẩn' : 'Hide') : isVi ? 'Hiển thị' : 'Reveal'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Row: Locked UID */}
                    {user.uid && (
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-sm font-medium flex items-center gap-1.5" style={{ color: 'var(--fg-muted)' }}>
                          <span>{isVi ? 'UID Tài Khoản' : 'Account UID'}</span>
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                            <rect x="3" y="11" width="18" height="11" rx="2" />
                            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                          </svg>
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-mono" style={{ color: 'var(--fg)' }}>
                            {user.uid}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(user.uid!).catch(() => {});
                              pushToast({ title: `Đã sao chép UID ${user.uid}`, type: 'info' });
                            }}
                            className="px-3.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition hover:brightness-125"
                            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                          >
                            {isVi ? 'Sao chép' : 'Copy'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </section>

                <hr className="border-0 border-t m-0" style={{ borderColor: 'var(--line)' }} />

                {/* Mật Khẩu & Bảo Mật */}
                <section ref={securitySecRef} className="space-y-4">
                  <h3 className="text-lg font-bold m-0" style={{ color: 'var(--fg)' }}>
                    {isVi ? 'Mật Khẩu & Bảo Mật' : 'Password & Security'}
                  </h3>

                  <div className="space-y-4">
                    {/* Row: Password */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-sm font-medium" style={{ color: 'var(--fg-muted)' }}>
                          {isVi ? 'Mật khẩu' : 'Password'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingField(editingField === 'password' ? null : 'password');
                            setInlineErr('');
                          }}
                          className="px-3.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition hover:brightness-125"
                          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                        >
                          {editingField === 'password' ? (isVi ? 'Đóng' : 'Close') : isVi ? 'Chỉnh sửa' : 'Edit'}
                        </button>
                      </div>

                      {editingField === 'password' && !showPwReset && (
                        <form
                          className="rounded-xl border p-4 space-y-3"
                          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                          onSubmit={async (e) => {
                            e.preventDefault();
                            setInlineErr('');
                            if (curPw.length < 4) {
                              setInlineErr(isVi ? 'Vui lòng nhập mật khẩu hiện tại.' : 'Enter current password.');
                              return;
                            }
                            if (newPw.length < 8 || !/\d/.test(newPw) || !/[^A-Za-z0-9\s]/.test(newPw)) {
                              setInlineErr(
                                isVi
                                  ? 'Mật khẩu mới cần 8+ ký tự, 1 chữ số và 1 ký tự đặc biệt.'
                                  : 'New password needs 8+ chars, 1 digit, and 1 symbol.'
                              );
                              return;
                            }
                            if (newPw !== confirmPw) {
                              setInlineErr(isVi ? 'Mật khẩu xác nhận không khớp.' : 'Passwords do not match.');
                              return;
                            }
                            setInlineBusy(true);
                            try {
                              await apiClient.changePassword({ currentPassword: curPw, newPassword: newPw });
                              setCurPw('');
                              setNewPw('');
                              setConfirmPw('');
                              setEditingField(null);
                              pushToast({ title: isVi ? 'Đổi mật khẩu thành công!' : 'Password changed!', type: 'success' });
                            } catch (err) {
                              setInlineErr(err instanceof ApiError ? err.message : 'Không thể đổi mật khẩu.');
                            } finally {
                              setInlineBusy(false);
                            }
                          }}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold" style={{ color: 'var(--fg)' }}>
                              {isVi ? 'Đổi mật khẩu tài khoản' : 'Update password'}
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowPw((v) => !v)}
                              className="text-xs border-0 bg-transparent p-0 cursor-pointer underline"
                              style={{ color: 'var(--accent)' }}
                            >
                              {showPw ? (isVi ? 'Ẩn' : 'Hide') : isVi ? 'Hiện' : 'Show'}
                            </button>
                          </div>
                          <input
                            type={showPw ? 'text' : 'password'}
                            value={curPw}
                            onChange={(e) => setCurPw(e.target.value)}
                            placeholder={isVi ? 'Mật khẩu hiện tại' : 'Current password'}
                            className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                            style={{ background: 'var(--bg)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                          />
                          <input
                            type={showPw ? 'text' : 'password'}
                            value={newPw}
                            onChange={(e) => setNewPw(e.target.value)}
                            placeholder={isVi ? 'Mật khẩu mới (8+ ký tự, 1 số, 1 ký tự đặc biệt)' : 'New password'}
                            className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                            style={{ background: 'var(--bg)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                          />
                          <input
                            type={showPw ? 'text' : 'password'}
                            value={confirmPw}
                            onChange={(e) => setConfirmPw(e.target.value)}
                            placeholder={isVi ? 'Xác nhận mật khẩu mới' : 'Confirm new password'}
                            className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                            style={{ background: 'var(--bg)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                          />
                          {inlineErr && <p className="text-xs m-0" style={{ color: '#f87171' }}>{inlineErr}</p>}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setShowPwReset(true)}
                              className="text-xs font-semibold border-0 bg-transparent p-0 cursor-pointer hover:underline"
                              style={{ color: 'var(--accent)' }}
                            >
                              {isVi ? 'Quên mật khẩu hiện tại?' : 'Forgot current password?'}
                            </button>
                            <button
                              type="submit"
                              disabled={inlineBusy}
                              className="px-4 py-1.5 rounded-lg border-0 text-xs font-bold cursor-pointer disabled:opacity-50"
                              style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                            >
                              {inlineBusy ? '...' : isVi ? 'Cập nhật mật khẩu' : 'Update password'}
                            </button>
                          </div>
                        </form>
                      )}
                      {editingField === 'password' && showPwReset && (
                        <div
                          className="rounded-xl border p-4"
                          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                        >
                          <PasswordResetPanel
                            isVi={isVi}
                            initialEmail={user.email || ''}
                            onBack={() => setShowPwReset(false)}
                          />
                        </div>
                      )}
                    </div>

                    {/* Row: Xác Thực Đa Nhân Tố (2FA) */}
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => setTfaPanelOpen((v) => !v)}
                        className="w-full flex items-center justify-between gap-4 py-1 border-0 bg-transparent cursor-pointer text-left"
                      >
                        <span className="text-sm font-medium" style={{ color: 'var(--fg-muted)' }}>
                          {isVi ? 'Xác Thực Đa Nhân Tố' : 'Multi-Factor Authentication (2FA)'}
                        </span>
                        <span className="flex items-center gap-2 text-sm font-medium" style={{ color: user.totpEnabled ? '#4ade80' : 'var(--fg-faint)' }}>
                          <span>{user.totpEnabled ? (isVi ? 'Mở' : 'On') : isVi ? 'Tắt' : 'Off'}</span>
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            style={{ transform: tfaPanelOpen ? 'rotate(90deg)' : 'none', transition: 'transform 160ms' }}
                          >
                            <path d="m9 18 6-6-6-6" />
                          </svg>
                        </span>
                      </button>

                      {tfaPanelOpen && (
                        <div
                          className="rounded-xl border p-4 space-y-3"
                          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                              {user.totpEnabled
                                ? isVi
                                  ? `Đang bật Google Authenticator · Còn ${user.totpBackupCodesLeft ?? 0} mã dự phòng.`
                                  : `Authenticator active · ${user.totpBackupCodesLeft ?? 0} backup codes left.`
                                : isVi
                                  ? 'Quét mã QR bằng Google Authenticator, Authy hoặc Apple Passwords.'
                                  : 'Scan QR using Google Authenticator, Authy, or Apple Passwords.'}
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
                                className="px-3.5 py-1.5 rounded-lg border-0 text-xs font-bold cursor-pointer"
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
                                className="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer"
                                style={{ borderColor: 'rgba(239,68,68,0.45)', color: '#f87171', background: 'transparent' }}
                              >
                                {isVi ? 'Tắt 2FA' : 'Disable 2FA'}
                              </button>
                            )}
                          </div>

                          {tfaSetup && !user.totpEnabled && (
                            <div className="space-y-4 pt-3 border-t" style={{ borderColor: 'var(--line)' }}>
                              {/* Lucian #478 Animated QR Scanner Card */}
                              <div className="f3-u478-c">
                                <div className="f3-u478-q">
                                  <div
                                    className="f3-u478-q-svg"
                                    dangerouslySetInnerHTML={{ __html: tfaSetup.qrSvg }}
                                  />
                                  <span className="f3-u478-br" aria-hidden="true">
                                    <i />
                                    <i />
                                    <i />
                                    <i />
                                  </span>
                                  <span className="f3-u478-sc" aria-hidden="true">
                                    <i />
                                  </span>
                                </div>
                                <p className="f3-u478-u" title={tfaSetup.secret}>
                                  {tfaSetup.secret}
                                </p>
                                <button
                                  type="button"
                                  className={`f3-u478-cp${tfaCopied ? ' is-ok' : ''}`}
                                  onClick={() => {
                                    navigator.clipboard?.writeText(tfaSetup.secret).catch(() => {});
                                    setTfaCopied(true);
                                    pushToast({ title: isVi ? 'Đã sao chép khóa 2FA' : 'Copied 2FA key', type: 'success' });
                                    window.setTimeout(() => setTfaCopied(false), 2200);
                                  }}
                                >
                                  <span>
                                    <svg viewBox="0 0 24 24" aria-hidden="true">
                                      <path d="M10 14a4.2 4.2 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1 1" />
                                      <path d="M14 10a4.2 4.2 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1-1" />
                                    </svg>
                                    {isVi ? 'Chép khóa 2FA' : 'Copy 2FA key'}
                                  </span>
                                  <span aria-hidden="true">
                                    <svg className="ck" viewBox="0 0 24 24">
                                      <path d="m5 12.5 4.5 4.5L19 7.5" />
                                    </svg>
                                    {isVi ? 'Đã sao chép' : 'Copied'}
                                  </span>
                                </button>
                              </div>
                              <div className="space-y-2.5 pt-1">
                                <p className="text-[11px] font-semibold text-center" style={{ color: 'var(--fg-muted)' }}>
                                  {isVi ? 'Nhập mã 6 số từ ứng dụng xác thực để bật 2FA' : 'Enter the 6-digit code from your authenticator app'}
                                </p>
                                <TwoFactorCodeInput
                                  value={tfaCode}
                                  onChange={(next) => {
                                    setTfaCode(next);
                                    if (tfaErr) setTfaErr('');
                                  }}
                                  status={tfaBusy ? 'checking' : tfaErr ? 'bad' : 'idle'}
                                  statusText={tfaBusy ? (isVi ? 'Đang kiểm tra mã…' : 'Checking code…') : tfaErr || undefined}
                                  disabled={tfaBusy}
                                  showIcon={false}
                                  ariaLabel={isVi ? 'Mã 2FA 6 số' : '6-digit 2FA code'}
                                />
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
                                      pushToast({ title: isVi ? 'Đã bật 2FA!' : '2FA enabled!', type: 'success' });
                                    } catch (err) {
                                      setTfaErr(err instanceof Error ? err.message : 'Mã không chính xác.');
                                    } finally {
                                      setTfaBusy(false);
                                    }
                                  }}
                                  className="w-full py-2.5 rounded-xl border-0 text-xs font-bold cursor-pointer disabled:opacity-50"
                                  style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                                >
                                  {tfaBusy ? '...' : isVi ? 'Xác nhận bật 2FA' : 'Confirm & Enable 2FA'}
                                </button>
                              </div>
                            </div>
                          )}

                          {tfaBackupCodes && tfaBackupCodes.length > 0 && (
                            <div className="rounded-lg border p-3 space-y-2" style={{ background: 'var(--bg)', borderColor: 'var(--accent)' }}>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold" style={{ color: 'var(--fg)' }}>
                                  {isVi ? '8 Mã dự phòng một lần (Lưu lại ngay!)' : '8 One-time Backup Codes'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(tfaBackupCodes.join('\n')).catch(() => {});
                                    pushToast({ title: isVi ? 'Đã sao chép 8 mã dự phòng' : 'Copied backup codes', type: 'success' });
                                  }}
                                  className="px-2.5 py-1 rounded text-[11px] font-bold border-0 cursor-pointer"
                                  style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                                >
                                  {isVi ? 'Chép tất cả' : 'Copy all'}
                                </button>
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono text-xs">
                                {tfaBackupCodes.map((c) => (
                                  <div key={c} className="px-2 py-1 rounded border text-center" style={{ borderColor: 'var(--line)', color: 'var(--fg)' }}>
                                    {c}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {tfaDisableOpen && user.totpEnabled && (
                            <div className="flex flex-wrap gap-2 pt-2 border-t" style={{ borderColor: 'var(--line)' }}>
                              <input
                                type="text"
                                maxLength={16}
                                value={tfaDisableCode}
                                onChange={(e) => setTfaDisableCode(e.target.value.toUpperCase())}
                                placeholder={isVi ? 'Nhập mã 6 số hoặc mã dự phòng' : 'Enter 6-digit or backup code'}
                                className="flex-1 min-w-[160px] px-3 py-2 rounded-lg border text-xs font-mono outline-none"
                                style={{ background: 'var(--bg)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                              />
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
                                    pushToast({ title: isVi ? 'Đã tắt 2FA' : '2FA disabled', type: 'info' });
                                  } catch (err) {
                                    setTfaErr(err instanceof Error ? err.message : 'Mã không đúng.');
                                  } finally {
                                    setTfaBusy(false);
                                  }
                                }}
                                className="px-3.5 py-2 rounded-lg border text-xs font-bold cursor-pointer"
                                style={{ borderColor: 'rgba(239,68,68,0.5)', background: 'rgba(239,68,68,0.16)', color: '#f87171' }}
                              >
                                {isVi ? 'Xác nhận tắt' : 'Confirm disable'}
                              </button>
                            </div>
                          )}

                          {tfaErr && <p className="text-xs m-0" style={{ color: '#f87171' }}>{tfaErr}</p>}
                        </div>
                      )}
                    </div>

                    {/* Row: Passkey & Thiết Bị Đã Đăng Nhập */}
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => setPasskeyPanelOpen((v) => !v)}
                        className="w-full flex items-center justify-between gap-4 py-1 border-0 bg-transparent cursor-pointer text-left"
                      >
                        <span className="text-sm font-medium" style={{ color: 'var(--fg-muted)' }}>
                          {isVi ? 'Thiết Bị Passkey Đã Liên Kết' : 'Linked Passkey Devices'}
                        </span>
                        <span className="flex items-center gap-2 text-sm font-medium" style={{ color: 'var(--fg-faint)' }}>
                          <span>
                            {passkeys.length} {isVi ? 'thiết bị' : 'devices'}
                          </span>
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            style={{ transform: passkeyPanelOpen ? 'rotate(90deg)' : 'none', transition: 'transform 160ms' }}
                          >
                            <path d="m9 18 6-6-6-6" />
                          </svg>
                        </span>
                      </button>

                      {passkeyPanelOpen && (
                        <div
                          className="rounded-xl border p-4 space-y-3"
                          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                              {isVi ? 'Đăng nhập nhanh bằng Face ID / Touch ID / Windows Hello.' : 'Passwordless biometric sign-in.'}
                            </span>
                            <button
                              type="button"
                              disabled={passkeyBusy}
                              onClick={() => void handleAddPasskey()}
                              className="px-3.5 py-1.5 rounded-lg border-0 text-xs font-bold cursor-pointer shrink-0"
                              style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                            >
                              {passkeyBusy ? '...' : isVi ? '+ Thêm Passkey' : '+ Add Passkey'}
                            </button>
                          </div>
                          {passkeys.length > 0 && (
                            <div className="space-y-1.5">
                              {passkeys.map((pk) => (
                                <div
                                  key={pk.id}
                                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs"
                                  style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
                                >
                                  <div>
                                    <div className="font-semibold" style={{ color: 'var(--fg)' }}>{pk.deviceName}</div>
                                    <div className="text-[10px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                                      {new Date(pk.createdAt).toLocaleDateString('vi-VN')}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={passkeyBusy}
                                    onClick={() => void handleRemovePasskey(pk.id)}
                                    className="px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer"
                                    style={{ borderColor: 'rgba(239,68,68,0.4)', color: '#f87171', background: 'transparent' }}
                                  >
                                    {isVi ? 'Xóa' : 'Remove'}
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                <hr className="border-0 border-t m-0" style={{ borderColor: 'var(--line)' }} />

                {/* Trạng Thái Tài Khoản */}
                <section ref={statusSecRef} className="space-y-4">
                  <h3 className="text-lg font-bold m-0" style={{ color: 'var(--fg)' }}>
                    {isVi ? 'Trạng thái tài khoản' : 'Account Standing'}
                  </h3>

                  <div
                    className="rounded-xl border p-4 flex items-center justify-between gap-4"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                  >
                    <div className="space-y-1">
                      <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                        {isVi ? 'Trạng thái hoạt động tốt' : 'All good'}
                      </div>
                      <p className="text-xs m-0" style={{ color: 'var(--fg-faint)' }}>
                        {isVi
                          ? `Vai trò: ${user.isOwner ? 'Owner Toàn Trang' : user.role === 'admin' ? 'Admin Cộng Đồng' : 'Thành viên F3DN #25152'} · ${user.totpEnabled ? 'Đã bật 2FA' : 'Khuyên bật 2FA để tăng bảo mật'}.`
                          : `Role: ${user.isOwner ? 'Website Owner' : user.role === 'admin' ? 'Community Admin' : 'F3DN #25152 Member'}.`}
                      </p>
                    </div>
                    <span
                      className="px-3 py-1 rounded-full text-xs font-bold shrink-0"
                      style={{ background: 'rgba(34,197,94,0.16)', color: '#4ade80' }}
                    >
                      {isVi ? 'Hoạt động' : 'Active'}
                    </span>
                  </div>
                </section>

                <hr className="border-0 border-t m-0" style={{ borderColor: 'var(--line)' }} />

                {/* Vô hiệu hóa & Đóng tài khoản (exact layout of Screenshot 2) */}
                <section className="space-y-5 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-0.5">
                      <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                        {isVi ? 'Vô hiệu hóa tài khoản của bạn' : 'Disable your account'}
                      </div>
                      <p className="text-xs m-0" style={{ color: 'var(--fg-faint)' }}>
                        {isVi ? 'Vô hiệu hóa tạm thời tài khoản của bạn.' : 'Temporarily disable your account.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={dangerBusy}
                      onClick={async () => {
                        if (!window.confirm(isVi ? 'Tạm vô hiệu hóa tài khoản và đăng xuất?' : 'Temporarily disable and log out?')) return;
                        setDangerBusy(true);
                        try {
                          await apiClient.deactivateAccount();
                          onClose();
                          await signOut();
                          pushToast({ title: isVi ? 'Đã tạm vô hiệu hóa tài khoản' : 'Account disabled', type: 'info' });
                        } catch (err) {
                          pushToast({ title: err instanceof Error ? err.message : 'Không thể vô hiệu hóa.', type: 'error' });
                        } finally {
                          setDangerBusy(false);
                        }
                      }}
                      className="px-4 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition hover:bg-red-500/10 disabled:opacity-50"
                      style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: '#f87171' }}
                    >
                      {isVi ? 'Vô Hiệu Hóa Tài Khoản' : 'Disable Account'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-0.5">
                      <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                        {isVi ? 'Đóng tài khoản của bạn' : 'Delete your account'}
                      </div>
                      <p className="text-xs m-0" style={{ color: 'var(--fg-faint)' }}>
                        {isVi ? 'Đóng vĩnh viễn tài khoản của bạn.' : 'Permanently delete your account.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={dangerBusy}
                      onClick={async () => {
                        const typed = window.prompt(
                          isVi
                            ? `Nhập chính xác "${user.username}" để xác nhận XÓA VĨNH VIỄN tài khoản:`
                            : `Type "${user.username}" to permanently delete your account:`
                        );
                        if (typed !== user.username) return;
                        setDangerBusy(true);
                        try {
                          await apiClient.deleteOwnAccount();
                          onClose();
                          await signOut();
                          pushToast({ title: isVi ? 'Đã xóa vĩnh viễn tài khoản' : 'Account deleted permanently', type: 'info' });
                        } catch (err) {
                          pushToast({ title: err instanceof Error ? err.message : 'Không thể xóa tài khoản.', type: 'error' });
                        } finally {
                          setDangerBusy(false);
                        }
                      }}
                      className="px-4 py-2 rounded-lg border-0 text-xs font-bold cursor-pointer transition hover:brightness-110 disabled:opacity-50"
                      style={{ background: '#dc2626', color: '#ffffff' }}
                    >
                      {isVi ? 'Xóa Tài Khoản' : 'Delete Account'}
                    </button>
                  </div>
                </section>
              </>
            )}

            {/* ==================== TAB 2: PROFILE ==================== */}
            {tab === 'profile' && (
              <form
                className="space-y-5 max-w-xl"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSavingProfile(true);
                  const res = await updateUserProfile({
                    bio: profileBio.trim(),
                    interests: profileInterests,
                    websiteUrl: profileWebsite.trim(),
                    ...(profileAvatar !== undefined ? { avatarUrl: profileAvatar } : {}),
                  });
                  setSavingProfile(false);
                  if (!res.ok) {
                    pushToast({ title: res.error || 'Không thể lưu hồ sơ', type: 'error' });
                    return;
                  }
                  setProfileAvatar(undefined);
                  pushToast({ title: isVi ? 'Đã lưu hồ sơ!' : 'Profile saved!', type: 'success' });
                }}
              >
                <div className="flex items-center gap-4">
                  <div
                    className="w-16 h-16 rounded-full grid place-items-center text-xl font-bold border shrink-0 overflow-hidden"
                    style={{ background: 'var(--accent-soft)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                  >
                    {previewAvatar ? (
                      <img src={previewAvatar} alt="Avatar" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    ) : (
                      user.displayName.slice(0, 1).toUpperCase()
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={avatarFileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        try {
                          const compressed = await compressAvatarFile(file);
                          setProfileAvatar(compressed);
                        } catch (err) {
                          pushToast({ title: err instanceof Error ? err.message : 'Lỗi tải ảnh', type: 'error' });
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => avatarFileRef.current?.click()}
                      className="px-3.5 py-2 rounded-lg border-0 text-xs font-bold cursor-pointer"
                      style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                    >
                      {isVi ? 'Đổi Ảnh Đại Diện' : 'Change Avatar'}
                    </button>
                    {previewAvatar && (
                      <button
                        type="button"
                        onClick={() => setProfileAvatar(null)}
                        className="px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer"
                        style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}
                      >
                        {isVi ? 'Xoá ảnh' : 'Remove'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider block" style={{ color: 'var(--fg-faint)' }}>
                    {isVi ? 'Tiểu sử (Bio)' : 'About Me'}
                  </label>
                  <textarea
                    rows={3}
                    maxLength={240}
                    value={profileBio}
                    onChange={(e) => setProfileBio(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none resize-none"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider block" style={{ color: 'var(--fg-faint)' }}>
                    {isVi ? 'Mối quan tâm' : 'Interests'}
                  </label>
                  {profileInterests.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pb-1">
                      {profileInterests.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium"
                          style={{ background: 'var(--accent-soft)', color: 'var(--fg)' }}
                        >
                          #{tag}
                          <button
                            type="button"
                            onClick={() => setProfileInterests((prev) => prev.filter((x) => x !== tag))}
                            className="border-0 bg-transparent cursor-pointer text-xs leading-none"
                            style={{ color: 'var(--fg-faint)' }}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <input
                    type="text"
                    value={profileInterestInput}
                    onChange={(e) => setProfileInterestInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        const v = profileInterestInput.trim().slice(0, 28);
                        if (v && !profileInterests.includes(v) && profileInterests.length < 8) {
                          setProfileInterests((prev) => [...prev, v]);
                        }
                        setProfileInterestInput('');
                      }
                    }}
                    placeholder={isVi ? 'Nhập tag rồi nhấn Enter (FTC, CAD, AI...)' : 'Type tag & press Enter...'}
                    className="w-full px-3.5 py-2 rounded-xl border text-sm outline-none"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider block" style={{ color: 'var(--fg-faint)' }}>
                    {isVi ? 'Liên kết cá nhân' : 'Website / Social Link'}
                  </label>
                  <input
                    type="text"
                    value={profileWebsite}
                    onChange={(e) => setProfileWebsite(e.target.value)}
                    placeholder="https://github.com/..."
                    maxLength={200}
                    className="w-full px-3.5 py-2 rounded-xl border text-sm outline-none"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-5 py-2.5 rounded-xl border-0 text-xs font-bold cursor-pointer disabled:opacity-50"
                    style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                  >
                    {savingProfile ? '...' : isVi ? 'Lưu Thay Đổi' : 'Save Changes'}
                  </button>
                </div>
              </form>
            )}

            {/* ==================== TAB 3: DATA & PRIVACY ==================== */}
            {tab === 'privacy' && (
              <div className="space-y-6 max-w-xl">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                      {isVi ? 'Trang cá nhân riêng tư' : 'Private profile'}
                    </div>
                    <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--fg-faint)' }}>
                      {isVi ? 'Chỉ người theo dõi mới nhìn thấy các bài viết của bạn.' : 'Only followers can view your threads.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isPrivateProfile}
                    onClick={async () => {
                      const next = !isPrivateProfile;
                      setIsPrivateProfile(next);
                      await updateUserProfile({ isPrivateProfile: next });
                      pushToast({ title: isVi ? 'Đã cập nhật quyền riêng tư' : 'Privacy updated', type: 'success' });
                    }}
                    className="w-11 h-6 rounded-full p-0.5 border-0 cursor-pointer transition flex items-center shrink-0"
                    style={{
                      background: isPrivateProfile ? '#22c55e' : 'var(--line-strong)',
                      justifyContent: isPrivateProfile ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <span className="w-5 h-5 rounded-full bg-white block" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                      {isVi ? 'Hiển thị lượt xem gần đây' : 'Show recent views'}
                    </div>
                    <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--fg-faint)' }}>
                      {isVi ? 'Hiển thị công khai thống kê lượt xem trên trang cá nhân.' : 'Display recent view counts publicly.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showRecentViews}
                    onClick={async () => {
                      const next = !showRecentViews;
                      setShowRecentViews(next);
                      await updateUserProfile({ showRecentViews: next });
                      pushToast({ title: isVi ? 'Đã cập nhật cài đặt hiển thị' : 'Updated', type: 'success' });
                    }}
                    className="w-11 h-6 rounded-full p-0.5 border-0 cursor-pointer transition flex items-center shrink-0"
                    style={{
                      background: showRecentViews ? '#22c55e' : 'var(--line-strong)',
                      justifyContent: showRecentViews ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <span className="w-5 h-5 rounded-full bg-white block" />
                  </button>
                </div>

                <hr className="border-0 border-t m-0" style={{ borderColor: 'var(--line)' }} />

                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                      {isVi ? 'Tải xuống dữ liệu cá nhân' : 'Export my data'}
                    </div>
                    <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--fg-faint)' }}>
                      {isVi ? 'Xuất toàn bộ hồ sơ, bài viết, chat, lịch sử Bot AI dưới dạng file JSON.' : 'Download your profile, posts, chats, and AI history as JSON.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={exportingData}
                    onClick={async () => {
                      setExportingData(true);
                      try {
                        const data = await apiClient.exportUserData();
                        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `f3dn-${user.username}-data.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                        pushToast({ title: isVi ? 'Đã tải xuống dữ liệu cá nhân' : 'Exported your data', type: 'success' });
                      } finally {
                        setExportingData(false);
                      }
                    }}
                    className="px-4 py-2 rounded-lg border text-xs font-semibold cursor-pointer"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                  >
                    {exportingData ? '...' : isVi ? 'Xuất JSON' : 'Export JSON'}
                  </button>
                </div>
              </div>
            )}

            {/* ==================== TAB 4: APPEARANCE ==================== */}
            {tab === 'appearance' && (
              <div className="space-y-6 max-w-xl">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                      {isVi ? 'Giao diện màu sắc' : 'Theme'}
                    </div>
                    <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--fg-faint)' }}>
                      {theme === 'dark' ? (isVi ? 'Chế độ tối (Oxford Blue)' : 'Dark mode') : isVi ? 'Chế độ sáng' : 'Light mode'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => toggleTheme({ x: e.clientX, y: e.clientY })}
                    className="px-4 py-2 rounded-lg border text-xs font-semibold cursor-pointer"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                  >
                    {theme === 'dark' ? (isVi ? 'Chuyển sang Sáng' : 'Switch to Light') : isVi ? 'Chuyển sang Tối' : 'Switch to Dark'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                      {isVi ? 'Ngôn ngữ hiển thị' : 'Language'}
                    </div>
                    <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--fg-faint)' }}>
                      {lang === 'Vietnamese' ? 'Tiếng Việt' : 'English'}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    {(['Vietnamese', 'English'] as const).map((l) => (
                      <button
                        key={l}
                        type="button"
                        onClick={() => setLang(l)}
                        className="px-3.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer"
                        style={
                          lang === l
                            ? { background: 'var(--fg)', color: 'var(--bg)', borderColor: 'var(--fg)' }
                            : { background: 'transparent', color: 'var(--fg-muted)', borderColor: 'var(--line-strong)' }
                        }
                      >
                        {l === 'Vietnamese' ? 'Tiếng Việt' : 'English'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB 5: HELP ==================== */}
            {tab === 'help' && (
              <div className="space-y-7 max-w-2xl pb-4">
                {/* Section 1: Quick Guides */}
                <section className="space-y-3">
                  <div>
                    <h3 className="text-base font-bold m-0" style={{ color: 'var(--fg)' }}>
                      {isVi ? 'Hướng dẫn nhanh F3DN #25152' : 'Quick Start Guide'}
                    </h3>
                    <p className="text-xs m-0 mt-1" style={{ color: 'var(--fg-faint)' }}>
                      {isVi
                        ? 'Tổng quan các tính năng chính trên cổng thông tin đội Robotics FPT 3 Da Nang.'
                        : 'Overview of key features on the FPT 3 Da Nang Robotics portal.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(isVi
                      ? [
                          {
                            badge: '01',
                            title: 'Cộng đồng & Thảo luận',
                            desc: 'Đăng bài chia sẻ kinh nghiệm FTC, thả tim, bình luận và theo dõi hồ sơ thành viên khác.',
                          },
                          {
                            badge: '02',
                            title: 'Mô phỏng 3D & Robot',
                            desc: 'Khám phá mô hình 3D trực quan, cơ cấu cơ khí và tài liệu kỹ thuật của đội #25152.',
                          },
                          {
                            badge: '03',
                            title: 'Trợ lý AI FTC',
                            desc: 'Hỏi đáp luật thi đấu FTC, gợi ý lập trình Java/Blocks và chiến thuật trận đấu 24/7.',
                          },
                          {
                            badge: '04',
                            title: 'Bảo mật đa lớp',
                            desc: 'Hỗ trợ đăng nhập Google, Passkey sinh trắc học, xác thực 2FA TOTP và khôi phục Email OTP.',
                          },
                        ]
                      : [
                          {
                            badge: '01',
                            title: 'Community & Posts',
                            desc: 'Share FTC insights, like, comment, and explore member profiles across the team.',
                          },
                          {
                            badge: '02',
                            title: '3D Simulation & Robot',
                            desc: 'Inspect interactive 3D robot views, mechanical systems, and #25152 engineering docs.',
                          },
                          {
                            badge: '03',
                            title: 'FTC AI Assistant',
                            desc: 'Ask about FTC game rules, Java/Blocks programming, and match strategy 24/7.',
                          },
                          {
                            badge: '04',
                            title: 'Multi-Layer Security',
                            desc: 'Supports Google Sign-In, biometric Passkeys, TOTP 2FA, and Email OTP recovery.',
                          },
                        ]
                    ).map((card) => (
                      <div
                        key={card.badge}
                        className="rounded-xl border p-3.5 space-y-1.5"
                        style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold"
                            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                          >
                            {card.badge}
                          </span>
                          <span className="text-xs font-bold" style={{ color: 'var(--fg)' }}>
                            {card.title}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed m-0" style={{ color: 'var(--fg-muted)' }}>
                          {card.desc}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>

                <hr className="border-0 border-t m-0" style={{ borderColor: 'var(--line)' }} />

                {/* Section 2: Detailed FAQ Accordion */}
                <section className="space-y-3">
                  <h3 className="text-base font-bold m-0" style={{ color: 'var(--fg)' }}>
                    {isVi ? 'Câu hỏi thường gặp (FAQ)' : 'Frequently Asked Questions'}
                  </h3>

                  <div className="space-y-2">
                    {(isVi
                      ? [
                          {
                            q: 'Quên mật khẩu thì khôi phục như thế nào?',
                            a: 'Tại màn hình Đăng nhập, bấm "Quên mật khẩu?" → nhập địa chỉ email đã đăng ký → hệ thống sẽ gửi mã OTP 6 số trực tiếp về hộp thư Gmail/Email của bạn (hiệu lực 10 phút) để đặt lại mật khẩu mới ngay lập tức.',
                          },
                          {
                            q: 'Xác thực 2 bước (2FA) hoạt động ra sao và nếu mất điện thoại thì sao?',
                            a: 'Vào Tài Khoản → Mật Khẩu & Bảo Mật → Xác Thực Đa Nhân Tố → quét mã QR bằng Google Authenticator, Authy hoặc Microsoft Authenticator. Sau khi bật, hệ thống cấp 8 mã dự phòng dùng một lần — hãy lưu giữ cẩn thận để đăng nhập nếu bạn đổi hoặc mất điện thoại.',
                          },
                          {
                            q: 'Passkey là gì và làm sao để đăng nhập bằng vân tay / Face ID?',
                            a: 'Passkey cho phép bạn đăng nhập không cần gõ mật khẩu bằng Windows Hello, Touch ID, Face ID hoặc khóa bảo mật thiết bị. Vào Tài Khoản → Thiết Bị Passkey Đã Liên Kết → bấm "+ Thêm Passkey" để liên kết thiết bị hiện tại.',
                          },
                          {
                            q: 'Tại sao Username và Tên hiển thị bị giới hạn thời gian đổi?',
                            a: 'Để tránh giả mạo danh tính trong cộng đồng F3DN: Tên hiển thị có thể đổi tối đa 7 ngày/lần, Username (@handle) đổi tối đa 3 tháng/lần (90 ngày). Riêng mã UID được cấp duy nhất và khóa cứng vĩnh viễn.',
                          },
                          {
                            q: 'Mã UID dùng để làm gì và hệ thống phân quyền ra sao?',
                            a: 'Mỗi tài khoản có một UID cố định (ví dụ: 251520001) để Admin xác minh nhanh khi hỗ trợ hoặc cấp quyền. Có 3 cấp độ: Thành viên (đăng bài, bình luận), Admin Cộng Đồng (kiểm duyệt nội dung), và Owner Toàn Trang (quản trị nội dung, hình ảnh và mô phỏng).',
                          },
                          {
                            q: 'Đăng nhập bằng Google có tự đồng bộ ảnh đại diện không?',
                            a: 'Có. Khi bạn đăng nhập bằng Google lần đầu, hệ thống tự động lấy ảnh đại diện từ tài khoản Google của bạn. Bạn luôn có thể tải ảnh đại diện mới hoặc xóa ảnh trong mục Hồ Sơ bất cứ lúc nào.',
                          },
                          {
                            q: 'Vô hiệu hóa tài khoản khác gì so với Xóa tài khoản?',
                            a: 'Vô hiệu hóa tạm thời sẽ khóa đăng nhập và ẩn tài khoản cho đến khi bạn liên hệ Admin mở lại. Xóa tài khoản sẽ gỡ vĩnh viễn tài khoản, phiên đăng nhập và thông tin hồ sơ khỏi hệ thống — thao tác này không thể hoàn tác.',
                          },
                          {
                            q: 'Làm sao để tải xuống bản sao dữ liệu cá nhân của tôi?',
                            a: 'Vào mục Dữ Liệu & Bảo Mật ở cột bên trái → bấm "Xuất JSON" để tải toàn bộ thông tin hồ sơ, UID, vai trò và cài đặt bảo mật về máy của bạn.',
                          },
                        ]
                      : [
                          {
                            q: 'How do I reset a forgotten password?',
                            a: 'Click "Forgot password?" on the Sign In modal, enter your registered email, and enter the 6-digit OTP sent to your inbox (valid for 10 minutes) to set a new password immediately.',
                          },
                          {
                            q: 'How does 2FA work, and what if I lose my phone?',
                            a: 'Go to My Account → Password & Security → Multi-Factor Authentication and scan the QR code with Google Authenticator or Authy. Save your 8 one-time backup codes safely in case you lose access to your device.',
                          },
                          {
                            q: 'What is a Passkey and how do I use biometrics?',
                            a: 'Passkeys let you sign in without a password using Windows Hello, Touch ID, or Face ID. Open My Account → Linked Passkey Devices → click "+ Add Passkey" on your current device.',
                          },
                          {
                            q: 'Why are Username & Display Name changes rate-limited?',
                            a: 'To prevent impersonation, Display Name can be changed once every 7 days, Username once every 90 days, and your UID is permanently locked.',
                          },
                          {
                            q: 'What is UID used for and how do roles work?',
                            a: 'Each account has a permanent UID (e.g. 251520001) for verification and support. Roles include Member, Community Admin, and Website Owner.',
                          },
                          {
                            q: 'Does Google Sign-In sync my avatar automatically?',
                            a: 'Yes, your Google profile photo is imported automatically on first sign-in, and you can upload a custom avatar anytime in the Profiles tab.',
                          },
                          {
                            q: 'What is the difference between Disable and Delete Account?',
                            a: 'Disabling temporarily suspends login until an Admin restores it. Deleting permanently removes your account and cannot be undone.',
                          },
                          {
                            q: 'How do I export a copy of my personal data?',
                            a: 'Open Data & Privacy in the left sidebar and click "Export JSON" to download your profile and security metadata.',
                          },
                        ]
                    ).map((item, idx) => (
                      <div
                        key={item.q}
                        className="rounded-xl border overflow-hidden"
                        style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                      >
                        <button
                          type="button"
                          onClick={() => setOpenFaqIdx(openFaqIdx === idx ? null : idx)}
                          className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 text-xs sm:text-sm font-semibold border-0 bg-transparent cursor-pointer"
                          style={{ color: 'var(--fg)' }}
                        >
                          <span>{item.q}</span>
                          <span className="shrink-0 font-mono text-base leading-none" style={{ color: 'var(--fg-faint)' }}>
                            {openFaqIdx === idx ? '−' : '+'}
                          </span>
                        </button>
                        {openFaqIdx === idx && (
                          <div className="px-4 pb-3.5 text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                            {item.a}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                <hr className="border-0 border-t m-0" style={{ borderColor: 'var(--line)' }} />

                {/* Section 3: Keyboard Shortcuts */}
                <section className="space-y-3">
                  <h3 className="text-base font-bold m-0" style={{ color: 'var(--fg)' }}>
                    {isVi ? 'Phím tắt hữu ích' : 'Keyboard Shortcuts'}
                  </h3>
                  <div
                    className="rounded-xl border divide-y"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                  >
                    {(isVi
                      ? [
                          { keys: ['Ctrl', 'K'], label: 'Mở thanh tìm kiếm nhanh toàn trang' },
                          { keys: ['ESC'], label: 'Đóng cửa sổ Cài đặt hoặc hộp thoại hiện tại' },
                          { keys: ['↑', '↓'], label: 'Di chuyển nhanh trong menu tài khoản' },
                        ]
                      : [
                          { keys: ['Ctrl', 'K'], label: 'Open global quick search' },
                          { keys: ['ESC'], label: 'Close Settings or active dialog' },
                          { keys: ['↑', '↓'], label: 'Navigate account dropdown menu' },
                        ]
                    ).map((sc) => (
                      <div
                        key={sc.label}
                        className="px-4 py-2.5 flex items-center justify-between gap-3"
                        style={{ borderColor: 'var(--line)' }}
                      >
                        <span className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                          {sc.label}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {sc.keys.map((k) => (
                            <kbd
                              key={k}
                              className="px-2 py-0.5 rounded border font-mono text-[11px] font-semibold"
                              style={{ background: 'var(--bg)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                            >
                              {k}
                            </kbd>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <hr className="border-0 border-t m-0" style={{ borderColor: 'var(--line)' }} />

                {/* Section 4: Contact & System Info */}
                <section className="space-y-3">
                  <h3 className="text-base font-bold m-0" style={{ color: 'var(--fg)' }}>
                    {isVi ? 'Liên hệ hỗ trợ & Thông tin hệ thống' : 'Support & System Info'}
                  </h3>
                  <div
                    className="rounded-xl border p-4 space-y-3.5"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span style={{ color: 'var(--fg-muted)' }}>
                        {isVi ? 'Đội Robotics FPT 3 Da Nang · FTC #25152' : 'FPT 3 Da Nang Robotics · FTC #25152'}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-full font-mono text-[10px] font-bold"
                        style={{ background: 'rgba(34,197,94,0.14)', color: '#4ade80' }}
                      >
                        v2.0 · Online
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed m-0" style={{ color: 'var(--fg-faint)' }}>
                      {isVi
                        ? 'Cần mở khóa tài khoản, báo lỗi kỹ thuật hoặc đóng góp ý tưởng cho website 25152.vn? Hãy gửi email kèm mã UID của bạn để Admin xử lý nhanh nhất.'
                        : 'Need account recovery, bug reporting, or want to suggest features for 25152.vn? Email our Admin team with your UID.'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`mailto:f3dn43.25152@gmail.com?subject=${encodeURIComponent(`[F3DN Support] UID ${user.uid || user.username}`)}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold no-underline transition hover:brightness-110"
                        style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="2" y="4" width="20" height="16" rx="2" />
                          <path d="m22 7-10 6L2 7" />
                        </svg>
                        <span>{isVi ? 'Gửi Email cho Admin' : 'Email F3DN Admin'}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          const info = `UID: ${user.uid || 'N/A'} | @${user.username} | ${user.email || ''}`;
                          navigator.clipboard?.writeText(info).catch(() => {});
                          pushToast({
                            title: isVi ? 'Đã chép thông tin hỗ trợ (UID & @username)' : 'Copied support info',
                            type: 'success',
                          });
                        }}
                        className="px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer"
                        style={{ background: 'var(--bg)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                      >
                        {isVi ? 'Chép UID để gửi hỗ trợ' : 'Copy Support UID'}
                      </button>
                    </div>
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
