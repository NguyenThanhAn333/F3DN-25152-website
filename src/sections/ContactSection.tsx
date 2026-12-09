import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ASSET_BASE } from '../data/content';
import { useAppStore } from '../store/appStore';
import { apiClient } from '../services/apiClient';
import { Reveal } from '../ui/Reveal';
import { GhostTextarea } from '../ui/GhostTextarea';
import './contact-envelope.css';

export const ContactSection: React.FC = () => {
  const { content, lang, pushToast, user } = useAppStore();
  const c = content.contact;
  const isVi = lang === 'Vietnamese';

  const copyItems = useMemo(
    () => [
      {
        id: 'email',
        tab: 'Email',
        icon: `${ASSET_BASE}/Contact%20us/Email%20logo.png`,
        value: c.email,
      },
      {
        id: 'team',
        tab: 'FTC ID',
        icon: `${ASSET_BASE}/F3DN%20logo.jpg`,
        value: 'FTC #25152 · FPT 3 Da Nang (F3DN)',
      },
      {
        id: 'address',
        tab: isVi ? 'Địa chỉ' : 'Address',
        icon: `${ASSET_BASE}/Contact%20us/Address%20logo.png`,
        value: c.address,
      },
    ],
    [c.address, c.email, isVi]
  );

  const [tabIdx, setTabIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number>(0);
  const cmdRef = useRef<HTMLSpanElement>(null);

  // Direct Contact Form State (Lucian #428 3D Envelope Folding)
  const formUid = useId();
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [message, setMessage] = useState('');
  const [formErr, setFormErr] = useState('');
  const [invalidFields, setInvalidFields] = useState<{
    name?: boolean;
    email?: boolean;
    message?: boolean;
  }>({});
  const [badShake, setBadShake] = useState(false);
  const [envPhase, setEnvPhase] = useState<'form' | 'busy' | 'fold' | 'fly' | 'sent'>('form');

  const stageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const againBtnRef = useRef<HTMLButtonElement>(null);
  const envTimersRef = useRef<number[]>([]);

  useEffect(
    () => () => {
      envTimersRef.current.forEach((t) => window.clearTimeout(t));
      envTimersRef.current = [];
    },
    []
  );

  useEffect(() => {
    if (user) {
      setSenderName((prev) => prev || user.displayName || user.username);
    }
  }, [user]);

  const activeItem = copyItems[tabIdx] ?? copyItems[0];

  const handleSelectTab = (idx: number) => {
    setTabIdx(idx);
    const el = cmdRef.current;
    if (el && el.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.animate(
        [
          { transform: 'translateY(-60%)', opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 360, easing: 'cubic-bezier(0.34, 1.45, 0.64, 1)' }
      );
    }
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(activeItem.value).catch(() => {});
    window.clearTimeout(timerRef.current);
    setCopied(false);
    window.requestAnimationFrame(() => setCopied(true));
    timerRef.current = window.setTimeout(() => setCopied(false), 1800);
    pushToast({
      title: isVi ? 'Đã sao chép' : 'Copied',
      message: activeItem.value,
      type: 'success',
    });
  };

  const buildGmailComposeUrl = () => {
    const subject = isVi
      ? `[Liên hệ F3DN] Tin nhắn từ ${senderName.trim() || 'Khách truy cập'}`
      : `[F3DN Contact] Message from ${senderName.trim() || 'Visitor'}`;
    const body = [
      `${isVi ? 'Họ và tên' : 'Name'}: ${senderName.trim() || '-'}`,
      `Email: ${senderEmail.trim() || '-'}`,
      '',
      message.trim(),
    ].join('\n');
    return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(c.email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (envPhase !== 'form') return;

    const cleanName = senderName.trim();
    const cleanEmail = senderEmail.trim();
    const cleanMsg = message.trim();

    const nextInvalid: { name?: boolean; email?: boolean; message?: boolean } = {};
    if (cleanName.length < 2) nextInvalid.name = true;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) nextInvalid.email = true;
    if (cleanMsg.length < 2) nextInvalid.message = true;

    setInvalidFields(nextInvalid);

    if (nextInvalid.name || nextInvalid.email || nextInvalid.message) {
      setFormErr(
        isVi
          ? 'Vui lòng kiểm tra các trường còn trống và định dạng email.'
          : 'Check the empty fields and email format.'
      );
      setBadShake(false);
      window.requestAnimationFrame(() => setBadShake(true));
      if (nextInvalid.name) nameInputRef.current?.focus({ preventScroll: true });
      else if (nextInvalid.email) emailInputRef.current?.focus({ preventScroll: true });
      return;
    }

    setFormErr('');
    setEnvPhase('busy');

    // Persist inquiry to F3DN backend first; fallback to FormSubmit/Gmail when offline
    void apiClient
      .submitContact({
        name: cleanName,
        email: cleanEmail,
        message: cleanMsg,
      })
      .then(() => {
        pushToast({
          type: 'success',
          title: isVi ? 'Đã gửi tin nhắn tới F3DN!' : 'Message sent to F3DN!',
          message: isVi
            ? `Nội dung của bạn đã được lưu trên hệ thống và chuyển tới ${c.email}.`
            : `Your message has been saved and routed to ${c.email}.`,
        });
      })
      .catch(() =>
        fetch(`https://formsubmit.co/ajax/${encodeURIComponent(c.email)}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            name: cleanName,
            email: cleanEmail,
            _replyto: cleanEmail,
            _subject: `[F3DN Website] Liên hệ mới từ ${cleanName}`,
            _template: 'table',
            message: cleanMsg,
          }),
        })
          .then((res) => {
            if (!res.ok) throw new Error('FormSubmit failed');
            pushToast({
              type: 'success',
              title: isVi ? 'Đã gửi tin nhắn tới F3DN!' : 'Message sent to F3DN!',
              message: isVi
                ? `Nội dung của bạn đã được chuyển tới ${c.email}.`
                : `Your message has been sent to ${c.email}.`,
            });
          })
          .catch(() => {
            window.open(buildGmailComposeUrl(), '_blank', 'noopener,noreferrer');
            pushToast({
              type: 'info',
              title: isVi ? 'Đã mở sẵn hộp thư Gmail' : 'Opened pre-filled Gmail',
              message: isVi
                ? 'Thông tin của bạn đã được điền sẵn — chỉ cần bấm Gửi!'
                : 'Your details are pre-filled — just hit Send!',
            });
          })
      );

    const rm =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, rm ? 0 : ms);
      envTimersRef.current.push(id);
    };

    later(() => {
      const cd = cardRef.current;
      const stage = stageRef.current;
      if (cd && stage) {
        const w = cd.offsetWidth;
        const h = cd.offsetHeight;
        stage.style.minHeight = `${h}px`;
        cd.style.width = `${w}px`;
        cd.style.height = `${h}px`;
        void cd.offsetWidth;
      }
      setEnvPhase('fold');
    }, 450);

    later(() => {
      setEnvPhase('fly');
    }, 1900);

    later(() => {
      setEnvPhase('sent');
      setMessage('');
      window.requestAnimationFrame(() => {
        againBtnRef.current?.focus({ preventScroll: true });
      });
    }, 2550);
  };

  const handleWriteAnother = () => {
    envTimersRef.current.forEach((t) => window.clearTimeout(t));
    envTimersRef.current = [];
    if (cardRef.current) {
      cardRef.current.style.width = '';
      cardRef.current.style.height = '';
    }
    if (stageRef.current) {
      stageRef.current.style.minHeight = '';
    }
    setInvalidFields({});
    setFormErr('');
    setBadShake(false);
    setEnvPhase('form');
    window.requestAnimationFrame(() => {
      nameInputRef.current?.focus({ preventScroll: true });
    });
  };

  const socials = [
    { name: 'YouTube', url: c.youtube, icon: `${ASSET_BASE}/Contact%20us/Youtube%20logo.png` },
    { name: 'Facebook', url: c.facebook, icon: `${ASSET_BASE}/Contact%20us/Facebook%20logo.png` },
    { name: 'TikTok', url: c.tiktok, icon: `${ASSET_BASE}/Contact%20us/Tiktok%20logo.png` },
    { name: 'Instagram', url: c.instagram, icon: `${ASSET_BASE}/Contact%20us/Instagram%20logo.png` },
  ];

  return (
    <section
      id="contact"
      className="py-20 sm:py-28 border-t"
      style={{ borderColor: 'var(--line)' }}
    >
      <div className="f3-container max-w-6xl">
        <div className="f3-stage-panel space-y-10">
          <Reveal className="text-center space-y-2">
            <p className="f3-eyebrow">{content.nav.contact}</p>
            <h2 className="f3-display" style={{ fontSize: 'var(--text-3xl)' }}>
              {c.title}
            </h2>
            <p className="text-sm sm:text-base max-w-xl mx-auto" style={{ color: 'var(--fg-muted)' }}>
              {isVi
                ? 'Điền nhanh biểu mẫu bên dưới để gửi trực tiếp tới hộp thư của đội F3DN — không cần mở ứng dụng mail.'
                : 'Fill out the quick form below to send a message straight to Team F3DN without composing an email manually.'}
            </p>
          </Reveal>

          {/* 2-Column Layout: Left Direct Contact Form + Right Quick Copy & Address */}
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] gap-6 lg:gap-8 items-start">
            {/* Direct Mail Form (Lucian #428 — 3D Folding Wax-Seal Envelope) */}
            <Reveal delay={0.04}>
              <div
                ref={stageRef}
                className={`f3-u428${envPhase === 'sent' ? ' is-sent' : ''}`}
              >
                <div
                  ref={cardRef}
                  className={`f3-u428-cd${badShake ? ' is-bad' : ''}${
                    envPhase === 'fold' || envPhase === 'fly' || envPhase === 'sent'
                      ? ' is-fold'
                      : ''
                  }${envPhase === 'fly' || envPhase === 'sent' ? ' is-fly' : ''}`}
                  onAnimationEnd={(e) => {
                    if (e.animationName === 'f3u428-shake') setBadShake(false);
                  }}
                >
                  <div aria-hidden="true" className="f3-u428-accent" />

                  <form onSubmit={handleSubmitForm} className="f3-u428-fm" noValidate>
                    <div
                      className="flex items-center justify-between gap-2 pb-2 border-b"
                      style={{ borderColor: 'var(--line)' }}
                    >
                      <div>
                        <p className="f3-eyebrow text-[10px]">
                          {isVi ? 'BIỂU MẪU GỬI MAIL TRỰC TIẾP' : 'DIRECT MESSAGE FORM'}
                        </p>
                        <h3 className="f3-display text-2xl mt-0.5" style={{ color: 'var(--fg)' }}>
                          {isVi ? 'Gửi lời nhắn tới F3DN' : 'Send a Message to F3DN'}
                        </h3>
                      </div>
                      <span
                        className="px-2.5 py-1 rounded-full font-mono text-[10px] border hidden sm:inline-block"
                        style={{
                          background: 'var(--accent-soft)',
                          borderColor: 'var(--line)',
                          color: 'var(--fg-muted)',
                        }}
                      >
                        → {c.email}
                      </span>
                    </div>

                    <div className="f3-u428-r2">
                      <div className="f3-u428-f">
                        <label htmlFor={`${formUid}-nm`}>
                          {isVi ? 'Họ và tên *' : 'Your Name *'}
                        </label>
                        <input
                          ref={nameInputRef}
                          id={`${formUid}-nm`}
                          type="text"
                          autoComplete="name"
                          required
                          aria-invalid={invalidFields.name ? 'true' : undefined}
                          value={senderName}
                          onChange={(e) => {
                            setSenderName(e.target.value);
                            if (invalidFields.name) {
                              setInvalidFields((prev) => ({ ...prev, name: false }));
                              setFormErr('');
                            }
                          }}
                          placeholder={isVi ? 'Nguyễn Văn A' : 'Jane Doe'}
                          className="f3-u428-in"
                        />
                      </div>

                      <div className="f3-u428-f">
                        <label htmlFor={`${formUid}-em`}>
                          {isVi ? 'Email của bạn *' : 'Your Email *'}
                        </label>
                        <input
                          ref={emailInputRef}
                          id={`${formUid}-em`}
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          required
                          aria-invalid={invalidFields.email ? 'true' : undefined}
                          value={senderEmail}
                          onChange={(e) => {
                            setSenderEmail(e.target.value);
                            if (invalidFields.email) {
                              setInvalidFields((prev) => ({ ...prev, email: false }));
                              setFormErr('');
                            }
                          }}
                          placeholder="you@example.com"
                          className="f3-u428-in"
                        />
                      </div>
                    </div>

                    <div
                      className="f3-u428-f f3-u428-msg-wrap"
                      data-invalid={invalidFields.message ? 'true' : undefined}
                    >
                      <label>{isVi ? 'Nội dung tin nhắn *' : 'Message *'}</label>
                      <GhostTextarea
                        required
                        rows={4}
                        value={message}
                        onChange={(val) => {
                          setMessage(val);
                          if (invalidFields.message) {
                            setInvalidFields((prev) => ({ ...prev, message: false }));
                            setFormErr('');
                          }
                        }}
                        ariaLabel={isVi ? 'Nội dung tin nhắn' : 'Message'}
                        placeholder={
                          isVi
                            ? 'Nhập nội dung... (Thử gõ "Xin chào" hoặc "Mình muốn" rồi nhấn Tab)'
                            : 'Write a message... (Try typing "Hello" or "We would" and press Tab)'
                        }
                        suggestions={
                          isVi
                            ? [
                                'Xin chào đội F3DN #25152, mình muốn trao đổi về việc hợp tác và giao lưu Robotics.',
                                'Mình muốn tìm hiểu thêm về cách tham gia hoặc tài trợ cho đội tuyển FTC #25152.',
                                'Cảm ơn đội F3DN vì những hoạt động STEM rất ý nghĩa! Mình muốn kết nối cùng đội.',
                              ]
                            : [
                                'Hello Team F3DN #25152, we would love to discuss a robotics collaboration.',
                                'We would like to learn more about sponsoring or mentoring FTC Team #25152.',
                                'Thank you for your inspiring STEM outreach! Let’s connect soon.',
                              ]
                        }
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <button
                        type="submit"
                        className="f3-u428-go"
                        aria-busy={envPhase !== 'form' ? 'true' : undefined}
                        aria-label={
                          envPhase !== 'form'
                            ? isVi
                              ? 'Đang gửi…'
                              : 'Sending…'
                            : isVi
                              ? 'Gửi tới mail F3DN'
                              : 'Send to F3DN Mail'
                        }
                      >
                        {isVi ? 'Gửi tới mail F3DN' : 'Send to F3DN Mail'}
                      </button>

                      <a
                        href={buildGmailComposeUrl()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-xs underline underline-offset-4 hover:opacity-80"
                        style={{ color: 'var(--fg-faint)' }}
                      >
                        {isVi ? 'Hoặc mở sẵn bằng Gmail ↗' : 'Or open pre-filled in Gmail ↗'}
                      </a>
                    </div>

                    <p className="f3-u428-er" role="alert">
                      {formErr}
                    </p>
                  </form>

                  {/* 3D Folding Wax-Sealed Envelope Overlay */}
                  <div className="f3-u428-env" aria-hidden="true">
                    <svg className="f3-u428-bk" viewBox="0 0 132 90" preserveAspectRatio="none">
                      <path d="M0 0 60 48 0 90z" fill="#F7E6C8" />
                      <path d="M132 0 72 48 132 90z" fill="#F7E6C8" />
                      <path d="M0 90 66 42 132 90z" fill="#FBEDD5" />
                      <path
                        d="M0 90 66 42 132 90"
                        fill="none"
                        stroke="#E2C595"
                        strokeWidth="1"
                      />
                    </svg>
                    <div className="f3-u428-flap">
                      <svg viewBox="0 0 132 56" preserveAspectRatio="none">
                        <path d="M0 0 66 54 132 0z" fill="#F1D9AE" />
                        <path
                          d="M0 0 66 54 132 0"
                          fill="none"
                          stroke="#DDBB84"
                          strokeWidth="1"
                        />
                      </svg>
                    </div>
                    <svg className="f3-u428-seal" viewBox="0 0 20 20">
                      <circle cx="10" cy="10" r="9" fill="#E5484D" />
                      <path
                        d="M10 14.2c-2.7-1.7-4-3-4-4.5 0-1 .8-1.8 1.8-1.8.9 0 1.7.5 2.2 1.3.5-.8 1.3-1.3 2.2-1.3 1 0 1.8.8 1.8 1.8 0 1.5-1.3 2.8-4 4.5z"
                        fill="#fff"
                      />
                    </svg>
                  </div>
                </div>

                {/* Animated Mint Checkmark Sent Overlay */}
                <div className="f3-u428-ok" role="status">
                  <svg className="f3-u428-ck" viewBox="0 0 52 52" aria-hidden="true">
                    <circle cx="26" cy="26" r="24" />
                    <path d="m16.5 26.5 6.5 6.5 12.5-14" />
                  </svg>
                  <b>{isVi ? 'Đã gửi thư!' : 'Sent'}</b>
                  <p>
                    {isVi
                      ? `Tin nhắn đã chuyển tới ${c.email}. Đội F3DN sẽ phản hồi sớm nhất!`
                      : `Delivered to ${c.email}. We usually reply within one business day.`}
                  </p>
                  <button
                    ref={againBtnRef}
                    type="button"
                    className="f3-u428-again"
                    tabIndex={envPhase === 'sent' ? 0 : -1}
                    onClick={handleWriteAnother}
                  >
                    {isVi ? 'Viết thư khác' : 'Write another'}
                  </button>
                </div>
              </div>
            </Reveal>

            {/* Right Column: Quick Copy Box + Address Map */}
            <div className="space-y-5">
              {/* Lucian #008 Animated Quick Copy Box */}
              <Reveal delay={0.08}>
                <div className={`f3-u008 ${copied ? 'is-copied' : ''}`}>
                  <div className="f3-u008-tabs" role="tablist" aria-label="Quick copy contact info">
                    {copyItems.map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={tabIdx === idx}
                        className="f3-u008-tab"
                        onClick={() => handleSelectTab(idx)}
                      >
                        {item.tab}
                      </button>
                    ))}
                  </div>

                  <div className="f3-u008-box">
                    <img
                      src={activeItem.icon}
                      alt={activeItem.tab}
                      className="w-11 h-11 rounded-full object-cover border shrink-0"
                      style={{ borderColor: 'var(--line-strong)' }}
                    />

                    <code className="f3-u008-code">
                      <span ref={cmdRef} className="inline-block">
                        {activeItem.value}
                      </span>
                    </code>

                    <button
                      type="button"
                      onClick={handleCopy}
                      className="f3-u008-btn"
                      aria-label={isVi ? 'Sao chép thông tin' : 'Copy contact info'}
                    >
                      <svg className="f3-u008-cp" viewBox="0 0 24 24" aria-hidden="true">
                        <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
                        <path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
                      </svg>
                      <svg className="f3-u008-ok" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M5.5 12.5l4.2 4.2L18.5 8" />
                      </svg>
                    </button>

                    <span className="f3-u008-tip" role="status">
                      {copied ? (isVi ? 'Đã sao chép' : 'Copied') : ''}
                    </span>
                  </div>
                </div>
              </Reveal>

              {/* Address Row with Google Maps link */}
              <Reveal delay={0.12}>
                <a
                  href={c.addressUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="f3-surface rounded-2xl p-5 flex items-start gap-4 transition hover:scale-[1.01]"
                >
                  <img
                    src={`${ASSET_BASE}/Contact%20us/Address%20logo.png`}
                    alt="Address"
                    className="w-11 h-11 rounded-full object-cover border shrink-0 mt-0.5"
                    style={{ borderColor: 'var(--line-strong)' }}
                  />
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm">{c.addressLabel}</span>
                      <span className="font-mono text-[11px]" style={{ color: 'var(--accent)' }}>
                        Google Maps ↗
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                      {c.address}
                    </p>
                  </div>
                </a>
              </Reveal>
            </div>
          </div>

          {/* Social Links */}
          <Reveal delay={0.16} className="text-center flex flex-col items-center gap-6 pt-4">
            <h3 className="f3-display text-2xl">{c.socialTitle}</h3>
            <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-5">
              {socials.map((s) => (
                <a
                  key={s.name}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={s.name}
                  className="f3-surface group flex items-center gap-3 px-4 py-2.5 rounded-full transition hover:-translate-y-1"
                >
                  <img
                    src={s.icon}
                    alt={s.name}
                    className="w-8 h-8 rounded-full object-cover"
                  />
                  <span className="text-sm font-semibold pr-1">{s.name}</span>
                </a>
              ))}
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
};
