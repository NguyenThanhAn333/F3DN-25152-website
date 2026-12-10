import React, { useEffect, useMemo, useRef, useState } from 'react';
import './peek-messages-u358.css';

interface PeekMessageItem {
  text: string;
  fromMe?: boolean;
}

interface PeekConversation {
  id: string;
  name: string;
  initials: string;
  time: string;
  color: string;
  unread: boolean;
  pinned: boolean;
  messages: PeekMessageItem[];
}

interface PeekMessagesPanelProps {
  isVi: boolean;
}

function buildInitialConversations(isVi: boolean): PeekConversation[] {
  return [
    {
      id: 'conv-f3dn',
      name: 'F3DN',
      initials: 'F3',
      time: '9:41',
      color: '#3B6CF0',
      unread: true,
      pinned: true,
      messages: [
        {
          text: isVi
            ? 'Chào mừng bạn đến với hộp thư Cộng đồng F3DN #25152!'
            : 'Welcome to F3DN #25152 Community Messages!',
        },
        {
          text: isVi
            ? 'Nhấn giữ một hội thoại để xem nhanh (Peek) hoặc chạm để mở toàn màn hình.'
            : 'Long-press any conversation to peek, or tap to open full view.',
          fromMe: true,
        },
      ],
    },
    {
      id: 'conv-cad',
      name: isVi ? 'Nhóm Cơ khí & CAD' : 'CAD & Mechanical',
      initials: 'CA',
      time: '8:12',
      color: '#20A98A',
      unread: true,
      pinned: false,
      messages: [
        {
          text: isVi
            ? 'Bản vẽ cụm Intake v4 trên Onshape đã nhẹ hơn 18% rồi nhé!'
            : 'Onshape Intake v4 assembly is now 18% lighter!',
        },
        {
          text: isVi
            ? 'Tuyệt quá, cho mình xin link file STEP để test in 3D nha.'
            : 'Awesome, could you share the STEP file for 3D printing?',
          fromMe: true,
        },
      ],
    },
    {
      id: 'conv-auto',
      name: isVi ? 'Nhóm Lập trình Autonomous' : 'Autonomous Java',
      initials: 'AU',
      time: isVi ? 'Hôm qua' : 'Yesterday',
      color: '#6D5DFC',
      unread: false,
      pinned: false,
      messages: [
        {
          text: isVi
            ? 'Đã tune xong PIDF cho Linear Slides chưa bạn?'
            : 'Did you finish tuning PIDF for the Linear Slides?',
        },
        {
          text: isVi
            ? 'Ổn rồi, kP=0.012 và kF=0.14 chạy mượt không bị rung!'
            : 'All set — kP=0.012 and kF=0.14 run super smooth!',
          fromMe: true,
        },
      ],
    },
    {
      id: 'conv-portfolio',
      name: isVi ? 'Engineering Portfolio' : 'Engineering Portfolio',
      initials: 'EP',
      time: isVi ? 'Hôm qua' : 'Yesterday',
      color: '#D97706',
      unread: false,
      pinned: false,
      messages: [
        {
          text: isVi
            ? 'Nhớ bổ sung biểu đồ thử nghiệm pin & sơ đồ mạch cho trang 6 nhé.'
            : 'Remember to add battery test logs and wiring diagram on page 6.',
        },
        {
          text: isVi
            ? 'Đã cập nhật xong bảng số liệu và ảnh thực tế tại phòng Lab.'
            : 'Updated with lab photos and telemetry charts.',
          fromMe: true,
        },
      ],
    },
    {
      id: 'conv-outreach',
      name: isVi ? 'STEM Outreach Đà Nẵng' : 'STEM Outreach Da Nang',
      initials: 'ST',
      time: isVi ? 'Thứ 3' : 'Tuesday',
      color: '#E04F7B',
      unread: true,
      pinned: false,
      messages: [
        {
          text: isVi
            ? 'Cuối tuần này tổ chức workshop trải nghiệm robot cho học sinh THCS nhé!'
            : 'Ready for this weekend’s student robotics workshop?',
        },
        {
          text: isVi
            ? 'Mình đã chuẩn bị sẵn 2 tay cầm và sân demo mini rồi.'
            : 'Prepared 2 controllers and the demo field already!',
          fromMe: true,
        },
      ],
    },
  ];
}

export const PeekMessagesPanel: React.FC<PeekMessagesPanelProps> = ({ isVi }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const fullRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const replyInputRef = useRef<HTMLInputElement>(null);
  const rowBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const rowLiRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const actBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const toastTimerRef = useRef<number>(0);

  const [conversations, setConversations] = useState<PeekConversation[]>(() =>
    buildInitialConversations(isVi)
  );
  const [mode, setMode] = useState<'list' | 'peek' | 'full'>('list');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pressingId, setPressingId] = useState<string | null>(null);
  const [hlActionIdx, setHlActionIdx] = useState<number>(-1);
  const [deletingIds, setDeletingIds] = useState<Record<string, boolean>>({});
  const [toastText, setToastText] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const [replyDraft, setReplyDraft] = useState('');

  const gestureRef = useRef<{
    timer: number;
    sx: number;
    sy: number;
    opened: boolean;
    skipClick: boolean;
    convId: string | null;
  }>({
    timer: 0,
    sx: 0,
    sy: 0,
    opened: false,
    skipClick: false,
    convId: null,
  });

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId]
  );

  const reducedMotion = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const showToast = (msg: string) => {
    setToastText(msg);
    setToastVisible(true);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastVisible(false), 1700);
  };

  useEffect(() => {
    return () => {
      window.clearTimeout(toastTimerRef.current);
      window.clearTimeout(gestureRef.current.timer);
    };
  }, []);

  const getRelativeRect = (el: HTMLElement | null) => {
    const root = rootRef.current;
    if (!root || !el) return { x: 16, y: 64, w: 280, h: 68 };
    const r = el.getBoundingClientRect();
    const rr = root.getBoundingClientRect();
    const k = root.offsetWidth / (rr.width || 1);
    return {
      x: (r.left - rr.left) * k,
      y: (r.top - rr.top) * k,
      w: r.width * k,
      h: r.height * k,
    };
  };

  const openPeek = (convId: string) => {
    setActiveId(convId);
    setMode('peek');
    setHlActionIdx(-1);

    window.requestAnimationFrame(() => {
      const card = cardRef.current;
      const btn = rowBtnRefs.current[convId];
      if (!card || !btn) return;
      const r = getRelativeRect(btn);
      const cw = card.offsetWidth || 320;
      const ch = card.offsetHeight || 214;
      const sx = r.w / cw;
      const sy = r.h / ch;
      if (!reducedMotion() && card.animate) {
        card.animate(
          [
            {
              transform: `translate(${r.x - 16}px, ${r.y - 56}px) scale(${sx}, ${sy})`,
              opacity: 0.6,
            },
            { transform: 'none', opacity: 1 },
          ],
          { duration: 440, easing: 'cubic-bezier(.3,1.3,.5,1)' }
        );
      }
      actBtnRefs.current[0]?.focus({ preventScroll: true });
    });
  };

  const closePeek = () => {
    const prevId = activeId;
    setMode('list');
    setHlActionIdx(-1);
    if (prevId) {
      window.requestAnimationFrame(() => {
        rowBtnRefs.current[prevId]?.focus({ preventScroll: true });
      });
    }
  };

  const openFull = (convId: string, fromEl: HTMLElement | null) => {
    const r = getRelativeRect(fromEl);
    setActiveId(convId);
    setConversations((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, unread: false } : c))
    );
    setMode('full');
    setHlActionIdx(-1);

    window.requestAnimationFrame(() => {
      const fv = fullRef.current;
      const root = rootRef.current;
      if (fv && root && !reducedMotion() && fv.animate) {
        fv.animate(
          [
            {
              transform: `translate(${r.x}px, ${r.y}px) scale(${r.w / Math.max(1, root.offsetWidth)}, ${r.h / Math.max(1, root.offsetHeight)})`,
              borderRadius: '34px',
              opacity: 0.45,
            },
            { transform: 'none', borderRadius: '28px', opacity: 1 },
          ],
          { duration: 480, easing: 'cubic-bezier(.3,1.1,.4,1)' }
        );
      }
      backRef.current?.focus({ preventScroll: true });
    });
  };

  const closeFull = () => {
    const prevId = activeId;
    const finish = () => {
      setMode('list');
      if (prevId) {
        window.requestAnimationFrame(() => {
          rowBtnRefs.current[prevId]?.focus({ preventScroll: true });
        });
      }
    };
    const fv = fullRef.current;
    if (fv && !reducedMotion() && fv.animate) {
      const anim = fv.animate(
        [
          { transform: 'none', opacity: 1 },
          { transform: 'translateX(60px)', opacity: 0 },
        ],
        { duration: 240, easing: 'ease-in' }
      );
      anim.onfinish = finish;
    } else {
      finish();
    }
  };

  const moveRowToTopWithFlip = (convId: string) => {
    const beforeTops: Record<string, number> = {};
    conversations.forEach((c) => {
      const li = rowLiRefs.current[c.id];
      if (li) beforeTops[c.id] = li.getBoundingClientRect().top;
    });

    setConversations((prev) => {
      const idx = prev.findIndex((c) => c.id === convId);
      if (idx <= 0) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.unshift(item);
      return copy;
    });

    window.requestAnimationFrame(() => {
      if (reducedMotion()) return;
      Object.entries(beforeTops).forEach(([id, prevTop]) => {
        const li = rowLiRefs.current[id];
        if (!li || !li.animate) return;
        const delta = prevTop - li.getBoundingClientRect().top;
        if (Math.abs(delta) > 1) {
          li.animate(
            [{ transform: `translateY(${delta}px)` }, { transform: 'none' }],
            { duration: 420, easing: 'cubic-bezier(.3,1.2,.4,1)' }
          );
        }
      });
    });
  };

  const runAction = (idx: number) => {
    const target = activeConv;
    if (!target) {
      closePeek();
      return;
    }

    if (idx === 0) {
      // Reply -> expand full view and focus reply input
      openFull(target.id, cardRef.current);
      window.setTimeout(() => replyInputRef.current?.focus(), 180);
      return;
    }

    closePeek();

    if (idx === 1) {
      const nextPin = !target.pinned;
      setConversations((prev) =>
        prev.map((c) => (c.id === target.id ? { ...c, pinned: nextPin } : c))
      );
      if (nextPin) {
        moveRowToTopWithFlip(target.id);
      }
      showToast(
        nextPin
          ? isVi
            ? `Đã ghim ${target.name} lên đầu`
            : `${target.name} pinned to top`
          : isVi
            ? `Đã bỏ ghim ${target.name}`
            : `${target.name} unpinned`
      );
      return;
    }

    if (idx === 2) {
      const nextUnread = !target.unread;
      setConversations((prev) =>
        prev.map((c) => (c.id === target.id ? { ...c, unread: nextUnread } : c))
      );
      showToast(
        nextUnread
          ? isVi
            ? 'Đã đánh dấu chưa đọc'
            : 'Marked as unread'
          : isVi
            ? 'Đã đánh dấu đã đọc'
            : 'Marked as read'
      );
      return;
    }

    if (idx === 3) {
      const li = rowLiRefs.current[target.id];
      if (li) {
        li.style.height = `${li.offsetHeight}px`;
        void li.offsetWidth;
      }
      setDeletingIds((prev) => ({ ...prev, [target.id]: true }));
      window.setTimeout(() => {
        setConversations((prev) => prev.filter((c) => c.id !== target.id));
        setDeletingIds((prev) => {
          const next = { ...prev };
          delete next[target.id];
          return next;
        });
      }, reducedMotion() ? 0 : 350);
      showToast(isVi ? `Đã xoá ${target.name}` : `${target.name} deleted`);
    }
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    const text = replyDraft.trim();
    if (!text || !activeId) return;
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeId
          ? {
              ...c,
              time: isVi ? 'Vừa xong' : 'Now',
              messages: [...c.messages, { text, fromMe: true }],
            }
          : c
      )
    );
    setReplyDraft('');
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mode === 'peek') {
          e.preventDefault();
          closePeek();
        } else if (mode === 'full') {
          e.preventDefault();
          closeFull();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const actionMeta = [
    {
      label: isVi ? 'Trả lời' : 'Reply',
      path: 'M3 9l5-5v3c6 0 9 3 9 9-2-3-5-4-9-4v3z',
      danger: false,
    },
    {
      label: activeConv?.pinned
        ? isVi
          ? 'Bỏ ghim'
          : 'Unpin'
        : isVi
          ? 'Ghim lên đầu'
          : 'Pin',
      path: 'M12.5 2.5l5 5-2.5 1-3 3 .5 3.5-1.5 1.5-7-7L5.5 7l3.5.5 3-3zM6.5 13.5 2.5 17.5',
      danger: false,
    },
    {
      label: activeConv?.unread
        ? isVi
          ? 'Đánh dấu đã đọc'
          : 'Mark as read'
        : isVi
          ? 'Đánh dấu chưa đọc'
          : 'Mark as unread',
      path: 'M3 10l4 4 10-10',
      danger: false,
    },
    {
      label: isVi ? 'Xoá hội thoại' : 'Delete',
      path: 'M4 6h12M8 6V4h4v2M6 6l1 11h6l1-11',
      danger: true,
    },
  ];

  return (
    <div className="p-4 sm:p-5">
      <div
        ref={rootRef}
        className={`f3-u358 ${mode === 'peek' ? 'is-peek' : ''} ${mode === 'full' ? 'is-full' : ''}`}
      >
        <div className="f3-u358-hd">
          <b>{isVi ? 'Tin nhắn' : 'Messages'}</b>
          <span>{isVi ? 'Nhấn giữ để xem nhanh' : 'Long-press to peek'}</span>
        </div>

        <ul
          className="f3-u358-ls"
          aria-label={isVi ? 'Danh sách hội thoại' : 'Conversations'}
          data-lenis-prevent
        >
          {conversations.map((conv) => {
            const latest = conv.messages[conv.messages.length - 1]?.text ?? '';
            const isDeleting = !!deletingIds[conv.id];
            return (
              <li
                key={conv.id}
                ref={(el) => {
                  rowLiRefs.current[conv.id] = el;
                }}
                style={isDeleting ? { height: '0px', opacity: 0 } : undefined}
              >
                <button
                  ref={(el) => {
                    rowBtnRefs.current[conv.id] = el;
                  }}
                  type="button"
                  className={`f3-u358-it ${conv.unread ? 'un' : ''} ${conv.pinned ? 'pin' : ''} ${
                    pressingId === conv.id ? 'press' : ''
                  }`}
                  aria-label={`${conv.name}: ${latest}`}
                  onPointerDown={(e) => {
                    if (e.button !== 0 && e.pointerType === 'mouse') return;
                    const g = gestureRef.current;
                    g.sx = e.clientX;
                    g.sy = e.clientY;
                    g.opened = false;
                    g.skipClick = false;
                    g.convId = conv.id;
                    setPressingId(conv.id);
                    window.clearTimeout(g.timer);
                    g.timer = window.setTimeout(() => {
                      g.opened = true;
                      g.skipClick = true;
                      setPressingId(null);
                      openPeek(conv.id);
                    }, 460);
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // ignore
                    }
                  }}
                  onPointerMove={(e) => {
                    const g = gestureRef.current;
                    if (g.convId !== conv.id) return;
                    if (!g.opened) {
                      if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 8) {
                        window.clearTimeout(g.timer);
                        setPressingId(null);
                      }
                      return;
                    }
                    let found = -1;
                    actBtnRefs.current.forEach((btn, idx) => {
                      if (!btn) return;
                      const rect = btn.getBoundingClientRect();
                      if (
                        e.clientX >= rect.left &&
                        e.clientX <= rect.right &&
                        e.clientY >= rect.top &&
                        e.clientY <= rect.bottom
                      ) {
                        found = idx;
                      }
                    });
                    setHlActionIdx(found);
                  }}
                  onPointerUp={() => {
                    const g = gestureRef.current;
                    window.clearTimeout(g.timer);
                    setPressingId(null);
                    if (!g.opened) return;
                    g.opened = false;
                    if (hlActionIdx >= 0) {
                      runAction(hlActionIdx);
                    }
                  }}
                  onPointerCancel={() => {
                    const g = gestureRef.current;
                    window.clearTimeout(g.timer);
                    g.opened = false;
                    setPressingId(null);
                  }}
                  onClick={() => {
                    const g = gestureRef.current;
                    if (g.skipClick) {
                      g.skipClick = false;
                      return;
                    }
                    openFull(conv.id, rowBtnRefs.current[conv.id]);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    openPeek(conv.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
                      e.preventDefault();
                      openPeek(conv.id);
                    }
                  }}
                >
                  <span
                    className="f3-u358-av"
                    style={{ '--c': conv.color } as React.CSSProperties}
                    aria-hidden="true"
                  >
                    {conv.initials}
                  </span>
                  <span className="f3-u358-tx">
                    <b>
                      <span>{conv.name}</span>
                      <svg viewBox="0 0 20 20" aria-hidden="true">
                        <path d="M12.5 2.5l5 5-2.5 1-3 3 .5 3.5-1.5 1.5-7-7L5.5 7l3.5.5 3-3zM6.5 13.5 2.5 17.5" />
                      </svg>
                    </b>
                    <small>{latest}</small>
                  </span>
                  <span className="f3-u358-mt">
                    <span>{conv.time}</span>
                    <i aria-hidden="true" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {/* Blurred Peek Backdrop */}
        <div className="f3-u358-bd" onClick={closePeek} aria-hidden="true" />

        {/* Peek Preview Card */}
        <div
          ref={cardRef}
          className="f3-u358-cd"
          role="button"
          tabIndex={mode === 'peek' ? 0 : -1}
          onClick={() => {
            if (activeConv) openFull(activeConv.id, cardRef.current);
          }}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && activeConv) {
              e.preventDefault();
              openFull(activeConv.id, cardRef.current);
            }
          }}
        >
          <div className="f3-u358-ch">
            <span
              className="f3-u358-av"
              style={{ '--c': activeConv?.color ?? '#3B6CF0' } as React.CSSProperties}
            >
              {activeConv?.initials ?? 'F3'}
            </span>
            <b>{activeConv?.name ?? ''}</b>
          </div>
          <div className="f3-u358-th" data-lenis-prevent>
            {(activeConv?.messages ?? []).slice(-3).map((m, i) => (
              <span key={i} className={m.fromMe ? 'is-me' : undefined}>
                {m.text}
              </span>
            ))}
          </div>
        </div>

        {/* Staggered Quick Action Menu */}
        <div
          className="f3-u358-mn"
          role="menu"
          aria-label={isVi ? 'Thao tác nhanh' : 'Quick actions'}
        >
          {actionMeta.map((a, idx) => (
            <button
              key={idx}
              ref={(el) => {
                actBtnRefs.current[idx] = el;
              }}
              type="button"
              role="menuitem"
              tabIndex={mode === 'peek' ? 0 : -1}
              className={`f3-u358-ac ${a.danger ? 'del' : ''} ${hlActionIdx === idx ? 'hl' : ''}`}
              onClick={() => runAction(idx)}
            >
              <span>{a.label}</span>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d={a.path} />
              </svg>
            </button>
          ))}
        </div>

        {/* Full Conversation View */}
        <div ref={fullRef} className="f3-u358-fv">
          <div className="f3-u358-fh">
            <button
              ref={backRef}
              type="button"
              className="f3-u358-bk"
              aria-label={isVi ? 'Quay lại' : 'Back'}
              onClick={closeFull}
            >
              ‹
            </button>
            <span
              className="f3-u358-av"
              style={{ '--c': activeConv?.color ?? '#3B6CF0' } as React.CSSProperties}
            >
              {activeConv?.initials ?? 'F3'}
            </span>
            <b>{activeConv?.name ?? ''}</b>
          </div>
          <div className="f3-u358-th" data-lenis-prevent>
            {(activeConv?.messages ?? []).map((m, i) => (
              <span key={i} className={m.fromMe ? 'is-me' : undefined}>
                {m.text}
              </span>
            ))}
          </div>
          <form className="f3-u358-form" onSubmit={handleSendReply}>
            <input
              ref={replyInputRef}
              type="text"
              className="f3-u358-in"
              value={replyDraft}
              onChange={(e) => setReplyDraft(e.target.value)}
              placeholder={isVi ? 'Nhập tin nhắn...' : 'Type a message...'}
              aria-label={isVi ? 'Nhập tin nhắn' : 'Type a message'}
            />
            <button
              type="submit"
              className="f3-u358-send"
              disabled={!replyDraft.trim()}
            >
              {isVi ? 'Gửi' : 'Send'}
            </button>
          </form>
        </div>

        {/* Toast */}
        <div className={`f3-u358-ts ${toastVisible ? 'on' : ''}`} aria-live="polite">
          {toastText}
        </div>
      </div>
    </div>
  );
};
