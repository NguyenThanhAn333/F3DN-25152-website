import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useAppStore } from '../store/appStore';

export const AuthModal: React.FC = () => {
  const { authModalOpen, setAuthModalOpen, signIn, continueAsGuest, lang, pushToast } = useAppStore();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [passFocused, setPassFocused] = useState(false);
  const [doneOk, setDoneOk] = useState(false);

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

  const ready = username.trim().length > 0 && rules.every((r) => r.ok);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || doneOk) return;
    setDoneOk(true);
    window.setTimeout(async () => {
      await signIn(username, displayName || username, password);
      pushToast({
        title: isVi ? 'Đăng nhập thành công' : 'Signed in successfully',
        message: `@${username.trim().toLowerCase()}`,
        type: 'success',
      });
      setDoneOk(false);
      setPassword('');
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
          className="fixed inset-0 z-[90] grid place-items-center p-4"
          style={{ background: 'rgba(2, 18, 47, 0.68)', backdropFilter: 'blur(12px)' }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            onClick={(e) => e.stopPropagation()}
            className="f3-surface f3-u404 rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-5"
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

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold block" style={{ color: 'var(--fg-muted)' }}>
                    {isVi ? 'Tên tài khoản' : 'Username'}
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="f3dn_builder"
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                    style={{
                      background: 'var(--bg-raised)',
                      borderColor: 'var(--line-strong)',
                      color: 'var(--fg)',
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold block" style={{ color: 'var(--fg-muted)' }}>
                    {isVi ? 'Tên hiển thị' : 'Display name'}
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={isVi ? 'Nguyễn Văn A' : 'Alex Nguyen'}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                    style={{
                      background: 'var(--bg-raised)',
                      borderColor: 'var(--line-strong)',
                      color: 'var(--fg)',
                    }}
                  />
                </div>
              </div>

              {/* Lucian #404 Floating-label Password + Blinking Eyelid + Strength Meter */}
              <div>
                <div
                  className={`f3-u404-f ${passFocused ? 'is-f' : ''} ${
                    passFocused || password ? 'is-up' : ''
                  }`}
                >
                  <input
                    id="f3-auth-pass"
                    className="f3-u404-in"
                    type={showPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onFocus={() => setPassFocused(true)}
                    onBlur={() => setPassFocused(false)}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <label htmlFor="f3-auth-pass">{isVi ? 'Mật khẩu' : 'Password'}</label>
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

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="submit"
                  aria-disabled={!ready}
                  className={`f3-u404-go ${ready ? 'is-awake' : ''} ${doneOk ? 'is-ok' : ''}`}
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
