import React, { useEffect, useRef, useState } from 'react';
import './terms-consent-checklist.css';

interface TermsConsentChecklistProps {
  isVi: boolean;
  isBad?: boolean;
  shakeKey?: number;
  focusRef?: React.RefObject<HTMLButtonElement | null>;
  onAgreedChange: (agreed: boolean) => void;
  onViewTerms: () => void;
  onViewPrivacy: () => void;
  onViewMarketing?: () => void;
}

export const TermsConsentChecklist: React.FC<TermsConsentChecklistProps> = ({
  isVi,
  isBad = false,
  shakeKey = 0,
  focusRef,
  onAgreedChange,
  onViewTerms,
  onViewPrivacy,
  onViewMarketing,
}) => {
  const [checked, setChecked] = useState<[boolean, boolean, boolean]>([false, false, false]);
  const [confirmed, setConfirmed] = useState(false);
  const [liveText, setLiveText] = useState('');
  const allRef = useRef<HTMLInputElement>(null);
  const cascadeGenRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  const count = checked.filter(Boolean).length;
  const allChecked = count === 3;
  const indeterminate = count > 0 && count < 3;
  const requiredOk = checked[0] && checked[1];

  useEffect(() => {
    if (allRef.current) {
      allRef.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  useEffect(() => {
    if (!requiredOk && confirmed) {
      setConfirmed(false);
    }
    onAgreedChange(requiredOk);
  }, [requiredOk, confirmed, onAgreedChange]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const handleToggleAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    const want = e.target.checked;
    const gen = ++cascadeGenRef.current;
    clearTimers();
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const order: Array<0 | 1 | 2> = want ? [0, 1, 2] : [2, 1, 0];

    order.forEach((idx, step) => {
      const id = window.setTimeout(() => {
        if (cascadeGenRef.current !== gen) return;
        setChecked((prev) => {
          const next: [boolean, boolean, boolean] = [...prev] as [boolean, boolean, boolean];
          next[idx] = want;
          return next;
        });
      }, reduced ? 0 : step * 110);
      timersRef.current.push(id);
    });
  };

  const handleToggleItem = (idx: 0 | 1 | 2, value: boolean) => {
    cascadeGenRef.current += 1;
    clearTimers();
    setChecked((prev) => {
      const next: [boolean, boolean, boolean] = [...prev] as [boolean, boolean, boolean];
      next[idx] = value;
      return next;
    });
  };

  const handleConfirm = () => {
    if (!requiredOk || confirmed) return;
    setConfirmed(true);
    setLiveText(isVi ? 'Đã đồng ý điều khoản' : 'Terms accepted');
    onAgreedChange(true);
  };

  const items: Array<{
    idx: 0 | 1 | 2;
    required: boolean;
    label: string;
    onView: () => void;
  }> = [
    {
      idx: 0,
      required: true,
      label: isVi ? 'Điều khoản sử dụng' : 'Terms of service',
      onView: onViewTerms,
    },
    {
      idx: 1,
      required: true,
      label: isVi ? 'Sử dụng dữ liệu cá nhân' : 'Personal data use',
      onView: onViewPrivacy,
    },
    {
      idx: 2,
      required: false,
      label: isVi ? 'Email thông báo từ F3DN' : 'F3DN updates & emails',
      onView: onViewMarketing ?? onViewPrivacy,
    },
  ];

  return (
    <div
      key={`u411-${shakeKey}`}
      className={`f3-u411 ${isBad ? 'is-bad f3-u244-fd is-shake' : ''}`}
    >
      <div className="f3-u411-s">
        <label className="f3-u411-r f3-u411-all">
          <input
            ref={allRef}
            type="checkbox"
            checked={allChecked}
            onChange={handleToggleAll}
          />
          <span className="f3-u411-cb" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <circle className="bg" cx="12" cy="12" r="11" />
              <path className="ck" d="M7.4 12.4l3.1 3.1 6.1-6.6" />
              <path className="dash" d="M8 12h8" />
            </svg>
          </span>
          <span>{isVi ? 'Đồng ý tất cả' : 'Agree to all'}</span>
        </label>

        {items.map((item) => (
          <div key={item.idx} className="f3-u411-row">
            <label className="f3-u411-r">
              <input
                type="checkbox"
                checked={checked[item.idx]}
                onChange={(e) => handleToggleItem(item.idx, e.target.checked)}
              />
              <span className="f3-u411-cb" aria-hidden="true">
                <svg viewBox="0 0 20 20">
                  <path className="ck" d="M4.6 10.4l3.6 3.6 7.2-7.8" />
                </svg>
              </span>
              <span className={`f3-u411-tag ${item.required ? '' : 'is-opt'}`}>
                {item.required
                  ? isVi
                    ? 'Bắt buộc'
                    : 'Required'
                  : isVi
                    ? 'Tuỳ chọn'
                    : 'Optional'}
              </span>
              <span className="f3-u411-nm">{item.label}</span>
            </label>
            <button
              type="button"
              className="f3-u411-v"
              aria-label={isVi ? `Xem ${item.label}` : `View ${item.label}`}
              onClick={item.onView}
            >
              <svg viewBox="0 0 14 14" aria-hidden="true">
                <path d="M5 2.5 9.5 7 5 11.5" />
              </svg>
            </button>
          </div>
        ))}

        <button
          ref={focusRef}
          type="button"
          className={`f3-u411-go ${requiredOk ? 'is-ready' : ''} ${confirmed ? 'is-ok' : ''}`}
          aria-disabled={!requiredOk}
          onClick={handleConfirm}
        >
          <span>{isVi ? 'Đồng ý và tiếp tục' : 'Agree and continue'}</span>
          <span aria-hidden="true">
            <svg viewBox="0 0 16 16">
              <path d="M3.5 8.5l3 3 6-6.5" />
            </svg>
            {isVi ? 'Đã đồng ý' : 'Agreed'}
          </span>
        </button>
      </div>
      <p className="f3-u411-live" role="status">
        {liveText}
      </p>
    </div>
  );
};
