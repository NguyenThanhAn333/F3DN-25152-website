import React, { useRef, useState } from 'react';
import { ASSET_BASE } from '../data/content';
import './profile-card-u054.css';

interface F3dnProfileCardProps {
  isVi: boolean;
  isFollowing: boolean;
  postCount: number;
  onToggleFollow: () => void;
  onOpenMessages: () => void;
  onOpenSection: (section: 'qa' | 'admin-share') => void;
  onOpenProfile?: () => void;
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

const OdometerValue: React.FC<{ value: number }> = ({ value }) => {
  const formatted = value.toLocaleString('en-US');
  return (
    <span className="f3-u054-od" aria-label={formatted} aria-live="polite">
      {formatted.split('').map((ch, idx) => {
        if (ch < '0' || ch > '9') {
          return (
            <span key={`sep-${idx}`} aria-hidden="true">
              {ch}
            </span>
          );
        }
        return (
          <span
            key={`col-${idx}-${formatted.length}`}
            className="f3-u054-col"
            aria-hidden="true"
            style={{ '--d': Number(ch) } as React.CSSProperties}
          >
            {DIGITS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </span>
        );
      })}
    </span>
  );
};

export const F3dnProfileCard: React.FC<F3dnProfileCardProps> = ({
  isVi,
  isFollowing,
  postCount,
  onToggleFollow,
  onOpenMessages,
  onOpenSection,
  onOpenProfile,
}) => {
  const avRef = useRef<HTMLSpanElement>(null);
  const [justFollowed, setJustFollowed] = useState(false);

  const followerCount = 491 + (isFollowing ? 1 : 0);

  const handleFollowClick = () => {
    const next = !isFollowing;
    setJustFollowed(next);
    onToggleFollow();
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced && next && avRef.current?.animate) {
      avRef.current.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }],
        { duration: 450, easing: 'cubic-bezier(.34,1.5,.64,1)' }
      );
    }
  };

  return (
    <div
      className={`f3-u054 ${isFollowing ? 'is-on' : ''} ${justFollowed ? 'just' : ''}`}
      onPointerLeave={() => setJustFollowed(false)}
    >
      <div className="f3-u054-cover" aria-hidden="true">
        <i />
        <i />
        <span
          style={{
            position: 'absolute',
            top: 12,
            right: 12,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '4px 10px',
            borderRadius: 999,
            background: 'rgba(2, 18, 47, 0.72)',
            border: '1px solid rgba(240, 236, 221, 0.24)',
            color: '#F0ECDD',
            fontFamily: 'var(--font-mono)',
            fontSize: 10.5,
            fontWeight: 700,
            letterSpacing: '0.02em',
          }}
        >
          <svg width="11" height="11" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12.5 2.5l5 5-2.5 1-3 3 .5 3.5-1.5 1.5-7-7L5.5 7l3.5.5 3-3zM6.5 13.5 2.5 17.5" />
          </svg>
          {isVi ? 'ADMIN CỘNG ĐỒNG · F3DN43#25152' : 'COMMUNITY ADMIN · F3DN43#25152'}
        </span>
      </div>

      <span
        ref={avRef}
        className="f3-u054-av"
        role={onOpenProfile ? 'button' : undefined}
        tabIndex={onOpenProfile ? 0 : undefined}
        title={isVi ? 'Xem trang cá nhân Admin Cộng đồng' : 'View Community Admin profile'}
        onClick={onOpenProfile}
        onKeyDown={(e) => {
          if (onOpenProfile && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onOpenProfile();
          }
        }}
        style={onOpenProfile ? { cursor: 'pointer' } : undefined}
      >
        <img src={`${ASSET_BASE}/F3DN%20logo.jpg`} alt="F3DN #25152" />
        <em />
      </span>

      <div className="f3-u054-act">
        <button
          type="button"
          className="f3-u054-msg"
          aria-label={isVi ? 'Nhắn tin tới F3DN' : 'Message F3DN'}
          title={isVi ? 'Tin nhắn' : 'Messages'}
          onClick={onOpenMessages}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 12a8 8 0 1 1 3.4 6.5L4 19.5l1-3.3A8 8 0 0 1 4 12z" />
          </svg>
        </button>

        <button
          type="button"
          className="f3-u054-fb"
          aria-pressed={isFollowing}
          aria-label={
            isFollowing
              ? isVi
                ? 'Đang theo dõi F3DN, nhấn để bỏ theo dõi'
                : 'Following F3DN, press to unfollow'
              : isVi
                ? 'Theo dõi F3DN'
                : 'Follow F3DN'
          }
          onClick={handleFollowClick}
        >
          <span className="a">{isVi ? 'Theo dõi' : 'Follow'}</span>
          <span className="b">
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3.5 8.4l3 3 6-6.4" />
            </svg>
            {isVi ? 'Đang theo dõi' : 'Following'}
          </span>
          <span className="c">{isVi ? 'Bỏ theo dõi' : 'Unfollow'}</span>
        </button>
      </div>

      <div className="f3-u054-body">
        <h3 className="f3-u054-name">
          FTC_F3DN.43
          <svg viewBox="0 0 24 24" role="img" aria-label="Verified">
            <path
              d="M12 2.5l2.4 1.8 3-.2.9 2.8 2.5 1.7-1 2.9 1 2.9-2.5 1.7-.9 2.8-3-.2L12 21.5l-2.4-1.8-3 .2-.9-2.8-2.5-1.7 1-2.9-1-2.9 2.5-1.7.9-2.8 3 .2z"
              fill="#3D8BFF"
            />
            <path
              d="M8.3 12.2l2.4 2.4 5-5"
              fill="none"
              stroke="#fff"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </h3>
        <p className="f3-u054-role">@f3dn.25152 · UID: F3DN43#25152 · Admin Cộng đồng</p>
        <p className="f3-u054-bio">
          {isVi
            ? 'Đội tuyển FPT 3 Da Nang — chia sẻ CAD Onshape, Java Autonomous, kinh nghiệm thi đấu FTC & STEM Outreach.'
            : 'FPT 3 Da Nang FTC Team #25152 — sharing Onshape CAD, Java Autonomous, FTC insights & STEM Outreach.'}
        </p>

        <div className="f3-u054-stats">
          <div>
            <OdometerValue value={followerCount} />
            {isVi ? 'Người theo dõi' : 'Followers'}
          </div>
          <div>
            <OdometerValue value={18} />
            {isVi ? 'Đang theo dõi' : 'Following'}
          </div>
          <div>
            <OdometerValue value={postCount} />
            {isVi ? 'Bài viết' : 'Posts'}
          </div>
        </div>
      </div>

      <div className="f3-u054-low">
        <section className="f3-u054-pane r" aria-hidden={isFollowing}>
          <h4>{isVi ? 'Chủ đề nổi bật' : 'Featured topics'}</h4>
          <div className="f3-u054-posts">
            <span style={{ '--g': 'linear-gradient(145deg,#1d4e89,#0b244d)' } as React.CSSProperties}>
              CAD
            </span>
            <span style={{ '--g': 'linear-gradient(145deg,#3b6cf0,#1b2b56)' } as React.CSSProperties}>
              Java Auto
            </span>
            <span style={{ '--g': 'linear-gradient(145deg,#158068,#0b2f3a)' } as React.CSSProperties}>
              STEM
            </span>
          </div>
        </section>

        <section className="f3-u054-pane s" aria-hidden={!isFollowing}>
          <h4>{isVi ? 'Khám phá nhanh cùng F3DN' : 'Explore with F3DN'}</h4>
          <div className="f3-u054-sug">
            <div className="f3-u054-p">
              <i style={{ '--g': 'linear-gradient(140deg,#3b6cf0,#1d4e89)' } as React.CSSProperties}>
                QA
              </i>
              <b>
                {isVi ? 'Hỏi đáp FTC' : 'FTC Q&A'}
                <small>{isVi ? 'Luật thi, PIDF & CAD' : 'Rules, PIDF & CAD'}</small>
              </b>
              <button
                type="button"
                tabIndex={isFollowing ? 0 : -1}
                onClick={() => onOpenSection('qa')}
              >
                {isVi ? 'Mở' : 'Open'}
              </button>
            </div>
            <div className="f3-u054-p">
              <i style={{ '--g': 'linear-gradient(140deg,#20a98a,#0b4f6c)' } as React.CSSProperties}>
                AD
              </i>
              <b>
                {isVi ? 'Admin F3DN' : 'F3DN Admin'}
                <small>{isVi ? 'Ảnh hoạt động & Mã nguồn' : 'Photos & Source Code'}</small>
              </b>
              <button
                type="button"
                tabIndex={isFollowing ? 0 : -1}
                onClick={() => onOpenSection('admin-share')}
              >
                {isVi ? 'Xem' : 'View'}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
