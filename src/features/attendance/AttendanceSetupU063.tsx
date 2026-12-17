import React, { useEffect, useRef, useState } from 'react';
import {
  ATTENDANCE_SUBTEAMS,
  getDepartmentLabel,
  getSubteamLabel,
  type AttendanceBootstrapResponse,
  type AttendanceDepartment,
  type AttendancePasskeyItem,
  type AttendanceSetupStatus,
} from '../../types/attendance';
import {
  BiometricVaultIllust,
  CheckinScanIllust,
  FaceCameraIllust,
  FingerprintWaveIllust,
  LockMiniIllust,
} from './AttendanceIllustrations';
import './attendance-setup-u063.css';

export type SetupStepIndex = 0 | 1 | 2 | 3;

interface AttendanceSetupU063Props {
  isVi: boolean;
  me: NonNullable<AttendanceBootstrapResponse['me']>;
  setupStatus: AttendanceSetupStatus;
  displayNameInput: string;
  classNameInput: string;
  studentCodeInput: string;
  dept: AttendanceDepartment;
  subteam: string;
  memberRole: string;
  personalPin: string;
  isOfficialEmailLocked: boolean;
  profileSaving: boolean;
  passkeys: AttendancePasskeyItem[];
  passkeyDeviceLabel: string;
  passkeyBusy: boolean;
  requestedStep?: { step: SetupStepIndex; nonce: number } | null;
  onConsumeRequestedStep?: () => void;
  onSubteamChange: (val: string) => void;
  onMemberRoleChange: (val: string) => void;
  onPersonalPinChange: (val: string) => void;
  onSaveProfile: (e: React.FormEvent) => Promise<boolean>;
  onEnrollFace: () => void;
  onVerifyFace: () => void;
  onResetFace: () => void;
  onPasskeyLabelChange: (val: string) => void;
  onRegisterPasskey: () => void;
  onVerifyPasskey: () => void;
  onDeletePasskey: (id: string) => void;
  onOpenBiometricManager: () => void;
  onGoToCheckin: () => void;
}

function getFirstIncompleteStep(status: AttendanceSetupStatus): SetupStepIndex {
  if (!status.hasProfile) return 0;
  if (!status.hasFace && !status.facePendingApproval) return 1;
  if (!status.hasPasskey) return 2;
  if (!status.hasFace) return 1;
  return 3;
}

export const AttendanceSetupU063: React.FC<AttendanceSetupU063Props> = ({
  isVi,
  me,
  setupStatus,
  displayNameInput,
  classNameInput,
  studentCodeInput,
  dept,
  subteam,
  memberRole,
  personalPin,
  isOfficialEmailLocked,
  profileSaving,
  passkeys,
  passkeyDeviceLabel,
  passkeyBusy,
  requestedStep,
  onConsumeRequestedStep,
  onSubteamChange,
  onMemberRoleChange,
  onPersonalPinChange,
  onSaveProfile,
  onEnrollFace,
  onVerifyFace,
  onResetFace,
  onPasskeyLabelChange,
  onRegisterPasskey,
  onVerifyPasskey,
  onDeletePasskey,
  onOpenBiometricManager,
  onGoToCheckin,
}) => {
  const [step, setStep] = useState<SetupStepIndex>(
    () => requestedStep?.step ?? getFirstIncompleteStep(setupStatus)
  );

  const faceEnrolled = setupStatus.hasFace || setupStatus.facePendingApproval;
  const prevFaceEnrolledRef = useRef(faceEnrolled);
  const prevPasskeyRef = useRef(setupStatus.hasPasskey);

  // Respond to external step jump requests (e.g. from the top readiness strip) and consume once
  useEffect(() => {
    if (!requestedStep) return;
    setStep(requestedStep.step);
    onConsumeRequestedStep?.();
  }, [requestedStep, onConsumeRequestedStep]);

  // Auto-advance when Face enrollment completes (approved or pending approval)
  useEffect(() => {
    if (!prevFaceEnrolledRef.current && faceEnrolled) {
      setStep((curr) =>
        curr === 1 ? getFirstIncompleteStep(setupStatus) : curr
      );
    }
    prevFaceEnrolledRef.current = faceEnrolled;
  }, [faceEnrolled, setupStatus]);

  // Auto-advance when Passkey registration completes
  useEffect(() => {
    if (!prevPasskeyRef.current && setupStatus.hasPasskey) {
      setStep((curr) => (curr === 2 ? getFirstIncompleteStep(setupStatus) : curr));
    }
    prevPasskeyRef.current = setupStatus.hasPasskey;
  }, [setupStatus]);

  // If user deletes a biometric while viewing Done stage, return to the first incomplete step
  useEffect(() => {
    if (step === 3 && !setupStatus.isComplete) {
      setStep(getFirstIncompleteStep(setupStatus));
    }
  }, [step, setupStatus]);

  const completedCount = 3 - setupStatus.missing.length;

  const handleProfileFormSubmit = async (e: React.FormEvent) => {
    const ok = await onSaveProfile(e);
    if (ok) {
      setStep(getFirstIncompleteStep({ ...setupStatus, hasProfile: true }));
    }
  };

  const getSegmentClass = (idx: 0 | 1 | 2): string => {
    if (idx === 0) {
      if (setupStatus.hasProfile) return 'is-done';
      return step === 0 ? 'is-active' : '';
    }
    if (idx === 1) {
      if (setupStatus.faceRejected) return 'is-rejected';
      if (setupStatus.facePendingApproval) return 'is-pending';
      if (setupStatus.hasFace) return 'is-done';
      return step === 1 ? 'is-active' : '';
    }
    if (setupStatus.hasPasskey) return 'is-done';
    return step === 2 ? 'is-active' : '';
  };

  const getStageClass = (idx: SetupStepIndex): string => {
    if (step === idx) return 'is-active';
    return step > idx ? 'out' : 'wait';
  };

  const resolvedName = displayNameInput.trim() || me.displayName || me.username || '—';
  const resolvedClass = classNameInput.trim();
  const resolvedCode = studentCodeInput.trim();
  const showDept = isOfficialEmailLocked || Boolean(resolvedCode) || Boolean(me.profile);

  const chipItems: Array<{
    idx: 0 | 1 | 2;
    done: boolean;
    pending?: boolean;
    rejected?: boolean;
    title: string;
    meta: string;
  }> = [
    {
      idx: 0,
      done: setupStatus.hasProfile,
      title: isVi ? 'Hồ sơ & Tiểu ban' : 'Profile & Subteam',
      meta: setupStatus.hasProfile
        ? getSubteamLabel(dept, me.profile?.subteam || subteam, isVi)
        : isVi
          ? 'Bước 1'
          : 'Step 1',
    },
    {
      idx: 1,
      done: setupStatus.hasFace,
      pending: setupStatus.facePendingApproval,
      rejected: setupStatus.faceRejected,
      title: isVi ? 'Khuôn mặt AI' : 'Face AI',
      meta: setupStatus.faceRejected
        ? isVi
          ? 'Bị từ chối'
          : 'Rejected'
        : setupStatus.facePendingApproval
          ? isVi
            ? 'Chờ duyệt'
            : 'Pending'
          : setupStatus.hasFace
            ? isVi
              ? 'Sẵn sàng'
              : 'Ready'
            : isVi
              ? 'Bước 2'
              : 'Step 2',
    },
    {
      idx: 2,
      done: setupStatus.hasPasskey,
      title: isVi ? 'Vân tay / Passkey' : 'Passkey',
      meta: setupStatus.hasPasskey
        ? `${passkeys.length || me.passkeysCount} ${isVi ? 'thiết bị' : 'keys'}`
        : isVi
          ? 'Bước 3'
          : 'Step 3',
    },
  ];

  return (
    <section
      className="u063-card"
      aria-label={isVi ? 'Thiết lập chấm công 3 bước' : '3-Step Attendance Setup'}
    >
      {/* Top Kicker + Biometric Manager Shortcut */}
      <div className="u063-head">
        <div
          className={`u063-kicker ${setupStatus.isComplete ? 'is-done' : 'is-warn'}`}
        >
          <span className="u063-dot" aria-hidden="true" />
          <span>
            {setupStatus.isComplete
              ? isVi
                ? 'HOÀN TẤT SETUP 3 / 3 · SẴN SÀNG CHẤM CÔNG'
                : 'SETUP COMPLETE 3 / 3 · CHECK-IN UNLOCKED'
              : isVi
                ? `SETUP BẮT BUỘC · ${completedCount} / 3 HOÀN TẤT`
                : `MANDATORY SETUP · ${completedCount} / 3 COMPLETE`}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenBiometricManager}
          className="u063-manage-btn"
        >
          <BiometricVaultIllust size={16} />
          <span>{isVi ? 'Quản lý Passkey & Khuôn mặt' : 'Manage Passkeys & Face'}</span>
        </button>
      </div>

      {/* Lucian #063 3-Segment Gradient Progress Bar (.u063-bar) */}
      <div className="u063-bar" role="group" aria-label={isVi ? 'Tiến độ 3 bước' : '3-step progress'}>
        {([0, 1, 2] as const).map((idx) => (
          <button
            key={idx}
            type="button"
            aria-current={step === idx ? 'step' : undefined}
            aria-label={
              isVi ? `Chuyển đến bước ${idx + 1} / 3` : `Jump to step ${idx + 1} of 3`
            }
            onClick={() => setStep(idx)}
            className={`u063-bar-seg ${getSegmentClass(idx)}`}
          >
            <span className="u063-bar-track">
              <span className="u063-bar-fill" />
            </span>
          </button>
        ))}
      </div>

      {/* Lucian #063 Completed & Clickable Step Chips (.u063-chips) */}
      <div className="u063-chips">
        {chipItems.map((chip) => {
          const stateClass = chip.rejected
            ? 'is-rejected'
            : chip.pending
              ? 'is-pending'
              : chip.done
                ? 'is-done'
                : '';
          const activeClass = step === chip.idx ? 'is-active' : '';
          return (
            <button
              key={chip.idx}
              type="button"
              aria-current={step === chip.idx ? 'step' : undefined}
              onClick={() => setStep(chip.idx)}
              className={`u063-chip ${stateClass} ${activeClass}`}
            >
              <span className="u063-chip-badge" aria-hidden="true">
                {chip.done ? (
                  <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                    <path
                      d="M2.2 6.3L4.7 8.8L9.8 3.4"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                ) : chip.rejected ? (
                  '!'
                ) : (
                  chip.idx + 1
                )}
              </span>
              <span>{chip.title}</span>
              <span className="u063-chip-sub">· {chip.meta}</span>
            </button>
          );
        })}

        {setupStatus.isComplete && (
          <button
            type="button"
            onClick={() => setStep(3)}
            className={`u063-chip is-done ${step === 3 ? 'is-active' : ''}`}
          >
            <span className="u063-chip-badge" aria-hidden="true">
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                <path
                  d="M2.2 6.3L4.7 8.8L9.8 3.4"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span>{isVi ? 'Hoàn tất' : 'Done'}</span>
          </button>
        )}
      </div>

      {/* Vertical Sliding Stage (.u063-stage) */}
      <div className="u063-stage">
        {/* STEP 1 / 3 — Profile, Locked FTC Identity, Subteam & Personal Kiosk PIN */}
        <div className={`u063-q ${getStageClass(0)}`} aria-hidden={step !== 0}>
          <form onSubmit={handleProfileFormSubmit} className="space-y-4">
            <div>
              <div className="u063-step-eyebrow">
                {isVi ? '1 / 3 · HỒ SƠ BAN & TIỂU BAN' : '1 / 3 · DEPARTMENT & SUBTEAM PROFILE'}
              </div>
              <h2 className="u063-step-title">
                {isVi
                  ? 'Xác nhận danh tính FTC & chọn Tiểu ban'
                  : 'Confirm your FTC Identity & Subteam'}
              </h2>
              <p className="u063-step-desc">
                {isVi
                  ? 'Danh tính nhận diện được khóa cố định theo danh sách FTC. Chọn đúng tiểu ban của bạn và thiết lập PIN cá nhân dự phòng cho Kiosk Lab.'
                  : 'Your recognition identity is locked to the official FTC roster. Pick your subteam and optionally set a personal Kiosk fallback PIN.'}
              </p>
            </div>

            {/* Locked Read-Only FTC Identity Card */}
            <div
              className="rounded-2xl border p-4 space-y-3"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider font-semibold"
                  style={{ color: isOfficialEmailLocked ? 'var(--green)' : 'var(--fg-muted)' }}
                >
                  <LockMiniIllust size={13} />
                  <span>
                    {isOfficialEmailLocked
                      ? isVi
                        ? 'Danh tính FTC chính thức đã khóa theo email'
                        : 'Locked official FTC identity by email'
                      : isVi
                        ? 'Danh tính nhận diện (Chỉ đọc)'
                        : 'Recognition Identity (Read-only)'}
                  </span>
                </span>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  {showDept ? getDepartmentLabel(dept, isVi) : 'FTC'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div
                  className="sm:col-span-3 rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                >
                  <div>
                    <div className="text-[10px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                      {isVi ? 'Họ và tên' : 'Full Name'}
                    </div>
                    <div className="text-sm font-bold mt-0.5" style={{ color: 'var(--fg)' }}>
                      {resolvedName}
                    </div>
                  </div>
                  <div className="text-[11px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                    @{me.username}
                  </div>
                </div>
                <div
                  className="rounded-xl border px-3 py-2"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                >
                  <div className="text-[10px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                    {isVi ? 'Lớp' : 'Class'}
                  </div>
                  <div className="text-xs font-mono font-bold mt-0.5" style={{ color: 'var(--fg)' }}>
                    {resolvedClass || '—'}
                  </div>
                </div>
                <div
                  className="rounded-xl border px-3 py-2"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                >
                  <div className="text-[10px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                    {isVi ? 'Mã học sinh' : 'Student ID'}
                  </div>
                  <div className="text-xs font-mono font-bold mt-0.5" style={{ color: 'var(--fg)' }}>
                    {resolvedCode || '—'}
                  </div>
                </div>
                <div
                  className="rounded-xl border px-3 py-2"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                >
                  <div className="text-[10px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                    {isVi ? 'Ban chính thức' : 'Department'}
                  </div>
                  <div className="text-xs font-bold mt-0.5" style={{ color: 'var(--accent)' }}>
                    {showDept ? getDepartmentLabel(dept, isVi) : '—'}
                  </div>
                </div>
              </div>
            </div>

            {/* Subteam Selector Pills */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold" style={{ color: 'var(--fg)' }}>
                {isVi ? 'Tiểu ban cụ thể' : 'Subteam'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ATTENDANCE_SUBTEAMS[dept].map((st) => {
                  const selected = subteam === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onSubteamChange(st.id)}
                      className="px-3.5 py-2.5 rounded-xl border text-left text-xs font-semibold cursor-pointer transition flex items-center justify-between gap-2"
                      style={{
                        background: selected ? 'var(--accent-soft)' : 'var(--bg-sunken)',
                        borderColor: selected ? 'var(--accent)' : 'var(--line)',
                        color: 'var(--fg)',
                      }}
                    >
                      <span>{isVi ? st.labelVi : st.labelEn}</span>
                      <span
                        className="w-4 h-4 rounded-full border flex items-center justify-center shrink-0"
                        style={{
                          borderColor: selected ? 'var(--accent)' : 'var(--line-strong)',
                          background: selected ? 'var(--accent-fill)' : 'transparent',
                          color: 'var(--on-accent)',
                        }}
                        aria-hidden="true"
                      >
                        {selected && (
                          <svg width="9" height="9" viewBox="0 0 12 12" fill="none">
                            <path
                              d="M2.2 6.3L4.7 8.8L9.8 3.4"
                              stroke="currentColor"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Role + Personal PIN */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-semibold">
                <span style={{ color: 'var(--fg)' }}>
                  {isVi ? 'Vai trò (tuỳ chọn)' : 'Role (optional)'}
                </span>
                <input
                  value={memberRole}
                  onChange={(e) => onMemberRoleChange(e.target.value)}
                  placeholder={isVi ? 'VD: Subteam Lead / Thành viên' : 'e.g. Subteam Lead / Member'}
                  className="w-full rounded-xl border px-3 py-2.5 text-sm outline-none"
                  style={{
                    background: 'var(--bg-sunken)',
                    borderColor: 'var(--line-strong)',
                    color: 'var(--fg)',
                  }}
                />
              </label>

              <label className="block space-y-1 text-xs font-semibold">
                <span style={{ color: 'var(--fg)' }}>
                  {isVi
                    ? `PIN Kiosk dự phòng (4–6 số · ${me.profile?.hasPersonalPin ? 'Đã cài' : 'Chưa cài'})`
                    : `Personal Kiosk PIN (4–6 digits · ${me.profile?.hasPersonalPin ? 'Set' : 'Not set'})`}
                </span>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={personalPin}
                  onChange={(e) => onPersonalPinChange(e.target.value.replace(/\D/g, ''))}
                  placeholder={isVi ? 'Để trống nếu giữ nguyên...' : 'Leave blank to keep...'}
                  className="w-full rounded-xl border px-3 py-2.5 text-sm font-mono tracking-widest outline-none"
                  style={{
                    background: 'var(--bg-sunken)',
                    borderColor: 'var(--line-strong)',
                    color: 'var(--fg)',
                  }}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button type="submit" disabled={profileSaving} className="u063-next">
                <span>
                  {profileSaving
                    ? isVi
                      ? 'Đang lưu hồ sơ...'
                      : 'Saving profile...'
                    : setupStatus.hasProfile
                      ? isVi
                        ? 'Cập nhật hồ sơ & Tiếp tục →'
                        : 'Update Profile & Continue →'
                      : isVi
                        ? 'Lưu hồ sơ & Sang bước 2 →'
                        : 'Save Profile & Next Step →'}
                </span>
              </button>

              {setupStatus.hasProfile && (
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="u063-secondary"
                >
                  {isVi ? 'Bỏ qua sang Bước 2 →' : 'Skip to Step 2 →'}
                </button>
              )}
            </div>
          </form>
        </div>

        {/* STEP 2 / 3 — Face AI (128-d + Liveness) */}
        <div className={`u063-q ${getStageClass(1)}`} aria-hidden={step !== 1}>
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="u063-step-eyebrow">
                  {isVi ? '2 / 3 · KHUÔN MẶT AI (128-D + LIVENESS)' : '2 / 3 · ON-DEVICE FACE AI (128-D + LIVENESS)'}
                </div>
                <h2 className="u063-step-title">
                  {isVi ? 'Đăng ký mẫu khuôn mặt nhận diện' : 'Enroll Your Face AI Template'}
                </h2>
                <p className="u063-step-desc">
                  {isVi
                    ? 'Ảnh khuôn mặt không bao giờ rời khỏi thiết bị của bạn. Trình duyệt chỉ lưu vector 128 chiều để quét 1:1 (cá nhân) và 1:N (Kiosk Lab) tự hiện đúng tên & ban.'
                    : 'Raw photos never leave your device. Only a 128-d vector is stored so 1:1 (personal) and 1:N (Lab Kiosk) scans instantly identify you.'}
                </p>
              </div>
            </div>

            {/* Face Status Panel */}
            <div
              className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
              style={{
                background: 'var(--bg-sunken)',
                borderColor: setupStatus.faceRejected
                  ? 'var(--danger)'
                  : setupStatus.facePendingApproval
                    ? 'var(--amber)'
                    : setupStatus.hasFace
                      ? 'var(--green)'
                      : 'var(--line-strong)',
              }}
            >
              <div className="flex items-start gap-3">
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    background: setupStatus.faceRejected
                      ? 'rgba(242,139,130,0.16)'
                      : setupStatus.facePendingApproval
                        ? 'rgba(240,207,133,0.16)'
                        : setupStatus.hasFace
                          ? 'rgba(125,211,176,0.16)'
                          : 'var(--accent-soft)',
                    color: setupStatus.faceRejected
                      ? 'var(--danger)'
                      : setupStatus.facePendingApproval
                        ? 'var(--amber)'
                        : setupStatus.hasFace
                          ? 'var(--green)'
                          : 'var(--accent)',
                  }}
                >
                  <FaceCameraIllust size={22} />
                </div>

                <div className="space-y-1">
                  <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                    {setupStatus.faceRejected
                      ? isVi
                        ? 'Mẫu khuôn mặt bị từ chối — Cần đăng ký lại'
                        : 'Face template rejected — Please re-enroll'
                      : setupStatus.facePendingApproval
                        ? isVi
                          ? 'Mẫu khuôn mặt đã lưu — Đang chờ Admin duyệt'
                          : 'Face template saved — Pending Admin approval'
                        : setupStatus.hasFace
                          ? isVi
                            ? 'Mẫu khuôn mặt AI đã sẵn sàng'
                            : 'Face AI template is ready'
                          : isVi
                            ? 'Chưa đăng ký mẫu khuôn mặt 128-d'
                            : 'No 128-d face template enrolled yet'}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                    {me.profile?.faceEnrolledAt
                      ? `${isVi ? 'Đăng ký gần nhất:' : 'Last enrolled:'} ${new Date(me.profile.faceEnrolledAt).toLocaleString('vi-VN')}`
                      : isVi
                        ? 'Hỗ trợ chọn nhiều Camera (webcam tích hợp, USB, camera trước/sau).'
                        : 'Supports switching cameras (built-in, USB, front/rear).'}
                  </div>
                </div>
              </div>

              <span
                className="self-start sm:self-center px-3 py-1 rounded-full text-[11px] font-mono font-bold uppercase shrink-0"
                style={{
                  background: setupStatus.faceRejected
                    ? 'rgba(242,139,130,0.18)'
                    : setupStatus.facePendingApproval
                      ? 'rgba(240,207,133,0.18)'
                      : setupStatus.hasFace
                        ? 'rgba(125,211,176,0.18)'
                        : 'var(--bg-raised)',
                  color: setupStatus.faceRejected
                    ? 'var(--danger)'
                    : setupStatus.facePendingApproval
                      ? 'var(--amber)'
                      : setupStatus.hasFace
                        ? 'var(--green)'
                        : 'var(--fg-faint)',
                }}
              >
                {me.profile?.faceStatus || 'none'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {setupStatus.hasFace ? (
                <button type="button" onClick={() => setStep(2)} className="u063-next is-mint">
                  <span>{isVi ? 'Tiếp tục sang Bước 3 →' : 'Continue to Step 3 →'}</span>
                </button>
              ) : setupStatus.facePendingApproval && !setupStatus.hasPasskey ? (
                <button type="button" onClick={() => setStep(2)} className="u063-next">
                  <span>{isVi ? 'Tiếp tục sang Bước 3 →' : 'Continue to Step 3 →'}</span>
                </button>
              ) : (
                <button type="button" onClick={onEnrollFace} className="u063-next">
                  <FaceCameraIllust size={18} />
                  <span>
                    {setupStatus.faceRejected
                      ? isVi
                        ? 'Mở Camera đăng ký lại khuôn mặt →'
                        : 'Re-enroll Face with Camera →'
                      : me.profile?.hasFace
                        ? isVi
                          ? 'Mở Camera cập nhật khuôn mặt'
                          : 'Update Face with Camera'
                        : isVi
                          ? 'Mở Camera đăng ký khuôn mặt →'
                          : 'Open Camera to Enroll Face →'}
                  </span>
                </button>
              )}

              {setupStatus.hasFace && (
                <button type="button" onClick={onVerifyFace} className="u063-secondary">
                  <CheckinScanIllust size={16} />
                  <span>{isVi ? 'Quét thử ra tên' : 'Test Face Scan'}</span>
                </button>
              )}

              {me.profile?.hasFace && (setupStatus.hasFace || (setupStatus.facePendingApproval && !setupStatus.hasPasskey)) && (
                <button type="button" onClick={onEnrollFace} className="u063-secondary">
                  <span>{isVi ? 'Cập nhật mẫu' : 'Re-enroll'}</span>
                </button>
              )}

              {me.profile?.hasFace && (
                <button type="button" onClick={onResetFace} className="u063-danger">
                  <span>{isVi ? 'Xóa mẫu' : 'Reset'}</span>
                </button>
              )}

              {!setupStatus.hasFace && !(setupStatus.facePendingApproval && !setupStatus.hasPasskey) && (
                <button type="button" onClick={() => setStep(2)} className="u063-secondary">
                  <span>{isVi ? 'Làm bước 3 trước →' : 'Do Step 3 first →'}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* STEP 3 / 3 — Fingerprint / Passkey (WebAuthn #232) */}
        <div className={`u063-q ${getStageClass(2)}`} aria-hidden={step !== 2}>
          <div className="space-y-4">
            <div>
              <div className="u063-step-eyebrow">
                {isVi ? '3 / 3 · VÂN TAY / PASSKEY (WEBAUTHN)' : '3 / 3 · FINGERPRINT / PASSKEY (WEBAUTHN)'}
              </div>
              <h2 className="u063-step-title">
                {isVi ? 'Đăng ký Vân tay / Passkey thiết bị' : 'Register Device Fingerprint / Passkey'}
              </h2>
              <p className="u063-step-desc">
                {isVi
                  ? 'Hỗ trợ Windows Hello, Touch ID, Face ID hoặc vân tay Android. Passkey sẽ tự gắn tên của bạn để quét 1 chạm là nhận diện ngay.'
                  : 'Supports Windows Hello, Touch ID, Face ID, or Android Fingerprint. Automatically labeled with your member name for 1-touch recognition.'}
              </p>
            </div>

            {/* Optional Device Label + Primary Register Trigger */}
            <div
              className="rounded-2xl border p-4 space-y-3"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
            >
              <label className="block space-y-1.5 text-xs font-semibold">
                <span style={{ color: 'var(--fg)' }}>
                  {isVi ? 'Tên thiết bị (tuỳ chọn)' : 'Device label (optional)'}
                </span>
                <input
                  type="text"
                  maxLength={48}
                  value={passkeyDeviceLabel}
                  onChange={(e) => onPasskeyLabelChange(e.target.value)}
                  placeholder={
                    isVi
                      ? 'VD: Laptop Windows Hello, iPhone cá nhân...'
                      : 'e.g. MacBook Touch ID, Personal Phone...'
                  }
                  className="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none"
                  style={{
                    background: 'var(--bg-raised)',
                    borderColor: 'var(--line-strong)',
                    color: 'var(--fg)',
                  }}
                />
              </label>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={passkeyBusy}
                  onClick={onRegisterPasskey}
                  className="u063-next"
                >
                  <FingerprintWaveIllust size={18} />
                  <span>
                    {passkeyBusy
                      ? isVi
                        ? 'Đang mở xác thực...'
                        : 'Opening Passkey sheet...'
                      : passkeys.length > 0
                        ? isVi
                          ? 'Thêm Passkey thiết bị khác'
                          : 'Add Another Passkey'
                        : isVi
                          ? 'Đăng ký Vân tay / Passkey ngay →'
                          : 'Register Fingerprint / Passkey →'}
                  </span>
                </button>

                {passkeys.length > 0 && (
                  <button
                    type="button"
                    disabled={passkeyBusy}
                    onClick={onVerifyPasskey}
                    className="u063-secondary"
                  >
                    <CheckinScanIllust size={16} />
                    <span>{isVi ? 'Quét thử ra tên' : 'Test Passkey'}</span>
                  </button>
                )}

                {setupStatus.isComplete && (
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="u063-next is-mint"
                  >
                    <span>{isVi ? 'Xem trạng thái Hoàn tất →' : 'View Complete Summary →'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Registered Passkeys List */}
            {passkeys.length > 0 && (
              <div
                data-lenis-prevent
                data-lenis-prevent-wheel
                data-lenis-prevent-touch
                onWheel={(e) => e.stopPropagation()}
                className="space-y-2 max-h-48 overflow-y-auto overscroll-contain touch-pan-y pr-0.5"
              >
                {passkeys.map((pk) => (
                  <div
                    key={pk.id}
                    className="rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span style={{ color: 'var(--green)' }}>
                        <BiometricVaultIllust size={16} />
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold truncate" style={{ color: 'var(--fg)' }}>
                          {pk.deviceName}
                        </div>
                        <div className="text-[11px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                          {new Date(pk.createdAt).toLocaleDateString('vi-VN')}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeletePasskey(pk.id)}
                      className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer shrink-0"
                      style={{
                        background: 'transparent',
                        borderColor: 'var(--danger)',
                        color: 'var(--danger)',
                      }}
                    >
                      {isVi ? 'Xóa' : 'Delete'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* COMPLETION STAGE (.u063-done) */}
        <div className={`u063-q ${getStageClass(3)}`} aria-hidden={step !== 3}>
          <div className="u063-done">
            <div className="u063-done-ring" aria-hidden="true">
              {step === 3 && (
                <svg className="u063-done-svg" viewBox="0 0 64 64">
                  <circle className="u063-done-circle" cx="32" cy="32" r="26" />
                  <path className="u063-done-check" d="M21 33.5l7.5 7.5 15-16" />
                </svg>
              )}
            </div>

            <div className="space-y-1.5 max-w-md">
              <div className="u063-step-eyebrow" style={{ color: 'var(--green)' }}>
                {isVi ? '3 / 3 · HOÀN TẤT THIẾT LẬP' : '3 / 3 · ALL STEPS COMPLETE'}
              </div>
              <h2 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--fg)' }}>
                {isVi
                  ? 'Bạn đã sẵn sàng chấm công!'
                  : 'You are ready to check in!'}
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                {isVi
                  ? `Hồ sơ ${resolvedName} (${getDepartmentLabel(dept, isVi)} · ${getSubteamLabel(dept, me.profile?.subteam || subteam, isVi)}), Khuôn mặt AI và ${passkeys.length || me.passkeysCount} Passkey đã được kích hoạt.`
                  : `${resolvedName} (${getDepartmentLabel(dept, isVi)} · ${getSubteamLabel(dept, me.profile?.subteam || subteam, isVi)}), Face AI, and ${passkeys.length || me.passkeysCount} Passkey are active.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={onGoToCheckin}
                className="u063-next is-mint"
              >
                <CheckinScanIllust size={18} />
                <span>{isVi ? 'Vào Chấm công ngay →' : 'Go to Check-in Now →'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenBiometricManager}
                className="u063-secondary"
              >
                <BiometricVaultIllust size={16} />
                <span>{isVi ? 'Quản lý / Xóa Passkey & Khuôn mặt' : 'Manage / Delete Passkeys & Face'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
