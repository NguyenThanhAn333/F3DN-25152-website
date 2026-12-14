import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { apiClient } from '../services/apiClient';
import { useAppStore } from '../store/appStore';
import { TermsConsentChecklist } from '../ui/TermsConsentChecklist';
import { PasskeySheet } from '../ui/PasskeySheet';
import { TwoFactorCodeInput } from '../ui/TwoFactorCodeInput';
import { PasswordResetPanel } from './PasswordResetPanel';
import '../ui/auth-u062.css';

interface LastSignedInUser {
  displayName: string;
  username: string;
  email: string;
  avatarUrl?: string;
}

const readLastUser = (): LastSignedInUser | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem('f3dn_last_user_v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastSignedInUser>;
    if (parsed && typeof parsed.email === 'string' && parsed.email.includes('@')) {
      return {
        displayName: parsed.displayName || parsed.username || parsed.email.split('@')[0],
        username: parsed.username || parsed.email.split('@')[0],
        email: parsed.email,
        avatarUrl: parsed.avatarUrl || '',
      };
    }
  } catch {
    // ignore
  }
  return null;
};

type FieldKey = 'username' | 'email' | 'password' | 'terms';

export const AuthModal: React.FC = () => {
  const { authModalOpen, setAuthModalOpen, signIn, verify2faLogin, signUp, lang, pushToast, navigate } = useAppStore();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [resetMode, setResetMode] = useState(false);
  const [pending2faToken, setPending2faToken] = useState<string | null>(null);
  const [tfaCode, setTfaCode] = useState('');
  const [tfaError, setTfaError] = useState('');
  const [tfaBusy, setTfaBusy] = useState(false);
  const [tfaOk, setTfaOk] = useState(false);
  const [useBackupCode, setUseBackupCode] = useState(false);
  const [passkeyOpen, setPasskeyOpen] = useState(false);
  const [lastUser, setLastUser] = useState<LastSignedInUser | null>(() => readLastUser());
  const [useOtherOptions, setUseOtherOptions] = useState(false);

  useEffect(() => {
    if (authModalOpen) {
      const stored = readLastUser();
      setLastUser(stored);
      setUseOtherOptions(false);
      setUseBackupCode(false);
      setTfaOk(false);
    }
  }, [authModalOpen]);

  // Shared fields
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);

  // Focus & visibility
  const [emailFocused, setEmailFocused] = useState(false);
  const [passFocused, setPassFocused] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [cardShake, setCardShake] = useState(false);
  const [welcomeUser, setWelcomeUser] = useState<{ name: string; handle: string } | null>(null);
  const [showWelcome, setShowWelcome] = useState(false);
  const welcomeTimerRef = useRef<number | null>(null);

  // Validation & 3-stage morphing submit (idle -> busy spinner -> green checkmark)
  const [tried, setTried] = useState(false);
  const [listedErrors, setListedErrors] = useState<FieldKey[]>([]);
  const [signInErr, setSignInErr] = useState<string>('');
  const [signInErrField, setSignInErrField] = useState<'email' | 'password' | null>(null);
  const [shakeTick, setShakeTick] = useState(0);
  const [submitState, setSubmitState] = useState<'idle' | 'busy' | 'ok'>('idle');
  const [googleState, setGoogleState] = useState<'idle' | 'busy' | 'ok'>('idle');

  const userRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);
  const termsRef = useRef<HTMLButtonElement>(null);

  const isVi = lang === 'Vietnamese';

  const rules = useMemo(
    () => [
      { ok: password.length >= 8, label: isVi ? 'Ít nhất 8 ký tự' : '8+ characters' },
      { ok: /\d/.test(password), label: isVi ? 'Có ít nhất 1 chữ số' : 'A number' },
      { ok: /[^A-Za-z0-9\s]/.test(password), label: isVi ? 'Có ký tự đặc biệt' : 'A symbol' },
    ],
    [isVi, password]
  );

  const strength = useMemo(() => {
    if (!password) return 0;
    const pts =
      (password.length >= 8 ? 1 : 0) +
      (/\d/.test(password) ? 1 : 0) +
      (/[^A-Za-z0-9\s]/.test(password) ? 1 : 0) +
      (password.length >= 12 || (/[a-z]/.test(password) && /[A-Z]/.test(password)) ? 1 : 0);
    return Math.max(1, pts);
  }, [password]);

  const strengthLabels = isVi
    ? ['', 'Yếu', 'Trung bình', 'Mạnh', 'Rất mạnh']
    : ['', 'Weak', 'Fair', 'Strong', 'Very strong'];

  const valid = {
    username: username.trim().length >= 2,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()),
    password: mode === 'signin' ? password.length >= 4 : rules.every((r) => r.ok),
    terms: agreed,
  };

  const signupBad = (['username', 'email', 'password', 'terms'] as FieldKey[]).filter((k) => !valid[k]);
  const ready = mode === 'signin' ? valid.email && valid.password : signupBad.length === 0;

  const fieldMeta: Record<FieldKey, { label: string; err: string }> = {
    username: {
      label: isVi ? 'Tên tài khoản' : 'Username',
      err: isVi ? 'Vui lòng nhập tên tài khoản (ít nhất 2 ký tự)' : 'Please enter a username (2+ chars)',
    },
    email: {
      label: 'Email',
      err: isVi ? 'Email chưa đúng định dạng (vd: ten@fpt.edu.vn)' : 'Check your email address',
    },
    password: {
      label: isVi ? 'Mật khẩu' : 'Password',
      err: isVi ? 'Cần đủ 8+ ký tự, 1 chữ số và 1 ký tự đặc biệt' : 'Needs 8+ chars, a number, and a symbol',
    },
    terms: {
      label: isVi ? 'Điều khoản & Chính sách bảo mật' : 'Terms & Privacy Policy',
      err: isVi
        ? 'Vui lòng đồng ý với điều khoản và chính sách bảo mật'
        : 'Please agree to the Terms of Service and Privacy Policy',
    },
  };

  const switchMode = (next: 'signin' | 'signup') => {
    setMode(next);
    setTried(false);
    setListedErrors([]);
    setSignInErr('');
    setSignInErrField(null);
    setSubmitState('idle');
  };

  const focusField = (key: FieldKey) => {
    const map = {
      username: userRef.current,
      email: emailRef.current,
      password: passRef.current,
      terms: termsRef.current,
    };
    map[key]?.focus({ preventScroll: false });
  };

  const completeAuth = async (targetMode: 'signin' | 'signup') => {
    setSubmitState('busy');
    const result: {
      ok: boolean;
      error?: string;
      field?: string;
      requires2fa?: boolean;
      pendingToken?: string;
    } =
      targetMode === 'signup'
        ? await signUp(username.trim(), email.trim(), password)
        : await signIn(email.trim(), password);

    if (result.requires2fa && result.pendingToken) {
      setSubmitState('idle');
      setPending2faToken(result.pendingToken);
      setTfaCode('');
      setTfaError('');
      return;
    }

    if (!result.ok) {
      setSubmitState('idle');
      setShakeTick((t) => t + 1);
      setCardShake(false);
      window.requestAnimationFrame(() => setCardShake(true));
      if (targetMode === 'signin') {
        setSignInErr(result.error || (isVi ? 'Đăng nhập thất bại' : 'Sign in failed'));
        setSignInErrField(result.field === 'password' ? 'password' : 'email');
      } else {
        pushToast({
          title: isVi ? 'Đăng ký chưa thành công' : 'Sign up failed',
          message: result.error,
          type: 'error',
        });
      }
      return;
    }

    setSubmitState('ok');
    const handle = (targetMode === 'signup' ? username.trim() : email.split('@')[0] || 'member').toLowerCase();
    const displayName = targetMode === 'signup' ? username.trim() : email.split('@')[0] || 'F3DN Member';
    setWelcomeUser({ name: displayName, handle });

    window.setTimeout(() => {
      setShowWelcome(true);
      pushToast({
        title:
          targetMode === 'signup'
            ? isVi
              ? 'Tạo tài khoản thành công'
              : 'Account created'
            : isVi
              ? 'Đăng nhập thành công'
              : 'Signed in successfully',
        message: `@${handle}`,
        type: 'success',
      });
    }, 420);

    if (welcomeTimerRef.current) window.clearTimeout(welcomeTimerRef.current);
    welcomeTimerRef.current = window.setTimeout(() => {
      setShowWelcome(false);
      setWelcomeUser(null);
      setSubmitState('idle');
      setPassword('');
      setTried(false);
    }, 1850);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitState !== 'idle') return;

    if (mode === 'signin') {
      setSignInErr('');
      setSignInErrField(null);
      if (!valid.email) {
        setSignInErrField('email');
        setSignInErr(fieldMeta.email.err);
        setShakeTick((t) => t + 1);
        setCardShake(false);
        window.requestAnimationFrame(() => setCardShake(true));
        emailRef.current?.focus();
        return;
      }
      if (!valid.password) {
        setSignInErrField('password');
        setSignInErr(isVi ? 'Mật khẩu cần ít nhất 4 ký tự' : 'Password must be at least 4 characters');
        setShakeTick((t) => t + 1);
        setCardShake(false);
        window.requestAnimationFrame(() => setCardShake(true));
        passRef.current?.focus();
        return;
      }
      void completeAuth('signin');
      return;
    }

    // Signup validation (Lucian #244 + #404)
    setTried(true);
    if (signupBad.length > 0) {
      setListedErrors(signupBad);
      setShakeTick((t) => t + 1);
      window.setTimeout(() => focusField(signupBad[0]), 160);
      return;
    }
    setListedErrors([]);
    void completeAuth('signup');
  };

  const closeModal = () => {
    if (welcomeTimerRef.current) window.clearTimeout(welcomeTimerRef.current);
    setShowWelcome(false);
    setWelcomeUser(null);
    setSubmitState('idle');
    setResetMode(false);
    setPasskeyOpen(false);
    setAuthModalOpen(false);
  };

  return (
    <AnimatePresence>
      {(authModalOpen || welcomeUser) && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={closeModal}
          data-lenis-prevent
          onWheel={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[90] flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto"
          style={{ background: 'rgba(2, 18, 47, 0.68)', backdropFilter: 'blur(12px)' }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            onClick={(e) => e.stopPropagation()}
            data-lenis-prevent
            onWheel={(e) => e.stopPropagation()}
            onAnimationEnd={(e) => {
              if (e.animationName === 'f3-u062-no') setCardShake(false);
            }}
            className={`f3-surface f3-u404 f3-u244 f3-u062-card rounded-3xl p-5 sm:p-7 max-w-md w-full max-h-[90dvh] my-auto ${
              mode === 'signup' && tried && signupBad.length > 0 ? 'is-err' : ''
            } ${cardShake ? 'is-card-shake' : ''} ${showWelcome ? 'is-welcome' : ''}`}
            data-lv={strength}
          >
            <div className="f3-u062-main space-y-4">
              {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="f3-eyebrow">F3DN · #25152</p>
                <h2 className="f3-display text-3xl mt-1 mb-0">
                  {pending2faToken
                    ? isVi
                      ? 'Xác thực 2 bước (2FA)'
                      : 'Two-Factor Auth (2FA)'
                    : resetMode
                      ? isVi
                        ? 'Đặt lại mật khẩu'
                        : 'Reset password'
                      : mode === 'signin'
                        ? isVi
                          ? 'Đăng nhập F3DN'
                          : 'Sign in to F3DN'
                        : isVi
                          ? 'Tạo tài khoản mới'
                          : 'Create F3DN Account'}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="border-0 bg-transparent text-xl cursor-pointer"
                style={{ color: 'var(--fg-faint)' }}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {pending2faToken ? (
              <form
                className="space-y-4"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!tfaCode.trim() || tfaBusy) return;
                  setTfaBusy(true);
                  setTfaError('');
                  const res = await verify2faLogin(pending2faToken, tfaCode.trim());
                  setTfaBusy(false);
                  if (!res.ok) {
                    setTfaOk(false);
                    setTfaError(res.error || (isVi ? 'Mã xác thực không chính xác.' : 'Invalid verification code.'));
                    setCardShake(false);
                    window.requestAnimationFrame(() => setCardShake(true));
                    return;
                  }
                  setTfaOk(true);
                  window.setTimeout(() => {
                    setPending2faToken(null);
                    setTfaCode('');
                    setTfaOk(false);
                    setUseBackupCode(false);
                    setPassword('');
                    pushToast({
                      title: isVi ? 'Đăng nhập 2FA thành công!' : '2FA sign-in successful!',
                      message: res.usedBackupCode
                        ? isVi
                          ? 'Bạn vừa sử dụng 1 mã dự phòng một lần.'
                          : 'One-time backup code was used.'
                        : undefined,
                      type: 'success',
                    });
                  }, 420);
                }}
              >
                <p className="text-xs leading-relaxed text-center" style={{ color: 'var(--fg-muted)' }}>
                  {useBackupCode
                    ? isVi
                      ? 'Nhập 1 mã dự phòng một lần dạng XXXX-XXXX mà bạn đã lưu khi bật 2FA.'
                      : 'Enter one of your one-time backup codes (XXXX-XXXX).'
                    : isVi
                      ? 'Nhập mã 6 số từ ứng dụng Google Authenticator / Authy / Apple Passwords.'
                      : 'Enter the 6-digit code from your Authenticator app.'}
                </p>

                {useBackupCode ? (
                  <>
                    <input
                      type="text"
                      autoFocus
                      autoComplete="one-time-code"
                      inputMode="text"
                      value={tfaCode}
                      onChange={(e) => {
                        setTfaCode(e.target.value.toUpperCase());
                        if (tfaError) setTfaError('');
                      }}
                      placeholder="XXXX-XXXX"
                      maxLength={16}
                      className="w-full px-4 py-3 rounded-2xl border text-center text-xl font-mono tracking-[0.22em] outline-none"
                      style={{
                        background: 'var(--bg-raised)',
                        borderColor: tfaError ? '#ef4444' : 'var(--line-strong)',
                        color: 'var(--fg)',
                      }}
                    />
                    {tfaError && (
                      <p className="text-xs font-medium text-center" style={{ color: '#f87171' }} role="alert">
                        {tfaError}
                      </p>
                    )}
                  </>
                ) : (
                  <TwoFactorCodeInput
                    value={tfaCode}
                    onChange={(next) => {
                      setTfaCode(next);
                      if (tfaError) setTfaError('');
                    }}
                    onComplete={async (code) => {
                      if (tfaBusy || !pending2faToken) return;
                      setTfaBusy(true);
                      setTfaError('');
                      const res = await verify2faLogin(pending2faToken, code);
                      setTfaBusy(false);
                      if (!res.ok) {
                        setTfaOk(false);
                        setTfaError(res.error || (isVi ? 'Mã xác thực không chính xác.' : 'Invalid verification code.'));
                        return;
                      }
                      setTfaOk(true);
                      window.setTimeout(() => {
                        setPending2faToken(null);
                        setTfaCode('');
                        setTfaOk(false);
                        setPassword('');
                        pushToast({
                          title: isVi ? 'Đăng nhập 2FA thành công!' : '2FA sign-in successful!',
                          type: 'success',
                        });
                      }, 420);
                    }}
                    status={tfaOk ? 'ok' : tfaBusy ? 'checking' : tfaError ? 'bad' : 'idle'}
                    statusText={
                      tfaOk
                        ? isVi
                          ? 'Đã xác thực — đang đăng nhập…'
                          : 'Verified — signing you in…'
                        : tfaBusy
                          ? isVi
                            ? 'Đang kiểm tra mã…'
                            : 'Checking code…'
                          : tfaError || undefined
                    }
                    disabled={tfaBusy || tfaOk}
                    autoFocus
                    showIcon
                    ariaLabel={isVi ? 'Mã xác thực 2FA 6 số' : '6-digit 2FA verification code'}
                  />
                )}

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setUseBackupCode((v) => !v);
                      setTfaCode('');
                      setTfaError('');
                    }}
                    className="f3-u232-alt"
                  >
                    {useBackupCode
                      ? isVi
                        ? '← Dùng mã 6 số từ ứng dụng Authenticator'
                        : '← Use 6-digit Authenticator code'
                      : isVi
                        ? 'Dùng mã dự phòng một lần (XXXX-XXXX)'
                        : 'Use a one-time backup code (XXXX-XXXX)'}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPending2faToken(null);
                      setTfaCode('');
                      setTfaError('');
                      setTfaOk(false);
                      setUseBackupCode(false);
                    }}
                    className="px-4 py-2.5 rounded-2xl border text-xs font-semibold cursor-pointer"
                    style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}
                  >
                    {isVi ? 'Quay lại' : 'Back'}
                  </button>
                  <button
                    type="submit"
                    disabled={tfaBusy || tfaOk || (!useBackupCode && tfaCode.length !== 6) || !tfaCode.trim()}
                    className="flex-1 py-2.5 rounded-2xl border-0 text-xs font-bold cursor-pointer disabled:opacity-50"
                    style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                  >
                    {tfaBusy
                      ? isVi
                        ? 'Đang xác minh...'
                        : 'Verifying...'
                      : isVi
                        ? 'Xác nhận đăng nhập'
                        : 'Verify & Sign in'}
                  </button>
                </div>
              </form>
            ) : resetMode ? (
              <PasswordResetPanel
                isVi={isVi}
                initialEmail={email}
                onBack={() => setResetMode(false)}
              />
            ) : mode === 'signin' && lastUser && !useOtherOptions ? (
              <div className="f3-u232-wb">
                <div className="f3-u232-wb-av" aria-hidden="true">
                  {lastUser.avatarUrl ? (
                    <img src={lastUser.avatarUrl} alt={lastUser.displayName} referrerPolicy="no-referrer" />
                  ) : (
                    lastUser.displayName.slice(0, 1).toUpperCase()
                  )}
                </div>
                <h3>
                  {isVi ? `Chào mừng quay lại, ${lastUser.displayName}` : `Welcome back, ${lastUser.displayName}`}
                </h3>
                <p>
                  @{lastUser.username} · {lastUser.email}
                </p>
                <button
                  type="button"
                  className="f3-u232-pk is-primary"
                  onClick={() => setPasskeyOpen(true)}
                >
                  <svg viewBox="0 0 20 20" aria-hidden="true">
                    <circle cx="7.5" cy="7" r="3.3" fill="none" stroke="currentColor" strokeWidth="1.7" />
                    <path
                      d="M2 16.5c.6-2.8 2.7-4.3 5.5-4.3 1.2 0 2.3.3 3.2.8"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                    />
                    <circle cx="15" cy="12.5" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
                    <path d="M15 14.7v3.3M15 16.4h1.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                  <span>{isVi ? 'Đăng nhập nhanh bằng Passkey' : 'Sign in with a passkey'}</span>
                </button>
                <div className="f3-u232-wb-links">
                  <button
                    type="button"
                    className="f3-u232-alt"
                    onClick={() => {
                      setEmail(lastUser.email);
                      setUseOtherOptions(true);
                    }}
                  >
                    {isVi ? 'Các tùy chọn đăng nhập khác' : 'Other sign-in options'}
                  </button>
                  <span style={{ color: 'var(--line-strong)' }} aria-hidden="true">·</span>
                  <button
                    type="button"
                    className="f3-u232-alt"
                    onClick={() => {
                      try {
                        window.localStorage.removeItem('f3dn_last_user_v1');
                      } catch {
                        // ignore
                      }
                      setLastUser(null);
                      setEmail('');
                      setUseOtherOptions(true);
                    }}
                  >
                    {isVi ? 'Đổi tài khoản' : 'Switch account'}
                  </button>
                </div>
              </div>
            ) : (
            <>

            {/* Sign in / Sign up Mode Switcher */}
            <div
              className="grid grid-cols-2 rounded-full p-1 border"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
            >
              {(['signin', 'signup'] as const).map((m) => {
                const active = mode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => switchMode(m)}
                    className="py-1.5 rounded-full text-xs font-semibold border-0 cursor-pointer transition"
                    style={{
                      background: active ? 'var(--accent-fill)' : 'transparent',
                      color: active ? 'var(--on-accent)' : 'var(--fg-muted)',
                    }}
                  >
                    {m === 'signin'
                      ? isVi
                        ? 'Đăng nhập'
                        : 'Sign in'
                      : isVi
                        ? 'Đăng ký'
                        : 'Sign up'}
                  </button>
                );
              })}
            </div>

            {/* Lucian #244 Error Summary Banner (Signup) */}
            {mode === 'signup' && (
              <div className="f3-u244-sm" role="alert">
                <div>
                  <div className="f3-u244-sb">
                    <b>
                      <i aria-hidden="true">!</i>
                      <span>
                        {isVi
                          ? `${signupBad.length} mục cần kiểm tra lại`
                          : `${signupBad.length} fields need attention`}
                      </span>
                    </b>
                    <ul>
                      {listedErrors.map((key) => {
                        const isFixed = !signupBad.includes(key);
                        return (
                          <li key={key} className={isFixed ? 'is-fixed' : ''}>
                            <button type="button" onClick={() => focusField(key)}>
                              {fieldMeta[key].label}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
              {/* Username (Signup only) */}
              {mode === 'signup' && (
                <div
                  key={`u-${shakeTick}`}
                  className={`f3-u244-fd ${tried && !valid.username ? 'is-bad is-shake' : ''} ${
                    valid.username && username ? 'is-good' : ''
                  }`}
                >
                  <label className="text-xs font-semibold block mb-1" style={{ color: 'var(--fg-muted)' }}>
                    {fieldMeta.username.label}
                  </label>
                  <div className="f3-u244-bx">
                    <input
                      ref={userRef}
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="f3dn_builder"
                      className="f3-u244-in"
                    />
                    <span className="f3-u244-ok" aria-hidden="true" />
                  </div>
                  <div className="f3-u244-ms">
                    <div>
                      <span>{fieldMeta.username.err}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Email — Floating Label on Sign in (Lucian #403) / Validation field on Sign up (#244) */}
              {mode === 'signin' ? (
                <div
                  key={`em403-${shakeTick}`}
                  className={`f3-u404-f ${emailFocused ? 'is-f' : ''} ${
                    emailFocused || email ? 'is-up' : ''
                  } ${signInErrField === 'email' ? 'is-err f3-u244-fd is-shake' : ''}`}
                >
                  <input
                    ref={emailRef}
                    id="f3-auth-email"
                    className="f3-u404-in"
                    style={{ letterSpacing: 0 }}
                    type="email"
                    autoComplete="username"
                    spellCheck={false}
                    value={email}
                    onFocus={() => setEmailFocused(true)}
                    onBlur={() => setEmailFocused(false)}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (signInErrField === 'email') {
                        setSignInErrField(null);
                        setSignInErr('');
                      }
                    }}
                  />
                  <label htmlFor="f3-auth-email">Email</label>
                </div>
              ) : (
                <div
                  key={`e-${shakeTick}`}
                  className={`f3-u244-fd ${tried && !valid.email ? 'is-bad is-shake' : ''} ${
                    valid.email && email ? 'is-good' : ''
                  }`}
                >
                  <label className="text-xs font-semibold block mb-1" style={{ color: 'var(--fg-muted)' }}>
                    Email
                  </label>
                  <div className="f3-u244-bx">
                    <input
                      ref={emailRef}
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="member@fpt.edu.vn"
                      className="f3-u244-in"
                    />
                    <span className="f3-u244-ok" aria-hidden="true" />
                  </div>
                  <div className="f3-u244-ms">
                    <div>
                      <span>{fieldMeta.email.err}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Floating-label Password + Caps Lock + Animated Slash-Eye (Lucian #062) */}
              <div
                key={`p-${shakeTick}`}
                className={`f3-u244-fd ${
                  (mode === 'signup' && tried && !valid.password) || signInErrField === 'password'
                    ? 'is-bad is-shake'
                    : ''
                }`}
              >
                <div className="flex items-center justify-end mb-1 min-h-[16px]">
                  <span
                    className={`f3-u062-caps ${capsLockOn ? 'is-on' : ''}`}
                    aria-live="polite"
                  >
                    {isVi ? 'Caps Lock đang bật' : 'Caps Lock is on'}
                  </span>
                </div>
                <div className="f3-u244-bx">
                  <div
                    className={`f3-u404-f ${passFocused ? 'is-f' : ''} ${
                      passFocused || password ? 'is-up' : ''
                    } ${signInErrField === 'password' ? 'is-err' : ''}`}
                  >
                    <input
                      ref={passRef}
                      id="f3-auth-pass"
                      className="f3-u404-in"
                      type={showPass ? 'text' : 'password'}
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      value={password}
                      onFocus={() => setPassFocused(true)}
                      onBlur={() => {
                        setPassFocused(false);
                        setCapsLockOn(false);
                      }}
                      onKeyUp={(e) => {
                        if (typeof e.getModifierState === 'function') {
                          setCapsLockOn(e.getModifierState('CapsLock'));
                        }
                      }}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (signInErrField === 'password') {
                          setSignInErrField(null);
                          setSignInErr('');
                        }
                      }}
                    />
                    <label htmlFor="f3-auth-pass">{fieldMeta.password.label}</label>
                    <button
                      type="button"
                      className="f3-u404-eye"
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      aria-pressed={showPass}
                      onClick={() => setShowPass((prev) => !prev)}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <g className="f3-u062-eye-lid">
                          <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
                          <circle cx="12" cy="12" r="3" />
                        </g>
                        <path className="f3-u062-eye-slash" d="M4 4l16 16" />
                      </svg>
                    </button>
                  </div>
                </div>

                {mode === 'signin' && (
                  <div className="flex items-center justify-between gap-2 mt-1.5">
                    <span className="text-xs font-semibold" style={{ color: 'var(--danger)' }}>
                      {signInErr}
                    </span>
                    <button
                      type="button"
                      onClick={() => setResetMode(true)}
                      className="text-xs font-semibold hover:underline shrink-0 border-0 bg-transparent p-0 cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      {isVi ? 'Quên mật khẩu?' : 'Forgot password?'}
                    </button>
                  </div>
                )}

                {mode === 'signup' && (
                  <>
                    <div className="f3-u404-st">
                      <div
                        className="f3-u404-bars"
                        role="meter"
                        aria-label="Password strength"
                        aria-valuemin={0}
                        aria-valuemax={4}
                        aria-valuenow={strength}
                      >
                        {[0, 1, 2, 3].map((i) => (
                          <i key={i} className={i < strength ? 'is-on' : ''} />
                        ))}
                      </div>
                      <em>{strengthLabels[strength]}</em>
                    </div>

                    <ul className="f3-u404-rules">
                      {rules.map((r, idx) => (
                        <li key={idx} className={r.ok ? 'is-ok' : ''}>
                          <svg viewBox="0 0 18 18" aria-hidden="true">
                            <circle cx="9" cy="9" r="8" />
                            <path d="M5.6 9.3l2.3 2.3 4.6-4.8" />
                          </svg>
                          <span>{r.label}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>

              {/* Terms & Privacy Cascading Consent Checklist (Lucian #411) */}
              {mode === 'signup' && (
                <TermsConsentChecklist
                  isVi={isVi}
                  isBad={tried && !valid.terms}
                  shakeKey={shakeTick}
                  focusRef={termsRef}
                  onAgreedChange={setAgreed}
                  onViewTerms={() => {
                    setAuthModalOpen(false);
                    navigate('terms');
                  }}
                  onViewPrivacy={() => {
                    setAuthModalOpen(false);
                    navigate('privacy');
                  }}
                  onViewMarketing={() => {
                    pushToast({
                      title: isVi ? 'Thông báo từ F3DN #25152' : 'F3DN #25152 updates',
                      message: isVi
                        ? 'Tuỳ chọn nhận tin sự kiện STEM, workshop và giải đấu FTC mới nhất.'
                        : 'Optional updates on STEM workshops, robotics events, and FTC seasons.',
                      type: 'info',
                    });
                  }}
                />
              )}

              {/* 3-Stage Morphing Submit Button (Lucian #403 + #404) */}
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="submit"
                  className={`f3-u404-go ${ready || mode === 'signin' ? 'is-awake' : ''} ${
                    submitState === 'busy' ? 'is-busy' : ''
                  } ${submitState === 'ok' ? 'is-ok' : ''}`}
                  style={{ cursor: 'pointer' }}
                >
                  <span>
                    {mode === 'signin'
                      ? isVi
                        ? 'Đăng nhập'
                        : 'Sign in'
                      : isVi
                        ? 'Tạo tài khoản'
                        : 'Sign up'}
                  </span>
                  <i className="f3-u403-spin" aria-hidden="true" />
                  <svg viewBox="0 0 22 22" aria-hidden="true">
                    <path d="M5.5 11.5l4 4L17 7.5" />
                  </svg>
                </button>

                {/* Lucian #401 Animated Continue with Google Button */}
                <div className="f3-u401-div" aria-hidden="true">
                  {isVi ? 'hoặc' : 'or'}
                </div>

                <button
                  type="button"
                  aria-busy={googleState === 'busy' ? 'true' : undefined}
                  className={`f3-u401-b ${googleState === 'busy' ? 'is-busy' : ''} ${
                    googleState === 'ok' ? 'is-ok' : ''
                  }`}
                  onClick={async () => {
                    if (googleState !== 'idle' || submitState !== 'idle') return;
                    setGoogleState('busy');
                    try {
                      const providers = await apiClient.getAuthProviders();
                      if (providers.google) {
                        window.location.href = '/api/auth/google';
                        return;
                      }
                      setGoogleState('idle');
                      pushToast({
                        title: isVi ? 'Google OAuth chưa được cấu hình' : 'Google OAuth is not configured yet',
                        message: isVi
                          ? 'Admin cần thêm GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET trên Vercel.'
                          : 'Admin needs to set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on Vercel.',
                        type: 'warning',
                      });
                    } catch {
                      setGoogleState('idle');
                      pushToast({
                        title: isVi ? 'Không thể kết nối máy chủ Google OAuth' : 'Could not reach Google OAuth server',
                        type: 'error',
                      });
                    }
                  }}
                >
                  <span className="f3-u401-ic" aria-hidden="true">
                    <svg className="f3-u401-g" viewBox="0 0 48 48">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    </svg>
                    <svg className="f3-u401-arc" viewBox="0 0 20 20">
                      <g>
                        <circle cx="10" cy="10" r="8" stroke="#EA4335" strokeDashoffset="0" />
                        <circle cx="10" cy="10" r="8" stroke="#4285F4" strokeDashoffset="-12.57" />
                        <circle cx="10" cy="10" r="8" stroke="#34A853" strokeDashoffset="-25.13" />
                        <circle cx="10" cy="10" r="8" stroke="#FBBC05" strokeDashoffset="-37.7" />
                      </g>
                    </svg>
                    <svg className="f3-u401-ck" viewBox="0 0 20 20">
                      <path d="M4.8 10.4l3.4 3.4 7-7.4" />
                    </svg>
                  </span>
                  <span className="f3-u401-lb">
                    <span className="s0">{isVi ? 'Tiếp tục với Google' : 'Continue with Google'}</span>
                    <span className="s1" aria-hidden="true">{isVi ? 'Đang kết nối…' : 'Connecting…'}</span>
                    <span className="s2" aria-hidden="true">{isVi ? 'Đã đăng nhập' : 'Signed in'}</span>
                  </span>
                </button>

                {mode === 'signin' && (
                  <button
                    type="button"
                    className="f3-u232-pk mt-2"
                    onClick={() => setPasskeyOpen(true)}
                  >
                    <svg viewBox="0 0 20 20" aria-hidden="true">
                      <circle cx="7.5" cy="7" r="3.3" fill="none" stroke="currentColor" strokeWidth="1.7" />
                      <path
                        d="M2 16.5c.6-2.8 2.7-4.3 5.5-4.3 1.2 0 2.3.3 3.2.8"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                      />
                      <circle cx="15" cy="12.5" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
                      <path d="M15 14.7v3.3M15 16.4h1.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                    </svg>
                    <span>{isVi ? 'Đăng nhập nhanh bằng Passkey' : 'Sign in with a passkey'}</span>
                  </button>
                )}
              </div>
            </form>
            </>
            )}
            </div>

            <PasskeySheet
              open={passkeyOpen}
              isVi={isVi}
              identifier={email || lastUser?.email}
              onCancel={() => setPasskeyOpen(false)}
              onConfirmed={(loggedInUser) => {
                setPasskeyOpen(false);
                try {
                  window.localStorage.setItem('f3dn_user_v2', JSON.stringify(loggedInUser));
                } catch {
                  // ignore
                }
                pushToast({
                  type: 'success',
                  title: isVi
                    ? `Xin chào, ${loggedInUser.displayName}!`
                    : `Welcome back, ${loggedInUser.displayName}!`,
                  message: isVi ? 'Đã đăng nhập bằng Passkey.' : 'Signed in with Passkey.',
                });
                closeModal();
                window.location.reload();
              }}
            />

            {/* Lucian #062 Slide-In Welcome Confirmation Pane */}
            <div className="f3-u062-hi" aria-hidden={!showWelcome}>
              <span className="f3-u062-av" aria-hidden="true">
                {(welcomeUser?.name || 'F').slice(0, 1).toUpperCase()}
              </span>
              <h3 className="f3-display text-3xl mt-5" style={{ color: 'var(--fg)' }}>
                {isVi
                  ? `Chào mừng, ${welcomeUser?.name || 'F3DN'}`
                  : `Welcome in, ${welcomeUser?.name || 'F3DN'}`}
              </h3>
              <p className="font-mono text-xs mt-1.5" style={{ color: 'var(--fg-faint)' }}>
                @{welcomeUser?.handle || 'f3dn.member'} · F3DN #25152
              </p>
              <button
                type="button"
                tabIndex={showWelcome ? 0 : -1}
                onClick={closeModal}
                className="f3-btn f3-btn-primary text-xs py-2 px-5 mt-5"
              >
                {isVi ? 'Tiếp tục' : 'Continue'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
