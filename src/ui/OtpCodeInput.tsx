import React, { useRef, useState } from 'react';
import './otp-code-u406.css';

interface OtpCodeInputProps {
  expectedCode: string;
  isVi: boolean;
  onVerified: () => void;
}

const SLOTS = [0, 1, 2, 3, 4, 5];

export const OtpCodeInput: React.FC<OtpCodeInputProps> = ({
  expectedCode,
  isVi,
  onVerified,
}) => {
  const [vals, setVals] = useState<string[]>(['', '', '', '', '', '']);
  const [popTicks, setPopTicks] = useState<number[]>([0, 0, 0, 0, 0, 0]);
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const [status, setStatus] = useState<'idle' | 'busy' | 'err' | 'merge'>('idle');
  const [shakeTick, setShakeTick] = useState(0);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const focusAt = (idx: number) => {
    setActiveIdx(idx);
    if (idx >= 0 && inputRefs.current[idx]) {
      inputRefs.current[idx]?.focus({ preventScroll: true });
    }
  };

  const verifyCode = (code: string) => {
    setStatus('busy');
    setActiveIdx(-1);
    inputRefs.current[5]?.blur();
    window.setTimeout(() => {
      if (code === expectedCode) {
        setStatus('merge');
        window.setTimeout(() => {
          onVerified();
        }, 1250);
        return;
      }
      setStatus('err');
      setShakeTick((n) => n + 1);
      window.setTimeout(() => {
        setVals(['', '', '', '', '', '']);
        setStatus('idle');
        focusAt(0);
      }, 680);
    }, 620);
  };

  const fillDigits = (startIdx: number, raw: string) => {
    const digits = raw.replace(/\D/g, '').split('');
    if (digits.length === 0) return;
    const base = digits.length >= 6 ? 0 : startIdx;
    const next = [...vals];
    const nextPops = [...popTicks];
    digits.forEach((d, offset) => {
      if (base + offset < 6) {
        next[base + offset] = d;
        nextPops[base + offset] += 1;
      }
    });
    setVals(next);
    setPopTicks(nextPops);
    if (status === 'err') setStatus('idle');
    const firstEmpty = next.indexOf('');
    if (firstEmpty < 0) {
      verifyCode(next.join(''));
    } else {
      focusAt(Math.max(firstEmpty, Math.min(5, base + digits.length)));
    }
  };

  return (
    <div className="f3-u406">
      <div className="f3-u406-wrap">
        <div
          key={shakeTick}
          className={`f3-u406-row${status === 'busy' ? ' is-busy' : ''}${
            status === 'err' ? ' is-err is-shake' : ''
          }${status === 'merge' ? ' is-merge' : ''}`}
          role="group"
          aria-label={isVi ? 'Mã xác nhận 6 chữ số' : '6-digit verification code'}
        >
          {SLOTS.map((k) => {
            const val = vals[k];
            return (
              <div
                key={k}
                className={`f3-u406-b${val ? ' is-fill' : ''}${activeIdx === k ? ' is-cur' : ''}`}
                style={
                  {
                    '--i': k,
                    '--mx': `${(2.5 - k) * 47}px`,
                    '--d': Math.abs(2.5 - k) * 2,
                  } as React.CSSProperties
                }
              >
                <input
                  ref={(el) => {
                    inputRefs.current[k] = el;
                  }}
                  className="f3-u406-in"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete={k === 0 ? 'one-time-code' : 'off'}
                  aria-label={isVi ? `Chữ số ${k + 1}` : `Digit ${k + 1}`}
                  value={val}
                  onFocus={() => setActiveIdx(k)}
                  onBlur={() => setActiveIdx((cur) => (cur === k ? -1 : cur))}
                  onChange={(e) => {
                    if (status === 'busy' || status === 'merge') return;
                    const cleaned = e.target.value.replace(/\D/g, '');
                    if (!cleaned) {
                      const copy = [...vals];
                      copy[k] = '';
                      setVals(copy);
                      return;
                    }
                    const old = vals[k];
                    let add = cleaned;
                    if (old && cleaned.length > 1) {
                      add =
                        cleaned.indexOf(old) === 0
                          ? cleaned.slice(old.length)
                          : cleaned.slice(0, cleaned.length - old.length) || cleaned;
                    }
                    fillDigits(k, add);
                  }}
                  onPaste={(e) => {
                    const text = e.clipboardData?.getData('text');
                    if (!text) return;
                    e.preventDefault();
                    if (status !== 'busy' && status !== 'merge') fillDigits(k, text);
                  }}
                  onKeyDown={(e) => {
                    if (status === 'busy' || status === 'merge') return;
                    if (e.key === 'Backspace') {
                      e.preventDefault();
                      if (vals[k]) {
                        const copy = [...vals];
                        copy[k] = '';
                        setVals(copy);
                        focusAt(k);
                      } else if (k > 0) {
                        const copy = [...vals];
                        copy[k - 1] = '';
                        setVals(copy);
                        focusAt(k - 1);
                      }
                    } else if (e.key === 'ArrowLeft' && k > 0) {
                      e.preventDefault();
                      focusAt(k - 1);
                    } else if (e.key === 'ArrowRight' && k < 5) {
                      e.preventDefault();
                      focusAt(k + 1);
                    }
                  }}
                />
                <span
                  key={`${k}-${popTicks[k]}`}
                  className={`f3-u406-g${val ? ' is-pop' : ''}`}
                  aria-hidden="true"
                >
                  {val}
                </span>
              </div>
            );
          })}
        </div>

        <svg className="f3-u406-ck" viewBox="0 0 60 60" aria-hidden="true">
          <circle cx="30" cy="30" r="30" />
          <path d="M18 30.5l8 8L42.5 22" />
        </svg>
      </div>

      {status === 'err' && (
        <p className="text-xs mt-2 font-medium" style={{ color: 'var(--danger, #ef4444)' }}>
          {isVi ? 'Mã xác nhận chưa khớp, thử lại nhé.' : "That code didn't match, try again."}
        </p>
      )}
    </div>
  );
};
