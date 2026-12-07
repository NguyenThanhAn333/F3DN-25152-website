import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useAppStore } from '../store/appStore';

export const AuthModal: React.FC = () => {
  const { authModalOpen, setAuthModalOpen, signIn, continueAsGuest, lang, pushToast } = useAppStore();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const isVi = lang === 'Vietnamese';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) return;
    setBusy(true);
    await signIn(username, displayName || username, password);
    setBusy(false);
    pushToast({
      title: isVi ? 'Đăng nhập thành công' : 'Signed in successfully',
      message: `@${username.trim().toLowerCase()}`,
      type: 'success',
    });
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
            className="f3-surface rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-5"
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
              <div className="space-y-1">
                <label className="text-xs font-semibold block" style={{ color: 'var(--fg-muted)' }}>
                  {isVi ? 'Tên tài khoản (handle)' : 'Username (handle)'}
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

              <div className="space-y-1">
                <label className="text-xs font-semibold block" style={{ color: 'var(--fg-muted)' }}>
                  {isVi ? 'Mật khẩu (tùy chọn)' : 'Password (optional)'}
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                  style={{
                    background: 'var(--bg-raised)',
                    borderColor: 'var(--line-strong)',
                    color: 'var(--fg)',
                  }}
                />
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <button type="submit" disabled={busy} className="f3-btn f3-btn-primary w-full">
                  {busy
                    ? isVi
                      ? 'Đang xử lý...'
                      : 'Signing in...'
                    : isVi
                      ? 'Đăng nhập / Tạo nhanh'
                      : 'Sign in / Quick join'}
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
