import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ASSET_BASE } from '../data/content';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';
import { GhostTextarea } from '../ui/GhostTextarea';
import {
  PaperPlaneSendButton,
  PaperPlaneSky,
  usePaperPlaneFlight,
} from '../ui/PaperPlaneFlight';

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

  // Direct Contact Form State
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sentDone, setSentDone] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [shakeSubmit, setShakeSubmit] = useState(false);
  const contactFlight = usePaperPlaneFlight();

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

  const triggerShake = () => {
    setShakeSubmit(false);
    window.requestAnimationFrame(() => setShakeSubmit(true));
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');

    const cleanName = senderName.trim();
    const cleanEmail = senderEmail.trim();
    const cleanMsg = message.trim();

    if (cleanName.length < 2) {
      setFormErr(isVi ? 'Vui lòng nhập họ và tên của bạn.' : 'Please enter your name.');
      triggerShake();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setFormErr(isVi ? 'Vui lòng nhập địa chỉ email hợp lệ.' : 'Please enter a valid email address.');
      triggerShake();
      return;
    }
    if (cleanMsg.length < 6) {
      setFormErr(isVi ? 'Vui lòng nhập nội dung tin nhắn (ít nhất 6 ký tự).' : 'Please enter a message (at least 6 characters).');
      triggerShake();
      return;
    }

    setSending(true);
    const flightPromise = contactFlight.launch();

    try {
      const mailPromise = fetch(`https://formsubmit.co/ajax/${encodeURIComponent(c.email)}`, {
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
      }).then((res) => {
        if (!res.ok) throw new Error('FormSubmit failed');
        return res;
      });

      await Promise.all([flightPromise, mailPromise]);

      setSentDone(true);
      setMessage('');
      pushToast({
        type: 'success',
        title: isVi ? 'Đã gửi tin nhắn tới F3DN!' : 'Message sent to F3DN!',
        message: isVi
          ? `Nội dung của bạn đã được chuyển tới ${c.email}.`
          : `Your message has been sent to ${c.email}.`,
      });
    } catch {
      await flightPromise;
      // Fallback: open pre-filled Gmail compose window so the user never loses their message
      window.open(buildGmailComposeUrl(), '_blank', 'noopener,noreferrer');
      pushToast({
        type: 'info',
        title: isVi ? 'Đã mở sẵn hộp thư Gmail' : 'Opened pre-filled Gmail',
        message: isVi
          ? 'Thông tin của bạn đã được điền sẵn — chỉ cần bấm Gửi!'
          : 'Your details are pre-filled — just hit Send!',
      });
    } finally {
      setSending(false);
    }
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
            <p className="f3-eyebrow m-0">{content.nav.contact}</p>
            <h2 className="f3-display m-0" style={{ fontSize: 'var(--text-3xl)' }}>
              {c.title}
            </h2>
            <p className="text-sm sm:text-base m-0 max-w-xl mx-auto" style={{ color: 'var(--fg-muted)' }}>
              {isVi
                ? 'Điền nhanh biểu mẫu bên dưới để gửi trực tiếp tới hộp thư của đội F3DN — không cần mở ứng dụng mail.'
                : 'Fill out the quick form below to send a message straight to Team F3DN without composing an email manually.'}
            </p>
          </Reveal>

          {/* 2-Column Layout: Left Direct Contact Form + Right Quick Copy & Address */}
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] gap-6 lg:gap-8 items-start">
            {/* Direct Mail Form (Google-Form Style Card + Lucian #005 Paper Plane Flight) */}
            <Reveal delay={0.04}>
              <div
                ref={contactFlight.stageRef}
                className="rounded-3xl p-6 sm:p-7 border relative overflow-visible"
                style={{
                  background: 'var(--bg-raised)',
                  borderColor: 'var(--line-strong)',
                  boxShadow: 'var(--shadow-2)',
                }}
              >
                <PaperPlaneSky controller={contactFlight} />
                {/* Top accent bar */}
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-1 rounded-t-3xl overflow-hidden"
                  style={{ background: 'linear-gradient(90deg, #7b61ff, #3b82f6 55%, #1fb89a)' }}
                />

                {sentDone ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="py-10 text-center space-y-4"
                  >
                    <div
                      className="w-14 h-14 mx-auto rounded-full border grid place-items-center text-2xl"
                      style={{
                        background: 'rgba(125, 211, 176, 0.16)',
                        borderColor: 'var(--green)',
                        color: 'var(--green)',
                      }}
                    >
                      ✓
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="f3-display text-3xl m-0" style={{ color: 'var(--fg)' }}>
                        {isVi ? 'Gửi thành công!' : 'Message Sent!'}
                      </h3>
                      <p className="text-sm m-0 max-w-md mx-auto" style={{ color: 'var(--fg-muted)' }}>
                        {isVi
                          ? `Cảm ơn ${senderName || 'bạn'}! Tin nhắn đã được chuyển tới ${c.email}. Đội F3DN sẽ phản hồi sớm nhất.`
                          : `Thank you ${senderName || ''}! Your message was delivered to ${c.email}. Team F3DN will reply soon.`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSentDone(false)}
                      className="f3-btn f3-btn-line text-xs px-5 py-2.5"
                    >
                      {isVi ? 'Gửi thêm tin nhắn khác' : 'Send another message'}
                    </button>
                  </motion.div>
                ) : (
                  <form onSubmit={handleSubmitForm} className="space-y-4" noValidate>
                    <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--line)' }}>
                      <div>
                        <p className="f3-eyebrow m-0 text-[10px]">
                          {isVi ? 'BIỂU MẪU GỬI MAIL TRỰC TIẾP' : 'DIRECT MESSAGE FORM'}
                        </p>
                        <h3 className="f3-display text-2xl m-0 mt-0.5" style={{ color: 'var(--fg)' }}>
                          {isVi ? 'Gửi lời nhắn tới F3DN' : 'Send a Message to F3DN'}
                        </h3>
                      </div>
                      <span
                        className="px-2.5 py-1 rounded-full font-mono text-[10px] border hidden sm:inline-block"
                        style={{ background: 'var(--accent-soft)', borderColor: 'var(--line)', color: 'var(--fg-muted)' }}
                      >
                        → {c.email}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-semibold block" style={{ color: 'var(--fg)' }}>
                          {isVi ? 'Họ và tên *' : 'Your Name *'}
                        </span>
                        <input
                          type="text"
                          required
                          value={senderName}
                          onChange={(e) => setSenderName(e.target.value)}
                          placeholder={isVi ? 'Nguyễn Văn A' : 'Jane Doe'}
                          className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none transition focus:border-[var(--accent)]"
                          style={{
                            background: 'var(--bg-high)',
                            borderColor: 'var(--line-strong)',
                            color: 'var(--fg)',
                          }}
                        />
                      </label>

                      <label className="block space-y-1.5">
                        <span className="text-xs font-semibold block" style={{ color: 'var(--fg)' }}>
                          {isVi ? 'Email của bạn *' : 'Your Email *'}
                        </span>
                        <input
                          type="email"
                          required
                          value={senderEmail}
                          onChange={(e) => setSenderEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none transition focus:border-[var(--accent)]"
                          style={{
                            background: 'var(--bg-high)',
                            borderColor: 'var(--line-strong)',
                            color: 'var(--fg)',
                          }}
                        />
                      </label>
                    </div>

                    <label className="block space-y-1.5">
                      <span className="text-xs font-semibold block" style={{ color: 'var(--fg)' }}>
                        {isVi ? 'Nội dung tin nhắn *' : 'Message *'}
                      </span>
                      <GhostTextarea
                        required
                        rows={4}
                        value={message}
                        onChange={setMessage}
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
                    </label>

                    {formErr && (
                      <p className="m-0 text-xs font-medium" style={{ color: 'var(--danger)' }}>
                        {formErr}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div
                        className={`f3-u005-submit-wrap${shakeSubmit ? ' f3-u005-shake' : ''}`}
                        onAnimationEnd={() => setShakeSubmit(false)}
                      >
                        <button
                          type="submit"
                          disabled={sending}
                          className="f3-u005-submit-label"
                        >
                          {sending
                            ? isVi
                              ? 'Đang gửi tới F3DN…'
                              : 'Sending…'
                            : isVi
                              ? 'Gửi tới mail F3DN'
                              : 'Send to F3DN Mail'}
                        </button>
                        <PaperPlaneSendButton
                          controller={contactFlight}
                          type="submit"
                          disabled={sending}
                          ariaLabel={isVi ? 'Gửi tin nhắn tới F3DN' : 'Send message to F3DN'}
                        />
                      </div>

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
                  </form>
                )}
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
                    <p className="m-0 text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                      {c.address}
                    </p>
                  </div>
                </a>
              </Reveal>
            </div>
          </div>

          {/* Social Links */}
          <Reveal delay={0.16} className="text-center space-y-5 pt-2">
            <h3 className="f3-display text-2xl m-0">{c.socialTitle}</h3>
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
