import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computeFeedScore } from '../features/community/feedRanking';
import { moderateFields } from '../features/community/moderationFilter';
import { useAppStore } from '../store/appStore';
import type { ChatMessage, CommunityPost } from '../types';
import { Reveal } from '../ui/Reveal';

const POSTS_KEY = 'f3dn_community_posts_v1';
const CHAT_KEY = 'f3dn_community_chat_v1';
const CHANNEL_NAME = 'f3dn_community_sync_v1';

const AVAILABLE_TAGS = ['FTC', 'Robot', 'Autonomous', 'Mechanical', 'Outreach'];

const SEED_POSTS: CommunityPost[] = [
  {
    id: 'seed-1',
    title: 'Nhật ký mùa giải FTC #25152 — Khởi động cấu trúc website mới',
    body: 'Chào mừng các thành viên F3DN và các đội bạn FTC! Website mới của đội đã tích hợp 3D Team Honor Gallery, bảng màu Moonlight & Oxford và không gian Cộng đồng để cùng chia sẻ nhật ký cơ khí, lập trình Autonomous và hoạt động lan tỏa STEM.',
    author: 'Team F3DN',
    authorHandle: 'f3dn25152',
    tags: ['FTC', 'Outreach'],
    votes: 12,
    comments: [
      {
        id: 'c-1',
        author: 'F3DN Mechanical',
        body: 'Sắp tới tụi mình sẽ đăng thêm bản vẽ CAD và video test cơ cấu nâng nhé!',
        createdAt: new Date(Date.now() - 1000 * 60 * 90).toISOString(),
      },
    ],
    createdAt: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
  },
  {
    id: 'seed-2',
    title: 'Chia sẻ kinh nghiệm tinh chỉnh Odometry & RoadRunner cho Autonomous',
    body: 'Đội bạn nào đang tối ưu đường chạy 30 giây đầu tiên có thể trao đổi ngay bên dưới. F3DN đang thử nghiệm PIDF mượt hơn để giảm trượt bánh Mecanum trên sân thi đấu.',
    author: 'F3DN Software',
    authorHandle: 'f3dn_dev',
    tags: ['Autonomous', 'Robot'],
    votes: 8,
    comments: [],
    createdAt: new Date(Date.now() - 1000 * 60 * 420).toISOString(),
  },
];

const SEED_CHAT: ChatMessage[] = [
  {
    id: 'm-1',
    author: 'Team F3DN',
    body: 'Chào mừng đến phòng chat cộng đồng F3DN #25152! Mọi người có thể trao đổi về FTC, robot hoặc nhắn gửi lời chúc tới đội nhé.',
    createdAt: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
  },
];

export const CommunityPage: React.FC = () => {
  const { lang, user, setAuthModalOpen, pushToast } = useAppStore();
  const isVi = lang === 'Vietnamese';

  const [tab, setTab] = useState<'feed' | 'chat'>('feed');
  const [sortMode, setSortMode] = useState<'trending' | 'latest'>('trending');
  const [activeTag, setActiveTag] = useState<string>('ALL');
  const [feedLoading, setFeedLoading] = useState(true);
  const loadTimerRef = useRef<number>(0);

  const triggerFeedShimmer = useCallback(() => {
    window.clearTimeout(loadTimerRef.current);
    setFeedLoading(true);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    loadTimerRef.current = window.setTimeout(() => setFeedLoading(false), reduced ? 180 : 650);
  }, []);

  useEffect(() => {
    triggerFeedShimmer();
    return () => window.clearTimeout(loadTimerRef.current);
  }, [triggerFeedShimmer]);

  const [posts, setPosts] = useState<CommunityPost[]>(() => {
    try {
      const saved = window.localStorage.getItem(POSTS_KEY);
      return saved ? (JSON.parse(saved) as CommunityPost[]) : SEED_POSTS;
    } catch {
      return SEED_POSTS;
    }
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = window.localStorage.getItem(CHAT_KEY);
      return saved ? (JSON.parse(saved) as ChatMessage[]) : SEED_CHAT;
    } catch {
      return SEED_CHAT;
    }
  });

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>(['FTC']);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [chatInput, setChatInput] = useState('');

  // Persist & BroadcastChannel cross-tab live sync (ported from f_forumv3)
  useEffect(() => {
    window.localStorage.setItem(POSTS_KEY, JSON.stringify(posts));
  }, [posts]);

  useEffect(() => {
    window.localStorage.setItem(CHAT_KEY, JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined;
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.onmessage = (ev: MessageEvent<{ type: string; payload: unknown }>) => {
      if (ev.data?.type === 'posts' && Array.isArray(ev.data.payload)) {
        setPosts(ev.data.payload as CommunityPost[]);
      } else if (ev.data?.type === 'chat' && Array.isArray(ev.data.payload)) {
        setMessages(ev.data.payload as ChatMessage[]);
      }
    };
    return () => ch.close();
  }, []);

  const broadcast = (type: 'posts' | 'chat', payload: unknown) => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage({ type, payload });
    ch.close();
  };

  const sortedPosts = useMemo(() => {
    const filtered =
      activeTag === 'ALL' ? posts : posts.filter((p) => p.tags.includes(activeTag));
    return [...filtered].sort((a, b) => {
      if (sortMode === 'latest') {
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      }
      const scoreA = computeFeedScore(
        {
          createdAt: a.createdAt,
          votes: a.votes,
          comments: a.comments.length,
          hasAccepted: false,
          bookmarks: a.bookmarked ? 1 : 0,
          authorHandle: a.authorHandle,
          tags: a.tags.map((t) => t.toLowerCase()),
        },
        { followedHandles: ['f3dn25152'], interestTags: ['ftc', 'robot'] }
      );
      const scoreB = computeFeedScore(
        {
          createdAt: b.createdAt,
          votes: b.votes,
          comments: b.comments.length,
          hasAccepted: false,
          bookmarks: b.bookmarked ? 1 : 0,
          authorHandle: b.authorHandle,
          tags: b.tags.map((t) => t.toLowerCase()),
        },
        { followedHandles: ['f3dn25152'], interestTags: ['ftc', 'robot'] }
      );
      return scoreB - scoreA;
    });
  }, [posts, activeTag, sortMode]);

  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    const mod = moderateFields([title, body], 'post');
    if (!mod.ok) {
      pushToast({ title: isVi ? 'Nội dung bị chặn' : 'Blocked by moderation', message: mod.message, type: 'warning' });
      return;
    }
    const next: CommunityPost = {
      id: `p_${Date.now()}`,
      title: title.trim(),
      body: body.trim(),
      author: user?.displayName ?? (isVi ? 'Khách F3DN' : 'F3DN Guest'),
      authorHandle: user?.username ?? 'guest',
      tags: selectedTags.length ? selectedTags : ['FTC'],
      votes: 1,
      voted: true,
      comments: [],
      createdAt: new Date().toISOString(),
    };
    const updated = [next, ...posts];
    setPosts(updated);
    broadcast('posts', updated);
    setTitle('');
    setBody('');
    pushToast({ title: isVi ? 'Đã đăng bài viết!' : 'Post published!', type: 'success' });
  };

  const toggleVote = (id: string) => {
    const updated = posts.map((p) =>
      p.id === id ? { ...p, voted: !p.voted, votes: p.voted ? Math.max(0, p.votes - 1) : p.votes + 1 } : p
    );
    setPosts(updated);
    broadcast('posts', updated);
  };

  const toggleBookmark = (id: string) => {
    setPosts((prev) => prev.map((p) => (p.id === id ? { ...p, bookmarked: !p.bookmarked } : p)));
  };

  const handleAddComment = (postId: string) => {
    const text = (commentDrafts[postId] ?? '').trim();
    if (!text) return;
    const mod = moderateFields([text], 'comment');
    if (!mod.ok) {
      pushToast({ title: isVi ? 'Bình luận bị chặn' : 'Blocked by moderation', message: mod.message, type: 'warning' });
      return;
    }
    const updated = posts.map((p) =>
      p.id === postId
        ? {
            ...p,
            comments: [
              ...p.comments,
              {
                id: `c_${Date.now()}`,
                author: user?.displayName ?? (isVi ? 'Khách F3DN' : 'F3DN Guest'),
                body: text,
                createdAt: new Date().toISOString(),
              },
            ],
          }
        : p
    );
    setPosts(updated);
    broadcast('posts', updated);
    setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    const mod = moderateFields([text], 'chat');
    if (!mod.ok) {
      pushToast({ title: isVi ? 'Tin nhắn bị chặn' : 'Blocked by moderation', message: mod.message, type: 'warning' });
      return;
    }
    const next: ChatMessage = {
      id: `m_${Date.now()}`,
      author: user?.displayName ?? (isVi ? 'Khách F3DN' : 'F3DN Guest'),
      body: text,
      createdAt: new Date().toISOString(),
    };
    const updated = [...messages, next];
    setMessages(updated);
    broadcast('chat', updated);
    setChatInput('');
  };

  return (
    <section className="min-h-screen py-28 sm:py-32">
      <div className="f3-container max-w-5xl space-y-8">
        {/* Header */}
        <Reveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="f3-eyebrow m-0">{isVi ? 'Cộng đồng · F3DN Hub' : 'Community · F3DN Hub'}</p>
            <h1 className="f3-display m-0" style={{ fontSize: 'var(--text-3xl)' }}>
              {isVi ? 'Diễn đàn & Phòng chat F3DN' : 'F3DN Feed & Live Chat'}
            </h1>
            <p className="text-sm m-0" style={{ color: 'var(--fg-muted)' }}>
              {isVi
                ? 'Tích hợp xếp hạng thông minh, kiểm duyệt AI tự động và đồng bộ tức thì giữa các tab.'
                : 'Powered by gravity feed ranking, AI moderation guard, and instant cross-tab sync.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className="inline-flex rounded-full p-1 border"
              style={{ background: 'var(--bg-glass)', borderColor: 'var(--line)' }}
            >
              <button
                type="button"
                onClick={() => setTab('feed')}
                className="px-4 py-1.5 rounded-full text-xs font-semibold border-0 cursor-pointer transition"
                style={{
                  background: tab === 'feed' ? 'var(--accent-fill)' : 'transparent',
                  color: tab === 'feed' ? 'var(--on-accent)' : 'var(--fg-muted)',
                }}
              >
                {isVi ? 'Bảng tin' : 'Feed'} ({posts.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('chat')}
                className="px-4 py-1.5 rounded-full text-xs font-semibold border-0 cursor-pointer transition"
                style={{
                  background: tab === 'chat' ? 'var(--accent-fill)' : 'transparent',
                  color: tab === 'chat' ? 'var(--on-accent)' : 'var(--fg-muted)',
                }}
              >
                {isVi ? 'Phòng chat' : 'Live Chat'} ({messages.length})
              </button>
            </div>

            {!user && (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="f3-btn f3-btn-line text-xs"
              >
                {isVi ? 'Đăng nhập' : 'Sign in'}
              </button>
            )}
          </div>
        </Reveal>

        {tab === 'feed' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Composer */}
            <form onSubmit={handleCreatePost} className="lg:col-span-5 f3-surface rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="f3-display text-2xl m-0">{isVi ? 'Tạo bài viết mới' : 'Create a Post'}</h2>
                <span className="font-mono text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                  {user ? `@${user.username}` : isVi ? 'Khách' : 'Guest'}
                </span>
              </div>

              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isVi ? 'Tiêu đề bài viết...' : 'Post title...'}
                className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />

              <textarea
                required
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={isVi ? 'Chia sẻ tiến độ robot, câu hỏi FTC hoặc ý tưởng...' : 'Share robot progress, FTC questions, or ideas...'}
                className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none resize-y"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />

              <div className="flex flex-wrap gap-1.5">
                {AVAILABLE_TAGS.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        setSelectedTags((prev) =>
                          prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
                        )
                      }
                      className="px-2.5 py-1 rounded-full text-xs font-mono border cursor-pointer transition"
                      style={{
                        background: active ? 'var(--accent-fill)' : 'transparent',
                        color: active ? 'var(--on-accent)' : 'var(--fg-muted)',
                        borderColor: active ? 'transparent' : 'var(--line)',
                      }}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>

              <button type="submit" className="f3-btn f3-btn-primary w-full">
                {isVi ? 'Đăng lên bảng tin' : 'Publish Post'}
              </button>
            </form>

            {/* Posts List with Lucian #439 Shimmer Skeleton Reveal */}
            <div className={`lg:col-span-7 space-y-4 f3-u439 ${feedLoading ? 'is-loading' : ''}`}>
              {/* Filters */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {['ALL', ...AVAILABLE_TAGS].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        setActiveTag(tag);
                        triggerFeedShimmer();
                      }}
                      className="px-3 py-1 rounded-full text-xs font-mono border cursor-pointer"
                      style={{
                        background: activeTag === tag ? 'var(--accent-soft)' : 'transparent',
                        borderColor: activeTag === tag ? 'var(--accent)' : 'var(--line)',
                        color: 'var(--fg)',
                      }}
                    >
                      {tag === 'ALL' ? (isVi ? 'Tất cả' : 'All') : `#${tag}`}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  {(['trending', 'latest'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setSortMode(m);
                        triggerFeedShimmer();
                      }}
                      className="px-2.5 py-1 rounded-full border cursor-pointer"
                      style={{
                        background: sortMode === m ? 'var(--accent-fill)' : 'transparent',
                        color: sortMode === m ? 'var(--on-accent)' : 'var(--fg-muted)',
                        borderColor: 'var(--line)',
                      }}
                    >
                      {m === 'trending' ? (isVi ? 'Nổi bật' : 'Trending') : isVi ? 'Mới nhất' : 'Latest'}
                    </button>
                  ))}

                  <button
                    type="button"
                    className="f3-u439-rl"
                    onClick={triggerFeedShimmer}
                    aria-label={isVi ? 'Làm mới bảng tin' : 'Reload feed'}
                    title={isVi ? 'Làm mới' : 'Reload'}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9" />
                      <path d="M19.5 4.5V9H15" />
                    </svg>
                  </button>
                </div>
              </div>

              {sortedPosts.map((post) => (
                <article
                  key={post.id}
                  aria-busy={feedLoading}
                  className="f3-surface f3-u439-c rounded-3xl p-5 sm:p-6"
                >
                  {/* Real content layer */}
                  <div className="f3-u439-real space-y-3.5">
                    <div
                      className="flex items-center justify-between gap-2 text-xs"
                      style={{ '--d': '0s', color: 'var(--fg-faint)' } as React.CSSProperties}
                    >
                      <span className="font-semibold" style={{ color: 'var(--fg)' }}>
                        {post.author}{' '}
                        <span className="font-mono font-normal" style={{ color: 'var(--fg-faint)' }}>
                          @{post.authorHandle}
                        </span>
                      </span>
                      <span className="font-mono">{new Date(post.createdAt).toLocaleDateString()}</span>
                    </div>

                    <h3 className="f3-display text-2xl m-0" style={{ '--d': '0.08s' } as React.CSSProperties}>
                      {post.title}
                    </h3>
                    <p
                      className="text-sm m-0 leading-relaxed whitespace-pre-line"
                      style={{ '--d': '0.14s', color: 'var(--fg-muted)' } as React.CSSProperties}
                    >
                      {post.body}
                    </p>

                    <div
                      className="flex flex-wrap items-center justify-between gap-3 pt-1"
                      style={{ '--d': '0.18s' } as React.CSSProperties}
                    >
                      <div className="flex flex-wrap gap-1.5">
                        {post.tags.map((t) => (
                          <span
                            key={t}
                            className="px-2.5 py-0.5 rounded-full font-mono text-[11px] border"
                            style={{ borderColor: 'var(--line)', color: 'var(--fg-faint)' }}
                          >
                            #{t}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleVote(post.id)}
                          className="px-3 py-1 rounded-full text-xs font-mono border cursor-pointer"
                          style={{
                            background: post.voted ? 'var(--accent-soft)' : 'transparent',
                            borderColor: post.voted ? 'var(--accent)' : 'var(--line)',
                            color: 'var(--fg)',
                          }}
                        >
                          ▲ {post.votes}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleBookmark(post.id)}
                          className="px-3 py-1 rounded-full text-xs border cursor-pointer"
                          style={{
                            background: post.bookmarked ? 'var(--accent-soft)' : 'transparent',
                            borderColor: 'var(--line)',
                            color: 'var(--fg)',
                          }}
                        >
                          {post.bookmarked ? '★' : '☆'}
                        </button>
                      </div>
                    </div>

                    {/* Comments */}
                    <div
                      className="pt-3 border-t space-y-2.5"
                      style={{ '--d': '0.22s', borderColor: 'var(--line)' } as React.CSSProperties}
                    >
                      {post.comments.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-xl px-3.5 py-2 text-xs space-y-0.5"
                          style={{ background: 'var(--bg-raised)' }}
                        >
                          <span className="font-semibold">{c.author}</span>
                          <p className="m-0" style={{ color: 'var(--fg-muted)' }}>
                            {c.body}
                          </p>
                        </div>
                      ))}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={commentDrafts[post.id] ?? ''}
                          onChange={(e) =>
                            setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddComment(post.id);
                            }
                          }}
                          placeholder={isVi ? 'Viết bình luận...' : 'Write a comment...'}
                          className="flex-1 px-3 py-2 rounded-xl border text-xs outline-none"
                          style={{
                            background: 'var(--bg-raised)',
                            borderColor: 'var(--line)',
                            color: 'var(--fg)',
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => handleAddComment(post.id)}
                          className="f3-btn f3-btn-line text-xs px-3.5 py-1.5"
                        >
                          {isVi ? 'Gửi' : 'Send'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Shimmer skeleton overlay */}
                  <div className="f3-u439-sk" aria-hidden="true">
                    <div className="flex items-center justify-between" style={{ '--d': '0s' } as React.CSSProperties}>
                      <span className="f3-u439-bar h-3.5 w-32" />
                      <span className="f3-u439-bar h-3 w-20" />
                    </div>
                    <span className="f3-u439-bar h-7 w-4/5" style={{ '--d': '0.08s' } as React.CSSProperties} />
                    <div className="space-y-2" style={{ '--d': '0.14s' } as React.CSSProperties}>
                      <span className="f3-u439-bar h-3.5 w-full" />
                      <span className="f3-u439-bar h-3.5 w-11/12" />
                      <span className="f3-u439-bar h-3.5 w-2/3" />
                    </div>
                    <div className="flex gap-2 pt-2" style={{ '--d': '0.2s' } as React.CSSProperties}>
                      <span className="f3-u439-bar h-6 w-16 rounded-full" />
                      <span className="f3-u439-bar h-6 w-20 rounded-full" />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : (
          /* Live Chat Room */
          <div className="f3-surface rounded-3xl p-5 sm:p-6 max-w-3xl mx-auto space-y-4">
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className="rounded-2xl px-4 py-3 space-y-1 border"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold">{m.author}</span>
                    <span className="font-mono" style={{ color: 'var(--fg-faint)' }}>
                      {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="m-0 text-sm" style={{ color: 'var(--fg-muted)' }}>
                    {m.body}
                  </p>
                </div>
              ))}
            </div>

            <form onSubmit={handleSendChat} className="flex gap-2 pt-2 border-t" style={{ borderColor: 'var(--line)' }}>
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={isVi ? 'Nhập tin nhắn gửi phòng chat F3DN...' : 'Type a message to F3DN room...'}
                className="flex-1 px-4 py-2.5 rounded-full border text-sm outline-none"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
              <button type="submit" className="f3-btn f3-btn-primary">
                {isVi ? 'Gửi' : 'Send'}
              </button>
            </form>
          </div>
        )}
      </div>
    </section>
  );
};
