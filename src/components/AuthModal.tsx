import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useAppStore } from '../store/appStore';

type FieldKey = 'username' | 'email' | 'password' | 'terms';

export const AuthModal: React.FC = () => {
  const { authModalOpen, setAuthModalOpen, signIn, continueAsGuest, lang, pushToast } = useAppStore();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [passFocused, setPassFocused] = useState(false);
  const [tried, setTried] = useState(false);
  const [listedErrors, setListedErrors] = useState<FieldKey[]>([]);
  const [shakeTick, setShakeTick] = useState(0);
  const [doneOk, setDoneOk] = useState(false);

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
    password: rules.every((r) => r.ok),
    terms: agreed,
  };

  const currentBad = (['username', 'email', 'password', 'terms'] as FieldKey[]).filter((k) => !valid[k]);
  const ready = currentBad.length === 0;

  const fieldMeta: Record<FieldKey, { label: string; err: string }> = {
    username: {
      label: isVi ? 'Tên tài khoản' : 'Username',
      err: isVi ? 'Vui lòng nhập tên tài khoản (ít nhất 2 ký tự)' : 'Please enter a username (2+ chars)',
    },
    email: {
      label: 'Email',
      err: isVi ? 'Email chưa đúng định dạng (vd: ten@fpt.edu.vn)' : 'That does not look like a valid email',
    },
    password: {
      label: isVi ? 'Mật khẩu' : 'Password',
      err: isVi ? 'Cần đủ 8+ ký tự, 1 chữ số và 1 ký tự đặc biệt' : 'Needs 8+ chars, a number, and a symbol',
    },
    terms: {
      label: isVi ? 'Quy tắc cộng đồng' : 'Community terms',
      err: isVi ? 'Vui lòng đồng ý quy tắc Cộng đồng F3DN' : 'Please agree to the F3DN terms',
    },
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (doneOk) return;
    setTried(true);
    if (currentBad.length > 0) {
      setListedErrors(currentBad);
      setShakeTick((t) => t + 1);
      window.setTimeout(() => focusField(currentBad[0]), 160);
      return;
    }

    setListedErrors([]);
    setDoneOk(true);
    window.setTimeout(async () => {
      await signIn(username, username, password);
      pushToast({
        title: isVi ? 'Đăng nhập thành công' : 'Signed in successfully',
        message: `@${username.trim().toLowerCase()}`,
        type: 'success',
      });
      setDoneOk(false);
      setPassword('');
      setTried(false);
    }, 850);
  };

  return (
    <AnimatePresence>
      {authModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setAuthModalOpen(false)}
          className="fixed inset-0 z-[90] grid place-items-center p-4 overflow-y-auto"
          style={{ background: 'rgba(2, 18, 47, 0.68)', backdropFilter: 'blur(12px)' }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            onClick={(e) => e.stopPropagation()}
            className={`f3-surface f3-u404 f3-u244 rounded-3xl p-6 sm:p-7 max-w-md w-full space-y-4 ${
              tried && currentBad.length > 0 ? 'is-err' : ''
            }`}
            data-lv={strength}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="f3-eyebrow m-0">F3DN · #25152</p>
                <h2 className="f3-display text-3xl mt-1 mb-0">
                  {isVi ? 'Tham gia Cộng đồng' : 'Join F3DN Community'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="border-0 bg-transparent text-xl cursor-pointer"
                style={{ color: 'var(--fg-faint)' }}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {/* Lucian #244 Collapsible Error Summary Banner */}
            <div className="f3-u244-sm" role="alert">
              <div>
                <div className="f3-u244-sb">
                  <b>
                    <i aria-hidden="true">!</i>
                    <span>
                      {isVi
                        ? `${currentBad.length} mục cần kiểm tra lại`
                        : `${currentBad.length} fields need attention`}
                    </span>
                  </b>
                  <ul>
                    {listedErrors.map((key) => {
                      const isFixed = !currentBad.includes(key);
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

            <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
              {/* Username */}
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

              {/* Email */}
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

              {/* Lucian #404 Floating-label Password + Blinking Eyelid + Strength Meter */}
              <div
                key={`p-${shakeTick}`}
                className={`f3-u244-fd ${tried && !valid.password ? 'is-bad is-shake' : ''}`}
              >
                <div className="f3-u244-bx">
                  <div
                    className={`f3-u404-f ${passFocused ? 'is-f' : ''} ${
                      passFocused || password ? 'is-up' : ''
                    }`}
                  >
                    <input
                      ref={passRef}
                      id="f3-auth-pass"
                      className="f3-u404-in"
                      type={showPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onFocus={() => setPassFocused(true)}
                      onBlur={() => setPassFocused(false)}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <label htmlFor="f3-auth-pass">{fieldMeta.password.label}</label>
                    <button
                      type="button"
                      className="f3-u404-eye"
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      aria-pressed={showPass}
                      onClick={() => setShowPass((prev) => !prev)}
                    >
                      <svg viewBox="0 0 20 20" aria-hidden="true">
                        <g className="lid">
                          <path d="M2 10s3-5.2 8-5.2S18 10 18 10s-3 5.2-8 5.2S2 10 2 10z" />
                          <circle cx="10" cy="10" r="2.4" />
                        </g>
                        <g className="lash">
                          <path d="M3 10.4c2 2.4 4.4 3.4 7 3.4s5-1 7-3.4M6 13l-1 1.6M10 14v1.8M14 13l1 1.6" />
                        </g>
                      </svg>
                    </button>
                  </div>
                </div>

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
              </div>

              {/* Lucian #244 Terms Checkbox */}
              <button
                key={`t-${shakeTick}`}
                ref={termsRef}
                type="button"
                role="checkbox"
                aria-checked={agreed}
                onClick={() => setAgreed((prev) => !prev)}
                className={`f3-u244-ag ${tried && !valid.terms ? 'is-bad is-shake' : ''}`}
              >
                <i aria-hidden="true" />
                <span>
                  {isVi
                    ? 'Tôi đồng ý với quy tắc văn minh của Cộng đồng F3DN'
                    : 'I agree to the F3DN Community guidelines'}
                </span>
              </button>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="submit"
                  className={`f3-u404-go ${ready ? 'is-awake' : ''} ${doneOk ? 'is-ok' : ''}`}
                  style={{ cursor: 'pointer' }}
                >
                  <span>{isVi ? 'Đăng nhập / Tạo nhanh' : 'Sign in / Quick join'}</span>
                  <svg viewBox="0 0 22 22" aria-hidden="true">
                    <path d="M5.5 11.5l4 4L17 7.5" />
                  </svg>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    continueAsGuest();
                    pushToast({
                      title: isVi ? 'Đang dùng chế độ Khách' : 'Continuing as Guest',
                      type: 'info',
                    });
                  }}
                  className="f3-btn f3-btn-line w-full"
                >
                  {isVi ? 'Tiếp tục với tư cách Khách' : 'Continue as Guest'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
