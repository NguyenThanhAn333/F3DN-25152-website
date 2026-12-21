import React from 'react';
import {
  getDepartmentLabel,
  getSubteamLabel,
  type RecognizedIdentityResult,
} from '../../types/attendance';
import { MinimalIllust, type MinimalIllustName } from '../../components/MinimalIllustrations';

interface IdentityRecognitionCardProps {
  identity: RecognizedIdentityResult;
  isVi: boolean;
  actionLabel?: string;
  onAction?: () => void;
  dismissLabel?: string;
  onDismiss?: () => void;
  compact?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const IdentityRecognitionCard: React.FC<IdentityRecognitionCardProps> = ({
  identity,
  isVi,
  actionLabel,
  onAction,
  dismissLabel,
  onDismiss,
  compact = false,
}) => {
  const methodBadge: { icon: MinimalIllustName; label: string; detail?: string } =
    identity.method === 'passkey'
      ? {
          icon: 'fingerprint',
          label: isVi ? 'Vân tay / Passkey' : 'Fingerprint / Passkey',
          detail: identity.deviceName || undefined,
        }
      : identity.method === 'face-1to1'
        ? {
            icon: 'camera',
            label: isVi ? 'Khuôn mặt AI (1:1)' : 'Face AI (1:1)',
            detail:
              identity.matchPercent !== undefined
                ? `${identity.matchPercent}%${identity.faceDistance !== undefined ? ` · Δ${identity.faceDistance.toFixed(2)}` : ''}`
                : undefined,
          }
        : identity.method === 'face-1toN'
          ? {
              icon: 'camera',
              label: isVi ? 'Khuôn mặt AI (1:N)' : 'Face AI (1:N)',
              detail:
                identity.matchPercent !== undefined
                  ? `${identity.matchPercent}%${identity.faceDistance !== undefined ? ` · Δ${identity.faceDistance.toFixed(2)}` : ''}`
                  : undefined,
            }
          : {
              icon: 'keypad',
              label: isVi ? 'Mã PIN cá nhân' : 'Personal PIN',
              detail: undefined,
            };

  const scanTime = new Date(identity.recognizedAt).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <div
      className={`rounded-2xl border transition-all ${compact ? 'p-4' : 'p-5'} space-y-3.5`}
      style={{
        background:
          'linear-gradient(135deg, rgba(125, 211, 176, 0.14) 0%, var(--bg-raised) 58%, var(--bg-glass) 100%)',
        borderColor: 'var(--green)',
        boxShadow: '0 10px 28px -12px rgba(125, 211, 176, 0.28)',
      }}
      role="status"
      aria-live="polite"
    >
      {/* Top status bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider font-bold" style={{ color: 'var(--green)' }}>
          <span className="h-2 w-2 rounded-full inline-block" style={{ background: 'var(--green)' }} />
          <span>{isVi ? 'ĐÃ NHẬN DIỆN DANH TÍNH' : 'IDENTITY RECOGNIZED'}</span>
          <span style={{ color: 'var(--fg-faint)' }}>· {scanTime}</span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold"
            style={{
              background: identity.hasActiveShift ? 'rgba(240, 207, 133, 0.18)' : 'rgba(125, 211, 176, 0.18)',
              color: identity.hasActiveShift ? 'var(--amber)' : 'var(--green)',
            }}
          >
            {identity.hasActiveShift
              ? isVi
                ? '● Đang trong ca'
                : '● Active Shift'
              : isVi
                ? '✓ Sẵn sàng Check-in'
                : '✓ Ready to Check-in'}
          </span>

          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border cursor-pointer"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)', color: 'var(--fg-muted)' }}
            >
              {dismissLabel || (isVi ? 'Đóng' : 'Clear')}
            </button>
          )}
        </div>
      </div>

      {/* Main Identity Row: Avatar + Prominent Name + Department */}
      <div className="flex items-center gap-3.5">
        {identity.avatarUrl ? (
          <img
            src={identity.avatarUrl}
            alt={identity.displayName}
            className="h-14 w-14 rounded-2xl object-cover shrink-0 border-2"
            style={{ borderColor: 'var(--green)' }}
          />
        ) : (
          <div
            className="h-14 w-14 rounded-2xl flex items-center justify-center font-mono text-lg font-bold shrink-0 border-2"
            style={{
              background: 'var(--accent-soft)',
              borderColor: 'var(--green)',
              color: 'var(--fg)',
            }}
          >
            {getInitials(identity.displayName)}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="text-xl sm:text-2xl font-bold leading-tight break-words"
              style={{ color: 'var(--fg)' }}
            >
              {identity.displayName}
            </div>
            {(identity.className || identity.studentCode) && (
              <span
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold border shrink-0"
                style={{
                  background: 'var(--accent-soft)',
                  borderColor: 'var(--accent)',
                  color: 'var(--accent)',
                }}
              >
                {[identity.className, identity.studentCode].filter(Boolean).join(' · ')}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs mt-1" style={{ color: 'var(--fg-muted)' }}>
            <span className="font-mono" style={{ color: 'var(--accent)' }}>
              @{identity.username}
            </span>
            <span>·</span>
            <span className="font-semibold">
              {getDepartmentLabel(identity.department, isVi)}
            </span>
            <span>·</span>
            <span>{getSubteamLabel(identity.department, identity.subteam, isVi)}</span>
            {identity.memberRole && (
              <>
                <span>·</span>
                <span style={{ color: 'var(--fg-faint)' }}>{identity.memberRole}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Verification Method & Liveness Badges */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-semibold"
            style={{
              background: 'var(--bg-sunken)',
              borderColor: 'var(--line-strong)',
              color: 'var(--fg)',
            }}
          >
            <MinimalIllust name={methodBadge.icon} size={13} />
            <span>{methodBadge.label}</span>
            {methodBadge.detail && (
              <span style={{ color: 'var(--green)' }}>· {methodBadge.detail}</span>
            )}
          </span>

          {identity.livenessPassed && (
            <span
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-semibold"
              style={{
                background: 'rgba(125, 211, 176, 0.14)',
                borderColor: 'rgba(125, 211, 176, 0.35)',
                color: 'var(--green)',
              }}
            >
              ✓ {isVi ? 'Liveness Người thật' : 'Liveness Passed'}
            </span>
          )}
        </div>

        {onAction && actionLabel && (
          <button
            type="button"
            onClick={onAction}
            className="px-4 py-1.5 rounded-full text-xs font-bold border-0 cursor-pointer transition hover:brightness-110"
            style={{
              background: identity.hasActiveShift ? 'var(--amber)' : 'var(--green)',
              color: 'var(--fg-inverse)',
            }}
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
};
