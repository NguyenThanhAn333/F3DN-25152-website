import React, { useCallback, useEffect, useState } from 'react';
import {
  browserSupportsWebAuthn,
  startAuthentication,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import { apiClient } from '../services/apiClient';
import type { CommunityUser } from '../types';
import './passkey-u232.css';

interface PasskeySheetProps {
  open: boolean;
  isVi: boolean;
  identifier?: string;
  onCancel: () => void;
  onConfirmed: (user: CommunityUser) => void;
}

const FINGERPRINT_PATHS = [
  'M43 12a31 31 0 0 1 31 31',
  'M12 43a31 31 0 0 1 22-29.7',
  'M20 58a27 27 0 0 1-2-15A25 25 0 0 1 68 43c0 6-1 11-3 16',
  'M27 66a33 33 0 0 1-3-11v-12a19 19 0 0 1 38 0v9',
  'M36 72a40 40 0 0 1-5-19V43a12 12 0 0 1 24 0v13c0 6-1 11-3 15',
  'M43 43v12c0 8 2 14 6 20',
];

export const PasskeySheet: React.FC<PasskeySheetProps> = ({
  open,
  isVi,
  identifier,
  onCancel,
  onConfirmed,
}) => {
  const [litCount, setLitCount] = useState(0);
  const [ok, setOk] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [attempt, setAttempt] = useState(0);

  const runAuth = useCallback(async () => {
    setErrMsg('');
    setOk(false);
    setLitCount(1);

    if (!browserSupportsWebAuthn()) {
      setErrMsg(
        isVi
          ? 'Trình duyệt này chưa hỗ trợ Passkey (WebAuthn).'
          : 'This browser does not support WebAuthn Passkeys.'
      );
      return;
    }

    const pulseTimer = window.setInterval(() => {
      setLitCount((n) => (n >= FINGERPRINT_PATHS.length ? 2 : n + 1));
    }, 240);

    try {
      const { options } = await apiClient.getPasskeyLoginOptions(identifier);
      const assertion = await startAuthentication({
        optionsJSON: options as PublicKeyCredentialRequestOptionsJSON,
      });
      const verified = await apiClient.verifyPasskeyLogin(assertion);
      window.clearInterval(pulseTimer);
      setLitCount(FINGERPRINT_PATHS.length);
      setOk(true);
      window.setTimeout(() => {
        onConfirmed(verified.user);
      }, 650);
    } catch (err) {
      window.clearInterval(pulseTimer);
      setLitCount(0);
      const raw = err instanceof Error ? err.message : '';
      if (/NotAllowedError|AbortError|timed out|not allowed/i.test(raw)) {
        setErrMsg(
          isVi
            ? 'Đã hủy hoặc chưa có Passkey trên thiết bị này. Đăng nhập Email/Google → Trợ giúp → Bảo mật để thêm Passkey.'
            : 'Cancelled or no Passkey found on this device. Sign in with Email/Google → Help → Security to add one.'
        );
      } else {
        setErrMsg(
          raw ||
            (isVi
              ? 'Không thể xác thực Passkey. Vui lòng thử lại.'
              : 'Passkey verification failed. Please try again.')
        );
      }
    }
  }, [identifier, isVi, onConfirmed]);

  useEffect(() => {
    if (!open) {
      setLitCount(0);
      setOk(false);
      setErrMsg('');
      return undefined;
    }
    void runAuth();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, attempt, runAuth, onCancel]);

  return (
    <>
      <div
        className={`f3-u232-dim${open ? ' is-open' : ''}`}
        aria-hidden="true"
        onClick={onCancel}
      />
      <div
        className={`f3-u232-sh${open ? ' is-open' : ''}${ok ? ' is-ok' : ''}`}
        role="dialog"
        aria-hidden={!open}
        aria-label={isVi ? 'Xác nhận Passkey' : 'Confirm Passkey'}
      >
        <b>{isVi ? 'Đăng nhập bằng Passkey' : 'Sign in with Passkey'}</b>
        <div className="f3-u232-fp" aria-hidden="true">
          <svg viewBox="0 0 86 86">
            {FINGERPRINT_PATHS.map((d, i) => (
              <path key={d} d={d} className={i < litCount ? 'is-on' : undefined} />
            ))}
          </svg>
          <span className="ok" />
        </div>
        <small
          aria-live="polite"
          style={errMsg ? { color: '#f87171', maxWidth: 280, lineHeight: 1.45 } : undefined}
        >
          {ok
            ? isVi
              ? 'Đã xác thực sinh trắc học!'
              : 'Verified!'
            : errMsg ||
              (isVi
                ? 'Đang mở Windows Hello / Face ID / Vân tay…'
                : 'Waiting for Face ID / Touch ID / Windows Hello…')}
        </small>
        <div className="flex items-center gap-2 mt-1">
          {errMsg && (
            <button
              type="button"
              className="f3-u232-cx"
              style={{ background: 'var(--fg)', color: 'var(--bg)' }}
              onClick={() => setAttempt((a) => a + 1)}
            >
              {isVi ? 'Thử lại' : 'Retry'}
            </button>
          )}
          <button type="button" className="f3-u232-cx" onClick={onCancel}>
            {isVi ? 'Hủy' : 'Cancel'}
          </button>
        </div>
      </div>
    </>
  );
};
