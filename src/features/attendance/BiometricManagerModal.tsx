import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MinimalIllust } from '../../components/MinimalIllustrations';
import type {
  AttendancePasskeyItem,
  AttendancePublicProfile,
  AttendanceSetupStatus,
} from '../../types/attendance';

interface BiometricManagerModalProps {
  open: boolean;
  isVi: boolean;
  displayName: string;
  profile: AttendancePublicProfile | null;
  passkeys: AttendancePasskeyItem[];
  setupStatus?: AttendanceSetupStatus | null;
  busy?: boolean;
  onClose: () => void;
  onEnrollFace: () => void;
  onDeleteFace: () => Promise<void>;
  onAddPasskey: () => void;
  onDeletePasskey: (credentialId: string) => Promise<void>;
}

export const BiometricManagerModal: React.FC<BiometricManagerModalProps> = ({
  open,
  isVi,
  displayName,
  profile,
  passkeys,
  setupStatus,
  busy,
  onClose,
  onEnrollFace,
  onDeleteFace,
  onAddPasskey,
  onDeletePasskey,
}) => {
  const [confirmFaceDelete, setConfirmFaceDelete] = useState(false);
  const [confirmPasskeyId, setConfirmPasskeyId] = useState<string | null>(null);
  const [deletingFace, setDeletingFace] = useState(false);
  const [deletingPkId, setDeletingPkId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setConfirmFaceDelete(false);
      setConfirmPasskeyId(null);
      return undefined;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const handleConfirmDeleteFace = async () => {
    setDeletingFace(true);
    try {
      await onDeleteFace();
      setConfirmFaceDelete(false);
    } finally {
      setDeletingFace(false);
    }
  };

  const handleConfirmDeletePasskey = async (id: string) => {
    setDeletingPkId(id);
    try {
      await onDeletePasskey(id);
      setConfirmPasskeyId(null);
    } finally {
      setDeletingPkId(null);
    }
  };

  return createPortal(
    <div
      data-lenis-prevent
      data-lenis-prevent-wheel
      data-lenis-prevent-touch
      onWheel={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 overflow-y-auto overscroll-contain"
      style={{ background: 'rgba(2,18,47,0.78)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isVi ? 'Menu quản lý Passkey & Khuôn mặt' : 'Passkey & Face Management Menu'}
        className="w-full max-w-xl rounded-3xl border p-5 sm:p-6 space-y-5 shadow-2xl"
        style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
              {isVi ? 'MENU QUẢN LÝ SINH TRẮC HỌC' : 'BIOMETRIC MANAGEMENT MENU'}
            </div>
            <h2 className="text-lg font-bold mt-0.5">
              <MinimalIllust name="lock" size={16} /> {isVi ? 'Passkey & Khuôn mặt AI' : 'Passkeys & Face AI'} · {displayName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isVi ? 'Đóng' : 'Close'}
            className="h-9 w-9 rounded-full border flex items-center justify-center cursor-pointer shrink-0"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)', color: 'var(--fg)' }}
          >
            ✕
          </button>
        </div>

        {/* Setup Status Pill */}
        {setupStatus && (
          <div
            className="rounded-2xl border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2"
            style={{
              background: setupStatus.isComplete ? 'rgba(125,211,176,0.1)' : 'rgba(240,207,133,0.1)',
              borderColor: setupStatus.isComplete ? 'var(--green)' : 'var(--amber)',
            }}
          >
            <span className="font-semibold" style={{ color: setupStatus.isComplete ? 'var(--green)' : 'var(--amber)' }}>
              {setupStatus.isComplete
                ? isVi
                  ? '✓ Đã hoàn tất Setup bắt buộc — Sẵn sàng chấm công'
                  : '✓ Mandatory Setup complete — Ready to check in'
                : (
                  <span className="inline-flex items-center gap-1.5">
                    <MinimalIllust name="warning" size={14} />
                    {isVi
                      ? 'Chưa hoàn tất Setup — Cần đủ Hồ sơ + Khuôn mặt + Passkey để chấm công'
                      : 'Setup incomplete — Profile + Face AI + Passkey required to check in'}
                  </span>
                )}
            </span>
          </div>
        )}

        {/* Scrollable Content */}
        <div
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
          onWheel={(e) => e.stopPropagation()}
          className="space-y-4 max-h-[60vh] overflow-y-auto overscroll-contain touch-pan-y pr-1"
        >
          {/* Section 1: Face AI */}
          <div
            className="rounded-2xl border p-4 space-y-3"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold inline-flex items-center gap-1.5"><MinimalIllust name="camera" size={14} /> {isVi ? 'Khuôn mặt AI (128-d)' : 'Face AI Template (128-d)'}</div>
                <div className="text-[11px] mt-0.5" style={{ color: 'var(--fg-faint)' }}>
                  {profile?.hasFace
                    ? profile.faceEnrolledAt
                      ? `${isVi ? 'Đã đăng ký lúc' : 'Enrolled at'} ${new Date(profile.faceEnrolledAt).toLocaleString('vi-VN')}`
                      : isVi
                        ? 'Đã lưu vector khuôn mặt 128-d'
                        : '128-d face vector stored'
                    : isVi
                      ? 'Chưa đăng ký khuôn mặt AI'
                      : 'No face template enrolled'}
                </div>
              </div>
              <span
                className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold"
                style={{
                  background:
                    profile?.faceStatus === 'approved'
                      ? 'rgba(125,211,176,0.18)'
                      : profile?.faceStatus === 'pending'
                        ? 'rgba(240,207,133,0.18)'
                        : profile?.faceStatus === 'rejected'
                          ? 'rgba(242,139,130,0.18)'
                          : 'var(--bg-raised)',
                  color:
                    profile?.faceStatus === 'approved'
                      ? 'var(--green)'
                      : profile?.faceStatus === 'pending'
                        ? 'var(--amber)'
                        : profile?.faceStatus === 'rejected'
                          ? 'var(--danger)'
                          : 'var(--fg-faint)',
                }}
              >
                {profile?.faceStatus || 'none'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy || deletingFace}
                onClick={() => {
                  onClose();
                  onEnrollFace();
                }}
                className="px-3.5 py-1.5 rounded-full text-xs font-bold border-0 cursor-pointer transition hover:brightness-110 disabled:opacity-50"
                style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                <MinimalIllust name="camera" size={13} /> {profile?.hasFace ? (isVi ? 'Đăng ký lại khuôn mặt' : 'Re-enroll Face') : isVi ? '+ Đăng ký khuôn mặt' : '+ Enroll Face'}
              </button>

              {profile?.hasFace && (
                confirmFaceDelete ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={deletingFace}
                      onClick={() => void handleConfirmDeleteFace()}
                      className="px-3 py-1.5 rounded-full text-xs font-bold border-0 cursor-pointer disabled:opacity-50"
                      style={{ background: 'var(--danger)', color: '#fff' }}
                    >
                      {deletingFace ? '...' : isVi ? 'Xác nhận xóa khuôn mặt' : 'Confirm Delete Face'}
                    </button>
                    <button
                      type="button"
                      disabled={deletingFace}
                      onClick={() => setConfirmFaceDelete(false)}
                      className="px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer"
                      style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--fg)' }}
                    >
                      {isVi ? 'Hủy' : 'Cancel'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy || deletingFace}
                    onClick={() => setConfirmFaceDelete(true)}
                    className="px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer"
                    style={{ background: 'transparent', borderColor: 'var(--danger)', color: 'var(--danger)' }}
                  >
                    <MinimalIllust name="trash" size={13} /> {isVi ? 'Xóa khuôn mặt' : 'Delete Face'}
                  </button>
                )
              )}
            </div>
          </div>

          {/* Section 2: Passkeys */}
          <div
            className="rounded-2xl border p-4 space-y-3"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold">
                  <MinimalIllust name="key" size={14} /> {isVi ? `Danh sách Passkey của bạn (${passkeys.length})` : `Your Passkeys (${passkeys.length})`}
                </div>
                <div className="text-[11px] mt-0.5" style={{ color: 'var(--fg-faint)' }}>
                  {isVi
                    ? 'Mỗi Passkey tự động gắn đúng tên của bạn và đồng bộ lên Admin để quản lý.'
                    : 'Each Passkey is automatically named after you and synced to Admin.'}
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  onClose();
                  onAddPasskey();
                }}
                className="px-3 py-1.5 rounded-full text-[11px] font-bold border-0 cursor-pointer shrink-0 transition hover:brightness-110 disabled:opacity-50"
                style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                + {isVi ? 'Thêm Passkey' : 'Add Passkey'}
              </button>
            </div>

            {passkeys.length === 0 ? (
              <div className="text-xs py-3 text-center" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Chưa có Passkey nào được đăng ký.' : 'No Passkeys enrolled yet.'}
              </div>
            ) : (
              <div className="space-y-2">
                {passkeys.map((pk) => {
                  const isConfirming = confirmPasskeyId === pk.id;
                  const isDeleting = deletingPkId === pk.id;
                  return (
                    <div
                      key={pk.id}
                      className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold break-words inline-flex items-center gap-1.5"><MinimalIllust name="key" size={13} /> {pk.deviceName}</div>
                        <div className="text-[11px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                          {isVi ? 'Đăng ký:' : 'Added:'} {new Date(pk.createdAt).toLocaleString('vi-VN')}
                        </div>
                      </div>

                      {isConfirming ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => void handleConfirmDeletePasskey(pk.id)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold border-0 cursor-pointer disabled:opacity-50"
                            style={{ background: 'var(--danger)', color: '#fff' }}
                          >
                            {isDeleting ? '...' : isVi ? 'Xác nhận xóa' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmPasskeyId(null)}
                            className="px-2.5 py-1 rounded-lg text-[11px] border cursor-pointer"
                            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)', color: 'var(--fg)' }}
                          >
                            {isVi ? 'Hủy' : 'Cancel'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={Boolean(deletingPkId)}
                          onClick={() => setConfirmPasskeyId(pk.id)}
                          className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer shrink-0"
                          style={{ background: 'transparent', borderColor: 'var(--danger)', color: 'var(--danger)' }}
                        >
                          <MinimalIllust name="trash" size={12} /> {isVi ? 'Xóa Passkey' : 'Delete'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer note */}
        <div className="flex items-center justify-between gap-3 pt-1 text-[11px]" style={{ color: 'var(--fg-faint)' }}>
          <span>
            {isVi
              ? 'Lưu ý: Nếu xóa khuôn mặt hoặc xóa hết Passkey, bạn cần đăng ký lại trước khi Check-in.'
              : 'Note: Deleting Face AI or your last Passkey requires re-setup before Check-in.'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full text-xs font-bold border cursor-pointer shrink-0"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
          >
            {isVi ? 'Đóng' : 'Close'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
