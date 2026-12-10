import React, { useMemo, useState } from 'react';
import { ASSET_BASE } from '../data/content';
import type { CommunityComment, CommunityPost, CommunityUser } from '../types';
import { MentionCommentBox, type MentionPerson } from './MentionCommentBox';
import './thread-replies.css';

interface ThreadRepliesSectionProps {
  post: CommunityPost;
  isVi: boolean;
  user: CommunityUser | null;
  draft: string;
  onDraftChange: (next: string) => void;
  onSubmitReply: (text: string, parentId?: string) => void;
  onShareComment: (comment: CommunityComment) => void;
  onViewActivity?: () => void;
  formatTime: (iso: string, isVi: boolean) => string;
}

export const ThreadRepliesSection: React.FC<ThreadRepliesSectionProps> = ({
  post,
  isVi,
  user,
  draft,
  onDraftChange,
  onSubmitReply,
  onShareComment,
  onViewActivity,
  formatTime,
}) => {
  const [sortMode, setSortMode] = useState<'top' | 'latest'>('top');
  const [likedMap, setLikedMap] = useState<Record<string, boolean>>({});
  const [repostedMap, setRepostedMap] = useState<Record<string, boolean>>({});
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [nestedDrafts, setNestedDrafts] = useState<Record<string, string>>({});

  const mentionPeople = useMemo<MentionPerson[]>(() => {
    const base: MentionPerson[] = [
      { handle: 'F3DN', role: 'FTC #25152', gradA: '#7CCBFF', gradB: '#3B6CF0' },
    ];
    const authorHandle = (post.authorHandle || '').trim();
    const lowerAuthor = authorHandle.toLowerCase();
    const isUnifiedF3dn =
      !lowerAuthor ||
      lowerAuthor === 'f3dn' ||
      lowerAuthor === 'f3dn.25152' ||
      lowerAuthor.startsWith('f3dn.');
    if (!isUnifiedF3dn) {
      base.unshift({
        handle: authorHandle,
        role: isVi ? 'Tác giả' : 'Author',
        gradA: '#8BA3C5',
        gradB: '#495B7D',
      });
    }
    return base;
  }, [isVi, post.authorHandle]);

  const { topLevel, childrenByParent } = useMemo(() => {
    const tops: CommunityComment[] = [];
    const byParent: Record<string, CommunityComment[]> = {};
    const validIds = new Set(post.comments.map((c) => c.id));

    for (const c of post.comments) {
      if (c.parentId && validIds.has(c.parentId)) {
        if (!byParent[c.parentId]) byParent[c.parentId] = [];
        byParent[c.parentId].push(c);
      } else {
        tops.push(c);
      }
    }

    if (sortMode === 'latest') {
      tops.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    }
    return { topLevel: tops, childrenByParent: byParent };
  }, [post.comments, sortMode]);

  const isPostAuthor = (handle: string) => {
    const h = handle.trim().toLowerCase();
    return (
      h === (post.authorHandle || '').trim().toLowerCase() ||
      h === (post.author || '').trim().toLowerCase() ||
      (h === 'f3dn' && (post.authorHandle || '').toLowerCase() === 'f3dn.25152')
    );
  };

  const renderAvatar = (author: string, small = false) => {
    const isF3dn =
      author.toLowerCase() === 'f3dn' || author.toLowerCase() === 'f3dn.25152';
    return (
      <span className={`f3-rep-av ${small ? 'is-sm' : ''}`} aria-hidden="true">
        {isF3dn ? (
          <img src={`${ASSET_BASE}/F3DN%20logo.jpg`} alt="F3DN" />
        ) : (
          author.slice(0, 2).toUpperCase()
        )}
      </span>
    );
  };

  const renderActions = (c: CommunityComment, childCount = 0, allowReply = true) => {
    const liked = !!likedMap[c.id];
    const reposted = !!repostedMap[c.id];
    return (
      <div className="f3-rep-actions">
        <button
          type="button"
          className={`f3-rep-btn ${liked ? 'is-liked' : ''}`}
          aria-pressed={liked}
          aria-label={isVi ? 'Thích bình luận' : 'Like reply'}
          onClick={() => setLikedMap((prev) => ({ ...prev, [c.id]: !prev[c.id] }))}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill={liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
          </svg>
          {liked && <span>1</span>}
        </button>

        {allowReply && (
          <button
            type="button"
            className="f3-rep-btn"
            aria-label={isVi ? 'Trả lời bình luận' : 'Reply'}
            onClick={() =>
              setReplyingToId((cur) => (cur === c.id ? null : c.id))
            }
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
            </svg>
            {childCount > 0 && <span>{childCount}</span>}
          </button>
        )}

        <button
          type="button"
          className={`f3-rep-btn ${reposted ? 'is-reposted' : ''}`}
          aria-pressed={reposted}
          aria-label={isVi ? 'Đăng lại' : 'Repost'}
          onClick={() => setRepostedMap((prev) => ({ ...prev, [c.id]: !prev[c.id] }))}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="m17 2 4 4-4 4" />
            <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
            <path d="m7 22-4-4 4-4" />
            <path d="M21 13v1a4 4 0 0 1-4 4H3" />
          </svg>
          {reposted && <span>1</span>}
        </button>

        <button
          type="button"
          className="f3-rep-btn"
          aria-label={isVi ? 'Chia sẻ bình luận' : 'Share reply'}
          onClick={() => onShareComment(c)}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="m22 2-7 20-4-9-9-4Z" />
            <path d="M22 2 11 13" />
          </svg>
        </button>
      </div>
    );
  };

  return (
    <div className="f3-rep-wrap">
      {/* Top Bar: Hàng đầu ∨  |  Xem hoạt động › */}
      <div className="f3-rep-topbar">
        <button
          type="button"
          className="f3-rep-sort"
          onClick={() => setSortMode((m) => (m === 'top' ? 'latest' : 'top'))}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <path d="m7 15 5 5 5-5M7 9l5-5 5 5" />
          </svg>
          <span>
            {sortMode === 'top'
              ? isVi
                ? 'Hàng đầu'
                : 'Top'
              : isVi
                ? 'Mới nhất'
                : 'Recent'}
          </span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>

        <button
          type="button"
          className="f3-rep-act-link"
          onClick={onViewActivity}
        >
          <span>{isVi ? 'Xem hoạt động' : 'View activity'}</span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
      </div>

      {/* Inline Rounded Pill Reply Composer */}
      <div className="f3-rep-pill">
        <span className="f3-rep-pill-av" aria-hidden="true">
          {user?.avatarUrl ? (
            <img src={user.avatarUrl} alt={user.displayName} />
          ) : (
            (user?.displayName || 'F3').slice(0, 2).toUpperCase()
          )}
        </span>
        <div className="f3-rep-pill-box">
          <MentionCommentBox
            value={draft}
            onChange={onDraftChange}
            onSubmit={(txt) => onSubmitReply(txt)}
            placeholder={
              isVi
                ? `Trả lời @${post.authorHandle}...`
                : `Reply to @${post.authorHandle}...`
            }
            people={mentionPeople}
          />
        </div>
      </div>

      {/* Threaded Replies List */}
      {topLevel.length > 0 && (
        <div className="f3-rep-list">
          {topLevel.map((c) => {
            const children = childrenByParent[c.id] || [];
            const isReplyingHere = replyingToId === c.id;
            return (
              <div key={c.id} className="f3-rep-thread">
                <div className="f3-rep-node">
                  <div className="f3-rep-left">
                    {renderAvatar(c.author)}
                    {(children.length > 0 || isReplyingHere) && (
                      <span className="f3-rep-stem" aria-hidden="true" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="f3-rep-head">
                      <div className="f3-rep-meta">
                        <span className="f3-rep-author">{c.author}</span>
                        <span className="f3-rep-time">{formatTime(c.createdAt, isVi)}</span>
                        {isPostAuthor(c.author) && (
                          <span className="f3-rep-badge">
                            · {isVi ? 'Tác giả' : 'Author'}
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="f3-rep-body">{c.body}</p>
                    {renderActions(c, children.length, true)}
                  </div>
                </div>

                {/* Nested Child Replies with Curved L-Connector */}
                {children.length > 0 && (
                  <div className="f3-rep-children">
                    {children.map((child) => (
                      <div key={child.id} className="f3-rep-child">
                        <span className="f3-rep-curve" aria-hidden="true" />
                        {renderAvatar(child.author, true)}
                        <div className="min-w-0">
                          <div className="f3-rep-head">
                            <div className="f3-rep-meta">
                              <span className="f3-rep-author">{child.author}</span>
                              <span className="f3-rep-time">
                                {formatTime(child.createdAt, isVi)}
                              </span>
                              {isPostAuthor(child.author) && (
                                <span className="f3-rep-badge">
                                  · {isVi ? 'Tác giả' : 'Author'}
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="f3-rep-body">{child.body}</p>
                          {renderActions(child, 0, false)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Inline Nested Reply Box */}
                {isReplyingHere && (
                  <div className="f3-rep-nested-input">
                    <MentionCommentBox
                      value={nestedDrafts[c.id] ?? ''}
                      onChange={(val) =>
                        setNestedDrafts((prev) => ({ ...prev, [c.id]: val }))
                      }
                      onSubmit={(txt) => {
                        onSubmitReply(txt, c.id);
                        setNestedDrafts((prev) => ({ ...prev, [c.id]: '' }));
                        setReplyingToId(null);
                      }}
                      placeholder={
                        isVi
                          ? `Trả lời @${c.author}...`
                          : `Reply to @${c.author}...`
                      }
                      people={mentionPeople}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
