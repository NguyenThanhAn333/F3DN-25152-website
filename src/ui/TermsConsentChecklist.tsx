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
  const [readDone, setReadDone] = useState(false);
  const [readProgress, setReadProgress] = useState(0);
  const [readHint, setReadHint] = useState('');
  const [liveText, setLiveText] = useState('');
  const allRef = useRef<HTMLInputElement>(null);
  const txtRef = useRef<HTMLDivElement>(null);
  const cascadeGenRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  const count = checked.filter(Boolean).length;
  const allChecked = count === 3;
  const indeterminate = count > 0 && count < 3;
  const requiredOk = readDone && checked[0] && checked[1];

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

  const shakeTermsBox = () => {
    const el = txtRef.current;
    if (!el || typeof el.animate !== 'function') return;
    el.animate(
      [{ transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }],
      { duration: 280 }
    );
  };

  const handleTermsScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const max = el.scrollHeight - el.clientHeight;
    const p = max > 0 ? Math.min(1, el.scrollTop / max) : 1;
    setReadProgress(p);
    if (!readDone && p >= 0.94) {
      setReadDone(true);
      setReadHint('');
    }
  };

  const handleToggleAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    const want = e.target.checked;
    if (!readDone) {
      e.target.checked = false;
      shakeTermsBox();
      setReadHint(
        isVi ? 'Hãy cuộn đọc hết điều khoản trước' : 'Scroll the terms to the end first'
      );
      txtRef.current?.focus();
      return;
    }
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
    if (!requiredOk) {
      if (!readDone) {
        shakeTermsBox();
        setReadHint(
          isVi ? 'Hãy cuộn đọc hết điều khoản trước' : 'Scroll the terms to the end first'
        );
        txtRef.current?.focus();
      }
      return;
    }
    if (confirmed) return;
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

  const statusText = readDone
    ? isVi
      ? 'Đã đọc xong · Bạn có thể đồng ý ngay'
      : 'All read · You can agree now'
    : readHint ||
      (isVi
        ? 'Cuộn đọc đến cuối để mở khóa mục bắt buộc'
        : 'Read to the end to unlock required items');

  return (
    <div
      key={`u411-${shakeKey}`}
      className={`f3-u411 ${readDone ? 'is-read' : ''} ${isBad ? 'is-bad f3-u244-fd is-shake' : ''}`}
    >
      <div className="f3-u411-s">
        {/* Lucian #068 Scroll-to-Read Terms Box */}
        <div
          className="f3-u068-doc"
          style={{ '--p': readProgress.toFixed(3) } as React.CSSProperties}
        >
          <div
            ref={txtRef}
            className="f3-u068-txt"
            tabIndex={0}
            role="document"
            aria-label={isVi ? 'Tóm tắt điều khoản F3DN' : 'F3DN terms summary'}
            data-lenis-prevent
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onScroll={handleTermsScroll}
          >
            {isVi ? (
              <>
                <b>1. Mục đích sử dụng</b>
                <p>
                  Website F3DN #25152 phục vụ cộng đồng Robotics FTC, chia sẻ tài liệu STEM, mô phỏng F3Sim 1.0 và kết nối các đội tuyển.
                </p>
                <b>2. Tài khoản & Bảo mật</b>
                <p>
                  Mỗi email gắn với một tài khoản thành viên. Bạn có trách nhiệm giữ an toàn mật khẩu và không chia sẻ Admin Key.
                </p>
                <b>3. Nội dung Cộng đồng</b>
                <p>
                  Bài viết, hình ảnh và mã nguồn đăng trên Threads cần tuân thủ tinh thần Gracious Professionalism® của FIRST.
                </p>
                <b>4. Dữ liệu cá nhân</b>
                <p>
                  F3DN chỉ lưu trữ thông tin cần thiết cho hồ sơ cộng đồng và bảng xếp hạng; bạn có thể yêu cầu chỉnh sửa hoặc xóa bất kỳ lúc nào.
                </p>
              </>
            ) : (
              <>
                <b>1. Purpose</b>
                <p>
                  F3DN #25152 hosts our FTC robotics community, STEM resources, F3Sim 1.0 arena, and team collaboration tools.
                </p>
                <b>2. Accounts & Security</b>
                <p>
                  Each email holds one member account. Please keep your credentials safe and never share the F3DN Admin Key.
                </p>
                <b>3. Community Content</b>
                <p>
                  Threads, photos, and code snippets shared on F3DN should follow FIRST’s Gracious Professionalism® values.
                </p>
                <b>4. Personal Data</b>
                <p>
                  We store only essential account and leaderboard info, and you may update or request deletion at any time.
                </p>
              </>
            )}
          </div>
        </div>

        <div className="f3-u068-read" aria-live="polite">
          <i aria-hidden="true" />
          <span>{statusText}</span>
        </div>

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

        {items.map((item) => {
          const locked = item.required && !readDone;
          return (
            <div key={item.idx} className="f3-u411-row">
              <label className="f3-u411-r">
                <input
                  type="checkbox"
                  disabled={locked}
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
                {item.required && (
                  <svg className="f3-u068-lock" viewBox="0 0 14 14" aria-hidden="true">
                    <rect x="2.5" y="6" width="9" height="6.5" rx="1.5" />
                    <path d="M4.5 6V4.5a2.5 2.5 0 0 1 5 0V6" />
                  </svg>
                )}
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
          );
        })}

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
