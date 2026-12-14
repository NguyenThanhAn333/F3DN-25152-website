import React, { useEffect, useId, useRef, useState } from 'react';
import { apiClient } from '../services/apiClient';
import { TwoFactorCodeInput } from '../ui/TwoFactorCodeInput';
import './password-reset-u405.css';

interface PasswordResetPanelProps {
  isVi: boolean;
  initialEmail?: string;
  onBack: () => void;
}

const COOL_SECONDS = 30;

export const PasswordResetPanel: React.FC<PasswordResetPanelProps> = ({
  isVi,
  initialEmail = '',
  onBack,
}) => {
  const inputId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const planeRef = useRef<HTMLSpanElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sendBtnRef = useRef<HTMLButtonElement>(null);
  const resendBtnRef = useRef<HTMLButtonElement>(null);

  const [email, setEmail] = useState(initialEmail);
  const [focused, setFocused] = useState(false);
  const [err, setErr] = useState('');
  const [shakeTick, setShakeTick] = useState(0);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [left, setLeft] = useState(COOL_SECONDS);

  // Real OTP + New Password state
  const [otpInput, setOtpInput] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetErr, setResetErr] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!sent || left <= 0) return undefined;
    const t = window.setInterval(() => {
      setLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [sent, left]);

  const flyPlane = (from: HTMLElement | null) => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const plane = planeRef.current;
    const box = boxRef.current;
    if (reduced || !plane || !box || !from || !plane.animate) return;
    const r = from.getBoundingClientRect();
    const bb = box.getBoundingClientRect();
    const k = box.offsetWidth / (bb.width || 1);
    const x = (r.left + r.width / 2 - bb.left - bb.width / 2) * k;
    const y = (r.top + r.height / 2 - bb.top - bb.height / 2) * k;
    plane.animate(
      [
        { opacity: 0, transform: `translate(${x}px,${y}px) rotate(10deg) scale(.6)` },
        { opacity: 1, transform: `translate(${x + 10}px,${y - 18}px) rotate(-6deg) scale(1.1)`, offset: 0.2 },
        { opacity: 1, transform: `translate(${x + 70}px,${y - 70}px) rotate(-18deg) scale(1)`, offset: 0.6 },
        { opacity: 0, transform: `translate(${x + 150}px,${y - 150}px) rotate(-30deg) scale(.55)` },
      ],
      { duration: 960, easing: 'cubic-bezier(.3,.1,.4,1)' }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) {
      setErr(isVi ? 'Vui lòng nhập địa chỉ email hợp lệ.' : 'Please enter a valid email address.');
      setShakeTick((n) => n + 1);
      inputRef.current?.focus();
      return;
    }
    setErr('');
    setSending(true);
    try {
      await apiClient.requestEmailOtp(v, 'reset');
      flyPlane(sendBtnRef.current);
      setDone(false);
      setResetErr('');
      setOtpInput('');
      window.setTimeout(() => {
        setSent(true);
        setLeft(COOL_SECONDS);
      }, 320);
    } catch (error) {
      setErr(error instanceof Error ? error.message : isVi ? 'Không thể gửi mã OTP.' : 'Failed to send OTP.');
      setShakeTick((n) => n + 1);
    } finally {
      setSending(false);
    }
  };

  const handleResend = async () => {
    if (left > 0 || sending) return;
    setSending(true);
    setResetErr('');
    try {
      await apiClient.requestEmailOtp(email.trim().toLowerCase(), 'reset');
      flyPlane(resendBtnRef.current);
      setLeft(COOL_SECONDS);
    } catch (error) {
      setResetErr(error instanceof Error ? error.message : isVi ? 'Không thể gửi lại mã OTP.' : 'Could not resend OTP.');
    } finally {
      setSending(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = otpInput.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setResetErr(isVi ? 'Vui lòng nhập đủ 6 chữ số OTP trong hộp thư.' : 'Please enter the 6-digit OTP from your inbox.');
      return;
    }
    if (newPassword.length < 8 || !/\d/.test(newPassword) || !/[^A-Za-z0-9\s]/.test(newPassword)) {
      setResetErr(
        isVi
          ? 'Mật khẩu mới cần ít nhất 8 ký tự, gồm 1 chữ số và 1 ký tự đặc biệt.'
          : 'New password needs 8+ chars, 1 digit, and 1 special character.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetErr(isVi ? 'Mật khẩu xác nhận không khớp.' : 'Passwords do not match.');
      return;
    }

    setResetting(true);
    setResetErr('');
    try {
      await apiClient.resetPasswordWithOtp(email.trim().toLowerCase(), cleanOtp, newPassword);
      setDone(true);
      setNewPassword('');
      setConfirmPassword('');
      setOtpInput('');
    } catch (error) {
      setResetErr(
        error instanceof Error ? error.message : isVi ? 'Đặt lại mật khẩu thất bại.' : 'Password reset failed.'
      );
    } finally {
      setResetting(false);
    }
  };

  const dashOffset = left <= 0 ? 0 : Number((62.8 * (1 - left / COOL_SECONDS)).toFixed(1));

  return (
    <div className="space-y-4">
      <div className={`f3-u405${sent ? ' is-sent' : ''}`}>
        <div ref={boxRef} className="f3-u405-box">
          <form className="f3-u405-a" onSubmit={handleSubmit} noValidate>
            <div
              key={shakeTick}
              className={`f3-u405-f${focused ? ' is-f' : ''}${focused || email ? ' is-up' : ''}${
                err ? ' is-err is-shake' : ''
              }`}
            >
              <input
                ref={inputRef}
                id={inputId}
                className="f3-u405-in"
                type="email"
                autoComplete="email"
                spellCheck={false}
                value={email}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (err) setErr('');
                }}
              />
              <label htmlFor={inputId}>{isVi ? 'Email tài khoản' : 'Account email'}</label>
            </div>
            {err && (
              <p className="text-xs mt-1.5 font-medium" style={{ color: 'var(--danger, #ef4444)' }}>
                {err}
              </p>
            )}
            <button ref={sendBtnRef} type="submit" disabled={sending} className="f3-u405-send">
              {sending
                ? isVi
                  ? 'Đang gửi mã OTP...'
                  : 'Sending OTP...'
                : isVi
                  ? 'Gửi mã OTP qua Email'
                  : 'Send Email OTP'}
            </button>
          </form>

          <div className="f3-u405-b">
            <svg className="f3-u405-env" viewBox="0 0 72 60" aria-hidden="true">
              <rect className="bk" x="6" y="16" width="60" height="40" rx="6" />
              <g className="letter">
                <rect className="lt" x="14" y="6" width="44" height="34" rx="4" />
                <path className="ln" d="M21 15h22M21 21h30M21 27h18" />
              </g>
              <path className="fr" d="M6 22v28a6 6 0 0 0 6 6h48a6 6 0 0 0 6-6V22L38.6 40.6a4.5 4.5 0 0 1-5.2 0z" />
              <path className="fl" d="M8 17.5c-1.2-.9-.6-1.5.9-1.5h54.2c1.5 0 2.1.6.9 1.5L38.4 37a4 4 0 0 1-4.8 0z" />
            </svg>
            <b>{isVi ? 'Đã gửi mã OTP tới email' : 'OTP sent to your email'}</b>
            <span className="f3-u405-to">
              <span>{email.trim()}</span>
              <button
                type="button"
                className="f3-u405-chg"
                onClick={() => {
                  setSent(false);
                  setDone(false);
                  window.setTimeout(() => inputRef.current?.focus(), 220);
                }}
              >
                {isVi ? 'Đổi' : 'Change'}
              </button>
            </span>
            <button
              ref={resendBtnRef}
              type="button"
              className={`f3-u405-re${left <= 0 ? ' is-ready' : ''}`}
              disabled={left > 0 || sending}
              onClick={() => void handleResend()}
            >
              <span className="f3-u405-ring" aria-hidden="true">
                <svg viewBox="0 0 26 26">
                  <circle className="tr" cx="13" cy="13" r="10" />
                  <circle className="pr" cx="13" cy="13" r="10" style={{ strokeDashoffset: dashOffset }} />
                </svg>
                <em>{left}</em>
                <i />
              </span>
              <span>{isVi ? 'Gửi lại' : 'Resend'}</span>
            </button>
          </div>

          <span ref={planeRef} className="f3-u405-plane" aria-hidden="true">
            <svg viewBox="0 0 30 30">
              <path className="p1" d="M3 14.2 27 4l-7.6 21.6-5.4-6.2z" />
              <path className="p2" d="M14 19.4 27 4 11.2 17.6l1.6 6.4z" />
            </svg>
          </span>
        </div>
      </div>

      {/* Real 6-digit Email OTP + New Password Form */}
      {sent && (
        <div
          className="rounded-2xl border p-4 space-y-3"
          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
        >
          {done ? (
            <div className="space-y-2 text-center py-1">
              <div className="text-xs font-bold" style={{ color: 'var(--green, #10b981)' }}>
                {isVi
                  ? 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới ngay bây giờ.'
                  : 'Password reset successful! You can now sign in with your new password.'}
              </div>
              <button
                type="button"
                onClick={onBack}
                className="px-4 py-2 rounded-xl border-0 text-xs font-bold cursor-pointer"
                style={{ background: 'var(--fg)', color: 'var(--bg)' }}
              >
                {isVi ? 'Đăng nhập ngay' : 'Sign in now'}
              </button>
            </div>
          ) : (
            <form className="space-y-3" onSubmit={handleConfirmReset}>
              <div className="pt-1 pb-1">
                <TwoFactorCodeInput
                  value={otpInput}
                  onChange={(next) => {
                    setOtpInput(next);
                    if (resetErr) setResetErr('');
                  }}
                  title={isVi ? 'Nhập mã xác thực 6 số' : 'Enter the verification code'}
                  subtitle={
                    isVi ? (
                      <>
                        Mã 6 chữ số đã gửi tới <b>{email.trim()}</b>
                      </>
                    ) : (
                      <>
                        The 6-digit code sent to <b>{email.trim()}</b>
                      </>
                    )
                  }
                  status={done ? 'ok' : resetting ? 'checking' : resetErr ? 'bad' : 'idle'}
                  statusText={
                    resetting
                      ? isVi
                        ? 'Đang kiểm tra mã…'
                        : 'Checking…'
                      : resetErr
                        ? resetErr
                        : left > 0
                          ? isVi
                            ? `Gửi lại mã sau ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
                            : `Resend code in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
                          : isVi
                            ? 'Bạn có thể gửi lại mã ngay'
                            : 'You can resend the code now'
                  }
                  disabled={resetting}
                  autoFocus
                  showIcon
                  ariaLabel={isVi ? 'Mã OTP 6 chữ số' : '6-digit verification code'}
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold" style={{ color: 'var(--fg-muted)' }}>
                    {isVi ? 'Mật khẩu mới' : 'New password'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="text-[11px] border-0 bg-transparent p-0 cursor-pointer underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    {showPw ? (isVi ? 'Ẩn' : 'Hide') : isVi ? 'Hiện' : 'Show'}
                  </button>
                </div>
                <input
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={isVi ? '8+ ký tự, 1 số, 1 ký tự đặc biệt' : '8+ chars, 1 number, 1 symbol'}
                  className="w-full px-3 py-2 rounded-xl border text-xs outline-none"
                  style={{ background: 'var(--bg)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold block" style={{ color: 'var(--fg-muted)' }}>
                  {isVi ? 'Xác nhận mật khẩu mới' : 'Confirm new password'}
                </label>
                <input
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 rounded-xl border text-xs outline-none"
                  style={{ background: 'var(--bg)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </div>

              {resetErr && (
                <p className="text-xs font-medium m-0" style={{ color: '#f87171' }} role="alert">
                  {resetErr}
                </p>
              )}

              <button
                type="submit"
                disabled={resetting || otpInput.length !== 6}
                className="w-full py-2.5 rounded-xl border-0 text-xs font-bold cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--fg)', color: 'var(--bg)' }}
              >
                {resetting
                  ? isVi
                    ? 'Đang đặt lại mật khẩu...'
                    : 'Resetting password...'
                  : isVi
                    ? 'Xác nhận OTP & Đặt mật khẩu mới'
                    : 'Verify OTP & Reset Password'}
              </button>
            </form>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={onBack}
        className="w-full py-2 text-xs font-semibold border-0 bg-transparent cursor-pointer hover:underline"
        style={{ color: 'var(--fg-muted)' }}
      >
        {isVi ? '← Quay lại đăng nhập' : '← Back to sign in'}
      </button>
    </div>
  );
};
