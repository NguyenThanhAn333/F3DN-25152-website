import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
  WebAuthnAbortService,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import { apiClient, ApiError } from '../../services/apiClient';
import {
  getDepartmentLabel,
  getSubteamLabel,
  type AttendanceDepartment,
  type AttendancePasskeyVerifiedUser,
} from '../../types/attendance';
import './attendance-passkey-u232.css';

export type AttendancePasskeyMode =
  | 'identify'
  | 'verify'
  | 'register'
  | 'kiosk-discoverable'
  | 'kiosk-user';

export interface AttendancePasskeyMemberPreview {
  displayName: string;
  username?: string;
  avatarUrl?: string;
  className?: string;
  studentCode?: string;
  department?: AttendanceDepartment;
  subteam?: string;
}

export interface AttendancePasskeyAuthResult {
  kind: 'auth';
  mode: AttendancePasskeyMode;
  biometricToken: string;
  verifiedUser: AttendancePasskeyVerifiedUser;
}

export interface AttendancePasskeyRegisterResult {
  kind: 'register';
  mode: 'register';
  deviceName: string;
}

export type AttendancePasskeyResult =
  | AttendancePasskeyAuthResult
  | AttendancePasskeyRegisterResult;

interface AttendancePasskeySheetProps {
  open: boolean;
  mode: AttendancePasskeyMode;
  isVi: boolean;
  /** Required for kiosk-discoverable / kiosk-user modes */
  kioskToken?: string;
  /** Required for kiosk-user mode */
  targetUserId?: string;
  /** Optional custom device label for register mode */
  deviceLabel?: string;
  /** Member preview used during register or kiosk-user modes */
  memberPreview?: AttendancePasskeyMemberPreview | null;
  onClose: () => void;
  onComplete: (result: AttendancePasskeyResult) => void;
}

/** Lucian #232 — 6 sequential fingerprint paths */
const FINGERPRINT_PATHS = [
  'M43 12a31 31 0 0 1 31 31',
  'M12 43a31 31 0 0 1 22-29.7',
  'M20 58a27 27 0 0 1-2-15A25 25 0 0 1 68 43c0 6-1 11-3 16',
  'M27 66a33 33 0 0 1-3-11v-12a19 19 0 0 1 38 0v9',
  'M36 72a40 40 0 0 1-5-19V43a12 12 0 0 1 24 0v13c0 6-1 11-3 15',
  'M43 43v12c0 8 2 14 6 20',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function inferDefaultDeviceName(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (ua.includes('Windows')) return 'Windows Hello';
  if (ua.includes('Mac')) return 'Touch ID / Mac';
  if (ua.includes('Android')) return 'Android Fingerprint';
  if (ua.includes('iPhone') || ua.includes('iPad')) return 'Face ID / Touch ID';
  return 'F3DN Device Passkey';
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function cancelActiveWebAuthnCeremony(): void {
  try {
    WebAuthnAbortService.cancelCeremony();
  } catch {
    // Ignore if no ceremony is currently active
  }
}

type SheetPhase = 'scanning' | 'confirmed' | 'welcome' | 'error';

interface WelcomeDisplay {
  displayName: string;
  username?: string;
  avatarUrl?: string;
  className?: string;
  studentCode?: string;
  department?: AttendanceDepartment;
  subteam?: string;
  deviceName?: string;
  hasActiveShift?: boolean;
  isRegister: boolean;
}

export const AttendancePasskeySheet: React.FC<AttendancePasskeySheetProps> = ({
  open,
  mode,
  isVi,
  kioskToken,
  targetUserId,
  deviceLabel,
  memberPreview,
  onClose,
  onComplete,
}) => {
  const [phase, setPhase] = useState<SheetPhase>('scanning');
  const [litCount, setLitCount] = useState(0);
  const [errMsg, setErrMsg] = useState('');
  const [welcome, setWelcome] = useState<WelcomeDisplay | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const runIdRef = useRef(0);
  const pulseTimerRef = useRef<number | null>(null);
  const okTimerRef = useRef<number | null>(null);
  const doneTimerRef = useRef<number | null>(null);
  const pendingResultRef = useRef<AttendancePasskeyResult | null>(null);
  const completedRef = useRef(false);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const welcomeCtaRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const clearTimers = useCallback(() => {
    if (pulseTimerRef.current !== null) {
      window.clearInterval(pulseTimerRef.current);
      pulseTimerRef.current = null;
    }
    if (okTimerRef.current !== null) {
      window.clearTimeout(okTimerRef.current);
      okTimerRef.current = null;
    }
    if (doneTimerRef.current !== null) {
      window.clearTimeout(doneTimerRef.current);
      doneTimerRef.current = null;
    }
  }, []);

  const finishHandoff = useCallback(() => {
    clearTimers();
    if (completedRef.current) return;
    const result = pendingResultRef.current;
    if (!result) {
      onCloseRef.current();
      return;
    }
    completedRef.current = true;
    pendingResultRef.current = null;
    onCompleteRef.current(result);
  }, [clearTimers]);

  const handleCancelOrDismiss = useCallback(() => {
    if ((phase === 'welcome' || phase === 'confirmed') && pendingResultRef.current) {
      finishHandoff();
      return;
    }
    runIdRef.current += 1;
    clearTimers();
    cancelActiveWebAuthnCeremony();
    pendingResultRef.current = null;
    onCloseRef.current();
  }, [phase, finishHandoff, clearTimers]);

  const runFlow = useCallback(async () => {
    const runId = ++runIdRef.current;
    clearTimers();
    completedRef.current = false;
    pendingResultRef.current = null;
    setWelcome(null);
    setAvatarFailed(false);
    setErrMsg('');
    setPhase('scanning');

    const reduced = prefersReducedMotion();
    setLitCount(reduced ? FINGERPRINT_PATHS.length : 1);

    if (!browserSupportsWebAuthn() || typeof window.PublicKeyCredential === 'undefined') {
      setLitCount(0);
      setPhase('error');
      setErrMsg(
        isVi
          ? 'Trình duyệt hoặc thiết bị này chưa hỗ trợ Passkey (WebAuthn).'
          : 'This browser or device does not support WebAuthn Passkeys.'
      );
      return;
    }

    if (!reduced) {
      pulseTimerRef.current = window.setInterval(() => {
        setLitCount((n) => (n >= FINGERPRINT_PATHS.length ? 2 : n + 1));
      }, 220);
    }

    try {
      if (mode === 'register') {
        const { options } = await apiClient.getPasskeyRegisterOptions();
        if (runId !== runIdRef.current) return;

        const regResp = await startRegistration({
          optionsJSON: options as PublicKeyCredentialCreationOptionsJSON,
        });
        if (runId !== runIdRef.current) return;

        const resolvedDeviceName = deviceLabel?.trim() || inferDefaultDeviceName();
        const regResult = await apiClient.verifyPasskeyRegister(regResp, resolvedDeviceName);
        if (runId !== runIdRef.current) return;
        const savedDeviceName = regResult.passkey?.deviceName || resolvedDeviceName;

        if (pulseTimerRef.current !== null) {
          window.clearInterval(pulseTimerRef.current);
          pulseTimerRef.current = null;
        }
        setLitCount(FINGERPRINT_PATHS.length);
        setPhase('confirmed');

        const result: AttendancePasskeyRegisterResult = {
          kind: 'register',
          mode: 'register',
          deviceName: savedDeviceName,
        };
        pendingResultRef.current = result;

        const welcomeData: WelcomeDisplay = {
          displayName: memberPreview?.displayName || (isVi ? 'Thành viên F3DN' : 'F3DN Member'),
          username: memberPreview?.username,
          avatarUrl: memberPreview?.avatarUrl,
          className: memberPreview?.className,
          studentCode: memberPreview?.studentCode,
          department: memberPreview?.department,
          subteam: memberPreview?.subteam,
          deviceName: savedDeviceName,
          isRegister: true,
        };

        okTimerRef.current = window.setTimeout(() => {
          if (runId !== runIdRef.current) return;
          setWelcome(welcomeData);
          setPhase('welcome');
          doneTimerRef.current = window.setTimeout(() => {
            if (runId !== runIdRef.current) return;
            finishHandoff();
          }, reduced ? 750 : 1800);
        }, reduced ? 200 : 620);
      } else {
        const optionsReq =
          mode === 'identify'
            ? apiClient.getAttendancePasskeyOptions({ discoverable: true })
            : mode === 'verify'
              ? apiClient.getAttendancePasskeyOptions()
              : mode === 'kiosk-discoverable'
                ? apiClient.getAttendancePasskeyOptions({ discoverable: true }, kioskToken)
                : apiClient.getAttendancePasskeyOptions({ userId: targetUserId }, kioskToken);

        const { options } = await optionsReq;
        if (runId !== runIdRef.current) return;

        const authResp = await startAuthentication({
          optionsJSON: options as PublicKeyCredentialRequestOptionsJSON,
        });
        if (runId !== runIdRef.current) return;

        const verified = await apiClient.verifyAttendancePasskey(authResp, {
          autoSignIn: mode === 'identify',
        });
        if (runId !== runIdRef.current) return;

        if (pulseTimerRef.current !== null) {
          window.clearInterval(pulseTimerRef.current);
          pulseTimerRef.current = null;
        }
        setLitCount(FINGERPRINT_PATHS.length);
        setPhase('confirmed');

        const vu = verified.verifiedUser;
        const result: AttendancePasskeyAuthResult = {
          kind: 'auth',
          mode,
          biometricToken: verified.biometricToken,
          verifiedUser: vu,
        };
        pendingResultRef.current = result;

        const welcomeData: WelcomeDisplay = {
          displayName: vu.displayName,
          username: vu.username,
          avatarUrl: vu.avatarUrl,
          className: vu.className,
          studentCode: vu.studentCode,
          department: vu.department,
          subteam: vu.subteam,
          deviceName: vu.deviceName,
          hasActiveShift: vu.hasActiveShift,
          isRegister: false,
        };

        okTimerRef.current = window.setTimeout(() => {
          if (runId !== runIdRef.current) return;
          setWelcome(welcomeData);
          setPhase('welcome');
          doneTimerRef.current = window.setTimeout(() => {
            if (runId !== runIdRef.current) return;
            finishHandoff();
          }, reduced ? 750 : 1800);
        }, reduced ? 200 : 620);
      }
    } catch (err) {
      if (runId !== runIdRef.current) return;
      clearTimers();
      setLitCount(0);
      setPhase('error');

      if (err instanceof ApiError) {
        setErrMsg(err.message);
        return;
      }

      const raw = err instanceof Error ? err.message : '';
      const name = err instanceof Error ? err.name : '';

      if (/InvalidStateError/i.test(name) || /already registered/i.test(raw)) {
        setErrMsg(
          isVi
            ? 'Thiết bị này đã được đăng ký Passkey cho tài khoản của bạn rồi.'
            : 'This authenticator is already registered for your account.'
        );
      } else if (
        /NotAllowedError|AbortError/i.test(name) ||
        /NotAllowedError|AbortError|timed out|not allowed|cancel/i.test(raw)
      ) {
        setErrMsg(
          mode === 'register'
            ? isVi
              ? 'Bạn đã hủy hoặc hết thời gian chạm cảm biến vân tay. Bấm "Thử lại" để tiếp tục đăng ký.'
              : 'Registration was cancelled or timed out. Click "Retry" to touch the sensor again.'
            : isVi
              ? 'Đã hủy hoặc chưa tìm thấy Passkey phù hợp trên thiết bị này. Hãy thử lại hoặc đăng ký Passkey ở mục Setup.'
              : 'Cancelled or no matching Passkey found on this device. Retry or register a Passkey in Setup.'
        );
      } else {
        setErrMsg(
          raw ||
            (mode === 'register'
              ? isVi
                ? 'Không thể hoàn tất đăng ký Passkey. Vui lòng thử lại.'
                : 'Could not complete Passkey registration. Please try again.'
              : isVi
                ? 'Xác thực Vân tay / Passkey không thành công. Vui lòng thử lại.'
                : 'Passkey verification failed. Please try again.')
        );
      }
    }
  }, [
    clearTimers,
    deviceLabel,
    finishHandoff,
    isVi,
    kioskToken,
    memberPreview,
    mode,
    targetUserId,
  ]);

  const runFlowRef = useRef(runFlow);
  useEffect(() => {
    runFlowRef.current = runFlow;
  }, [runFlow]);

  const cancelRef = useRef(handleCancelOrDismiss);
  useEffect(() => {
    cancelRef.current = handleCancelOrDismiss;
  }, [handleCancelOrDismiss]);

  useEffect(() => {
    if (!open) {
      runIdRef.current += 1;
      clearTimers();
      cancelActiveWebAuthnCeremony();
      pendingResultRef.current = null;
      completedRef.current = false;
      setPhase('scanning');
      setLitCount(0);
      setErrMsg('');
      setWelcome(null);
      setAvatarFailed(false);
      if (prevFocusRef.current && document.contains(prevFocusRef.current)) {
        prevFocusRef.current.focus();
      }
      prevFocusRef.current = null;
      return undefined;
    }

    if (!prevFocusRef.current && document.activeElement instanceof HTMLElement) {
      prevFocusRef.current = document.activeElement;
    }
    window.requestAnimationFrame(() => {
      sheetRef.current?.focus();
    });

    void runFlowRef.current();
    return undefined;
  }, [open, mode, attempt, clearTimers]);

  useEffect(() => {
    if (open && phase === 'welcome') {
      window.requestAnimationFrame(() => {
        welcomeCtaRef.current?.focus();
      });
    }
  }, [open, phase]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      clearTimers();
      cancelActiveWebAuthnCeremony();
    };
  }, [clearTimers]);

  if (typeof document === 'undefined') return null;

  const isRegister = mode === 'register';
  const sheetTitle = isRegister
    ? isVi
      ? 'Đăng ký Vân tay / Passkey'
      : 'Register Fingerprint / Passkey'
    : mode === 'kiosk-user' && memberPreview?.displayName
      ? isVi
        ? `Xác thực Passkey · ${memberPreview.displayName}`
        : `Verify Passkey · ${memberPreview.displayName}`
      : mode === 'identify' || mode === 'kiosk-discoverable'
        ? isVi
          ? 'Quét Vân tay 1 chạm ra tên'
          : '1-Touch Passkey Identify'
        : isVi
          ? 'Xác thực Vân tay / Passkey'
          : 'Verify with Passkey';

  const statusText =
    phase === 'confirmed'
      ? isVi
        ? 'Đã xác nhận'
        : 'Confirmed'
      : phase === 'error'
        ? errMsg
        : isRegister
          ? isVi
            ? 'Chạm cảm biến vân tay / Windows Hello / Face ID để lưu Passkey…'
            : 'Touch your fingerprint sensor / Face ID / Windows Hello to save Passkey…'
          : isVi
            ? 'Chạm cảm biến vân tay / Windows Hello / Face ID để nhận diện…'
            : 'Touch your fingerprint sensor / Face ID / Windows Hello to verify…';

  const showSheet = phase === 'scanning' || phase === 'confirmed' || phase === 'error';
  const showWelcome = phase === 'welcome' && welcome !== null;

  return createPortal(
    <div
      data-lenis-prevent
      data-lenis-prevent-wheel
      data-lenis-prevent-touch
      className={`f3-att-u232-overlay overscroll-contain${open ? ' is-open' : ''}`}
      aria-hidden={!open}
    >
      <div
        className="f3-att-u232-dim"
        aria-hidden="true"
        onClick={handleCancelOrDismiss}
      />

      <div className="f3-att-u232-stage">
        {/* Lucian #232 Bottom Sheet (.u232-sh) */}
        <div
          ref={sheetRef}
          tabIndex={-1}
          className={`f3-att-u232-sh${showSheet ? ' is-visible' : ' is-leaving'}${
            phase === 'confirmed' ? ' is-ok' : ''
          }${phase === 'error' ? ' is-error' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-label={sheetTitle}
          aria-hidden={!open || !showSheet}
        >
          <div className="f3-att-u232-handle" aria-hidden="true" />
          <div className="f3-att-u232-kicker">
            <span>F3DN · PASSKEY</span>
            <span>·</span>
            <span>{isRegister ? (isVi ? 'ĐĂNG KÝ' : 'ENROLL') : 'WEBAUTHN'}</span>
          </div>
          <b>{sheetTitle}</b>

          <div className="f3-att-u232-fp" aria-hidden="true">
            <svg viewBox="0 0 86 86">
              {FINGERPRINT_PATHS.map((d, i) => (
                <path
                  key={d}
                  d={d}
                  className={i < litCount ? 'is-on' : undefined}
                />
              ))}
            </svg>
            <span className="ok" />
          </div>

          <small
            className={`f3-att-u232-status${
              phase === 'confirmed' ? ' is-ok' : phase === 'error' ? ' is-error' : ''
            }`}
            aria-live="polite"
          >
            {statusText}
          </small>

          {phase === 'scanning' && (
            <div className="f3-att-u232-hint">
              {isVi ? 'Nhấn ESC hoặc Hủy để đóng' : 'Press ESC or Cancel to dismiss'}
            </div>
          )}

          <div className="f3-att-u232-actions">
            {phase === 'error' && (
              <button
                type="button"
                className="f3-att-u232-btn is-primary"
                tabIndex={open && showSheet ? 0 : -1}
                onClick={() => setAttempt((a) => a + 1)}
              >
                {isVi ? 'Thử lại' : 'Retry'}
              </button>
            )}
            <button
              type="button"
              className="f3-att-u232-btn"
              tabIndex={open && showSheet ? 0 : -1}
              disabled={phase === 'confirmed'}
              onClick={handleCancelOrDismiss}
            >
              {phase === 'confirmed'
                ? isVi
                  ? 'Đang mở hồ sơ…'
                  : 'Opening…'
                : isVi
                  ? 'Hủy'
                  : 'Cancel'}
            </button>
          </div>
        </div>

        {/* Lucian #232 Welcome / Recognized Transition View (.u232-v2) */}
        <div
          className={`f3-att-u232-v2${showWelcome ? ' is-visible' : ''}`}
          role="status"
          aria-live="polite"
          aria-hidden={!showWelcome}
        >
          {welcome && (
            <>
              <div className="f3-att-u232-v2-badge">
                <span>✓</span>
                <span>
                  {welcome.isRegister
                    ? isVi
                      ? 'ĐÃ ĐĂNG KÝ PASSKEY'
                      : 'PASSKEY REGISTERED'
                    : isVi
                      ? 'ĐÃ NHẬN DIỆN VÂN TAY'
                      : 'PASSKEY RECOGNIZED'}
                </span>
              </div>

              <div className="f3-att-u232-v2-av" aria-hidden="true">
                {welcome.avatarUrl && !avatarFailed ? (
                  <img
                    src={welcome.avatarUrl}
                    alt={welcome.displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                  />
                ) : (
                  getInitials(welcome.displayName)
                )}
              </div>

              <h3>
                {welcome.isRegister
                  ? isVi
                    ? `Đã lưu Passkey, ${welcome.displayName}`
                    : `Passkey saved, ${welcome.displayName}`
                  : isVi
                    ? `Xin chào, ${welcome.displayName}`
                    : `Welcome, ${welcome.displayName}`}
              </h3>

              <div className="f3-att-u232-v2-meta">
                {(welcome.className || welcome.studentCode) && (
                  <span className="f3-att-u232-pill is-accent">
                    {[welcome.className, welcome.studentCode].filter(Boolean).join(' · ')}
                  </span>
                )}
                {welcome.department && (
                  <span className="f3-att-u232-pill is-dept">
                    {getDepartmentLabel(welcome.department, isVi)}
                    {welcome.subteam
                      ? ` · ${getSubteamLabel(welcome.department, welcome.subteam, isVi)}`
                      : ''}
                  </span>
                )}
              </div>

              <p className="f3-att-u232-v2-sub">
                {[
                  welcome.username ? `@${welcome.username}` : null,
                  welcome.deviceName ? `🔑 ${welcome.deviceName}` : null,
                  !welcome.isRegister && welcome.hasActiveShift !== undefined
                    ? welcome.hasActiveShift
                      ? isVi
                        ? '● Đang trong ca'
                        : '● Active Shift'
                      : isVi
                        ? '✓ Sẵn sàng Check-in'
                        : '✓ Ready to Check-in'
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>

              <div className="f3-att-u232-v2-bar" aria-hidden="true">
                <span key={`${welcome.displayName}-${attempt}`} />
              </div>

              <button
                ref={welcomeCtaRef}
                type="button"
                className="f3-att-u232-v2-cta"
                tabIndex={open && showWelcome ? 0 : -1}
                onClick={finishHandoff}
              >
                {welcome.isRegister
                  ? isVi
                    ? 'Hoàn tất →'
                    : 'Done →'
                  : isVi
                    ? 'Tiếp tục chấm công →'
                    : 'Continue →'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
