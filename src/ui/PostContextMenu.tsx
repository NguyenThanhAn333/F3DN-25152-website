import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CommunityPost } from '../types';
import './community-micro-interactions.css';

interface PostContextMenuProps {
  post: CommunityPost;
  isVi: boolean;
  canDelete: boolean;
  isReposted: boolean;
  x: number;
  y: number;
  onClose: () => void;
  onToggleBookmark: () => void;
  onToggleRepost: () => void;
  onCopyLink: () => void;
  onCopyText: () => void;
  onDeleteOrHide: () => void;
}

export const PostContextMenu: React.FC<PostContextMenuProps> = ({
  post,
  isVi,
  canDelete,
  isReposted,
  x,
  y,
  onClose,
  onToggleBookmark,
  onToggleRepost,
  onCopyLink,
  onCopyText,
  onDeleteOrHide,
}) => {
  const [sub, setSub] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const mw = 212;
  const mh = sub ? 180 : 210;
  const left = typeof window !== 'undefined' && x + mw > window.innerWidth - 10 ? Math.max(10, x - mw) : Math.max(10, x);
  const top = typeof window !== 'undefined' && y + mh > window.innerHeight - 10 ? Math.max(10, y - mh) : Math.max(10, y);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' && sub) {
        setSub(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose, sub]);

  if (typeof document === 'undefined') return null;

  const mailHref = `mailto:?subject=${encodeURIComponent(post.title || 'F3DN Thread')}&body=${encodeURIComponent(
    `${post.title ? `${post.title}\n\n` : ''}${post.body}\n\n${window.location.origin}/#/community`
  )}`;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={isVi ? 'Tùy chọn bài viết' : 'Thread options'}
      className={`f3-u038-menu ${sub ? 'is-sub' : ''}`}
      style={{
        left: `${left}px`,
        top: `${top}px`,
        transformOrigin: `${left < x ? 'right' : 'left'} ${top < y ? 'bottom' : 'top'}`,
      }}
    >
      <div className="f3-u038-track">
        {/* Panel 1: Main actions */}
        <ul className="f3-u038-p" role="none">
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="f3-u038-mi"
              onClick={() => {
                onToggleBookmark();
                onClose();
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
              </svg>
              <span>
                {post.bookmarked
                  ? isVi
                    ? 'Bỏ lưu bài viết'
                    : 'Remove saved'
                  : isVi
                    ? 'Lưu bài viết'
                    : 'Save thread'}
              </span>
            </button>
          </li>

          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="f3-u038-mi"
              onClick={() => {
                onToggleRepost();
                onClose();
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m17 2 4 4-4 4" />
                <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
                <path d="m7 22-4-4 4-4" />
                <path d="M21 13v1a4 4 0 0 1-4 4H3" />
              </svg>
              <span>
                {isReposted
                  ? isVi
                    ? 'Huỷ đăng lại'
                    : 'Undo repost'
                  : isVi
                    ? 'Đăng lại thread'
                    : 'Repost thread'}
              </span>
            </button>
          </li>

          <li role="none">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={sub}
              className="f3-u038-mi"
              onClick={() => setSub(true)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="18" cy="5.5" r="2.5" />
                <circle cx="6" cy="12" r="2.5" />
                <circle cx="18" cy="18.5" r="2.5" />
                <path d="M8.2 10.8l7.6-4.1M8.2 13.2l7.6 4.1" />
              </svg>
              <span>{isVi ? 'Chia sẻ' : 'Share'}</span>
              <svg className="f3-u038-ar" viewBox="0 0 14 14" aria-hidden="true">
                <path d="M5 3l4 4-4 4" />
              </svg>
            </button>
          </li>

          <li className="f3-u038-sep" role="separator" />

          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="f3-u038-mi is-danger"
              onClick={() => {
                onDeleteOrHide();
                onClose();
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4.5 7h15M9.5 7V4.8h5V7M7 7l.8 12.2h8.4L17 7" />
              </svg>
              <span>
                {canDelete
                  ? isVi
                    ? 'Xóa bài viết'
                    : 'Delete thread'
                  : isVi
                    ? 'Ẩn bài viết'
                    : 'Hide thread'}
              </span>
            </button>
          </li>
        </ul>

        {/* Panel 2: Share Submenu */}
        <ul className="f3-u038-p" role="none">
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="f3-u038-mi is-back"
              onClick={() => setSub(false)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M14.5 6 8.5 12l6 6" />
              </svg>
              <span>{isVi ? 'Chia sẻ' : 'Share'}</span>
            </button>
          </li>

          <li className="f3-u038-sep" role="separator" />

          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="f3-u038-mi"
              onClick={() => {
                onCopyLink();
                onClose();
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
              </svg>
              <span>{isVi ? 'Sao chép liên kết' : 'Copy link'}</span>
            </button>
          </li>

          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="f3-u038-mi"
              onClick={() => {
                onCopyText();
                onClose();
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="8" y="8" width="12" height="12" rx="2.5" />
                <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
              </svg>
              <span>{isVi ? 'Sao chép nội dung' : 'Copy text'}</span>
            </button>
          </li>

          <li role="none">
            <a
              href={mailHref}
              role="menuitem"
              className="f3-u038-mi"
              onClick={onClose}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
                <path d="M4 7l8 6 8-6" />
              </svg>
              <span>{isVi ? 'Gửi qua Email' : 'Send by email'}</span>
            </a>
          </li>
        </ul>
      </div>
    </div>,
    document.body
  );
};
