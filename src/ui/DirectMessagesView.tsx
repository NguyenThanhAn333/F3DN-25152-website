import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from '../services/apiClient';
import type { ChatAttachment, CommunityUser } from '../types';
import { DmMediaPicker, F3dnStickerArt } from './DmMediaPicker';
import './direct-messages.css';
import './peek-messages-u358.css';

interface DmPeer {
  id: string;
  uid?: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  role: 'member' | 'admin';
  bio?: string;
}

interface DmMessage {
  id: string;
  fromUserId: string;
  fromUsername: string;
  fromDisplayName: string;
  fromAvatar?: string;
  toUserId: string;
  toUsername: string;
  toDisplayName: string;
  toAvatar?: string;
  body: string;
  attachments?: ChatAttachment[];
  sticker?: { id: string; label: string };
  gifUrl?: string;
  voice?: { duration: string; bars: number[] };
  readByRecipient: boolean;
  createdAt: string;
}

interface DmThread {
  peer: DmPeer;
  lastMessage: {
    id: string;
    fromUserId: string;
    toUserId: string;
    body: string;
    voice?: { duration: string; bars: number[] };
    readByRecipient: boolean;
    createdAt: string;
  };
  unreadCount: number;
}

interface DirectMessagesViewProps {
  isVi: boolean;
  user: CommunityUser | null;
  onOpenAuth: () => void;
  onNotify?: (msg: string) => void;
  onOpenUserProfile?: (username: string) => void;
}

function formatDmTime(iso: string, isVi: boolean): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000));
  if (diffMin < 1) return isVi ? 'Vừa xong' : 'Now';
  if (diffMin < 60) return isVi ? `${diffMin}p` : `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return isVi ? `${diffHr}g` : `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  return isVi ? `${diffDay}n` : `${diffDay}d`;
}

export const DirectMessagesView: React.FC<DirectMessagesViewProps> = ({
  isVi,
  user,
  onOpenAuth,
  onNotify,
  onOpenUserProfile,
}) => {
  const [threads, setThreads] = useState<DmThread[]>([]);
  const [directory, setDirectory] = useState<DmPeer[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [pickingNew, setPickingNew] = useState(false);
  const [activePeer, setActivePeer] = useState<DmPeer | null>(null);
  const [messages, setMessages] = useState<DmMessage[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [pickerTab, setPickerTab] = useState<'emoji' | 'sticker' | 'gif' | null>(null);
  const [pendingFiles, setPendingFiles] = useState<Array<ChatAttachment & { id: string }>>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // User-resizable Inbox width & DM container height (drag freely + double-click to reset)
  const shellRef = useRef<HTMLDivElement>(null);
  const [inboxW, setInboxW] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem('f3dn_dm_inbox_w'));
      return Number.isFinite(saved) && saved >= 190 && saved <= 460 ? saved : 300;
    } catch {
      return 300;
    }
  });
  const [boxH, setBoxH] = useState<number | null>(() => {
    try {
      const saved = Number(window.localStorage.getItem('f3dn_dm_box_h'));
      return Number.isFinite(saved) && saved >= 460 && saved <= 960 ? saved : null;
    } catch {
      return null;
    }
  });
  const [isResizing, setIsResizing] = useState(false);

  const startResizeInbox = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = inboxW;
    const shellW = shellRef.current?.offsetWidth || 860;
    const maxW = Math.min(460, Math.max(240, shellW - 320));
    setIsResizing(true);

    const onMove = (ev: PointerEvent) => {
      const next = Math.max(190, Math.min(maxW, Math.round(startW + (ev.clientX - startX))));
      setInboxW(next);
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      try {
        window.localStorage.setItem('f3dn_dm_inbox_w', String(inboxW));
      } catch {
        // ignore
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResizeHeight = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = shellRef.current?.offsetHeight || 640;
    const maxH = Math.round(window.innerHeight * 0.86);
    setIsResizing(true);

    const onMove = (ev: PointerEvent) => {
      const next = Math.max(460, Math.min(maxH, Math.round(startH + (ev.clientY - startY))));
      setBoxH(next);
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      try {
        if (shellRef.current) {
          window.localStorage.setItem('f3dn_dm_box_h', String(shellRef.current.offsetHeight));
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Lucian #333 voice recorder refs/state
  const formRef = useRef<HTMLFormElement>(null);
  const micBtnRef = useRef<HTMLButtonElement>(null);
  const trashRef = useRef<HTMLSpanElement>(null);
  const lidRef = useRef<SVGGElement>(null);
  const blobRef = useRef<HTMLSpanElement>(null);
  const streamEndRef = useRef<HTMLDivElement>(null);
  const trashTimerRef = useRef<number>(0);

  const [isRecording, setIsRecording] = useState(false);
  const [isTrashing, setIsTrashing] = useState(false);
  const [recDuration, setRecDuration] = useState('0:00');
  const [recWave, setRecWave] = useState<number[]>([]);

  const recStateRef = useRef({
    active: false,
    t0: 0,
    iv: 0,
    sx: 0,
    k: 1,
    lv: 0,
    bars: [] as number[],
    canceled: false,
  });

  const loadThreads = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiClient.getDmThreads();
      setThreads(res.threads || []);
    } catch {
      // ignore transient errors
    }
  }, [user]);

  const loadDirectory = useCallback(
    async (q?: string) => {
      if (!user) return;
      try {
        const res = await apiClient.searchDmUsers(q);
        setDirectory(res.users || []);
      } catch {
        // ignore
      }
    },
    [user]
  );

  const loadMessages = useCallback(
    async (peerId: string, silent = false) => {
      if (!user) return;
      if (!silent) setLoadingMsgs(true);
      try {
        const res = await apiClient.getDmMessages(peerId);
        setMessages(res.messages || []);
        if (res.peer) setActivePeer(res.peer);
      } catch {
        // ignore
      } finally {
        if (!silent) setLoadingMsgs(false);
      }
    },
    [user]
  );

  useEffect(() => {
    if (!user) return;
    setLoadingThreads(true);
    void Promise.all([loadThreads(), loadDirectory()]).finally(() => setLoadingThreads(false));
  }, [user, loadThreads, loadDirectory]);

  useEffect(() => {
    if (!user) return;
    const t = window.setTimeout(() => {
      void loadDirectory(searchQ.trim() || undefined);
    }, 220);
    return () => window.clearTimeout(t);
  }, [searchQ, user, loadDirectory]);

  useEffect(() => {
    if (!user || !activePeer) return;
    void loadMessages(activePeer.id);
    const iv = window.setInterval(() => {
      void loadMessages(activePeer.id, true);
      void loadThreads();
    }, 4500);
    return () => window.clearInterval(iv);
  }, [user, activePeer?.id, loadMessages, loadThreads]);

  useEffect(() => {
    streamEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, activePeer?.id]);

  useEffect(() => {
    return () => {
      window.clearInterval(recStateRef.current.iv);
      window.clearTimeout(trashTimerRef.current);
    };
  }, []);

  const sendPayload = async (
    text: string,
    options?: {
      voice?: { duration: string; bars: number[] };
      attachments?: ChatAttachment[];
      sticker?: { id: string; label: string };
      gifUrl?: string;
    }
  ) => {
    if (!activePeer || !user || sending) return;
    setSending(true);
    try {
      const res = await apiClient.sendDmMessage(activePeer.id, text, options);
      setMessages((prev) => [...prev, res.message]);
      setDraft('');
      setPendingFiles([]);
      setPickerTab(null);
      void loadThreads();
    } catch (err) {
      onNotify?.(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể gửi tin nhắn.'
            : 'Could not send message.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleFilePick = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    Array.from(fileList)
      .slice(0, 4)
      .forEach((file) => {
        const id = `dmf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const ext = (file.name.split('.').pop() || 'file').toLowerCase();
        const pushEntry = (previewUrl?: string) => {
          setPendingFiles((prev) =>
            [...prev, { id, name: file.name, size: file.size || 1024, ext, previewUrl }].slice(-4)
          );
        };
        if (file.type.startsWith('image/') && file.size < 3.5 * 1024 * 1024) {
          const reader = new FileReader();
          reader.onload = () =>
            pushEntry(typeof reader.result === 'string' ? reader.result : undefined);
          reader.onerror = () => pushEntry(undefined);
          reader.readAsDataURL(file);
        } else {
          pushEntry(undefined);
        }
      });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text && pendingFiles.length === 0) return;
    const atts = pendingFiles.map(({ name, size, ext, previewUrl }) => ({
      name,
      size,
      ext,
      ...(previewUrl ? { previewUrl } : {}),
    }));
    void sendPayload(text, atts.length > 0 ? { attachments: atts } : undefined);
  };

  // Lucian #333 voice helpers
  const fmtSec = (sec: number) => {
    const s = Math.floor(sec);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  const startRec = (clientX: number) => {
    const st = recStateRef.current;
    st.active = true;
    st.canceled = false;
    st.t0 = performance.now();
    st.bars = [];
    st.lv = 0;
    const form = formRef.current;
    if (form) {
      const r = form.getBoundingClientRect();
      st.k = form.offsetWidth / (r.width || 1);
      form.style.setProperty('--dx', '0px');
      form.style.setProperty('--o', '1');
    }
    st.sx = clientX;
    setRecDuration('0:00');
    setRecWave([]);
    setIsRecording(true);
    window.clearInterval(st.iv);
    st.iv = window.setInterval(() => {
      const s = (performance.now() - st.t0) / 1000;
      setRecDuration(fmtSec(s));
      st.lv += ((0.25 + Math.random() * 0.75) * (Math.sin(s * 5) * 0.3 + 0.7) - st.lv) * 0.5;
      micBtnRef.current?.style.setProperty('--lv', st.lv.toFixed(2));
      st.bars.push(st.lv);
      setRecWave((prev) => {
        const next = [...prev, Math.max(3, Math.round(st.lv * 22))];
        return next.length > 48 ? next.slice(next.length - 48) : next;
      });
    }, 70);
  };

  const stopRec = (send: boolean) => {
    const st = recStateRef.current;
    if (!st.active) return;
    st.active = false;
    window.clearInterval(st.iv);
    setIsRecording(false);
    formRef.current?.style.setProperty('--dx', '0px');
    const dur = (performance.now() - st.t0) / 1000;
    if (send && dur > 0.45 && activePeer) {
      const bars: number[] = [];
      for (let i = 0; i < 18; i += 1) {
        const v = st.bars[Math.floor((i / 18) * st.bars.length)] ?? 0.25;
        bars.push(Math.max(3, Math.round(v * 20)));
      }
      const durLabel = fmtSec(dur);
      void sendPayload(
        isVi ? `Tin nhắn thoại (${durLabel})` : `Voice message (${durLabel})`,
        { voice: { duration: durLabel, bars } }
      );
    }
  };

  const cancelRec = () => {
    const st = recStateRef.current;
    if (st.canceled) return;
    st.canceled = true;
    stopRec(false);
    setIsTrashing(true);
    window.clearTimeout(trashTimerRef.current);
    const rm =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const D = rm ? 0 : 1200;
    if (!rm && trashRef.current?.animate && lidRef.current?.animate && blobRef.current?.animate) {
      trashRef.current.animate(
        [
          { opacity: 0, transform: 'translateY(24px)' },
          { opacity: 1, transform: 'none', offset: 0.18 },
          { opacity: 1, transform: 'none', offset: 0.6 },
          { opacity: 1, transform: 'rotate(-8deg)', offset: 0.65 },
          { opacity: 1, transform: 'rotate(7deg)', offset: 0.71 },
          { opacity: 1, transform: 'none', offset: 0.84 },
          { opacity: 0, transform: 'translateY(24px)' },
        ],
        { duration: D, easing: 'ease-out' }
      );
      lidRef.current.animate(
        [
          { transform: 'none' },
          { transform: 'rotate(-40deg)', offset: 0.24 },
          { transform: 'rotate(-40deg)', offset: 0.52 },
          { transform: 'none', offset: 0.63 },
        ],
        { duration: D }
      );
      blobRef.current.animate(
        [
          { opacity: 0, transform: 'translate(130px,0) scale(1.15)' },
          { opacity: 1, transform: 'translate(62px,-46px) scale(.92) rotate(-20deg)', offset: 0.5 },
          { opacity: 0, transform: 'translate(1px,2px) scale(.3) rotate(-40deg)' },
        ],
        { duration: 580, delay: 120, easing: 'cubic-bezier(.3,0,.6,1)' }
      );
    }
    onNotify?.(isVi ? 'Đã huỷ ghi âm' : 'Recording canceled');
    trashTimerRef.current = window.setTimeout(() => setIsTrashing(false), D);
  };

  if (!user) {
    return (
      <div className="p-6 sm:p-10 text-center space-y-4">
        <div className="f3-dm-empty-ic mx-auto">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 2 11 13" />
            <path d="m22 2-7 20-4-9-9-4 20-7Z" />
          </svg>
        </div>
        <h3 className="text-lg font-bold" style={{ color: 'var(--fg)' }}>
          {isVi ? 'Tin nhắn riêng F3DN' : 'F3DN Direct Messages'}
        </h3>
        <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--fg-muted)' }}>
          {isVi
            ? 'Đăng nhập tài khoản thành viên để nhắn tin riêng 1-1 với các thành viên khác và đội tuyển F3DN #25152.'
            : 'Sign in to send private 1-on-1 direct messages to community members and F3DN #25152.'}
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="px-6 py-2.5 rounded-full text-sm font-bold border-0 cursor-pointer"
          style={{ background: 'var(--fg)', color: 'var(--bg)' }}
        >
          {isVi ? 'Đăng nhập để nhắn tin' : 'Sign in to message'}
        </button>
      </div>
    );
  }

  const showDirectoryList = pickingNew || searchQ.trim().length > 0 || threads.length === 0;

  return (
    <div className="p-3 sm:p-4">
      <div
        ref={shellRef}
        className={`f3-dm-shell ${activePeer ? 'has-active' : ''} ${isResizing ? 'is-resizing' : ''}`}
        style={
          {
            '--dm-inbox-w': `${inboxW}px`,
            ...(boxH ? { '--dm-h': `${boxH}px` } : {}),
          } as React.CSSProperties
        }
      >
        {/* LEFT PANE: INBOX & MEMBER DIRECTORY */}
        <div className="f3-dm-inbox">
          <div className="f3-dm-in-hd">
            <h3>@{user.username}</h3>
            <button
              type="button"
              className="f3-dm-new-btn"
              style={{ width: 'auto', padding: '0 12px', gap: 6, fontSize: 11.5, fontWeight: 700, borderRadius: 999 }}
              title={isVi ? 'Nhắn với thành viên' : 'Message member'}
              aria-label={isVi ? 'Nhắn với thành viên' : 'Message member'}
              onClick={() => setPickingNew((p) => !p)}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
              <span>{pickingNew ? (isVi ? 'Hộp thư' : 'Inbox') : isVi ? 'Nhắn với thành viên' : 'Message member'}</span>
            </button>
          </div>

          <div className="f3-dm-search">
            <div className="f3-dm-search-box">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--fg-faint)' }}>
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder={isVi ? 'Tìm tên, @username, UID...' : 'Search name, @handle, UID...'}
              />
            </div>
          </div>

          <div className="f3-dm-list" data-lenis-prevent>
            {threads.length > 0 && !pickingNew && !searchQ.trim() && (
              <>
                <div className="f3-dm-sec-label">
                  {isVi ? 'Tin nhắn gần đây' : 'Recent messages'}
                </div>
                {threads.map((t) => {
                  const isActive = activePeer?.id === t.peer.id;
                  const minePrefix = t.lastMessage.fromUserId === user.id ? (isVi ? 'Bạn: ' : 'You: ') : '';
                  return (
                    <button
                      key={t.peer.id}
                      type="button"
                      className={`f3-dm-row ${isActive ? 'is-active' : ''} ${t.unreadCount > 0 ? 'is-unread' : ''}`}
                      onClick={() => {
                        setActivePeer(t.peer);
                        setPickingNew(false);
                      }}
                    >
                      <span className="f3-dm-av">
                        {t.peer.avatarUrl ? (
                          <img src={t.peer.avatarUrl} alt={t.peer.displayName} />
                        ) : (
                          t.peer.displayName.slice(0, 2).toUpperCase()
                        )}
                      </span>
                      <span className="f3-dm-row-tx">
                        <span className="f3-dm-row-top">
                          <span className="f3-dm-row-name">{t.peer.displayName}</span>
                          <span className="f3-dm-row-time">
                            {formatDmTime(t.lastMessage.createdAt, isVi)}
                          </span>
                        </span>
                        <span className="f3-dm-row-sub">
                          {minePrefix}
                          {t.lastMessage.body}
                        </span>
                      </span>
                      {t.unreadCount > 0 && <span className="f3-dm-unread-dot" aria-hidden="true" />}
                    </button>
                  );
                })}
              </>
            )}

            {showDirectoryList && (
              <>
                <div className="f3-dm-sec-label">
                  {isVi ? 'Thành viên để nhắn tin' : 'People to message'}
                </div>
                {loadingThreads && directory.length === 0 ? (
                  <p className="px-3 py-4 text-xs" style={{ color: 'var(--fg-faint)' }}>
                    {isVi ? 'Đang tải danh sách...' : 'Loading members...'}
                  </p>
                ) : directory.length === 0 ? (
                  <p className="px-3 py-4 text-xs" style={{ color: 'var(--fg-faint)' }}>
                    {isVi ? 'Không tìm thấy thành viên phù hợp.' : 'No matching members found.'}
                  </p>
                ) : (
                  directory.map((member) => {
                    const isActive = activePeer?.id === member.id;
                    return (
                      <button
                        key={member.id}
                        type="button"
                        className={`f3-dm-row ${isActive ? 'is-active' : ''}`}
                        onClick={() => {
                          setActivePeer(member);
                          setPickingNew(false);
                          setSearchQ('');
                        }}
                      >
                        <span className="f3-dm-av">
                          {member.avatarUrl ? (
                            <img src={member.avatarUrl} alt={member.displayName} />
                          ) : (
                            member.displayName.slice(0, 2).toUpperCase()
                          )}
                        </span>
                        <span className="f3-dm-row-tx">
                          <span className="f3-dm-row-top">
                            <span className="f3-dm-row-name">{member.displayName}</span>
                            {member.role === 'admin' && (
                              <span
                                className="font-mono text-[10px] px-1.5 py-0.5 rounded-full"
                                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                              >
                                {member.uid === 'F3DN43#25152' ? 'Admin CĐ' : 'Admin'}
                              </span>
                            )}
                          </span>
                          <span className="f3-dm-row-sub">
                            @{member.username}
                            {member.uid ? ` · ${member.uid}` : ''}
                          </span>
                        </span>
                      </button>
                    );
                  })
                )}
              </>
            )}
          </div>
        </div>

        {/* DRAGGABLE VERTICAL SPLITTER */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={isVi ? 'Kéo để điều chỉnh độ rộng hộp thư' : 'Drag to resize inbox width'}
          title={isVi ? 'Kéo trái/phải để mở rộng (nhấp đúp để đặt lại)' : 'Drag to resize (double-click to reset)'}
          className="f3-dm-resizer"
          onPointerDown={startResizeInbox}
          onDoubleClick={() => {
            setInboxW(300);
            try {
              window.localStorage.removeItem('f3dn_dm_inbox_w');
            } catch {
              // ignore
            }
          }}
        />

        {/* RIGHT PANE: ACTIVE 1-ON-1 CHAT */}
        <div className="f3-dm-pane">
          {!activePeer ? (
            <div className="f3-dm-empty">
              <div className="f3-dm-empty-ic">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 2 11 13" />
                  <path d="m22 2-7 20-4-9-9-4 20-7Z" />
                </svg>
              </div>
              <h4 className="m-0 text-base font-bold" style={{ color: 'var(--fg)' }}>
                {isVi ? 'Tin nhắn của bạn' : 'Your messages'}
              </h4>
              <p className="m-0 text-xs max-w-xs" style={{ color: 'var(--fg-muted)' }}>
                {isVi
                  ? 'Chọn một người ở danh sách bên trái hoặc tìm theo tên / @username / UID để bắt đầu trò chuyện riêng.'
                  : 'Pick someone from the left or search by name / @handle / UID to start a private chat.'}
              </p>
              <button
                type="button"
                onClick={() => setPickingNew(true)}
                className="px-4 py-2 rounded-full text-xs font-bold border-0 cursor-pointer"
                style={{ background: 'var(--fg)', color: 'var(--bg)' }}
              >
                {isVi ? 'Gửi tin nhắn mới' : 'Send a message'}
              </button>
            </div>
          ) : (
            <>
              <div className="f3-dm-chat-hd">
                <button
                  type="button"
                  className="f3-dm-back"
                  aria-label={isVi ? 'Quay lại danh sách hội thoại' : 'Back to conversations'}
                  onClick={() => {
                    setActivePeer(null);
                    setPickingNew(false);
                  }}
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={() => onOpenUserProfile?.(activePeer.username)}
                  title={isVi ? `Xem trang cá nhân @${activePeer.username}` : `View @${activePeer.username}'s profile`}
                  className="flex items-center gap-2.5 min-w-0 flex-1 border-0 bg-transparent p-0 text-left cursor-pointer group"
                >
                  <span className="f3-dm-av" style={{ width: 38, height: 38, fontSize: 12.5 }}>
                    {activePeer.avatarUrl ? (
                      <img src={activePeer.avatarUrl} alt={activePeer.displayName} />
                    ) : (
                      activePeer.displayName.slice(0, 2).toUpperCase()
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold truncate flex items-center gap-1.5 group-hover:underline" style={{ color: 'var(--fg)' }}>
                      <span>{activePeer.displayName}</span>
                      {activePeer.role === 'admin' && (
                        <span
                          className="font-mono text-[10px] px-1.5 py-0.5 rounded-full"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          {activePeer.uid === 'F3DN43#25152' ? 'Admin CĐ' : 'Admin'}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono truncate" style={{ color: 'var(--fg-faint)' }}>
                      @{activePeer.username}
                      {activePeer.uid ? ` · ${activePeer.uid}` : ''}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActivePeer(null);
                    setPickingNew(true);
                  }}
                  className="px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer shrink-0"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}
                >
                  ← {isVi ? 'Đổi người nhắn' : 'Switch chat'}
                </button>
              </div>

              <div className="f3-dm-stream" data-lenis-prevent>
                {loadingMsgs && messages.length === 0 ? (
                  <p className="text-center text-xs py-8" style={{ color: 'var(--fg-faint)' }}>
                    {isVi ? 'Đang tải tin nhắn...' : 'Loading messages...'}
                  </p>
                ) : messages.length === 0 ? (
                  <div className="text-center py-10 space-y-1.5">
                    <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                      {activePeer.displayName}
                    </div>
                    <p className="text-xs" style={{ color: 'var(--fg-faint)' }}>
                      {isVi
                        ? `Hãy gửi lời chào đầu tiên tới @${activePeer.username}!`
                        : `Say hello to @${activePeer.username}!`}
                    </p>
                  </div>
                ) : (
                  messages.map((m) => {
                    const mine = m.fromUserId === user.id;
                    return (
                      <div key={m.id} className={`f3-dm-msg ${mine ? 'is-mine' : 'is-peer'}`}>
                        {m.voice ? (
                          <button
                            type="button"
                            className="f3-u333-vm"
                            style={
                              mine
                                ? undefined
                                : {
                                    alignSelf: 'flex-start',
                                    background: 'var(--bg-raised)',
                                    color: 'var(--fg)',
                                    border: '1px solid var(--line-strong)',
                                    borderRadius: '18px 18px 18px 6px',
                                  }
                            }
                            onClick={() =>
                              onNotify?.(
                                isVi
                                  ? `Đang phát tin nhắn thoại (${m.voice?.duration})`
                                  : `Playing voice message (${m.voice?.duration})`
                              )
                            }
                          >
                            <i aria-hidden="true" />
                            <span className="w" aria-hidden="true">
                              {m.voice.bars.map((h, bi) => (
                                <b key={bi} style={{ height: `${h}px` }} />
                              ))}
                            </span>
                            <span className="t">{m.voice.duration}</span>
                          </button>
                        ) : m.sticker ? (
                          <div className="f3-dm-sticker-msg" title={m.sticker.label}>
                            <F3dnStickerArt id={m.sticker.id} size={116} />
                          </div>
                        ) : m.gifUrl ? (
                          <img src={m.gifUrl} alt="GIF" className="f3-dm-gif-msg" loading="lazy" />
                        ) : (
                          <>
                            {m.body && !m.body.startsWith('[Tệp đính kèm:') && (
                              <div className="f3-dm-bubble">{m.body}</div>
                            )}
                            {m.attachments && m.attachments.length > 0 && (
                              <div className="f3-dm-att-grid">
                                {m.attachments.map((att, ai) =>
                                  att.previewUrl ? (
                                    <img
                                      key={`${att.name}-${ai}`}
                                      src={att.previewUrl}
                                      alt={att.name}
                                      className="f3-dm-att-img"
                                    />
                                  ) : (
                                    <div key={`${att.name}-${ai}`} className="f3-dm-att-file">
                                      <span className="f3-dm-pchip-ext">
                                        {att.ext.slice(0, 4).toUpperCase()}
                                      </span>
                                      <span className="truncate max-w-[150px]">{att.name}</span>
                                    </div>
                                  )
                                )}
                              </div>
                            )}
                          </>
                        )}
                        <span className="f3-dm-meta">
                          {formatDmTime(m.createdAt, isVi)}
                          {mine && m.readByRecipient ? (isVi ? ' · Đã xem' : ' · Seen') : ''}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={streamEndRef} />
              </div>

              {/* Composer bar with Photo/Files + Emoji/Stickers/GIF + Text + Lucian #333 Voice */}
              <div className="f3-dm-composer-wrap">
                {pickerTab && (
                  <DmMediaPicker
                    isVi={isVi}
                    initialTab={pickerTab}
                    onPickEmoji={(em) => setDraft((prev) => `${prev}${em}`)}
                    onPickSticker={(st) => void sendPayload('', { sticker: st })}
                    onPickGif={(url) => void sendPayload('', { gifUrl: url })}
                    onClose={() => setPickerTab(null)}
                  />
                )}

                {pendingFiles.length > 0 && (
                  <div className="f3-dm-pending" aria-label={isVi ? 'Tệp chuẩn bị gửi' : 'Files to send'}>
                    {pendingFiles.map((f) => (
                      <span key={f.id} className="f3-dm-pchip">
                        {f.previewUrl ? (
                          <img src={f.previewUrl} alt={f.name} />
                        ) : (
                          <span className="f3-dm-pchip-ext">{f.ext.slice(0, 4).toUpperCase()}</span>
                        )}
                        <span className="f3-dm-pchip-nm">{f.name}</span>
                        <button
                          type="button"
                          aria-label={isVi ? `Bỏ ${f.name}` : `Remove ${f.name}`}
                          onClick={() =>
                            setPendingFiles((prev) => prev.filter((item) => item.id !== f.id))
                          }
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <form
                  ref={formRef}
                  className={`f3-u358-form ${isRecording ? 'is-rec' : ''} ${isTrashing ? 'is-trash' : ''}`}
                  onSubmit={handleSubmit}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    hidden
                    aria-hidden="true"
                    onChange={(e) => {
                      handleFilePick(e.target.files);
                      e.target.value = '';
                    }}
                  />

                  <div className="f3-u358-bar" style={{ paddingLeft: 6 }}>
                    {/* "+" Upload Files & Photos Button */}
                    <button
                      type="button"
                      className="f3-dm-ic-btn"
                      style={{
                        border: '1px solid var(--line-strong)',
                        background: 'var(--accent-soft)',
                        color: 'var(--fg)',
                      }}
                      aria-label={isVi ? 'Thêm tệp hoặc ảnh' : 'Add files or photos'}
                      title={isVi ? 'Thêm tệp / ảnh (+)' : 'Add files / photos (+)'}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 5v14M5 12h14" />
                      </svg>
                    </button>

                    {/* Emoji Picker */}
                    <button
                      type="button"
                      className={`f3-dm-ic-btn ${pickerTab === 'emoji' ? 'is-on' : ''}`}
                      aria-label="Emoji"
                      title="Emoji"
                      onClick={() => setPickerTab((cur) => (cur === 'emoji' ? null : 'emoji'))}
                    >
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M8.5 14.5a4 4 0 0 0 7 0M9.5 9.5h.01M14.5 9.5h.01" />
                      </svg>
                    </button>

                    {/* F3DN Stickers */}
                    <button
                      type="button"
                      className={`f3-dm-ic-btn ${pickerTab === 'sticker' ? 'is-on' : ''}`}
                      aria-label={isVi ? 'Sticker F3DN' : 'F3DN Stickers'}
                      title={isVi ? 'Sticker F3DN' : 'F3DN Stickers'}
                      onClick={() => setPickerTab((cur) => (cur === 'sticker' ? null : 'sticker'))}
                    >
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z" />
                        <path d="M15 3v6h6" />
                      </svg>
                    </button>

                    {/* GIF */}
                    <button
                      type="button"
                      className={`f3-dm-ic-btn ${pickerTab === 'gif' ? 'is-on' : ''}`}
                      aria-label="GIF"
                      title="GIF"
                      onClick={() => setPickerTab((cur) => (cur === 'gif' ? null : 'gif'))}
                    >
                      <span className="font-mono text-[9.5px] font-extrabold tracking-tighter border rounded px-1 py-0.5 leading-none" style={{ borderColor: 'currentColor' }}>
                        GIF
                      </span>
                    </button>

                    <input
                      type="text"
                      className="f3-u358-in"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder={isVi ? 'Nhắn tin...' : 'Message...'}
                      aria-label={isVi ? 'Nhập tin nhắn riêng' : 'Type a direct message'}
                    />

                    <div className="f3-u333-rec" aria-hidden="true">
                      <i className="f3-u333-dot" />
                      <span className="f3-u333-tm">{recDuration}</span>
                      <div className="f3-u333-wv">
                        {recWave.map((h, wi) => (
                          <b key={wi} style={{ height: `${h}px` }} />
                        ))}
                      </div>
                    </div>
                    <span className="f3-u333-cx" aria-hidden="true">
                      {isVi ? '‹ Trượt để huỷ' : '‹ Slide to cancel'}
                    </span>
                    <span ref={trashRef} className="f3-u333-trash" aria-hidden="true">
                      <svg viewBox="0 0 28 30">
                        <path className="bd" d="M6 11h16l-1.3 14.2a2 2 0 0 1-2 1.8H9.3a2 2 0 0 1-2-1.8z" />
                        <path d="M11.5 15v8M16.5 15v8" />
                        <g ref={lidRef} className="lid">
                          <path d="M3.5 8h21M10.5 8V5.8a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1V8" />
                        </g>
                      </svg>
                    </span>
                    <span ref={blobRef} className="f3-u333-bl" aria-hidden="true" />

                    {draft.trim() || pendingFiles.length > 0 ? (
                      <button type="submit" className="f3-u358-send" disabled={sending}>
                        {isVi ? 'Gửi' : 'Send'}
                      </button>
                    ) : (
                      <button
                        ref={micBtnRef}
                        type="button"
                        className="f3-u333-mic"
                        aria-label={isVi ? 'Giữ để ghi âm tin nhắn thoại' : 'Hold to record voice message'}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          try {
                            e.currentTarget.setPointerCapture(e.pointerId);
                          } catch {
                            // ignore
                          }
                          startRec(e.clientX);
                        }}
                        onPointerMove={(e) => {
                          const st = recStateRef.current;
                          if (!st.active) return;
                          const dx = Math.min(0, (e.clientX - st.sx) * st.k);
                          formRef.current?.style.setProperty('--dx', `${Math.max(-120, dx).toFixed(0)}px`);
                          formRef.current?.style.setProperty('--o', Math.max(0, 1 + dx / 90).toFixed(2));
                          if (dx < -95) cancelRec();
                        }}
                        onPointerUp={() => stopRec(true)}
                        onPointerCancel={() => stopRec(false)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <rect x="9" y="3" width="6" height="11" rx="3" />
                          <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
                        </svg>
                      </button>
                    )}
                  </div>
                </form>
              </div>
            </>
          )}
        </div>

        {/* DRAGGABLE BOTTOM HEIGHT GRIP */}
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label={isVi ? 'Kéo để điều chỉnh chiều cao khung tin nhắn' : 'Drag to resize height'}
          title={isVi ? 'Kéo lên/xuống để thay đổi chiều cao (nhấp đúp để đặt lại)' : 'Drag to resize height (double-click to reset)'}
          className="f3-dm-h-grip"
          onPointerDown={startResizeHeight}
          onDoubleClick={() => {
            setBoxH(null);
            try {
              window.localStorage.removeItem('f3dn_dm_box_h');
            } catch {
              // ignore
            }
          }}
        />
      </div>
    </div>
  );
};
