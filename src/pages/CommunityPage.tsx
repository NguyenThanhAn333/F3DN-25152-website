import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { TagChipsInput } from '../components/TagChipsInput';
import { GhostTextarea } from '../ui/GhostTextarea';
import { ThreadRepliesSection } from '../ui/ThreadRepliesSection';
import { FileDropzone, type UploadedFileItem } from '../ui/FileDropzone';
import { EmojiPickerPopover } from '../ui/EmojiPickerPopover';
import { ComposerFormattingToolbar } from '../ui/ComposerFormattingToolbar';
import { HeartBurstButton } from '../ui/HeartBurstButton';
import { BookmarkBurstButton } from '../ui/BookmarkBurstButton';
import {
  ActivityNotificationPanel,
  getStoredUnreadActivityCount,
  type ActivityNavTarget,
} from '../ui/ActivityNotificationPanel';
import { CommunityNavRail } from '../ui/CommunityNavRail';
import { MinimalIllust } from '../components/MinimalIllustrations';
import { DirectMessagesView } from '../ui/DirectMessagesView';
import { GroupRoomsAndScrimmages } from '../ui/GroupRoomsAndScrimmages';
import { F3dnProfileCard } from '../ui/F3dnProfileCard';
import { HoldToDeleteModal } from '../ui/HoldToDeleteModal';
import { PostContextMenu } from '../ui/PostContextMenu';
import { QuotablePostBody } from '../ui/QuotablePostBody';
import '../ui/threads-resizer.css';
import '../ui/community-mobile-threads.css';
import '../ui/feed-stream-u384.css';
import {
  PaperPlaneSendButton,
  PaperPlaneSky,
  usePaperPlaneFlight,
} from '../ui/PaperPlaneFlight';
import { ASSET_BASE } from '../data/content';
import { computeFeedScore } from '../features/community/feedRanking';
import { moderateText } from '../features/community/moderationFilter';
import { apiClient } from '../services/apiClient';
import { useAppStore } from '../store/appStore';
import {
  compressAvatarFile,
  DISPLAY_NAME_COOLDOWN_DAYS,
  getCooldownInfo,
  USERNAME_COOLDOWN_DAYS,
} from '../utils/profileUtils';
import type { ChatAttachment, ChatMessage, CommunityPost, ThreadSection } from '../types';

const POSTS_KEY = 'f3dn_community_posts_v1';
const CHAT_KEY = 'f3dn_community_chat_v1';
const FOLLOW_KEY = 'f3dn_community_follows_v1';
const CHANNEL_NAME = 'f3dn_community_sync_v1';

const AVAILABLE_TAGS = ['FTC', 'Robot', 'Autonomous', 'Mechanical', 'Outreach'];

type ThreadSectionFilter = 'all' | ThreadSection;

const SEED_POSTS: CommunityPost[] = [
  {
    id: 'seed-1',
    section: 'admin-share',
    activityType: 'activity',
    title: 'Nhật ký mùa giải FTC #25152 — Khởi động website & Cộng đồng mới',
    body: 'Chào mừng các thành viên F3DN và các đội bạn FTC! Khu vực Admin F3DN sẽ thường xuyên cập nhật hình ảnh hoạt động thực tế, mã nguồn Robot FTC và các mốc hành trình mùa giải mới.',
    author: 'F3DN',
    authorHandle: 'f3dn.25152',
    tags: ['FTC', 'Outreach'],
    votes: 42,
    comments: [
      {
        id: 'c-1',
        author: 'F3DN',
        body: 'Hẹn gặp các đội bạn tại mùa giải FIRST Tech Challenge năm nay!',
        createdAt: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
      },
    ],
    createdAt: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
  },
  {
    id: 'seed-4',
    section: 'admin-share',
    activityType: 'code',
    title: 'Chia sẻ khung code Field-Centric Mecanum Drive (Java FTC SDK)',
    body: 'Admin F3DN chia sẻ đoạn khung Field-Centric Mecanum giúp Driver điều khiển robot mượt hơn bất kể góc xoay IMU. Các đội bạn có thể copy trực tiếp để thử nghiệm trên Robot Controller.',
    author: 'F3DN',
    authorHandle: 'f3dn.25152',
    tags: ['Autonomous', 'Robot'],
    codeSnippet: {
      lang: 'java',
      code: `double y = -gamepad1.left_stick_y;
double x = gamepad1.left_stick_x * 1.1;
double rx = gamepad1.right_stick_x;

double botHeading = imu.getRobotYawPitchRollAngles().getYaw(AngleUnit.RADIANS);
double rotX = x * Math.cos(-botHeading) - y * Math.sin(-botHeading);
double rotY = x * Math.sin(-botHeading) + y * Math.cos(-botHeading);

double denom = Math.max(Math.abs(rotY) + Math.abs(rotX) + Math.abs(rx), 1.0);
frontLeft.setPower((rotY + rotX + rx) / denom);
backLeft.setPower((rotY - rotX + rx) / denom);
frontRight.setPower((rotY - rotX - rx) / denom);
backRight.setPower((rotY + rotX - rx) / denom);`,
    },
    votes: 36,
    comments: [],
    createdAt: new Date(Date.now() - 1000 * 60 * 260).toISOString(),
  },
  {
    id: 'seed-2',
    section: 'qa',
    title: 'Hỏi đáp: Tối ưu PIDF & Odometry cho 30 giây Autonomous?',
    body: 'Đội bạn nào đang gặp tình trạng trượt bánh Mecanum hoặc lệch góc khi chạy 30 giây Autonomous thì đặt câu hỏi ngay tại đây nhé! Mình và team Software sẽ hỗ trợ giải đáp cách tune kP, kD và feed-forward.',
    author: 'F3DN',
    authorHandle: 'f3dn.25152',
    tags: ['Autonomous', 'Robot'],
    votes: 28,
    comments: [],
    createdAt: new Date(Date.now() - 1000 * 60 * 420).toISOString(),
  },
  {
    id: 'seed-3',
    section: 'general',
    title: 'Bản thiết kế cơ cấu Intake mới bằng CAD Onshape — mọi người thấy sao?',
    body: 'Vừa hoàn thiện vòng lặp bản vẽ thứ 4 cho cụm Intake nhẹ hơn 18% so với khung cũ, dễ bảo trì giữa các lượt đấu vòng loại. Các đội khác mùa này đang dùng Intake kiểu gì rồi?',
    author: 'F3DN',
    authorHandle: 'f3dn.25152',
    tags: ['Mechanical', 'Robot'],
    votes: 19,
    comments: [],
    createdAt: new Date(Date.now() - 1000 * 60 * 780).toISOString(),
  },
];

const SEED_CHAT: ChatMessage[] = [
  {
    id: 'chat-1',
    author: 'F3DN Bot',
    body: 'Chào mừng đến với phòng chat thời gian thực của F3DN #25152! Mở thêm một tab khác để thử tính năng đồng bộ tức thì.',
    createdAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
  },
];

type NavView = 'for-you' | 'search' | 'messages' | 'rooms' | 'following' | 'saved' | 'liked' | 'activity' | 'profile' | 'insights' | 'admin-users';
type ProfileTab = 'threads' | 'replies' | 'saved' | 'reposts';
type ActivityTab = 'all' | 'chat';

const TOPIC_PILLS = [
  'FTC',
  'Autonomous',
  'Mechanical',
  'Outreach',
  'RoadRunner',
  'Onshape CAD',
  'PIDF',
  'Mecanum',
  'STEM Đà Nẵng',
  'F3DN #25152',
];

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function formatRelativeTime(iso: string, isVi: boolean): string {
  const diffMin = Math.max(1, Math.floor((Date.now() - Date.parse(iso)) / 60000));
  if (diffMin < 60) return isVi ? `${diffMin} phút` : `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return isVi ? `${diffHr} giờ` : `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  return isVi ? `${diffDay} ngày` : `${diffDay}d`;
}

export const CommunityPage: React.FC = () => {
  const { lang, user, setAuthModalOpen, continueAsGuest, pushToast, updateUserProfile } = useAppStore();
  const isVi = lang === 'Vietnamese';

  const [posts, setPosts] = useState<CommunityPost[]>(() => loadFromStorage(POSTS_KEY, SEED_POSTS));
  const [chat, setChat] = useState<ChatMessage[]>(() => loadFromStorage(CHAT_KEY, SEED_CHAT));
  const [followed, setFollowed] = useState<string[]>(() =>
    loadFromStorage(FOLLOW_KEY, ['f3dn.25152'])
  );

  const [navView, setNavView] = useState<NavView>('for-you');
  const [unreadActivityCount, setUnreadActivityCount] = useState<number>(() => getStoredUnreadActivityCount());
  const [viewingProfileHandle, setViewingProfileHandle] = useState<string | null>(null);
  const [savedCollections, setSavedCollections] = useState<
    Array<{ id: string; name: string; postIds: string[] }>
  >(() =>
    loadFromStorage('f3dn_saved_collections_v1', [
      { id: 'col-ftc-code', name: 'Code & Autonomous', postIds: [] },
      { id: 'col-cad', name: 'CAD & Mechanical', postIds: [] },
    ])
  );
  const [activeCollectionId, setActiveCollectionId] = useState<string>('all');
  const [newCollectionName, setNewCollectionName] = useState('');
  const [guestBannerDismissed, setGuestBannerDismissed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [threadSection, setThreadSection] = useState<ThreadSectionFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTag, setActiveTag] = useState<string>('ALL');
  const [sortMode, setSortMode] = useState<'hot' | 'latest'>('hot');
  const [feedLoading, setFeedLoading] = useState(false);
  const [spinTick, setSpinTick] = useState(0);

  // Threads New Post Modal state
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerSection, setComposerSection] = useState<ThreadSection>('general');
  const [composerActivityType, setComposerActivityType] = useState<'photo' | 'code' | 'activity'>('activity');
  const [showTagEditor, setShowTagEditor] = useState(false);
  const [showFileUploader, setShowFileUploader] = useState(false);
  const [showCodeEditor, setShowCodeEditor] = useState(false);
  const [codeLang, setCodeLang] = useState('java');
  const [codeBody, setCodeBody] = useState('');
  const [adminKeyInput, setAdminKeyInput] = useState('');
  const [showComposerEmoji, setShowComposerEmoji] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState<UploadedFileItem[]>([]);
  const [copiedCodePostId, setCopiedCodePostId] = useState<string | null>(null);
  const [hiddenPostIds, setHiddenPostIds] = useState<Record<string, boolean>>({});
  const [ctxMenu, setCtxMenu] = useState<{ post: CommunityPost; x: number; y: number } | null>(null);
  const isAdminUser =
    user?.role === 'admin' ||
    user?.isOwner ||
    user?.username?.toLowerCase() === 'lebathiennhan2010' ||
    user?.email?.toLowerCase() === 'vunguyen4490@gmail.com' ||
    user?.email?.toLowerCase() === 'f3dn43.25152@gmail.com' ||
    user?.email?.toLowerCase() === 'lebathiennhan2010@gmail.com' ||
    adminKeyInput.trim().length > 0;
  const [openEmojiPostId, setOpenEmojiPostId] = useState<string | null>(null);
  const [postReactions, setPostReactions] = useState<Record<string, Record<string, number>>>(() =>
    loadFromStorage<Record<string, Record<string, number>>>('f3dn_community_reactions_v1', {})
  );

  const addReaction = (postId: string, emoji: string) => {
    setPostReactions((prev) => {
      const cur = prev[postId] ?? {};
      const next = {
        ...prev,
        [postId]: {
          ...cur,
          [emoji]: (cur[emoji] ?? 0) + 1,
        },
      };
      try {
        window.localStorage.setItem('f3dn_community_reactions_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    setOpenEmojiPostId(null);
    void apiClient
      .addReaction(postId, emoji)
      .then((res) => {
        if (res.post.reactions) {
          setPostReactions((prev) => ({ ...prev, [postId]: res.post.reactions! }));
        }
      })
      .catch(() => {});
  };
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>(['FTC']);

  // Post interactions & Threads sub-views
  const [openReplyId, setOpenReplyId] = useState<string | null>(null);
  const [repostedIds, setRepostedIds] = useState<Record<string, boolean>>(() =>
    loadFromStorage<Record<string, boolean>>('f3dn_community_reposts_v1', {})
  );
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [chatInput, setChatInput] = useState('');
  const [chatFiles, setChatFiles] = useState<UploadedFileItem[]>([]);
  const [chatShake, setChatShake] = useState(false);
  const [lastSentChatId, setLastSentChatId] = useState<string | null>(null);
  const [chatDelivery, setChatDelivery] = useState<'sending' | 'sent'>('sent');
  const chatFlight = usePaperPlaneFlight();
  const chatInputRef = useRef<HTMLInputElement>(null);
  const chatFileInputRef = useRef<HTMLInputElement>(null);
  const [profileTab, setProfileTab] = useState<ProfileTab>('threads');
  const [activityTab, setActivityTab] = useState<ActivityTab>('all');
  const [deleteCandidate, setDeleteCandidate] = useState<{ post: CommunityPost; index: number } | null>(null);

  // User-draggable Threads column widths (persisted to localStorage)
  const [threadsLeftW, setThreadsLeftW] = useState<number>(() => {
    try {
      const v = Number(window.localStorage.getItem('f3dn_threads_left_w'));
      return Number.isFinite(v) && v >= 76 && v <= 340 ? v : 236;
    } catch {
      return 236;
    }
  });
  const [threadsCenterW, setThreadsCenterW] = useState<number>(() => {
    try {
      const v = Number(window.localStorage.getItem('f3dn_threads_center_w'));
      return Number.isFinite(v) && v >= 460 && v <= 1040 ? v : 640;
    } catch {
      return 640;
    }
  });
  const [threadsRightW, setThreadsRightW] = useState<number>(() => {
    try {
      const v = Number(window.localStorage.getItem('f3dn_threads_right_w'));
      return Number.isFinite(v) && v >= 260 && v <= 420 ? v : 304;
    } catch {
      return 304;
    }
  });
  const [threadsDmW, setThreadsDmW] = useState<number>(() => {
    try {
      const v = Number(window.localStorage.getItem('f3dn_threads_dm_w'));
      return Number.isFinite(v) && v >= 560 && v <= 1180 ? v : 960;
    } catch {
      return 960;
    }
  });
  const [draggingHandle, setDraggingHandle] = useState<'left' | 'center' | 'right' | 'dm' | null>(null);

  const startDragColumn = (
    kind: 'left' | 'center' | 'right' | 'dm',
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    e.preventDefault();
    const startX = e.clientX;
    const startVal =
      kind === 'left'
        ? threadsLeftW
        : kind === 'center'
          ? threadsCenterW
          : kind === 'right'
            ? threadsRightW
            : threadsDmW;
    const minVal = kind === 'left' ? 76 : kind === 'center' ? 460 : kind === 'right' ? 260 : 560;
    const maxVal =
      kind === 'left'
        ? 340
        : kind === 'center'
          ? Math.min(1040, window.innerWidth - 360)
          : kind === 'right'
            ? 420
            : Math.min(1180, window.innerWidth - 140);
    setDraggingHandle(kind);
    let latest = startVal;

    const onMove = (ev: PointerEvent) => {
      latest = Math.max(minVal, Math.min(maxVal, Math.round(startVal + (ev.clientX - startX))));
      if (kind === 'left') setThreadsLeftW(latest);
      else if (kind === 'center') setThreadsCenterW(latest);
      else if (kind === 'right') setThreadsRightW(latest);
      else setThreadsDmW(latest);
    };
    const onUp = () => {
      setDraggingHandle(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      try {
        const key =
          kind === 'left'
            ? 'f3dn_threads_left_w'
            : kind === 'center'
              ? 'f3dn_threads_center_w'
              : kind === 'right'
                ? 'f3dn_threads_right_w'
                : 'f3dn_threads_dm_w';
        window.localStorage.setItem(key, String(latest));
      } catch {
        // ignore
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };
  const [editingBio, setEditingBio] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState(user?.displayName ?? '');
  const [editUsername, setEditUsername] = useState(user?.username ?? '');
  const [editAvatar, setEditAvatar] = useState<string | null | undefined>(undefined);
  const [editInterests, setEditInterests] = useState<string[]>(user?.interests ?? []);
  const [editInterestInput, setEditInterestInput] = useState('');
  const [editWebsiteUrl, setEditWebsiteUrl] = useState(user?.websiteUrl ?? '');
  const [editShowRecentViews, setEditShowRecentViews] = useState<boolean>(user?.showRecentViews ?? true);
  const [editIsPrivate, setEditIsPrivate] = useState<boolean>(user?.isPrivateProfile ?? false);
  const [insightsRange, setInsightsRange] = useState<'7d' | '30d' | '90d'>('30d');
  const [adminUsers, setAdminUsers] = useState<Array<{
    id: string;
    uid?: string;
    username: string;
    displayName: string;
    email?: string;
    avatarUrl?: string;
    role: 'member' | 'guest' | 'admin';
    createdAt?: string;
  }>>([]);
  const [adminUsersLoading, setAdminUsersLoading] = useState(false);
  const [adminUidQuery, setAdminUidQuery] = useState('');
  const [adminUidActionInput, setAdminUidActionInput] = useState('');
  const [adminRoleBusyUid, setAdminRoleBusyUid] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileErr, setProfileErr] = useState('');
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [bio, setBio] = useState<string>(() =>
    loadFromStorage(
      'f3dn_profile_bio_v1',
      'FPT 3 Da Nang · FTC Team #25152 — Robotics, STEM & Innovation'
    )
  );

  const searchInputRef = useRef<HTMLInputElement>(null);
  const feedTopRef = useRef<HTMLDivElement>(null);
  const [freshPostIds, setFreshPostIds] = useState<string[]>([]);
  const [pendingNewPosts, setPendingNewPosts] = useState<CommunityPost[]>([]);
  const knownPostIdsRef = useRef<Set<string>>(new Set(posts.map((p) => p.id)));

  useEffect(() => {
    posts.forEach((p) => knownPostIdsRef.current.add(p.id));
  }, [posts]);

  const markPostsFresh = (ids: string[]) => {
    if (ids.length === 0) return;
    setFreshPostIds((prev) => Array.from(new Set([...prev, ...ids])));
    window.setTimeout(() => {
      setFreshPostIds((prev) => prev.filter((id) => !ids.includes(id)));
    }, 2200);
  };

  const revealPendingNewPosts = () => {
    if (pendingNewPosts.length === 0) return;
    const incomingIds = pendingNewPosts.map((p) => p.id);
    setPosts((prev) => {
      const existing = new Set(prev.map((p) => p.id));
      const onlyNew = pendingNewPosts.filter((p) => !existing.has(p.id));
      return [...onlyNew, ...prev];
    });
    setPendingNewPosts([]);
    markPostsFresh(incomingIds);
    feedTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const syncFromBackend = async () => {
    try {
      const [postsRes, chatRes, followsRes] = await Promise.all([
        apiClient.getPosts(),
        apiClient.getChat(),
        apiClient.getFollows().catch(() => null),
      ]);
      if (Array.isArray(postsRes.posts) && postsRes.posts.length > 0) {
        let guestLikes: string[] = [];
        try {
          const raw = JSON.parse(window.localStorage.getItem('f3dn_guest_likes_v1') || '[]');
          if (Array.isArray(raw)) guestLikes = Array.from(new Set(raw.filter((x): x is string => typeof x === 'string')));
        } catch {
          guestLikes = [];
        }

        let mergedPosts = postsRes.posts;
        if (!user || user.role === 'guest') {
          if (guestLikes.length > 0) {
            mergedPosts = postsRes.posts.map((p) =>
              guestLikes.includes(p.id) && !p.voted
                ? { ...p, voted: true, votes: p.votes + 1 }
                : p
            );
          }
        } else if (guestLikes.length > 0) {
          try {
            window.localStorage.removeItem('f3dn_guest_likes_v1');
          } catch {
            // ignore
          }
          const toVoteOnServer = guestLikes.filter((id) => {
            const found = postsRes.posts.find((p) => p.id === id);
            return found && !found.voted;
          });
          if (toVoteOnServer.length > 0) {
            mergedPosts = postsRes.posts.map((p) =>
              toVoteOnServer.includes(p.id) ? { ...p, voted: true, votes: p.votes + 1 } : p
            );
            toVoteOnServer.forEach((postId) => {
              void apiClient
                .toggleVote(postId)
                .then((res) => {
                  if (res?.post) {
                    setPosts((prev) => prev.map((p) => (p.id === postId ? res.post : p)));
                  }
                })
                .catch(() => {});
            });
          }
        }

        const newlyAdded = mergedPosts
          .filter((p) => !knownPostIdsRef.current.has(p.id))
          .map((p) => p.id);
        setPosts(mergedPosts);
        setPendingNewPosts([]);
        if (newlyAdded.length > 0 && newlyAdded.length <= 6) {
          markPostsFresh(newlyAdded);
        }
        const rxMap: Record<string, Record<string, number>> = {};
        const rpMap: Record<string, boolean> = {};
        for (const p of mergedPosts) {
          if (p.reactions && Object.keys(p.reactions).length > 0) rxMap[p.id] = p.reactions;
          if (p.reposted) rpMap[p.id] = true;
        }
        setPostReactions((prev) => ({ ...prev, ...rxMap }));
        setRepostedIds(rpMap);
        try {
          window.localStorage.setItem('f3dn_community_reposts_v1', JSON.stringify(rpMap));
        } catch {
          // ignore
        }
      }
      if (Array.isArray(chatRes.messages) && chatRes.messages.length > 0) {
        setChat(chatRes.messages);
      }
      if (followsRes?.followed && followsRes.followed.length > 0) {
        setFollowed(followsRes.followed);
      }
    } catch {
      // Offline / static hosting fallback: keep localStorage data
    }
  };

  useEffect(() => {
    void syncFromBackend();
    const poll = window.setInterval(() => {
      void apiClient
        .getChat()
        .then((res) => {
          if (Array.isArray(res.messages) && res.messages.length > 0) {
            setChat(res.messages);
          }
        })
        .catch(() => {});
      void apiClient
        .getPosts()
        .then((res) => {
          if (Array.isArray(res.posts) && res.posts.length > 0) {
            const unseen = res.posts.filter((p) => !knownPostIdsRef.current.has(p.id));
            if (unseen.length > 0) {
              setPendingNewPosts(unseen);
            }
          }
        })
        .catch(() => {});
    }, 12000);
    return () => window.clearInterval(poll);
  }, [user?.id, user?.role]);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem('f3dn_community_open_profile') === '1') {
        window.sessionStorage.removeItem('f3dn_community_open_profile');
        setNavView('profile');
      }
    } catch {
      // ignore
    }
    const onOpenProfile = () => setNavView('profile');
    window.addEventListener('f3dn:open-profile', onOpenProfile);
    return () => window.removeEventListener('f3dn:open-profile', onOpenProfile);
  }, []);

  useEffect(() => {
    if (user?.bio) {
      setBio(user.bio);
    }
    setEditDisplayName(user?.displayName ?? '');
    setEditUsername(user?.username ?? '');
    setEditAvatar(undefined);
    setEditInterests(user?.interests ?? []);
    setEditWebsiteUrl(user?.websiteUrl ?? '');
    setEditShowRecentViews(user?.showRecentViews ?? true);
    setEditIsPrivate(user?.isPrivateProfile ?? false);
  }, [
    user?.bio,
    user?.displayName,
    user?.username,
    user?.avatarUrl,
    user?.interests,
    user?.websiteUrl,
    user?.showRecentViews,
    user?.isPrivateProfile,
  ]);

  const triggerFeedRefresh = () => {
    setSpinTick((n) => n + 1);
    setFeedLoading(true);
    void syncFromBackend().finally(() => {
      window.setTimeout(() => setFeedLoading(false), 320);
    });
  };

  // Persist & BroadcastChannel cross-tab live sync
  useEffect(() => {
    window.localStorage.setItem(POSTS_KEY, JSON.stringify(posts));
  }, [posts]);

  useEffect(() => {
    window.localStorage.setItem(CHAT_KEY, JSON.stringify(chat));
  }, [chat]);

  useEffect(() => {
    window.localStorage.setItem(FOLLOW_KEY, JSON.stringify(followed));
  }, [followed]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined;
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.onmessage = (ev) => {
      const msg = ev.data as { type?: string; payload?: unknown };
      if (msg.type === 'posts' && Array.isArray(msg.payload)) {
        setPosts(msg.payload as CommunityPost[]);
      } else if (msg.type === 'chat' && Array.isArray(msg.payload)) {
        setChat(msg.payload as ChatMessage[]);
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

  const getPostSection = (p: CommunityPost): ThreadSection => {
    if (p.section === 'qa' || p.section === 'general' || p.section === 'admin-share') {
      return p.section;
    }
    if (p.id === 'seed-1' || p.id === 'seed-4' || p.authorHandle === 'f3dn.25152') {
      return 'admin-share';
    }
    if (p.id === 'seed-2') return 'qa';
    return 'general';
  };

  const renderSectionIcon = (id: ThreadSectionFilter, size = 14) => {
    const common = {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 2,
      strokeLinecap: 'round' as const,
      strokeLinejoin: 'round' as const,
      'aria-hidden': true as const,
    };
    if (id === 'qa') {
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9.2a2.6 2.6 0 0 1 5 1c0 1.6-2.5 2-2.5 3.3" />
          <path d="M12 17h.01" />
        </svg>
      );
    }
    if (id === 'general') {
      return (
        <svg {...common}>
          <path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.5 8.6 8.6 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 1 1 16.1-3.8Z" />
        </svg>
      );
    }
    if (id === 'admin-share') {
      return (
        <svg {...common}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    }
    return (
      <svg {...common}>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    );
  };

  const renderActivityIcon = (type: 'photo' | 'code' | 'activity', size = 13) => {
    const common = {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 2,
      strokeLinecap: 'round' as const,
      strokeLinejoin: 'round' as const,
      'aria-hidden': true as const,
    };
    if (type === 'photo') {
      return (
        <svg {...common}>
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <path d="m21 15-5-5L5 21" />
        </svg>
      );
    }
    if (type === 'code') {
      return (
        <svg {...common}>
          <polyline points="16 18 22 12 16 6" />
          <polyline points="8 6 2 12 8 18" />
        </svg>
      );
    }
    return (
      <svg {...common}>
        <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
        <line x1="4" y1="22" x2="4" y2="15" />
      </svg>
    );
  };

  const sectionCounts = useMemo(() => {
    let qa = 0;
    let general = 0;
    let adminShare = 0;
    for (const p of posts) {
      const s = getPostSection(p);
      if (s === 'qa') qa += 1;
      else if (s === 'admin-share') adminShare += 1;
      else general += 1;
    }
    return { all: posts.length, qa, general, 'admin-share': adminShare };
  }, [posts]);

  const visiblePosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const allowSearchFilter = navView === 'for-you' || navView === 'search';
    const activeCol =
      activeCollectionId !== 'all'
        ? savedCollections.find((c) => c.id === activeCollectionId) ?? null
        : null;

    const filtered = posts.filter((p) => {
      if (hiddenPostIds[p.id]) return false;
      if (navView === 'for-you' && threadSection !== 'all' && getPostSection(p) !== threadSection) {
        return false;
      }
      if (navView === 'saved') {
        if (!p.bookmarked) return false;
        if (activeCol && !activeCol.postIds.includes(p.id)) return false;
      }
      if (navView === 'liked' && !p.voted) return false;
      if (navView === 'following' && !followed.includes(p.authorHandle)) return false;
      if (navView === 'profile') {
        if (viewingProfileHandle) {
          if (p.authorHandle.toLowerCase() !== viewingProfileHandle.toLowerCase()) return false;
        } else if (profileTab === 'saved') {
          if (!p.bookmarked) return false;
          if (activeCol && !activeCol.postIds.includes(p.id)) return false;
        } else if (profileTab === 'reposts') {
          if (!repostedIds[p.id] && !p.reposted) return false;
        } else if (profileTab === 'replies') {
          if (
            !user ||
            !p.comments.some((c) => c.author === user.displayName || c.author === user.username)
          ) {
            return false;
          }
        } else if (user && p.authorHandle !== user.username) {
          return false;
        }
      }
      if (allowSearchFilter && activeTag !== 'ALL' && !p.tags.some((t) => t.toLowerCase() === activeTag.toLowerCase())) {
        return false;
      }
      if (allowSearchFilter && q) {
        const hay = `${p.title} ${p.body} ${p.author} ${p.authorHandle} ${p.tags.join(' ')} ${p.codeSnippet?.code || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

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
        { followedHandles: followed, interestTags: ['ftc', 'robot'] }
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
        { followedHandles: followed, interestTags: ['ftc', 'robot'] }
      );
      return scoreB - scoreA;
    });
  }, [
    posts,
    hiddenPostIds,
    navView,
    threadSection,
    activeTag,
    searchQuery,
    sortMode,
    followed,
    user,
    activeCollectionId,
    savedCollections,
    viewingProfileHandle,
    profileTab,
    repostedIds,
  ]);

  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setComposerOpen(false);
      pushToast({
        title: isVi ? 'Cần đăng nhập để đăng bài' : 'Sign in required to post',
        message: isVi
          ? 'Vui lòng đăng nhập tài khoản F3DN trước khi đăng bài viết mới.'
          : 'Please sign in to your F3DN account before creating a thread.',
        type: 'warning',
      });
      setAuthModalOpen(true);
      return;
    }
    const trimmedCode = codeBody.trim();
    if (!body.trim() && !title.trim() && attachedFiles.length === 0 && !trimmedCode) return;

    if (composerSection === 'admin-share' && !isAdminUser) {
      pushToast({
        title: isVi ? 'Chỉ Admin F3DN được đăng mục này' : 'F3DN Admin access required',
        message: isVi
          ? 'Hãy đăng nhập tài khoản Admin F3DN hoặc nhập Admin Key để chia sẻ.'
          : 'Sign in with an F3DN Admin account or enter the Admin Key.',
        type: 'warning',
      });
      return;
    }

    const mod = moderateText(`${title}\n${body}`);
    if (!mod.ok) {
      pushToast({
        title: isVi ? 'Bài viết bị chặn bởi bộ lọc an toàn' : 'Post blocked by safety filter',
        message: mod.message,
        type: 'error',
      });
      return;
    }

    const postAttachments: ChatAttachment[] | undefined =
      attachedFiles.length > 0
        ? attachedFiles.map((f) => ({
            name: f.name,
            size: f.size,
            ext: f.ext,
            previewUrl: f.previewUrl,
          }))
        : undefined;

    const codeSnippet = trimmedCode ? { lang: codeLang, code: trimmedCode } : undefined;
    const activityType =
      composerSection === 'admin-share'
        ? composerActivityType
        : undefined;

    const newPost: CommunityPost = {
      id: `post-${Date.now()}`,
      section: composerSection,
      title: title.trim(),
      body: body.trim() || title.trim(),
      author:
        composerSection === 'admin-share'
          ? user?.displayName || 'Team F3DN Admin'
          : user?.displayName ?? 'F3DN Member',
      authorHandle:
        composerSection === 'admin-share'
          ? user?.username || 'f3dn.25152'
          : user?.username ?? 'f3dn.member',
      tags: selectedTags.length ? selectedTags : ['FTC'],
      attachments: postAttachments,
      codeSnippet,
      activityType,
      votes: 1,
      voted: true,
      comments: [],
      createdAt: new Date().toISOString(),
    };

    const next = [newPost, ...posts];
    setPosts(next);
    broadcast('posts', next);
    setTitle('');
    setBody('');
    setCodeBody('');
    setShowCodeEditor(false);
    setSelectedTags(['FTC']);
    setShowTagEditor(false);
    setShowFileUploader(false);
    setAttachedFiles([]);
    setComposerOpen(false);
    setNavView('for-you');
    setThreadSection(composerSection);
    pushToast({
      title: isVi ? 'Đã đăng thread mới!' : 'New thread published!',
      type: 'success',
    });

    void apiClient
      .createPost(
        {
          section: newPost.section,
          title: newPost.title,
          body: newPost.body,
          tags: newPost.tags,
          attachments: newPost.attachments,
          codeSnippet: newPost.codeSnippet,
          activityType: newPost.activityType,
          author: newPost.author,
          authorHandle: newPost.authorHandle,
        },
        adminKeyInput.trim() || undefined
      )
      .then((res) => {
        setPosts((prev) => prev.map((p) => (p.id === newPost.id ? res.post : p)));
      })
      .catch((err: unknown) => {
        if (err && typeof err === 'object' && 'status' in err && (err as { status?: number }).status === 403) {
          setPosts((prev) => prev.filter((p) => p.id !== newPost.id));
          pushToast({
            title: isVi ? 'Không có quyền Admin F3DN' : 'Admin permission denied',
            message: isVi
              ? 'Máy chủ từ chối đăng bài vào mục Admin F3DN.'
              : 'Server rejected posting to Admin F3DN section.',
            type: 'error',
          });
        }
      });
  };

  // Persist Saved Collections
  useEffect(() => {
    try {
      window.localStorage.setItem('f3dn_saved_collections_v1', JSON.stringify(savedCollections));
    } catch {
      // ignore
    }
  }, [savedCollections]);

  // Guest likes are preserved in localStorage and synced deterministically in syncFromBackend on login.

  const switchNavView = (nextView: NavView, keepFilters = false) => {
    if (!keepFilters && nextView !== 'search') {
      setActiveTag('ALL');
      setSearchQuery('');
    }
    if (nextView !== 'profile') {
      setViewingProfileHandle(null);
    }
    setNavView(nextView);
  };

  const openUserProfile = (handle: string) => {
    const clean = handle.replace(/^@/, '').trim();
    if (!clean) return;
    if (user && clean.toLowerCase() === user.username.toLowerCase()) {
      setViewingProfileHandle(null);
    } else {
      setViewingProfileHandle(clean);
    }
    setActiveTag('ALL');
    setSearchQuery('');
    setNavView('profile');
  };

  const handleActivityNavigate = (target: ActivityNavTarget) => {
    if (target.kind === 'profile' && target.handle) {
      openUserProfile(target.handle);
      return;
    }
    if (target.kind === 'post') {
      switchNavView('for-you');
      setThreadSection('all');
      if (target.postId) {
        window.setTimeout(() => {
          const el = document.getElementById(`post-${target.postId}`);
          el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 120);
      }
    }
  };

  const togglePostInCollection = (colId: string, postId: string) => {
    setSavedCollections((prev) =>
      prev.map((c) => {
        if (c.id !== colId) return c;
        const exists = c.postIds.includes(postId);
        return {
          ...c,
          postIds: exists ? c.postIds.filter((id) => id !== postId) : [...c.postIds, postId],
        };
      })
    );
  };

  const createSavedCollection = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newCollectionName.trim();
    if (!name) return;
    const created = { id: `col-${Date.now()}`, name, postIds: [] };
    setSavedCollections((prev) => [...prev, created]);
    setNewCollectionName('');
    setActiveCollectionId(created.id);
    pushToast({
      title: isVi ? `Đã tạo bộ sưu tập "${name}"` : `Created collection "${name}"`,
      type: 'success',
    });
  };

  const toggleVote = (id: string) => {
    const target = posts.find((p) => p.id === id);
    const willBeVoted = target ? !target.voted : true;
    const next = posts.map((p) =>
      p.id === id ? { ...p, voted: !p.voted, votes: p.voted ? Math.max(0, p.votes - 1) : p.votes + 1 } : p
    );
    setPosts(next);
    broadcast('posts', next);
    if (!user || user.role === 'guest') {
      try {
        const cur = JSON.parse(window.localStorage.getItem('f3dn_guest_likes_v1') || '[]') as string[];
        const updated = willBeVoted
          ? Array.from(new Set([...cur, id]))
          : cur.filter((x) => x !== id);
        window.localStorage.setItem('f3dn_guest_likes_v1', JSON.stringify(updated));
      } catch {
        // ignore
      }
    }
    void apiClient
      .toggleVote(id)
      .then((res) => setPosts((prev) => prev.map((p) => (p.id === id ? res.post : p))))
      .catch(() => {});
  };

  const toggleBookmark = (id: string) => {
    const next = posts.map((p) => (p.id === id ? { ...p, bookmarked: !p.bookmarked } : p));
    setPosts(next);
    broadcast('posts', next);
    void apiClient
      .toggleBookmark(id)
      .then((res) => setPosts((prev) => prev.map((p) => (p.id === id ? res.post : p))))
      .catch(() => {});
  };

  const toggleRepost = (id: string) => {
    setRepostedIds((prev) => {
      const nextVal = !prev[id];
      pushToast({
        title: nextVal
          ? isVi
            ? 'Đã đăng lại thread'
            : 'Reposted thread'
          : isVi
            ? 'Đã huỷ đăng lại'
            : 'Removed repost',
        type: 'info',
      });
      return { ...prev, [id]: nextVal };
    });
    void apiClient.toggleRepost(id).catch(() => {});
  };

  const handleSharePost = (p: CommunityPost) => {
    const url = `${window.location.origin}/#/community`;
    navigator.clipboard?.writeText(`${p.title || p.body.slice(0, 60)} — ${url}`).catch(() => {});
    pushToast({
      title: isVi ? 'Đã sao chép liên kết thread' : 'Copied thread link',
      type: 'success',
    });
  };

  const submitCommentText = (postId: string, rawText: string, parentId?: string) => {
    const text = rawText.trim();
    if (!text) return;
    const mod = moderateText(text);
    if (!mod.ok) {
      pushToast({
        title: isVi ? 'Bình luận bị chặn bởi bộ lọc an toàn' : 'Comment blocked by safety filter',
        message: mod.message,
        type: 'error',
      });
      return;
    }
    const next = posts.map((p) =>
      p.id === postId
        ? {
            ...p,
            comments: [
              ...p.comments,
              {
                id: `c-${Date.now()}`,
                ...(parentId ? { parentId } : {}),
                author: user?.username ?? 'f3dn.member',
                body: text,
                createdAt: new Date().toISOString(),
              },
            ],
          }
        : p
    );
    setPosts(next);
    broadcast('posts', next);
    if (!parentId) {
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    }
    void apiClient
      .addComment(postId, text, user?.username ?? 'f3dn.member', parentId)
      .then((res) => setPosts((prev) => prev.map((p) => (p.id === postId ? res.post : p))))
      .catch(() => {});
  };

  const handleChatFilePick = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    Array.from(fileList)
      .slice(0, 4)
      .forEach((file) => {
        const id = `cf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const ext = (file.name.split('.').pop() || 'file').toLowerCase();
        const pushEntry = (previewUrl?: string) => {
          const item: UploadedFileItem = {
            id,
            name: file.name,
            size: file.size || 1024,
            ext,
            progress: 1,
            status: 'done',
            previewUrl,
          };
          setChatFiles((prev) => [...prev, item].slice(-4));
        };
        if (file.type.startsWith('image/') && file.size < 4 * 1024 * 1024) {
          const reader = new FileReader();
          reader.onload = () =>
            pushEntry(typeof reader.result === 'string' ? reader.result : undefined);
          reader.onerror = () => pushEntry(undefined);
          reader.readAsDataURL(file);
        } else {
          pushEntry(undefined);
        }
      });
    chatInputRef.current?.focus();
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text && chatFiles.length === 0) {
      setChatShake(false);
      window.requestAnimationFrame(() => setChatShake(true));
      chatInputRef.current?.focus();
      return;
    }
    if (text) {
      const mod = moderateText(text);
      if (!mod.ok) {
        pushToast({
          title: isVi ? 'Tin nhắn bị chặn' : 'Message blocked',
          message: mod.message,
          type: 'error',
        });
        return;
      }
    }
    const msgId = `chat-${Date.now()}`;
    const attachments = chatFiles.map((f) => ({
      name: f.name,
      size: f.size,
      ext: f.ext,
      previewUrl: f.previewUrl,
    }));
    const next: ChatMessage[] = [
      ...chat,
      {
        id: msgId,
        author: user?.displayName ?? 'F3DN Member',
        body: text,
        attachments: attachments.length > 0 ? attachments : undefined,
        createdAt: new Date().toISOString(),
      },
    ];
    setChat(next);
    broadcast('chat', next);
    setChatInput('');
    setChatFiles([]);
    setLastSentChatId(msgId);
    setChatDelivery('sending');
    const sendPromise = apiClient
      .sendChat({
        body: text,
        attachments: attachments.length > 0 ? attachments : undefined,
        author: user?.displayName ?? 'F3DN Member',
      })
      .then((res) => {
        setChat((prev) => prev.map((m) => (m.id === msgId ? res.message : m)));
        setLastSentChatId(res.message.id);
      })
      .catch(() => {});
    await Promise.all([chatFlight.launch(), sendPromise]);
    setChatDelivery('sent');
  };

  const toggleFollow = (handle: string) => {
    setFollowed((prev) =>
      prev.includes(handle) ? prev.filter((h) => h !== handle) : [...prev, handle]
    );
    void apiClient
      .toggleFollow(handle)
      .then((res) => {
        if (Array.isArray(res.followed)) setFollowed(res.followed);
      })
      .catch(() => {});
  };

  const loadAdminUsers = async (query = '') => {
    if (!isAdminUser) return;
    setAdminUsersLoading(true);
    try {
      const res = await apiClient.adminListUsers(query.trim() || undefined);
      setAdminUsers(res.users);
    } catch (err) {
      pushToast({
        title: isVi ? 'Không tải được danh sách UID' : 'Failed to load UID list',
        message: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setAdminUsersLoading(false);
    }
  };

  const handleAdminSetRole = async (uid: string, nextRole: 'admin' | 'member') => {
    const cleanUid = uid.trim();
    if (!cleanUid) return;
    setAdminRoleBusyUid(cleanUid);
    try {
      const res = await apiClient.adminSetUserRole(cleanUid, nextRole);
      setAdminUsers((prev) =>
        prev.map((u) => (u.uid === cleanUid ? { ...u, role: res.user.role } : u))
      );
      pushToast({
        title:
          nextRole === 'admin'
            ? isVi
              ? `Đã cấp quyền Admin cho UID ${cleanUid}`
              : `Granted Admin to UID ${cleanUid}`
            : isVi
              ? `Đã chuyển UID ${cleanUid} về User thường`
              : `Set UID ${cleanUid} to regular User`,
        message: `@${res.user.username}`,
        type: 'success',
      });
      setAdminUidActionInput('');
      void loadAdminUsers(adminUidQuery);
    } catch (err) {
      pushToast({
        title: isVi ? 'Không thể thay đổi quyền' : 'Could not update role',
        message: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setAdminRoleBusyUid(null);
    }
  };

  useEffect(() => {
    if (navView === 'admin-users' && isAdminUser) {
      void loadAdminUsers(adminUidQuery);
    }
  }, [navView, isAdminUser]);

  const feedTitleMap: Record<NavView, string> = {
    'for-you': isVi ? 'Dành cho bạn' : 'For you',
    search: isVi ? 'Tìm kiếm' : 'Search',
    messages: isVi ? 'Tin nhắn' : 'Messages',
    rooms: isVi ? 'Nhóm & Lịch giao lưu' : 'Groups & Scrimmages',
    following: isVi ? 'Đang theo dõi' : 'Following',
    saved: isVi ? 'Đã lưu & Bộ sưu tập' : 'Saved & Collections',
    liked: isVi ? 'Đã thích' : 'Liked',
    activity: isVi ? 'Hoạt động' : 'Activity',
    profile: viewingProfileHandle
      ? `@${viewingProfileHandle}`
      : user
        ? user.username
        : isVi
          ? 'Trang cá nhân'
          : 'Profile',
    insights: isVi ? 'Thông tin chi tiết' : 'Insights',
    'admin-users': isVi ? 'Quản lý UID & Quyền' : 'UID & Roles',
  };

  const trendingTopics = [
    {
      tag: 'FTC',
      title: isVi ? 'Mùa giải FIRST Tech Challenge #25152' : 'FIRST Tech Challenge #25152 Season',
      desc: isVi
        ? 'Cập nhật chiến thuật sân đấu, lịch thi đấu và kinh nghiệm kiểm tra robot.'
        : 'Field strategy updates, match schedules, and robot inspection tips.',
      count: isVi ? '12 bài viết' : '12 posts',
    },
    {
      tag: 'Autonomous',
      title: isVi ? 'Tối ưu PIDF & RoadRunner 30 giây tự hành' : 'PIDF & RoadRunner 30s Autonomous',
      desc: isVi
        ? 'Giảm độ trượt bánh Mecanum và nâng độ chính xác đường chạy tự hành.'
        : 'Reducing Mecanum slip and improving autonomous trajectory precision.',
      count: isVi ? '8 bài viết' : '8 posts',
    },
    {
      tag: 'Mechanical',
      title: isVi ? 'Thiết kế Intake & Cơ cấu nâng CAD Onshape' : 'Onshape CAD Intake & Lift Mechanisms',
      desc: isVi
        ? 'Thảo luận tối ưu trọng lượng khung nhôm và tốc độ nạp vật thể.'
        : 'Optimizing chassis weight and rapid game-element intake speed.',
      count: isVi ? '6 bài viết' : '6 posts',
    },
    {
      tag: 'Outreach',
      title: isVi ? 'Lan tỏa STEM Robotics tại Đà Nẵng' : 'STEM Robotics Outreach in Da Nang',
      desc: isVi
        ? 'Workshop giao lưu, chia sẻ kiến thức cùng học sinh THPT và các đội bạn.'
        : 'Workshops and collaborations with local students and partner teams.',
      count: isVi ? '5 bài viết' : '5 posts',
    },
  ];

  const openComposerForSection = (forcedSection?: ThreadSection) => {
    if (!user) {
      pushToast({
        title: isVi ? 'Cần đăng nhập để đăng bài' : 'Sign in required to post',
        message: isVi
          ? 'Vui lòng đăng nhập tài khoản F3DN trước khi tạo bài viết mới.'
          : 'Please sign in to your F3DN account before creating a thread.',
        type: 'warning',
      });
      setAuthModalOpen(true);
      return;
    }
    const target: ThreadSection =
      forcedSection ??
      (threadSection === 'qa' || threadSection === 'general'
        ? threadSection
        : threadSection === 'admin-share' && isAdminUser
          ? 'admin-share'
          : 'general');
    setComposerSection(target);
    setComposerOpen(true);
  };

  const handleOpenComposer = () => openComposerForSection();

  const handleCopyCodeSnippet = (postId: string, code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCodePostId(postId);
    window.setTimeout(() => {
      setCopiedCodePostId((cur) => (cur === postId ? null : cur));
    }, 1800);
    pushToast({
      title: isVi ? 'Đã sao chép đoạn code' : 'Code snippet copied',
      type: 'success',
    });
  };

  return (
    <section className="f3-comm-page min-h-screen pt-24 pb-32">
      <div className="f3-container max-w-[1520px]">
        {/* 3-Column Threads Shell with Free-Drag Resizers */}
        <div
          className={`f3-threads-shell ${navView === 'messages' ? 'is-messages' : ''} ${
            draggingHandle ? 'is-dragging' : ''
          }`}
          style={
            {
              '--threads-center-w': `${threadsCenterW}px`,
              '--threads-right-w': `${threadsRightW}px`,
              '--threads-dm-w': `${threadsDmW}px`,
            } as React.CSSProperties
          }
        >
          {/* LEFT SIDEBAR — Lucian #040 Collapsible Spring Navigation Rail */}
          <CommunityNavRail
            isVi={isVi}
            navView={navView}
            isAdminUser={isAdminUser}
            user={user}
            unreadActivityCount={unreadActivityCount}
            customWidth={threadsLeftW}
            isResizing={draggingHandle === 'left'}
            onWidthChange={(w) => {
              setThreadsLeftW(w);
              try {
                window.localStorage.setItem('f3dn_threads_left_w', String(w));
              } catch {
                // ignore
              }
            }}
            onSelectView={(nextView) => {
              if ((nextView === 'profile' || nextView === 'insights') && !user) {
                setAuthModalOpen(true);
                return;
              }
              switchNavView(nextView);
            }}
            onOpenComposer={handleOpenComposer}
            onOpenAuth={() => setAuthModalOpen(true)}
          />

          {/* DRAGGABLE RESIZER BETWEEN LEFT RAIL AND CENTER COLUMN */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={isVi ? 'Kéo để mở rộng hoặc thu gọn thanh bên trái' : 'Drag to resize left navigation rail'}
            title={
              isVi
                ? 'Kéo trái/phải để chỉnh độ rộng thanh bên trái (nhấp đúp để đặt lại)'
                : 'Drag left/right to resize left rail (double-click to reset)'
            }
            className={`f3-threads-resizer ${draggingHandle === 'left' ? 'is-active' : ''}`}
            onPointerDown={(e) => startDragColumn('left', e)}
            onDoubleClick={() => {
              setThreadsLeftW(236);
              try {
                window.localStorage.removeItem('f3dn_threads_left_w');
              } catch {
                // ignore
              }
            }}
          />

          {/* CENTER COLUMN — Threads Main Stream */}
          <div className="min-w-0 space-y-2 lg:space-y-3">
            {/* Native Threads Mobile Top App Bar (=  F3DN Threads  DM) */}
            <div className="f3-mth-top lg:hidden">
              <button
                type="button"
                className="f3-mth-icbtn"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label={isVi ? 'Mở menu Bảng feed' : 'Open feeds menu'}
              >
                <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
                  <path d="M4 9h16M4 15h11" />
                </svg>
              </button>

              <button
                type="button"
                className="f3-mth-brand"
                onClick={() => {
                  setNavView('for-you');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                  triggerFeedRefresh();
                }}
              >
                <img src={`${ASSET_BASE}/F3DN%20logo.jpg`} alt="F3DN" />
                <span>{navView === 'for-you' ? 'F3DN Threads' : feedTitleMap[navView]}</span>
              </button>

              <button
                type="button"
                className="f3-mth-icbtn"
                onClick={() => setNavView(navView === 'messages' ? 'for-you' : 'messages')}
                aria-label={isVi ? 'Tin nhắn riêng' : 'Direct Messages'}
                style={navView === 'messages' ? { color: 'var(--accent)' } : undefined}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 2 11 13" />
                  <path d="m22 2-7 20-4-9-9-4 20-7Z" />
                </svg>
              </button>
            </div>

            {/* Top Centered Feed Title Bar (Desktop) */}
            <div className="hidden lg:flex items-center justify-between px-2">
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
                  {feedTitleMap[navView]}
                </h1>
                {activeTag !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setActiveTag('ALL')}
                    className="px-2.5 py-0.5 rounded-full text-xs font-mono border cursor-pointer"
                    style={{ background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--fg)' }}
                  >
                    #{activeTag} ×
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {navView !== 'activity' && navView !== 'messages' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSortMode((prev) => (prev === 'hot' ? 'latest' : 'hot'));
                        triggerFeedRefresh();
                      }}
                      className="px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer"
                      style={{
                        background: 'var(--bg-raised)',
                        borderColor: 'var(--line-strong)',
                        color: 'var(--fg-muted)',
                      }}
                    >
                      {sortMode === 'hot' ? (isVi ? 'Nổi bật' : 'Top') : isVi ? 'Mới nhất' : 'Latest'}
                    </button>
                    <button
                      type="button"
                      onClick={triggerFeedRefresh}
                      className="f3-u439-re"
                      title={isVi ? 'Làm mới bảng tin' : 'Refresh feed'}
                      aria-label={isVi ? 'Làm mới bảng tin' : 'Refresh feed'}
                      style={{ height: 28, padding: '0 10px', gap: 5, fontSize: 11.5 }}
                    >
                      <svg
                        key={spinTick}
                        className={spinTick > 0 ? 'f3-u439-spin' : ''}
                        viewBox="0 0 16 16"
                        aria-hidden="true"
                      >
                        <path d="M13 8a5 5 0 1 1-1.3-3.4M13 2.5v2.7h-2.7" />
                      </svg>
                      <span>{isVi ? 'Làm mới' : 'Refresh'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Logged-out Welcome Banner encouraging Sign In / Register / Continue as Guest */}
            {!user && !guestBannerDismissed && (
              <div
                className="rounded-2xl p-4 sm:p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                style={{
                  background: 'var(--accent-soft)',
                  borderColor: 'var(--line-strong)',
                }}
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                    {isVi
                      ? 'Tham gia Cộng đồng F3DN Threads #25152'
                      : 'Join the F3DN Threads #25152 Community'}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                    {isVi
                      ? 'Đăng nhập hoặc đăng ký để đăng bài, nhắn tin riêng, tham gia phòng nhóm & đồng bộ lượt thích.'
                      : 'Sign in or register to post threads, send DMs, join group rooms & sync your likes.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="f3-btn f3-btn-primary text-xs py-1.5 px-3.5"
                  >
                    {isVi ? 'Đăng nhập' : 'Sign in'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="f3-btn f3-btn-line text-xs py-1.5 px-3.5"
                  >
                    {isVi ? 'Đăng ký' : 'Sign up'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      continueAsGuest();
                      setGuestBannerDismissed(true);
                    }}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold border-0 bg-transparent cursor-pointer underline underline-offset-4"
                    style={{ color: 'var(--fg-muted)' }}
                  >
                    {isVi ? 'Tiếp tục làm Khách' : 'Continue as Guest'}
                  </button>
                </div>
              </div>
            )}

            {/* Threads Rounded Column Container */}
            <div className="f3-stage-panel f3-comm-stream-box !p-0 overflow-hidden">
              {navView === 'messages' ? (
                /* INSTAGRAM-STYLE PRIVATE 1-ON-1 DIRECT MESSAGES */
                <DirectMessagesView
                  isVi={isVi}
                  user={user}
                  onOpenAuth={() => setAuthModalOpen(true)}
                  onNotify={(msg) => pushToast({ title: msg, type: 'info' })}
                  onOpenUserProfile={openUserProfile}
                />
              ) : navView === 'rooms' ? (
                <GroupRoomsAndScrimmages
                  isVi={isVi}
                  user={user}
                  onOpenAuth={() => setAuthModalOpen(true)}
                  onNotify={(msg) => pushToast({ title: msg, type: 'info' })}
                />
              ) : navView === 'search' ? (
                /* THREADS SEARCH VIEW (Image 1) */
                <div>
                  <div className="p-5 border-b" style={{ borderColor: 'var(--line)' }}>
                    <div
                      className="flex items-center gap-2.5 px-4 h-11 rounded-full border"
                      style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--fg-faint)' }}>
                        <circle cx="11" cy="11" r="7" />
                        <path d="m20 20-3.5-3.5" />
                      </svg>
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={isVi ? 'Tìm kiếm bài viết, chủ đề, thành viên...' : 'Search threads, topics, members...'}
                        className="flex-1 border-0 bg-transparent text-sm outline-none"
                        style={{ color: 'var(--fg)' }}
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="border-0 bg-transparent text-sm cursor-pointer"
                          style={{ color: 'var(--fg-faint)' }}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>

                  {searchQuery.trim() ? (
                    <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                      {visiblePosts.length === 0 ? (
                        <div className="p-10 text-center text-sm" style={{ color: 'var(--fg-faint)' }}>
                          {isVi ? 'Không tìm thấy thread phù hợp.' : 'No matching threads found.'}
                        </div>
                      ) : (
                        visiblePosts.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setNavView('for-you')}
                            className="w-full text-left px-5 py-4 border-0 bg-transparent cursor-pointer hover:bg-white/5 transition space-y-1"
                          >
                            <div className="text-xs font-bold" style={{ color: 'var(--accent)' }}>
                              @{p.authorHandle} · {formatRelativeTime(p.createdAt, isVi)}
                            </div>
                            <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                              {p.title || p.body.slice(0, 70)}
                            </div>
                            <p className="text-xs line-clamp-2" style={{ color: 'var(--fg-muted)' }}>
                              {p.body}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  ) : (
                    <div>
                      <div className="px-5 pt-5 pb-3">
                        <h2
                          className="text-sm font-bold inline-block px-1.5 py-0.5 rounded"
                          style={{ background: 'rgba(234, 179, 8, 0.24)', color: 'var(--fg)' }}
                        >
                          {isVi ? 'Đang thịnh hành' : 'Trending now'}
                        </h2>
                        <p className="mt-1 text-xs" style={{ color: 'var(--fg-faint)' }}>
                          {isVi
                            ? 'Những gì cộng đồng F3DN đang bàn luận, do AI tổng hợp'
                            : 'What the F3DN community is talking about'}
                        </p>
                      </div>

                      {trendingTopics.map((topic, idx) => (
                        <button
                          key={topic.tag}
                          type="button"
                          onClick={() => {
                            setActiveTag(topic.tag);
                            setNavView('for-you');
                          }}
                          className="w-full text-left px-5 py-4 border-t border-x-0 border-b-0 bg-transparent cursor-pointer flex items-center justify-between gap-4 hover:bg-white/5 transition"
                          style={{ borderColor: 'var(--line)' }}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                              {topic.title}
                            </div>
                            <p className="text-xs line-clamp-2" style={{ color: 'var(--fg-muted)' }}>
                              {topic.desc} · <span style={{ color: 'var(--fg-faint)' }}>{topic.count}</span>
                            </p>
                          </div>
                          <img
                            src={`${ASSET_BASE}/F3DN%20logo.jpg`}
                            alt={topic.tag}
                            className="w-11 h-11 rounded-xl object-cover border shrink-0"
                            style={{ borderColor: 'var(--line-strong)', opacity: 0.92 - idx * 0.04 }}
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : navView === 'activity' ? (
                /* THREADS ACTIVITY VIEW + LIVE CHAT (Image 2) */
                <div>
                  <div className="flex items-center gap-2 px-5 py-3.5 border-b" style={{ borderColor: 'var(--line)' }}>
                    <button
                      type="button"
                      onClick={() => setActivityTab('all')}
                      className="px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer"
                      style={{
                        background: activityTab === 'all' ? 'var(--fg)' : 'transparent',
                        color: activityTab === 'all' ? 'var(--bg)' : 'var(--fg-muted)',
                        borderColor: 'var(--line-strong)',
                      }}
                    >
                      {isVi ? 'Tất cả hoạt động' : 'All activity'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivityTab('chat')}
                      className="px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer inline-flex items-center gap-1.5"
                      style={{
                        background: activityTab === 'chat' ? 'var(--fg)' : 'transparent',
                        color: activityTab === 'chat' ? 'var(--bg)' : 'var(--fg-muted)',
                        borderColor: 'var(--line-strong)',
                      }}
                    >
                      <span className="w-2 h-2 rounded-full" style={{ background: 'var(--green)' }} />
                      <span>{isVi ? 'Chat trực tiếp' : 'Live Chat'}</span>
                    </button>
                  </div>

                  {activityTab === 'all' ? (
                    <ActivityNotificationPanel
                      isVi={isVi}
                      followed={followed}
                      onToggleFollow={toggleFollow}
                      onUnreadCountChange={setUnreadActivityCount}
                      onNavigateTarget={handleActivityNavigate}
                    />
                  ) : (
                    /* LIVE CHAT ROOM (Lucian #005 Paper Plane Messenger) */
                    <div className="p-4 sm:p-5">
                      <div ref={chatFlight.stageRef} className="f3-u005-card">
                        <PaperPlaneSky controller={chatFlight} />
                        <div className="f3-u005-hd">
                          <span className="f3-u005-av" aria-hidden="true">F3</span>
                          <span>
                            <b>{isVi ? 'Phòng Chat Cộng đồng F3DN' : 'F3DN Community Live Room'}</b>
                            <small>{isVi ? 'Đang hoạt động · FTC #25152' : 'Active now · FTC #25152'}</small>
                          </span>
                        </div>

                        <div
                          className="f3-u005-th"
                          role="log"
                          aria-label={isVi ? 'Hội thoại trực tiếp' : 'Live conversation'}
                          data-lenis-prevent
                        >
                          {chat.map((msg) => {
                            const currentAuthor = user?.displayName ?? 'F3DN Member';
                            const isMine = msg.author === currentAuthor || msg.id === lastSentChatId;
                            const showReceipt = msg.id === lastSentChatId;
                            return (
                              <div
                                key={msg.id}
                                className={`f3-u005-msg-group ${isMine ? 'out' : 'in'}`}
                              >
                                {!isMine && (
                                  <span className="f3-u005-author">
                                    {msg.author} · {formatRelativeTime(msg.createdAt, isVi)}
                                  </span>
                                )}
                                <div className={`f3-u005-bb ${isMine ? 'out pop' : 'in'}`}>
                                  {msg.body && <span>{msg.body}</span>}
                                  {msg.attachments && msg.attachments.length > 0 && (
                                    <div className="f3-u005-atts">
                                      {msg.attachments.map((att, ai) => (
                                        <div key={`${att.name}-${ai}`} className="f3-u005-att">
                                          {att.previewUrl ? (
                                            <img src={att.previewUrl} alt={att.name} />
                                          ) : (
                                            <span className="f3-u005-att__ext">
                                              {att.ext.slice(0, 4).toUpperCase()}
                                            </span>
                                          )}
                                          <span className="f3-u005-att__nm">{att.name}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                                {showReceipt && (
                                  <div
                                    className={`f3-u005-st${chatDelivery === 'sent' ? ' ok' : ''}`}
                                  >
                                    <span>
                                      {chatDelivery === 'sent'
                                        ? isVi
                                          ? 'Đã gửi'
                                          : 'Sent'
                                        : isVi
                                          ? 'Đang gửi'
                                          : 'Sending'}
                                    </span>
                                    <svg viewBox="0 0 16 10" aria-hidden="true">
                                      <path d="M1 5.5 4 8.5 9.5 2M7 8.5 15 1" />
                                    </svg>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {chatFiles.length > 0 && (
                          <div className="f3-u005-pending" aria-label={isVi ? 'Tệp chuẩn bị gửi' : 'Files to upload'}>
                            {chatFiles.map((f) => (
                              <span key={f.id} className="f3-u005-pchip">
                                {f.previewUrl ? (
                                  <img src={f.previewUrl} alt={f.name} />
                                ) : (
                                  <span className="f3-u005-pchip__ext">{f.ext.slice(0, 4).toUpperCase()}</span>
                                )}
                                <span className="f3-u005-pchip__nm">{f.name}</span>
                                <button
                                  type="button"
                                  aria-label={isVi ? `Bỏ ${f.name}` : `Remove ${f.name}`}
                                  onClick={() =>
                                    setChatFiles((prev) => prev.filter((item) => item.id !== f.id))
                                  }
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )}

                        <form
                          onSubmit={(e) => void handleSendChat(e)}
                          className={`f3-u005-cp${chatShake ? ' f3-u005-shake' : ''}`}
                          onAnimationEnd={() => setChatShake(false)}
                        >
                          <input
                            ref={chatFileInputRef}
                            type="file"
                            multiple
                            hidden
                            aria-hidden="true"
                            onChange={(e) => {
                              handleChatFilePick(e.target.files);
                              e.target.value = '';
                            }}
                          />
                          <button
                            type="button"
                            className="f3-u005-plus"
                            aria-label={isVi ? 'Tải tệp lên' : 'Upload files'}
                            title={isVi ? 'Tải tệp lên' : 'Upload files'}
                            onClick={() => chatFileInputRef.current?.click()}
                          >
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                              <path d="M12 5v14M5 12h14" />
                            </svg>
                          </button>
                          <input
                            ref={chatInputRef}
                            type="text"
                            value={chatInput}
                            onChange={(e) => setChatInput(e.target.value)}
                            placeholder={isVi ? 'Nhắn tin tới cộng đồng F3DN...' : 'Message the F3DN community...'}
                            className="f3-u005-in"
                            aria-label={isVi ? 'Tin nhắn' : 'Message'}
                          />
                          <PaperPlaneSendButton
                            controller={chatFlight}
                            type="submit"
                            ariaLabel={isVi ? 'Gửi tin nhắn' : 'Send message'}
                          />
                        </form>
                      </div>
                    </div>
                  )}
                </div>
              ) : navView === 'admin-users' && isAdminUser ? (
                /* ADMIN UID & ROLE MANAGEMENT PANEL */
                <div className="p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
                        {isVi ? 'Quản lý UID & Phân quyền Admin' : 'UID & Role Management'}
                      </h3>
                      <p className="text-xs mt-0.5" style={{ color: 'var(--fg-faint)' }}>
                        {isVi
                          ? 'Tra cứu theo UID cố định để cấp quyền Admin hoặc chuyển về User thường.'
                          : 'Look up any locked UID to grant Admin or revert to regular User.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadAdminUsers(adminUidQuery)}
                      className="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer"
                      style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    >
                      {adminUsersLoading ? (isVi ? 'Đang tải...' : 'Loading...') : isVi ? 'Làm mới' : 'Refresh'}
                    </button>
                  </div>

                  {/* Quick Grant / Revoke by UID */}
                  <div
                    className="rounded-2xl border p-4 space-y-3"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                  >
                    <div className="text-xs font-bold" style={{ color: 'var(--fg)' }}>
                      {isVi ? 'Cấp / Thu hồi quyền nhanh theo UID' : 'Quick role change by UID'}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={adminUidActionInput}
                        onChange={(e) => setAdminUidActionInput(e.target.value.replace(/[^0-9]/g, ''))}
                        placeholder={isVi ? 'Nhập UID (vd: 251520002)' : 'Enter UID (e.g. 251520002)'}
                        className="flex-1 min-w-[180px] px-3.5 py-2 rounded-xl border text-sm font-mono outline-none"
                        style={{ background: 'var(--bg)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                      />
                      <button
                        type="button"
                        disabled={!adminUidActionInput.trim() || adminRoleBusyUid !== null}
                        onClick={() => void handleAdminSetRole(adminUidActionInput, 'admin')}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer disabled:opacity-50"
                        style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                      >
                        {isVi ? 'Cấp Admin' : 'Grant Admin'}
                      </button>
                      <button
                        type="button"
                        disabled={!adminUidActionInput.trim() || adminRoleBusyUid !== null}
                        onClick={() => void handleAdminSetRole(adminUidActionInput, 'member')}
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer disabled:opacity-50"
                        style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}
                      >
                        {isVi ? 'Về User thường' : 'Set User'}
                      </button>
                    </div>
                  </div>

                  {/* Search users */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={adminUidQuery}
                      onChange={(e) => setAdminUidQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void loadAdminUsers(adminUidQuery);
                      }}
                      placeholder={isVi ? 'Tìm theo UID, @username, tên hoặc email...' : 'Search by UID, @username, name, email...'}
                      className="flex-1 px-3.5 py-2 rounded-xl border text-sm outline-none"
                      style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    />
                    <button
                      type="button"
                      onClick={() => void loadAdminUsers(adminUidQuery)}
                      className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                      style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    >
                      {isVi ? 'Tìm' : 'Search'}
                    </button>
                  </div>

                  {/* Users List */}
                  <div
                    className="rounded-2xl border divide-y overflow-hidden"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                  >
                    {adminUsersLoading && adminUsers.length === 0 ? (
                      <div className="p-6 text-center text-xs" style={{ color: 'var(--fg-faint)' }}>
                        {isVi ? 'Đang tải danh sách thành viên...' : 'Loading users...'}
                      </div>
                    ) : adminUsers.length === 0 ? (
                      <div className="p-6 text-center text-xs" style={{ color: 'var(--fg-faint)' }}>
                        {isVi ? 'Chưa có thành viên nào khớp tìm kiếm.' : 'No matching users found.'}
                      </div>
                    ) : (
                      adminUsers.map((u) => {
                        const cleanEmail = (u.email || '').toLowerCase();
                        const isTargetOwner =
                          cleanEmail === 'vunguyen4490@gmail.com' ||
                          cleanEmail === 'lebathiennhan2010@gmail.com';
                        const isCommunityRoot =
                          cleanEmail === 'f3dn43.25152@gmail.com' ||
                          u.uid === 'F3DN43#25152';
                        const isTargetAdmin = isTargetOwner || isCommunityRoot || u.role === 'admin';
                        const isBusy = adminRoleBusyUid === u.uid;
                        return (
                          <div
                            key={u.id}
                            className="p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3"
                            style={{ borderColor: 'var(--line)' }}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className="w-10 h-10 rounded-full grid place-items-center text-xs font-bold border shrink-0 overflow-hidden"
                                style={{ background: 'var(--accent-soft)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                              >
                                {u.avatarUrl ? (
                                  <img
                                    src={u.avatarUrl}
                                    alt={u.displayName}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  u.displayName.slice(0, 1).toUpperCase()
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-sm font-bold truncate" style={{ color: 'var(--fg)' }}>
                                    {u.displayName}
                                  </span>
                                  <span
                                    className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border"
                                    style={
                                      isTargetOwner
                                        ? { background: 'var(--fg)', borderColor: 'var(--fg)', color: 'var(--bg)' }
                                        : isTargetAdmin
                                          ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                                          : { background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg-faint)' }
                                    }
                                  >
                                    {isTargetOwner ? 'Owner' : isTargetAdmin ? 'Admin' : 'User'}
                                  </span>
                                </div>
                                <div className="text-xs font-mono flex flex-wrap items-center gap-2 mt-0.5" style={{ color: 'var(--fg-faint)' }}>
                                  <span>@{u.username}</span>
                                  {u.uid && (
                                    <span
                                      className="px-1.5 py-0.5 rounded border text-[11px]"
                                      style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--fg-muted)' }}
                                    >
                                      UID {u.uid}
                                    </span>
                                  )}
                                </div>
                                {u.email && (
                                  <div className="text-[11px] truncate" style={{ color: 'var(--fg-faint)' }}>
                                    {u.email}
                                  </div>
                                )}
                              </div>
                            </div>

                            {u.uid && (
                              <div className="flex items-center gap-2 shrink-0">
                                {isTargetOwner ? (
                                  <span
                                    className="px-3 py-1.5 rounded-xl border text-xs font-semibold"
                                    style={{ background: 'var(--accent-soft)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                                  >
                                    {isVi ? 'Owner · Toàn quyền' : 'Owner · Full Access'}
                                  </span>
                                ) : isTargetAdmin ? (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleAdminSetRole(u.uid!, 'member')}
                                    className="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer disabled:opacity-50"
                                    style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}
                                  >
                                    {isBusy ? '...' : isVi ? 'Về User thường' : 'Set User'}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleAdminSetRole(u.uid!, 'admin')}
                                    className="px-3 py-1.5 rounded-xl border-0 text-xs font-bold cursor-pointer disabled:opacity-50"
                                    style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                                  >
                                    {isBusy ? '...' : isVi ? 'Cấp Admin' : 'Make Admin'}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}

                    {/* Lucian #384 Bottom Bouncing 3-Dot Loader / End-of-Feed Bar */}
                    {feedLoading ? (
                      <div className="f3-u384-ld" aria-label={isVi ? 'Đang tải thêm bài viết' : 'Loading posts'}>
                        <i />
                        <i />
                        <i />
                      </div>
                    ) : visiblePosts.length > 0 ? (
                      <div className="f3-u384-end">
                        <span>
                          {isVi
                            ? `Đã hiển thị ${visiblePosts.length} bài viết`
                            : `Showing all ${visiblePosts.length} threads`}
                        </span>
                        <button
                          type="button"
                          onClick={triggerFeedRefresh}
                          className="border-0 bg-transparent p-0 text-[11.5px] font-bold cursor-pointer hover:underline"
                          style={{ color: 'var(--accent)' }}
                        >
                          {isVi ? 'Kiểm tra bài mới' : 'Check for new'}
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : navView === 'insights' ? (
                /* THREADS INSIGHTS VIEW (Thông tin chi tiết) */
                (() => {
                  const myThreads = user
                    ? posts.filter((p) => p.authorHandle.toLowerCase() === user.username.toLowerCase())
                    : posts;
                  const rangeMultiplier = insightsRange === '7d' ? 0.45 : insightsRange === '90d' ? 2.1 : 1;
                  const totalVotes = myThreads.reduce((s, p) => s + p.votes, 0);
                  const totalComments = myThreads.reduce((s, p) => s + p.comments.length, 0);
                  const totalReactions = myThreads.reduce(
                    (s, p) => s + Object.values(postReactions[p.id] || p.reactions || {}).reduce((a, b) => a + b, 0),
                    0
                  );
                  const totalInteractions = totalVotes + totalComments + totalReactions;
                  const totalViews = Math.max(
                    myThreads.length * 4 + totalInteractions * 6,
                    Math.round((posts.length * 3 + totalInteractions * 4) * rangeMultiplier)
                  );
                  const uniqueViewers = Math.max(1, Math.round(totalViews * 0.62));
                  const followerCount = followed.length + 5;
                  const followerViewers = Math.min(uniqueViewers, Math.round(uniqueViewers * 0.42));
                  const nonFollowerViewers = Math.max(0, uniqueViewers - followerViewers);
                  const followerPct = uniqueViewers > 0 ? Math.round((followerViewers / uniqueViewers) * 100) : 0;
                  const nonFollowerPct = 100 - followerPct;

                  return (
                    <div className="p-5 sm:p-6 space-y-5">
                      {/* Insights Header Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <h3 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
                            {isVi ? 'Tổng quan' : 'Overview'}
                          </h3>
                          <select
                            value={insightsRange}
                            onChange={(e) => setInsightsRange(e.target.value as '7d' | '30d' | '90d')}
                            aria-label={isVi ? 'Khoảng thời gian' : 'Time range'}
                            className="px-2.5 py-1 rounded-lg border text-xs font-medium outline-none cursor-pointer"
                            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}
                          >
                            <option value="7d">{isVi ? '7 ngày qua' : 'Last 7 days'}</option>
                            <option value="30d">{isVi ? '30 ngày qua' : 'Last 30 days'}</option>
                            <option value="90d">{isVi ? '90 ngày qua' : 'Last 90 days'}</option>
                          </select>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => window.print()}
                            className="px-3.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition hover:brightness-110"
                            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                          >
                            {isVi ? 'Xuất dưới dạng PDF' : 'Export as PDF'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setNavView('profile')}
                            className="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer"
                            style={{ background: 'transparent', borderColor: 'var(--line)', color: 'var(--fg-muted)' }}
                          >
                            {isVi ? 'Trang cá nhân' : 'Profile'}
                          </button>
                        </div>
                      </div>

                      {/* Tóm tắt (Summary 4-tile grid) */}
                      <div
                        className="rounded-2xl border p-4 sm:p-5 space-y-3.5"
                        style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                      >
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                            {isVi ? 'Tóm tắt' : 'Summary'}
                          </h4>
                          <span className="text-[11px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                            @{user?.username ?? 'f3dn.member'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {[
                            {
                              label: isVi ? 'Lượt xem' : 'Views',
                              value: totalViews.toLocaleString(),
                              sub: totalViews > 0 ? '+12%' : '0%',
                              positive: totalViews > 0,
                            },
                            {
                              label: isVi ? 'Người xem' : 'Viewers',
                              value: uniqueViewers.toLocaleString(),
                              sub: uniqueViewers > 0 ? '+8%' : '0%',
                              positive: uniqueViewers > 0,
                            },
                            {
                              label: isVi ? 'Người theo dõi thực' : 'Net followers',
                              value: `+${followerCount}`,
                              sub: '+17%',
                              positive: true,
                            },
                            {
                              label: isVi ? 'Lượt tương tác' : 'Interactions',
                              value: totalInteractions.toLocaleString(),
                              sub: `${totalVotes} ♥ · ${totalComments} 💬`,
                              positive: totalInteractions > 0,
                            },
                          ].map((stat) => (
                            <div
                              key={stat.label}
                              className="rounded-xl border p-3.5 space-y-1.5"
                              style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
                            >
                              <div className="text-[11px] font-medium leading-tight" style={{ color: 'var(--fg-faint)' }}>
                                {stat.label}
                              </div>
                              <div className="text-xl font-bold tracking-tight" style={{ color: 'var(--fg)' }}>
                                {stat.value}
                              </div>
                              <div
                                className="text-[11px] font-mono"
                                style={{ color: stat.positive ? '#22c55e' : 'var(--fg-faint)' }}
                              >
                                {stat.sub}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Người xem & Loại người xem */}
                      <div
                        className="rounded-2xl border p-4 sm:p-5 space-y-4"
                        style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                      >
                        <div className="space-y-1">
                          <h4 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                            {isVi ? 'Người xem' : 'Viewers'}
                          </h4>
                          <div className="text-2xl font-bold" style={{ color: 'var(--fg)' }}>
                            {uniqueViewers.toLocaleString()}
                          </div>
                          <p className="text-xs" style={{ color: 'var(--fg-faint)' }}>
                            {isVi
                              ? `Dữ liệu tổng hợp trong ${insightsRange === '7d' ? '7' : insightsRange === '90d' ? '90' : '30'} ngày gần nhất`
                              : `Aggregated over the last ${insightsRange === '7d' ? '7' : insightsRange === '90d' ? '90' : '30'} days`}
                          </p>
                        </div>

                        <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--line)' }}>
                          <div className="text-xs font-bold" style={{ color: 'var(--fg-muted)' }}>
                            {isVi ? 'Loại người xem' : 'Viewer breakdown'}
                          </div>
                          <div className="grid grid-cols-2 gap-2.5">
                            <div
                              className="rounded-xl border p-3.5 space-y-1"
                              style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
                            >
                              <div className="text-xs" style={{ color: 'var(--fg-faint)' }}>
                                {isVi ? 'Người theo dõi' : 'Followers'}
                              </div>
                              <div className="text-lg font-bold" style={{ color: 'var(--fg)' }}>
                                {followerViewers.toLocaleString()}
                              </div>
                              <div className="text-[11px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                                {followerPct}%
                              </div>
                            </div>
                            <div
                              className="rounded-xl border p-3.5 space-y-1"
                              style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
                            >
                              <div className="text-xs" style={{ color: 'var(--fg-faint)' }}>
                                {isVi ? 'Người chưa theo dõi' : 'Non-followers'}
                              </div>
                              <div className="text-lg font-bold" style={{ color: 'var(--fg)' }}>
                                {nonFollowerViewers.toLocaleString()}
                              </div>
                              <div className="text-[11px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                                {nonFollowerPct}%
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Hiệu suất thread gần đây */}
                      <div
                        className="rounded-2xl border p-4 sm:p-5 space-y-3"
                        style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                      >
                        <h4 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                          {isVi ? 'Thread của bạn' : 'Your threads'} ({myThreads.length})
                        </h4>
                        {myThreads.length === 0 ? (
                          <p className="text-xs py-4 text-center" style={{ color: 'var(--fg-faint)' }}>
                            {isVi ? 'Chưa có thread nào. Hãy đăng thread đầu tiên để xem thống kê!' : 'No threads yet. Publish your first thread to see stats!'}
                          </p>
                        ) : (
                          <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                            {myThreads.slice(0, 6).map((p) => (
                              <div key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                                <div className="min-w-0">
                                  <div className="font-semibold truncate" style={{ color: 'var(--fg)' }}>
                                    {p.title || p.body}
                                  </div>
                                  <div className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                                    {formatRelativeTime(p.createdAt, isVi)}
                                  </div>
                                </div>
                                <div className="shrink-0 font-mono text-[11px] flex items-center gap-3" style={{ color: 'var(--fg-muted)' }}>
                                  <span>♥ {p.votes}</span>
                                  <span className="inline-flex items-center gap-1"><MinimalIllust name="chat" size={13} /> {p.comments.length}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()
              ) : (
                <>
                  {/* THREADS PROFILE HEADER (Image 3) when navView === 'profile' */}
                  {navView === 'profile' && (
                    <div className="border-b" style={{ borderColor: 'var(--line)' }}>
                      <div className="p-6 space-y-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="text-2xl font-bold tracking-tight" style={{ color: 'var(--fg)' }}>
                                {user?.displayName ?? 'F3DN Member'}
                              </h2>
                              {isAdminUser && (
                                <span
                                  className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border"
                                  style={{ background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }}
                                >
                                  Admin
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-sm font-mono" style={{ color: 'var(--fg-faint)' }}>
                              <span>@{user?.username ?? 'f3dn.member'}</span>
                              {user?.uid && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(user.uid!).catch(() => {});
                                    pushToast({
                                      title: isVi ? `Đã sao chép UID: ${user.uid}` : `Copied UID: ${user.uid}`,
                                      type: 'info',
                                    });
                                  }}
                                  title={isVi ? 'UID cố định — bấm để sao chép' : 'Locked UID — click to copy'}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-mono cursor-pointer transition hover:brightness-110"
                                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}
                                >
                                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <rect x="3" y="11" width="18" height="11" rx="2" />
                                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                                  </svg>
                                  <span>UID {user.uid}</span>
                                </button>
                              )}
                            </div>
                          </div>
                          <div
                            className="w-16 h-16 rounded-full grid place-items-center text-xl font-bold border shrink-0 overflow-hidden"
                            style={{ background: 'var(--accent-soft)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                          >
                            {user?.avatarUrl ? (
                              <img
                                src={user.avatarUrl}
                                alt={user.displayName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              (user?.displayName ?? 'F').slice(0, 1).toUpperCase()
                            )}
                          </div>
                        </div>

                        <p className="text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                          {bio}
                        </p>

                        {(user?.interests?.length || user?.websiteUrl || user?.isPrivateProfile) && (
                          <div className="flex flex-wrap items-center gap-2">
                            {user?.isPrivateProfile && (
                              <span
                                className="px-2.5 py-0.5 rounded-full border text-[11px] font-medium"
                                style={{ borderColor: 'var(--line-strong)', color: 'var(--fg-faint)' }}
                              >
                                {isVi ? 'Trang cá nhân riêng tư' : 'Private profile'}
                              </span>
                            )}
                            {user?.interests?.map((tag) => (
                              <span
                                key={tag}
                                className="px-2.5 py-0.5 rounded-full text-[11px] font-medium"
                                style={{ background: 'var(--accent-soft)', color: 'var(--fg)' }}
                              >
                                #{tag}
                              </span>
                            ))}
                            {user?.websiteUrl && (
                              <a
                                href={user.websiteUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs underline underline-offset-2 truncate max-w-[240px]"
                                style={{ color: 'var(--accent)' }}
                              >
                                {user.websiteUrl.replace(/^https?:\/\//, '')}
                              </a>
                            )}
                          </div>
                        )}

                        <div className="text-xs" style={{ color: 'var(--fg-faint)' }}>
                          {followed.length + 5} {isVi ? 'người theo dõi' : 'followers'}
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setProfileErr('');
                              setEditDisplayName(user?.displayName ?? '');
                              setEditUsername(user?.username ?? '');
                              setEditAvatar(undefined);
                              setEditInterests(user?.interests ?? []);
                              setEditWebsiteUrl(user?.websiteUrl ?? '');
                              setEditShowRecentViews(user?.showRecentViews ?? true);
                              setEditIsPrivate(user?.isPrivateProfile ?? false);
                              setEditingBio(true);
                            }}
                            className="h-9 rounded-xl border text-xs font-semibold cursor-pointer transition hover:brightness-110"
                            style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                          >
                            {isVi ? 'Chỉnh sửa trang cá nhân' : 'Edit profile'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setNavView('insights')}
                            className="h-9 rounded-xl border text-xs font-semibold cursor-pointer transition hover:brightness-110"
                            style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                          >
                            {isVi ? 'Xem thông tin chi tiết' : 'View insights'}
                          </button>
                        </div>
                      </div>

                      {/* 4 Profile Sub-Tabs */}
                      <div className="grid grid-cols-4 border-t" style={{ borderColor: 'var(--line)' }}>
                        {[
                          { id: 'threads' as const, label: isVi ? 'Cuộc trò chuyện' : 'Threads' },
                          { id: 'replies' as const, label: isVi ? 'Câu trả lời' : 'Replies' },
                          { id: 'saved' as const, label: isVi ? 'Đã lưu' : 'Saved' },
                          { id: 'reposts' as const, label: isVi ? 'Bài đăng lại' : 'Reposts' },
                        ].map((tab) => {
                          const active = profileTab === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setProfileTab(tab.id)}
                              className="py-3 text-xs font-semibold border-0 bg-transparent cursor-pointer relative"
                              style={{ color: active ? 'var(--fg)' : 'var(--fg-faint)' }}
                            >
                              {tab.label}
                              {active && (
                                <span
                                  className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full"
                                  style={{ background: 'var(--fg)' }}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Viewing another member's profile banner */}
                  {navView === 'profile' && viewingProfileHandle && (
                    <div
                      className="p-5 border-b flex flex-wrap items-center justify-between gap-3"
                      style={{ borderColor: 'var(--line)', background: 'var(--accent-soft)' }}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="w-12 h-12 rounded-2xl flex items-center justify-center font-mono font-bold text-base border"
                          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--accent)' }}
                        >
                          {viewingProfileHandle.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
                              {viewingProfileHandle === 'f3dn.25152' ? 'FTC_F3DN.43 (Admin Cộng đồng)' : `@${viewingProfileHandle}`}
                            </h2>
                          </div>
                          <p className="text-xs font-mono" style={{ color: 'var(--fg-muted)' }}>
                            @{viewingProfileHandle} · {visiblePosts.length} {isVi ? 'bài viết' : 'threads'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleFollow(viewingProfileHandle)}
                          className="f3-btn f3-btn-primary text-xs py-1.5 px-3.5"
                        >
                          {followed.includes(viewingProfileHandle)
                            ? isVi
                              ? '✓ Đang theo dõi'
                              : '✓ Following'
                            : isVi
                              ? '+ Theo dõi'
                              : '+ Follow'}
                        </button>
                        <button
                          type="button"
                          onClick={() => switchNavView('messages')}
                          className="f3-btn f3-btn-line text-xs py-1.5 px-3"
                        >
                          {isVi ? 'Nhắn tin' : 'Message'}
                        </button>
                        <button
                          type="button"
                          onClick={() => switchNavView('for-you')}
                          className="f3-btn f3-btn-line text-xs py-1.5 px-3"
                        >
                          ← {isVi ? 'Quay về' : 'Back'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Saved Collections ("Bộ sưu tập") Toolbar inside Saved tab & Profile Saved sub-tab */}
                  {(navView === 'saved' || (navView === 'profile' && profileTab === 'saved' && !viewingProfileHandle)) && (
                    <div className="p-4 border-b space-y-3" style={{ borderColor: 'var(--line)', background: 'var(--bg-high)' }}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-mono text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                          <MinimalIllust name="folder" size={14} /> {isVi ? 'Bộ sưu tập đã lưu' : 'Saved Collections'}
                        </p>
                        <form onSubmit={createSavedCollection} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={newCollectionName}
                            onChange={(e) => setNewCollectionName(e.target.value)}
                            placeholder={isVi ? 'Tên bộ sưu tập mới...' : 'New collection name...'}
                            className="px-3 py-1 rounded-full border text-xs outline-none w-40 sm:w-48"
                            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                          />
                          <button type="submit" className="f3-btn f3-btn-primary text-[11px] py-1 px-3">
                            + {isVi ? 'Tạo' : 'Add'}
                          </button>
                        </form>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setActiveCollectionId('all')}
                          className="px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer transition"
                          style={{
                            background: activeCollectionId === 'all' ? 'var(--fg)' : 'transparent',
                            color: activeCollectionId === 'all' ? 'var(--bg)' : 'var(--fg-muted)',
                            borderColor: activeCollectionId === 'all' ? 'var(--fg)' : 'var(--line-strong)',
                          }}
                        >
                          {isVi ? 'Tất cả đã lưu' : 'All Saved'} ({posts.filter((p) => p.bookmarked).length})
                        </button>
                        {savedCollections.map((col) => {
                          const active = activeCollectionId === col.id;
                          const count = posts.filter((p) => p.bookmarked && col.postIds.includes(p.id)).length;
                          return (
                            <button
                              key={col.id}
                              type="button"
                              onClick={() => setActiveCollectionId(col.id)}
                              className="px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer transition"
                              style={{
                                background: active ? 'var(--fg)' : 'transparent',
                                color: active ? 'var(--bg)' : 'var(--fg-muted)',
                                borderColor: active ? 'var(--fg)' : 'var(--line-strong)',
                              }}
                            >
                              {col.name} ({count})
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 3-Section Threads Switcher Bar (Hỏi đáp · Trò chuyện · Admin F3DN) */}
                  {navView === 'for-you' && (
                    <div className="border-b" style={{ borderColor: 'var(--line)' }}>
                      <div
                        className="flex items-center gap-1.5 px-4 py-3 overflow-x-auto"
                        role="tablist"
                        aria-label={isVi ? 'Chuyên mục Threads' : 'Threads sections'}
                      >
                        {(
                          [
                            {
                              id: 'all' as const,
                              label: isVi ? 'Tất cả' : 'All',
                              count: sectionCounts.all,
                            },
                            {
                              id: 'qa' as const,
                              label: isVi ? 'Hỏi đáp' : 'Q&A',
                              count: sectionCounts.qa,
                            },
                            {
                              id: 'general' as const,
                              label: isVi ? 'Trò chuyện' : 'General',
                              count: sectionCounts.general,
                            },
                            {
                              id: 'admin-share' as const,
                              label: isVi ? 'Admin F3DN' : 'F3DN Admin',
                              count: sectionCounts['admin-share'],
                            },
                          ] as const
                        ).map((sec) => {
                          const active = threadSection === sec.id;
                          return (
                            <button
                              key={sec.id}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => setThreadSection(sec.id)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition shrink-0"
                              style={{
                                background: active ? 'var(--fg)' : 'transparent',
                                color: active ? 'var(--bg)' : 'var(--fg-muted)',
                                borderColor: active ? 'var(--fg)' : 'var(--line-strong)',
                              }}
                            >
                              {renderSectionIcon(sec.id, 14)}
                              <span>{sec.label}</span>
                              <span
                                className="font-mono text-[10px] px-1.5 py-0.5 rounded-full"
                                style={{
                                  background: active ? 'rgba(128,128,128,0.22)' : 'var(--accent-soft)',
                                  color: active ? 'var(--bg)' : 'var(--fg)',
                                }}
                              >
                                {sec.count}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {threadSection !== 'all' && (
                        <div
                          className="px-5 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
                          style={{
                            borderColor: 'var(--line)',
                            background:
                              threadSection === 'admin-share'
                                ? 'color-mix(in srgb, var(--accent-soft) 55%, transparent)'
                                : 'transparent',
                          }}
                        >
                          <span className="inline-flex items-center gap-2" style={{ color: 'var(--fg-muted)' }}>
                            {renderSectionIcon(threadSection, 14)}
                            <span>
                              {threadSection === 'qa'
                                ? isVi
                                  ? 'Mục Hỏi đáp — Đặt câu hỏi về FTC, cơ khí, lập trình Autonomous & luật thi đấu.'
                                  : 'Q&A — Ask about FTC robotics, mechanical builds, autonomous code & rules.'
                                : threadSection === 'general'
                                  ? isVi
                                    ? 'Mục Trò chuyện — Giao lưu tự do, chia sẻ tiến độ và kết nối giữa các thành viên.'
                                    : 'General — Casual community chats, team updates, and open discussion.'
                                  : isVi
                                    ? 'Không gian chính thức của Admin F3DN — Hình ảnh, mã nguồn & hoạt động đội #25152.'
                                    : 'Official F3DN Admin Space — Team photos, open-source code & #25152 activities.'}
                            </span>
                          </span>
                          {threadSection === 'admin-share' && !isAdminUser && (
                            <span
                              className="font-mono text-[10px] px-2 py-0.5 rounded-full border"
                              style={{ borderColor: 'var(--line-strong)', color: 'var(--fg-faint)' }}
                            >
                              {isVi ? 'Chỉ Admin F3DN được đăng' : 'Admin-only posting'}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Inline Quick Composer Row ("Có gì mới?" + "Đăng") */}
                  {!(navView === 'for-you' && threadSection === 'admin-share' && !isAdminUser) && (
                    <div
                      className="flex items-center gap-3 px-5 py-4 border-b cursor-text"
                      style={{ borderColor: 'var(--line)' }}
                      onClick={handleOpenComposer}
                    >
                      <div
                        className="w-9 h-9 rounded-full grid place-items-center text-xs font-bold shrink-0 border overflow-hidden"
                        style={{ background: 'var(--accent-soft)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                      >
                        {user?.avatarUrl ? (
                          <img
                            src={user.avatarUrl}
                            alt={user.displayName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          (user?.displayName ?? 'F').slice(0, 1).toUpperCase()
                        )}
                      </div>
                      <span className="flex-1 text-sm" style={{ color: 'var(--fg-faint)' }}>
                        {!user
                          ? isVi
                            ? 'Đăng nhập tài khoản để đăng bài viết mới...'
                            : 'Sign in to create a new thread...'
                          : threadSection === 'qa'
                            ? isVi
                              ? 'Đặt câu hỏi về FTC hoặc Robotics...'
                              : 'Ask an FTC or robotics question...'
                            : threadSection === 'admin-share'
                              ? isVi
                                ? 'Admin F3DN chia sẻ hình ảnh, code hoặc hoạt động mới...'
                                : 'Share F3DN photos, code, or team activities...'
                              : isVi
                                ? 'Có gì mới?'
                                : "What's new?"}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenComposer();
                        }}
                        className="px-4 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition hover:brightness-110"
                        style={{
                          background: !user ? 'var(--fg)' : 'transparent',
                          borderColor: 'var(--line-strong)',
                          color: !user ? 'var(--bg)' : 'var(--fg)',
                        }}
                      >
                        {!user
                          ? isVi
                            ? 'Đăng nhập'
                            : 'Sign in'
                          : isVi
                            ? 'Đăng'
                            : 'Post'}
                      </button>
                    </div>
                  )}

                  {/* Lucian #384 Floating New Posts Pill */}
                  <div ref={feedTopRef} className="f3-u384-pill-wrap">
                    {pendingNewPosts.length > 0 && (
                      <button
                        type="button"
                        onClick={revealPendingNewPosts}
                        className="f3-u384-new is-on"
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M12 19V5M5 12l7-7 7 7" />
                        </svg>
                        <span>
                          {isVi
                            ? `${pendingNewPosts.length} bài viết mới`
                            : `${pendingNewPosts.length} new ${pendingNewPosts.length === 1 ? 'post' : 'posts'}`}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Threads Stream with Lucian #439 Shimmer Crossfade + Lucian #384 Staggered Spring */}
                  <div className={`f3-u439 ${feedLoading ? 'is-loading' : ''}`}>
                    {visiblePosts.length === 0 ? (
                      <div className="p-12 text-center space-y-2">
                        <p className="text-sm font-semibold" style={{ color: 'var(--fg)' }}>
                          {isVi ? 'Chưa có bài viết nào ở mục này' : 'No threads here yet'}
                        </p>
                        <button
                          type="button"
                          onClick={handleOpenComposer}
                          className="px-4 py-2 rounded-full text-xs font-bold border-0 cursor-pointer mt-2"
                          style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                        >
                          + {isVi ? 'Tạo Thread mới' : 'Create new thread'}
                        </button>
                      </div>
                    ) : (
                      visiblePosts.map((post, postIdx) => {
                        const isReplyOpen = openReplyId === post.id;
                        const isReposted = !!repostedIds[post.id];
                        const isFresh = freshPostIds.includes(post.id);
                        return (
                          <article
                            key={post.id}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setCtxMenu({ post, x: e.clientX, y: e.clientY });
                            }}
                            id={`post-${post.id}`}
                            className={`px-5 py-4 border-b last:border-b-0 transition-colors f3-u384-in${
                              isFresh ? ' f3-u384-fresh' : ''
                            }`}
                            style={{
                              borderColor: 'var(--line)',
                              '--i': Math.min(postIdx, 6),
                            } as React.CSSProperties}
                          >
                            {(navView === 'saved' || (navView === 'profile' && profileTab === 'saved')) &&
                              savedCollections.length > 0 && (
                                <div className="mb-2.5 flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono text-[10px]" style={{ color: 'var(--fg-faint)' }}>
                                    {isVi ? 'Lưu vào bộ sưu tập:' : 'Collections:'}
                                  </span>
                                  {savedCollections.map((col) => {
                                    const inCol = col.postIds.includes(post.id);
                                    return (
                                      <button
                                        key={col.id}
                                        type="button"
                                        onClick={() => togglePostInCollection(col.id, post.id)}
                                        className="px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer transition"
                                        style={{
                                          background: inCol ? 'var(--accent-fill)' : 'transparent',
                                          color: inCol ? 'var(--on-accent)' : 'var(--fg-muted)',
                                          borderColor: inCol ? 'var(--accent)' : 'var(--line-strong)',
                                        }}
                                      >
                                        {inCol ? '✓ ' : '+ '}
                                        {col.name}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            <div className="f3-u439-c">
                              {/* Shimmer skeleton */}
                              <div className="f3-u439-sk space-y-2.5" aria-hidden="true">
                                <div className="flex items-center gap-3">
                                  <span className="f3-u439-b f3-u439-av" />
                                  <span className="f3-u439-b f3-u439-l" style={{ width: '38%' }} />
                                </div>
                                <span className="f3-u439-b f3-u439-l" style={{ width: '92%' }} />
                                <span className="f3-u439-b f3-u439-l" style={{ width: '74%' }} />
                              </div>

                              {/* Real Thread Row */}
                              <div className="f3-u439-real flex gap-3">
                                {/* Left Avatar + vertical thread line */}
                                <div className="flex flex-col items-center shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => openUserProfile(post.authorHandle)}
                                    title={isVi ? `Xem trang cá nhân @${post.authorHandle}` : `View @${post.authorHandle}`}
                                    className="w-9 h-9 rounded-full grid place-items-center text-xs font-bold border relative overflow-hidden p-0 cursor-pointer"
                                    style={{
                                      background: 'var(--accent-soft)',
                                      borderColor: 'var(--line-strong)',
                                      color: 'var(--fg)',
                                    }}
                                  >
                                    {(() => {
                                      const av =
                                        post.authorAvatar ||
                                        (user && post.authorHandle.toLowerCase() === user.username.toLowerCase()
                                          ? user.avatarUrl
                                          : undefined);
                                      return av ? (
                                        <img
                                          src={av}
                                          alt={post.author}
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        post.author.slice(0, 1).toUpperCase()
                                      );
                                    })()}
                                  </button>
                                  {(post.comments.length > 0 || isReplyOpen) && (
                                    <div
                                      className="w-0.5 flex-1 my-2 rounded-full"
                                      style={{ background: 'var(--line-strong)' }}
                                    />
                                  )}
                                </div>

                                {/* Right Content */}
                                <div className="flex-1 min-w-0 space-y-1.5">
                                  {/* Handle + Time + Topic + Bookmark */}
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center flex-wrap gap-1.5 text-sm min-w-0">
                                      <span className="font-bold truncate" style={{ color: 'var(--fg)' }}>
                                        {post.authorHandle}
                                      </span>
                                      {(() => {
                                        const sec = getPostSection(post);
                                        const badgeMeta =
                                          sec === 'admin-share'
                                            ? {
                                                text: isVi ? 'Admin F3DN' : 'F3DN Admin',
                                                bg: 'var(--accent-soft)',
                                                color: 'var(--fg)',
                                              }
                                            : sec === 'qa'
                                              ? {
                                                  text: isVi ? 'Hỏi đáp' : 'Q&A',
                                                  bg: 'rgba(139, 163, 197, 0.16)',
                                                  color: 'var(--accent)',
                                                }
                                              : {
                                                  text: isVi ? 'Trò chuyện' : 'General',
                                                  bg: 'transparent',
                                                  color: 'var(--fg-faint)',
                                                };
                                        return (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setNavView('for-you');
                                              setThreadSection(sec);
                                            }}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer transition hover:brightness-110"
                                            style={{
                                              background: badgeMeta.bg,
                                              color: badgeMeta.color,
                                              borderColor: 'var(--line-strong)',
                                            }}
                                          >
                                            {renderSectionIcon(sec, 11)}
                                            <span>{badgeMeta.text}</span>
                                          </button>
                                        );
                                      })()}
                                      {post.activityType && (
                                        <span
                                          className="inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded-md border"
                                          style={{ borderColor: 'var(--line)', color: 'var(--fg-faint)' }}
                                        >
                                          {renderActivityIcon(post.activityType, 11)}
                                          <span>
                                            {post.activityType === 'photo'
                                              ? isVi
                                                ? 'Hình ảnh'
                                                : 'Photo'
                                              : post.activityType === 'code'
                                                ? 'Code'
                                                : isVi
                                                  ? 'Hoạt động'
                                                  : 'Activity'}
                                          </span>
                                        </span>
                                      )}
                                      {post.tags[0] && (
                                        <button
                                          type="button"
                                          onClick={() => setActiveTag(post.tags[0])}
                                          className="border-0 bg-transparent p-0 text-xs font-medium cursor-pointer hover:underline"
                                          style={{ color: 'var(--accent)' }}
                                        >
                                          › {post.tags[0]}
                                        </button>
                                      )}
                                      <span className="text-xs" style={{ color: 'var(--fg-faint)' }}>
                                        {formatRelativeTime(post.createdAt, isVi)}
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-1 shrink-0">
                                      <BookmarkBurstButton
                                        bookmarked={!!post.bookmarked}
                                        onToggle={() => toggleBookmark(post.id)}
                                        ariaLabel={isVi ? 'Lưu bài viết' : 'Save thread'}
                                      />
                                      <button
                                        type="button"
                                        className="f3-u038-more"
                                        aria-label={isVi ? 'Tùy chọn bài viết' : 'More options'}
                                        aria-expanded={ctxMenu?.post.id === post.id}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const r = e.currentTarget.getBoundingClientRect();
                                          setCtxMenu((prev) =>
                                            prev?.post.id === post.id
                                              ? null
                                              : { post, x: r.right, y: r.bottom + 6 }
                                          );
                                        }}
                                      >
                                        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                                          <circle cx="3.5" cy="8" r="1.4" />
                                          <circle cx="8" cy="8" r="1.4" />
                                          <circle cx="12.5" cy="8" r="1.4" />
                                        </svg>
                                      </button>
                                    </div>
                                  </div>

                                  {/* Title & Body */}
                                  {post.title && (
                                    <p className="text-[15px] font-semibold leading-snug" style={{ color: 'var(--fg)' }}>
                                      {post.title}
                                    </p>
                                  )}
                                  <QuotablePostBody
                                    text={post.body}
                                    isVi={isVi}
                                    onToast={(msg) => pushToast({ title: msg, type: 'success' })}
                                  />

                                  {/* Post Image & File Attachments */}
                                  {post.attachments && post.attachments.length > 0 && (
                                    <div className="space-y-2 pt-1">
                                      {post.attachments.some((a) => a.previewUrl) && (
                                        <div
                                          className={`grid gap-2 ${
                                            post.attachments.filter((a) => a.previewUrl).length > 1
                                              ? 'grid-cols-1 sm:grid-cols-2'
                                              : 'grid-cols-1'
                                          }`}
                                        >
                                          {post.attachments
                                            .filter((a) => a.previewUrl)
                                            .map((att, idx) => (
                                              <a
                                                key={`${post.id}-img-${idx}`}
                                                href={att.previewUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="block rounded-2xl overflow-hidden border"
                                                style={{ borderColor: 'var(--line-strong)' }}
                                              >
                                                <img
                                                  src={att.previewUrl}
                                                  alt={att.name}
                                                  className="w-full max-h-[340px] object-cover"
                                                />
                                              </a>
                                            ))}
                                        </div>
                                      )}
                                      {post.attachments.some((a) => !a.previewUrl) && (
                                        <div className="flex flex-wrap gap-1.5">
                                          {post.attachments
                                            .filter((a) => !a.previewUrl)
                                            .map((att, idx) => (
                                              <span
                                                key={`${post.id}-file-${idx}`}
                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border font-mono text-[11px]"
                                                style={{
                                                  background: 'var(--bg-raised)',
                                                  borderColor: 'var(--line-strong)',
                                                  color: 'var(--fg-muted)',
                                                }}
                                              >
                                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                  <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                                                </svg>
                                                <span className="truncate max-w-[180px]">{att.name}</span>
                                              </span>
                                            ))}
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {/* Post Code Snippet Card */}
                                  {post.codeSnippet && post.codeSnippet.code && (
                                    <div
                                      className="rounded-2xl border overflow-hidden mt-1.5"
                                      style={{
                                        background: '#05152f',
                                        borderColor: 'var(--line-strong)',
                                      }}
                                    >
                                      <div
                                        className="flex items-center justify-between px-3.5 py-2 border-b text-[11px] font-mono"
                                        style={{
                                          borderColor: 'rgba(139, 163, 197, 0.2)',
                                          color: '#8BA3C5',
                                        }}
                                      >
                                        <span className="uppercase tracking-wider font-semibold">
                                          {post.codeSnippet.lang || 'code'}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleCopyCodeSnippet(post.id, post.codeSnippet!.code)
                                          }
                                          className="border-0 bg-transparent px-2 py-0.5 rounded-md text-[11px] font-mono cursor-pointer transition hover:bg-white/10"
                                          style={{ color: '#F0ECDD' }}
                                        >
                                          {copiedCodePostId === post.id
                                            ? isVi
                                              ? '✓ Đã sao chép'
                                              : '✓ Copied'
                                            : isVi
                                              ? 'Sao chép code'
                                              : 'Copy code'}
                                        </button>
                                      </div>
                                      <pre
                                        className="m-0 p-3.5 overflow-x-auto text-xs leading-relaxed font-mono"
                                        style={{ color: '#F0ECDD' }}
                                      >
                                        <code>{post.codeSnippet.code}</code>
                                      </pre>
                                    </div>
                                  )}

                                  {/* Tags */}
                                  {post.tags.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                                      {post.tags.map((t) => (
                                        <button
                                          key={t}
                                          type="button"
                                          onClick={() => setActiveTag(t)}
                                          className="border-0 bg-transparent p-0 font-mono text-xs cursor-pointer hover:underline"
                                          style={{ color: 'var(--accent)' }}
                                        >
                                          #{t}
                                        </button>
                                      ))}
                                    </div>
                                  )}

                                  {/* Reaction Pills (Lucian #477) */}
                                  {postReactions[post.id] && Object.keys(postReactions[post.id]).length > 0 && (
                                    <ul className="f3-u477-rx pt-1" aria-label="Reactions">
                                      {Object.entries(postReactions[post.id]).map(([em, count]) => (
                                        <li key={em}>
                                          <button
                                            type="button"
                                            onClick={() => addReaction(post.id, em)}
                                            aria-label={`${em} ${count}`}
                                          >
                                            <span>{em}</span>
                                            <b>{count}</b>
                                          </button>
                                        </li>
                                      ))}
                                    </ul>
                                  )}

                                  {/* Threads Action Bar (Heart, Comment, Repost, React Emoji, Share) */}
                                  <div className="relative flex items-center gap-4 pt-1.5">
                                    <HeartBurstButton
                                      voted={!!post.voted}
                                      count={post.votes}
                                      onToggle={() => toggleVote(post.id)}
                                      ariaLabel={isVi ? 'Thích bài viết' : 'Like thread'}
                                    />

                                    <button
                                      type="button"
                                      onClick={() => setOpenReplyId(isReplyOpen ? null : post.id)}
                                      className="inline-flex items-center gap-1.5 border-0 bg-transparent p-0 text-xs font-medium cursor-pointer transition hover:opacity-80"
                                      style={{ color: isReplyOpen ? 'var(--fg)' : 'var(--fg-muted)' }}
                                    >
                                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                                      </svg>
                                      <span>{post.comments.length}</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => toggleRepost(post.id)}
                                      className="inline-flex items-center gap-1.5 border-0 bg-transparent p-0 text-xs font-medium cursor-pointer transition active:scale-90"
                                      style={{ color: isReposted ? 'var(--green)' : 'var(--fg-muted)' }}
                                    >
                                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="m17 2 4 4-4 4" />
                                        <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
                                        <path d="m7 22-4-4 4-4" />
                                        <path d="M21 13v1a4 4 0 0 1-4 4H3" />
                                      </svg>
                                      <span>{isReposted ? 1 : 0}</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setOpenEmojiPostId((cur) => (cur === post.id ? null : post.id))
                                      }
                                      className="inline-flex items-center gap-1 border-0 bg-transparent p-0 text-xs font-medium cursor-pointer transition hover:opacity-80"
                                      style={{ color: openEmojiPostId === post.id ? 'var(--accent)' : 'var(--fg-muted)' }}
                                      aria-label={isVi ? 'Thả biểu cảm' : 'Add reaction'}
                                      title={isVi ? 'Thả biểu cảm' : 'Add reaction'}
                                    >
                                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                        <circle cx="12" cy="12" r="9" />
                                        <path d="M8.5 14.5a4 4 0 0 0 7 0" />
                                        <path d="M9.5 9.5h.01M14.5 9.5h.01" />
                                      </svg>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleSharePost(post)}
                                      className="inline-flex items-center gap-1.5 border-0 bg-transparent p-0 text-xs font-medium cursor-pointer transition hover:opacity-80"
                                      style={{ color: 'var(--fg-muted)' }}
                                      aria-label={isVi ? 'Chia sẻ' : 'Share'}
                                    >
                                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="m22 2-7 20-4-9-9-4Z" />
                                        <path d="M22 2 11 13" />
                                      </svg>
                                    </button>

                                    {openEmojiPostId === post.id && (
                                      <div className="absolute left-0 top-full mt-2 z-30">
                                        <EmojiPickerPopover
                                          isVi={isVi}
                                          onSelect={(em) => addReaction(post.id, em)}
                                        />
                                      </div>
                                    )}
                                  </div>

                                  {/* Threads-style Nested Replies */}
                                  {(post.comments.length > 0 || isReplyOpen) && (
                                    <ThreadRepliesSection
                                      post={post}
                                      isVi={isVi}
                                      user={user}
                                      draft={commentDrafts[post.id] ?? ''}
                                      onDraftChange={(val) =>
                                        setCommentDrafts((prev) => ({ ...prev, [post.id]: val }))
                                      }
                                      onSubmitReply={(txt, parentId) =>
                                        submitCommentText(post.id, txt, parentId)
                                      }
                                      onShareComment={(c) => {
                                        navigator.clipboard
                                          ?.writeText(`${c.author}: ${c.body}`)
                                          .catch(() => {});
                                        pushToast({
                                          title: isVi
                                            ? 'Đã sao chép bình luận'
                                            : 'Reply copied',
                                          type: 'success',
                                        });
                                      }}
                                      onViewActivity={() => setNavView('activity')}
                                      formatTime={formatRelativeTime}
                                    />
                                  )}
                                </div>
                              </div>
                            </div>
                          </article>
                        );
                      })
                    )}

                    {/* Lucian #384 Bottom Bouncing 3-Dot Loader / End-of-Feed Bar */}
                    {feedLoading ? (
                      <div className="f3-u384-ld" aria-label={isVi ? 'Đang tải thêm bài viết' : 'Loading posts'}>
                        <i />
                        <i />
                        <i />
                      </div>
                    ) : visiblePosts.length > 0 ? (
                      <div className="f3-u384-end">
                        <span>
                          {isVi
                            ? `Đã hiển thị ${visiblePosts.length} bài viết`
                            : `Showing all ${visiblePosts.length} threads`}
                        </span>
                        <button
                          type="button"
                          onClick={triggerFeedRefresh}
                          className="border-0 bg-transparent p-0 text-[11.5px] font-bold cursor-pointer hover:underline"
                          style={{ color: 'var(--accent)' }}
                        >
                          {isVi ? 'Kiểm tra bài mới' : 'Check for new'}
                        </button>
                      </div>
                    ) : null}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* DRAGGABLE RESIZER FOR CENTER THREADS / CHAT / DM COLUMN */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={isVi ? 'Kéo để mở rộng hoặc thu gọn khung giữa' : 'Drag to resize main stream width'}
            title={
              isVi
                ? 'Kéo trái/phải để mở rộng khung Threads & Trò chuyện (nhấp đúp để đặt lại)'
                : 'Drag left/right to resize Threads & Chat (double-click to reset)'
            }
            className={`f3-threads-resizer ${
              draggingHandle === (navView === 'messages' ? 'dm' : 'center') ? 'is-active' : ''
            }`}
            onPointerDown={(e) => startDragColumn(navView === 'messages' ? 'dm' : 'center', e)}
            onDoubleClick={() => {
              if (navView === 'messages') {
                setThreadsDmW(960);
                try { window.localStorage.removeItem('f3dn_threads_dm_w'); } catch { /* ignore */ }
              } else {
                setThreadsCenterW(640);
                try { window.localStorage.removeItem('f3dn_threads_center_w'); } catch { /* ignore */ }
              }
            }}
          />

          {/* RIGHT SIDEBAR — Scrollable independently with Lenis-prevent */}
          {navView !== 'messages' && (
          <>
          <aside
            className="hidden lg:block sticky top-24 space-y-4 f3-threads-right-aside"
            data-lenis-prevent
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
          >
            {/* Search pill */}
            <div
              className="flex items-center gap-2.5 px-4 h-11 rounded-full border"
              style={{
                background: 'var(--bg-raised)',
                borderColor: 'var(--line-strong)',
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--fg-faint)' }}>
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isVi ? 'Tìm kiếm' : 'Search'}
                className="flex-1 border-0 bg-transparent text-sm outline-none"
                style={{ color: 'var(--fg)' }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="border-0 bg-transparent text-xs cursor-pointer"
                  style={{ color: 'var(--fg-faint)' }}
                >
                  ×
                </button>
              )}
            </div>

            {/* Pinned Admin Account Card — Always First (F3DN43#25152, Lucian #054) */}
            <F3dnProfileCard
              isVi={isVi}
              isFollowing={followed.includes('f3dn.25152')}
              postCount={posts.length}
              onToggleFollow={() => toggleFollow('f3dn.25152')}
              onOpenMessages={() => {
                switchNavView('messages');
              }}
              onOpenSection={(sec) => {
                switchNavView('for-you');
                setThreadSection(sec);
              }}
              onOpenProfile={() => openUserProfile('f3dn.25152')}
            />

            {/* Friend Suggestions ("Gợi ý kết bạn") Card */}
            <div className="f3-stage-pill !p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                  {isVi ? 'Gợi ý kết bạn FTC' : 'Suggested FTC Members'}
                </h2>
                <button
                  type="button"
                  onClick={() => switchNavView('rooms')}
                  className="border-0 bg-transparent text-[11px] font-semibold cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  {isVi ? 'Phòng nhóm →' : 'Rooms →'}
                </button>
              </div>
              <div className="space-y-2.5">
                {[
                  {
                    handle: 'f3dn.25152',
                    name: 'FTC_F3DN.43',
                    role: isVi ? 'Admin Cộng đồng · #25152' : 'Community Admin · #25152',
                  },
                  {
                    handle: 'f3dn.cad.lead',
                    name: 'Ban Cơ khí CAD F3DN',
                    role: isVi ? 'Onshape 3D & Cơ cấu Robot' : 'Onshape 3D & Mechanisms',
                  },
                  {
                    handle: 'f3dn.software',
                    name: 'Ban Lập trình Autonomous',
                    role: isVi ? 'Java FTC SDK · PIDF · Vision' : 'Java FTC SDK · PIDF · Vision',
                  },
                ].map((member) => {
                  const isFol = followed.includes(member.handle);
                  return (
                    <div
                      key={member.handle}
                      className="flex items-center justify-between gap-2.5 rounded-xl p-2 transition hover:bg-[var(--accent-soft)]"
                    >
                      <button
                        type="button"
                        onClick={() => openUserProfile(member.handle)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 border-0 bg-transparent p-0 text-left cursor-pointer"
                      >
                        <span
                          className="w-8 h-8 rounded-full flex items-center justify-center font-mono text-[11px] font-bold shrink-0 border"
                          style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)', color: 'var(--accent)' }}
                        >
                          {member.name.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate" style={{ color: 'var(--fg)' }}>
                            {member.name}
                          </p>
                          <p className="text-[10.5px] truncate" style={{ color: 'var(--fg-faint)' }}>
                            {member.role}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFollow(member.handle)}
                        className="px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer shrink-0 transition"
                        style={{
                          background: isFol ? 'transparent' : 'var(--fg)',
                          color: isFol ? 'var(--fg-muted)' : 'var(--bg)',
                          borderColor: 'var(--line-strong)',
                        }}
                      >
                        {isFol ? (isVi ? 'Đang theo dõi' : 'Following') : isVi ? 'Kết bạn' : 'Follow'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Context-Aware Right Sidebar Widget:
                - Search view -> "Chủ đề dành cho bạn" tag cloud (Image 1)
                - Profile view -> "Thông tin chi tiết (30 ngày)" insights card (Image 3)
                - Default -> "Đang thịnh hành" card */}
            {navView === 'search' ? (
              <div className="f3-stage-pill !p-5 space-y-3.5">
                <h2 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                  {isVi ? 'Chủ đề dành cho bạn' : 'Topics for you'}
                </h2>
                <div className="flex flex-wrap gap-2">
                  {TOPIC_PILLS.map((pill) => (
                    <button
                      key={pill}
                      type="button"
                      onClick={() => setSearchQuery(pill)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition hover:brightness-110"
                      style={{
                        background: 'var(--bg-raised)',
                        borderColor: 'var(--line-strong)',
                        color: 'var(--fg)',
                      }}
                    >
                      {pill}
                    </button>
                  ))}
                </div>
              </div>
            ) : navView === 'profile' ? (
              <div className="f3-stage-pill !p-5 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                    {isVi ? 'Thông tin chi tiết' : 'Insights'}
                  </h2>
                  <span className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                    {isVi ? '30 ngày' : '30 days'}
                  </span>
                </div>
                <div className="space-y-3 divide-y" style={{ borderColor: 'var(--line)' }}>
                  {[
                    { label: isVi ? 'Số lượt xem' : 'Views', val: String(posts.length * 48) },
                    { label: isVi ? 'Người xem' : 'Viewers', val: String(posts.length * 19) },
                    {
                      label: isVi ? 'Số lượt tương tác' : 'Interactions',
                      val: String(posts.reduce((acc, p) => acc + p.votes + p.comments.length, 0)),
                    },
                    { label: isVi ? 'Số người theo dõi thực' : 'Net followers', val: `+${followed.length}` },
                  ].map((stat) => (
                    <div key={stat.label} className="pt-2.5 first:pt-0">
                      <div className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                        {stat.label}
                      </div>
                      <div className="text-lg font-bold font-mono" style={{ color: 'var(--fg)' }}>
                        {stat.val}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              /* Trending Card ("Đang thịnh hành") */
              <div className="f3-stage-pill !p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-bold inline-block px-1.5 py-0.5 rounded" style={{ background: 'rgba(234, 179, 8, 0.24)', color: 'var(--fg)' }}>
                    {isVi ? 'Đang thịnh hành' : 'Trending now'}
                  </h2>
                  <p className="mt-1 text-xs" style={{ color: 'var(--fg-faint)' }}>
                    {isVi
                      ? 'Những gì cộng đồng F3DN đang bàn luận'
                      : 'What the F3DN robotics community is discussing'}
                  </p>
                </div>

                <div className="space-y-3.5">
                  {trendingTopics.map((topic) => (
                    <button
                      key={topic.tag}
                      type="button"
                      onClick={() => {
                        setNavView('for-you');
                        setActiveTag(topic.tag);
                      }}
                      className="w-full text-left border-0 bg-transparent p-0 cursor-pointer group space-y-1"
                    >
                      <div className="text-sm font-bold leading-snug group-hover:underline" style={{ color: 'var(--fg)' }}>
                        {topic.title}
                      </div>
                      <p className="text-xs line-clamp-2" style={{ color: 'var(--fg-muted)' }}>
                        {topic.desc}
                      </p>
                      <span
                        className="inline-block px-2 py-0.5 rounded-full text-[11px] font-medium"
                        style={{ background: 'var(--accent-soft)', color: 'var(--fg-muted)' }}
                      >
                        {topic.count}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>

          {/* DRAGGABLE RESIZER FOR RIGHT SIDEBAR */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={isVi ? 'Kéo để mở rộng cột bên phải' : 'Drag to resize right sidebar'}
            title={
              isVi
                ? 'Kéo trái/phải để chỉnh độ rộng cột phải (nhấp đúp để đặt lại)'
                : 'Drag left/right to resize right sidebar (double-click to reset)'
            }
            className={`f3-threads-resizer ${draggingHandle === 'right' ? 'is-active' : ''}`}
            onPointerDown={(e) => startDragColumn('right', e)}
            onDoubleClick={() => {
              setThreadsRightW(304);
              try { window.localStorage.removeItem('f3dn_threads_right_w'); } catch { /* ignore */ }
            }}
          />
          </>
          )}
        </div>
      </div>

      {/* THREADS COMPOSER MODAL ("Thread mới" — Image 2) */}
      <AnimatePresence>
        {composerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setComposerOpen(false)}
            className="fixed inset-0 z-[90] grid place-items-center p-4"
            style={{ background: 'rgba(2, 12, 30, 0.72)' }}
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ duration: 0.22 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleCreatePost}
              className="w-full max-w-[580px] rounded-3xl border overflow-hidden"
              style={{
                background: 'var(--bg-raised)',
                borderColor: 'var(--line-strong)',
                boxShadow: '0 28px 64px -20px rgba(0, 0, 0, 0.75)',
              }}
            >
              {/* Modal Top Bar: Hủy | Thread mới | ••• */}
              <div
                className="flex items-center justify-between px-5 py-3.5 border-b"
                style={{ borderColor: 'var(--line)' }}
              >
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="border-0 bg-transparent p-0 text-sm font-medium cursor-pointer"
                  style={{ color: 'var(--fg-muted)' }}
                >
                  {isVi ? 'Hủy' : 'Cancel'}
                </button>
                <span className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                  {isVi ? 'Thread mới' : 'New thread'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowTagEditor((v) => !v)}
                  className="border-0 bg-transparent p-0 text-xs font-mono cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  #{selectedTags.length}
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-5 space-y-4 max-h-[72vh] overflow-y-auto">
                <div className="flex gap-3">
                  <div className="flex flex-col items-center shrink-0">
                    <div
                      className="w-9 h-9 rounded-full grid place-items-center text-xs font-bold border"
                      style={{
                        background: 'var(--accent-soft)',
                        borderColor: 'var(--line-strong)',
                        color: 'var(--fg)',
                      }}
                    >
                      {(user?.displayName ?? 'F').slice(0, 1).toUpperCase()}
                    </div>
                    <div className="w-0.5 flex-1 my-2 rounded-full" style={{ background: 'var(--line-strong)' }} />
                    <div
                      className="w-5 h-5 rounded-full grid place-items-center text-[9px] font-bold opacity-55"
                      style={{ background: 'var(--accent-soft)', color: 'var(--fg)' }}
                    >
                      {(user?.displayName ?? 'F').slice(0, 1).toUpperCase()}
                    </div>
                  </div>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center gap-1.5 text-sm">
                      <span className="font-bold" style={{ color: 'var(--fg)' }}>
                        {user?.username ?? 'f3dn.member'}
                      </span>
                      <span style={{ color: 'var(--fg-faint)' }}>›</span>
                      <button
                        type="button"
                        onClick={() => setShowTagEditor((v) => !v)}
                        className="border-0 bg-transparent p-0 text-xs cursor-pointer hover:underline"
                        style={{ color: 'var(--fg-faint)' }}
                      >
                        {selectedTags.length > 0
                          ? selectedTags.map((t) => `#${t}`).join(' ')
                          : isVi
                            ? 'Thêm chủ đề'
                            : 'Add topic'}
                      </button>
                    </div>

                    {/* 3-Section Target Selector */}
                    <div className="space-y-2 pb-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { id: 'qa' as const, label: isVi ? 'Hỏi đáp' : 'Q&A' },
                            { id: 'general' as const, label: isVi ? 'Trò chuyện' : 'General' },
                            { id: 'admin-share' as const, label: 'Admin F3DN' },
                          ] as const
                        ).map((opt) => {
                          const active = composerSection === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setComposerSection(opt.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer transition"
                              style={{
                                background: active ? 'var(--fg)' : 'transparent',
                                color: active ? 'var(--bg)' : 'var(--fg-muted)',
                                borderColor: active ? 'var(--fg)' : 'var(--line-strong)',
                              }}
                            >
                              {renderSectionIcon(opt.id, 13)}
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {composerSection === 'admin-share' && (
                        <div
                          className="rounded-2xl p-3 border space-y-2 text-xs"
                          style={{
                            background: 'var(--accent-soft)',
                            borderColor: 'var(--line-strong)',
                          }}
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold" style={{ color: 'var(--fg)' }}>
                              {isVi ? 'Loại chia sẻ:' : 'Share type:'}
                            </span>
                            {(
                              [
                                { id: 'photo' as const, label: isVi ? 'Hình ảnh' : 'Photo' },
                                { id: 'code' as const, label: 'Code' },
                                { id: 'activity' as const, label: isVi ? 'Hoạt động F3DN' : 'Activity' },
                              ] as const
                            ).map((t) => {
                              const active = composerActivityType === t.id;
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => {
                                    setComposerActivityType(t.id);
                                    if (t.id === 'code') setShowCodeEditor(true);
                                    if (t.id === 'photo') setShowFileUploader(true);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border cursor-pointer"
                                  style={{
                                    background: active ? 'var(--fg)' : 'transparent',
                                    color: active ? 'var(--bg)' : 'var(--fg)',
                                    borderColor: 'var(--line-strong)',
                                  }}
                                >
                                  {renderActivityIcon(t.id, 12)}
                                  <span>{t.label}</span>
                                </button>
                              );
                            })}
                          </div>

                          {user?.role !== 'admin' && user?.email?.toLowerCase() !== 'f3dn43.25152@gmail.com' && (
                            <div className="flex items-center gap-2">
                              <input
                                type="password"
                                value={adminKeyInput}
                                onChange={(e) => setAdminKeyInput(e.target.value)}
                                placeholder={
                                  isVi
                                    ? 'Nhập Admin Key F3DN (hoặc đăng nhập email Admin)...'
                                    : 'Enter F3DN Admin Key (or sign in as Admin)...'
                                }
                                className="flex-1 px-3 py-1.5 rounded-xl border text-xs outline-none"
                                style={{
                                  background: 'var(--bg-raised)',
                                  borderColor: 'var(--line-strong)',
                                  color: 'var(--fg)',
                                }}
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={isVi ? 'Tiêu đề ngắn (tuỳ chọn)...' : 'Short title (optional)...'}
                      className="w-full border-0 bg-transparent text-sm font-semibold outline-none p-0"
                      style={{ color: 'var(--fg)' }}
                    />

                    <GhostTextarea
                      required
                      rows={3}
                      variant="inline"
                      value={body}
                      onChange={setBody}
                      ariaLabel={isVi ? 'Nội dung bài viết' : 'Thread body'}
                      placeholder={isVi ? 'Có gì mới? (Thử gõ "Xin chào" hoặc "Chia sẻ"...)' : "What's new? (Try typing \"Sharing\" or \"Hello\"...)"}
                      suggestions={
                        isVi
                          ? [
                              'Xin chào cộng đồng F3DN #25152! Mình muốn chia sẻ tiến độ robot tuần này.',
                              'Chia sẻ bản thiết kế CAD 3D cơ cấu intake mới trên Onshape cho mùa giải DECODE.',
                              'Hỏi kinh nghiệm lập trình Autonomous sử dụng AprilTag và RoadRunner cho FTC.',
                              'Mọi người cùng vào F3Sim 1.0 luyện tập chiến thuật thi đấu tối nay nhé!',
                            ]
                          : [
                              'Hello F3DN #25152 community! Sharing our robot progress from this week.',
                              'Sharing our new 3D Onshape CAD intake iteration for the DECODE season.',
                              'Looking for advice on tuning FTC Autonomous with AprilTag vision and odometry.',
                              'Let’s jump into F3Sim 1.0 tonight to practice alliance driving strategy!',
                            ]
                      }
                    />

                    {/* Lucian #076 Gliding Spring Tooltip Formatting & Attach Toolbar */}
                    <ComposerFormattingToolbar
                      isVi={isVi}
                      onFormat={(kind) => {
                        setBody((prev) => {
                          if (kind === 'bold') return prev ? `${prev} **chữ đậm**` : '**chữ đậm**';
                          if (kind === 'italic') return prev ? `${prev} *chữ nghiêng*` : '*chữ nghiêng*';
                          if (kind === 'inline-code') return prev ? `${prev} \`code\`` : '`code`';
                          if (kind === 'link') return prev ? `${prev} [F3DN](https://sim.25152.vn)` : '[F3DN](https://sim.25152.vn)';
                          if (kind === 'list') return prev ? `${prev}\n- ` : '- ';
                          return prev.replace(/[*_`~]/g, '');
                        });
                      }}
                      showFiles={showFileUploader}
                      filesCount={attachedFiles.length}
                      onToggleFiles={() => setShowFileUploader((v) => !v)}
                      showCode={showCodeEditor}
                      hasCode={Boolean(codeBody.trim())}
                      onToggleCode={() => setShowCodeEditor((v) => !v)}
                      showTags={showTagEditor}
                      onToggleTags={() => setShowTagEditor((v) => !v)}
                      showEmoji={showComposerEmoji}
                      onToggleEmoji={() => setShowComposerEmoji((v) => !v)}
                    />

                    {showComposerEmoji && (
                      <div className="pt-2">
                        <EmojiPickerPopover
                          isVi={isVi}
                          onSelect={(em) => {
                            setBody((prev) => `${prev}${em}`);
                            setShowComposerEmoji(false);
                          }}
                        />
                      </div>
                    )}

                    {showFileUploader && (
                      <div className="pt-2">
                        <FileDropzone
                          files={attachedFiles}
                          onChange={setAttachedFiles}
                          isVi={isVi}
                        />
                      </div>
                    )}

                    {showCodeEditor && (
                      <div
                        className="pt-2 space-y-2 rounded-2xl p-3 border mt-2"
                        style={{ background: 'var(--bg)', borderColor: 'var(--line-strong)' }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
                            {isVi ? 'Đính kèm mã nguồn' : 'Attach code snippet'}
                          </span>
                          <select
                            value={codeLang}
                            onChange={(e) => setCodeLang(e.target.value)}
                            className="px-2 py-1 rounded-lg border font-mono text-[11px] outline-none"
                            style={{
                              background: 'var(--bg-raised)',
                              borderColor: 'var(--line-strong)',
                              color: 'var(--fg)',
                            }}
                          >
                            <option value="java">Java (FTC)</option>
                            <option value="kotlin">Kotlin</option>
                            <option value="typescript">TypeScript</option>
                            <option value="python">Python</option>
                            <option value="cpp">C++</option>
                            <option value="text">Plain text</option>
                          </select>
                        </div>
                        <textarea
                          rows={5}
                          value={codeBody}
                          onChange={(e) => setCodeBody(e.target.value)}
                          placeholder={
                            isVi
                              ? '// Dán đoạn code FTC, PIDF, Odometry hoặc OpMode tại đây...'
                              : '// Paste FTC Java/Kotlin code snippet here...'
                          }
                          className="w-full rounded-xl p-2.5 border font-mono text-xs outline-none resize-y"
                          style={{
                            background: 'var(--bg-raised)',
                            borderColor: 'var(--line)',
                            color: 'var(--fg)',
                          }}
                        />
                      </div>
                    )}

                    {showTagEditor && (
                      <div className="pt-2">
                        <TagChipsInput
                          tags={selectedTags}
                          onChange={setSelectedTags}
                          suggestions={AVAILABLE_TAGS}
                          max={6}
                          isVi={isVi}
                        />
                      </div>
                    )}

                    <div className="text-xs pt-1" style={{ color: 'var(--fg-faint)' }}>
                      {isVi ? 'Thêm vào thread' : 'Add to thread'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Bottom Bar */}
              <div
                className="flex items-center justify-between px-5 py-3.5 border-t"
                style={{ borderColor: 'var(--line)' }}
              >
                <span className="text-xs" style={{ color: 'var(--fg-faint)' }}>
                  {isVi ? 'Bất kỳ ai trong cộng đồng F3DN đều có thể trả lời' : 'Anyone in F3DN community can reply'}
                </span>
                <button
                  type="submit"
                  disabled={!body.trim() && !title.trim() && attachedFiles.length === 0 && !codeBody.trim()}
                  className="px-5 py-2 rounded-full text-xs font-bold border-0 cursor-pointer transition disabled:opacity-40"
                  style={{
                    background: 'var(--fg)',
                    color: 'var(--bg)',
                  }}
                >
                  {isVi ? 'Đăng' : 'Post'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* THREADS-STYLE EDIT PROFILE MODAL */}
      <AnimatePresence>
        {editingBio && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setEditingBio(false)}
            className="fixed inset-0 z-[95] grid place-items-center p-4"
            style={{ background: 'rgba(2, 12, 27, 0.72)', backdropFilter: 'blur(10px)' }}
          >
            {(() => {
              const displayCooldown = getCooldownInfo(
                user?.displayNameChangedAt,
                DISPLAY_NAME_COOLDOWN_DAYS
              );
              const usernameCooldown = getCooldownInfo(
                user?.usernameChangedAt,
                USERNAME_COOLDOWN_DAYS
              );
              const previewAvatar = editAvatar === undefined ? user?.avatarUrl : editAvatar;
              return (
                <motion.form
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 8 }}
                  onClick={(e) => e.stopPropagation()}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSavingProfile(true);
                    setProfileErr('');
                    const payload: {
                      displayName?: string;
                      username?: string;
                      bio?: string;
                      avatarUrl?: string | null;
                      interests?: string[];
                      websiteUrl?: string;
                      showRecentViews?: boolean;
                      isPrivateProfile?: boolean;
                    } = {
                      bio: bio.trim(),
                      interests: editInterests,
                      websiteUrl: editWebsiteUrl.trim(),
                      showRecentViews: editShowRecentViews,
                      isPrivateProfile: editIsPrivate,
                    };
                    if (!displayCooldown.locked && editDisplayName.trim() && editDisplayName.trim() !== user?.displayName) {
                      payload.displayName = editDisplayName.trim();
                    }
                    if (!usernameCooldown.locked && editUsername.trim() && editUsername.trim() !== user?.username) {
                      payload.username = editUsername.trim();
                    }
                    if (editAvatar !== undefined) {
                      payload.avatarUrl = editAvatar;
                    }
                    const res = await updateUserProfile(payload);
                    setSavingProfile(false);
                    if (!res.ok) {
                      setProfileErr(res.error || (isVi ? 'Không thể lưu hồ sơ' : 'Could not save profile'));
                      return;
                    }
                    window.localStorage.setItem('f3dn_profile_bio_v1', JSON.stringify(bio.trim()));
                    setEditAvatar(undefined);
                    setEditingBio(false);
                    void syncFromBackend();
                    pushToast({
                      title: isVi ? 'Đã lưu trang cá nhân' : 'Profile saved',
                      type: 'success',
                    });
                  }}
                  className="w-full max-w-[540px] rounded-3xl border overflow-hidden shadow-2xl"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                >
                  <div className="p-5 sm:p-6 max-h-[82vh] overflow-y-auto divide-y" style={{ borderColor: 'var(--line)' }}>
                    {/* Row 1: Name (left) + Clickable Avatar (right) */}
                    <div className="pb-4 flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                            {isVi ? 'Tên' : 'Name'}
                          </label>
                          <span className="text-[11px]" style={{ color: displayCooldown.locked ? '#f59e0b' : 'var(--fg-faint)' }}>
                            {displayCooldown.locked
                              ? isVi
                                ? `Còn ${displayCooldown.daysLeft} ngày (${displayCooldown.unlockDateStr})`
                                : `${displayCooldown.daysLeft}d left`
                              : isVi
                                ? '7 ngày/lần'
                                : '7d cooldown'}
                          </span>
                        </div>
                        <input
                          type="text"
                          value={editDisplayName}
                          disabled={displayCooldown.locked}
                          onChange={(e) => setEditDisplayName(e.target.value)}
                          maxLength={48}
                          placeholder={isVi ? 'Tên hiển thị của bạn' : 'Your display name'}
                          className="w-full bg-transparent border-0 p-0 text-sm outline-none disabled:opacity-55"
                          style={{ color: 'var(--fg)' }}
                        />
                      </div>

                      <div className="flex flex-col items-center gap-1 shrink-0">
                        <input
                          ref={avatarInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            try {
                              const compressed = await compressAvatarFile(file);
                              setEditAvatar(compressed);
                              setProfileErr('');
                            } catch (err) {
                              setProfileErr(err instanceof Error ? err.message : 'Lỗi tải ảnh.');
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => avatarInputRef.current?.click()}
                          title={isVi ? 'Bấm để đổi ảnh đại diện' : 'Click to change avatar'}
                          className="w-14 h-14 rounded-full grid place-items-center text-base font-bold border overflow-hidden cursor-pointer relative group"
                          style={{ background: 'var(--accent-soft)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                        >
                          {previewAvatar ? (
                            <img
                              src={previewAvatar}
                              alt="Avatar"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            (editDisplayName || user?.displayName || 'F').slice(0, 1).toUpperCase()
                          )}
                          <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition grid place-items-center text-[10px] font-semibold text-white">
                            {isVi ? 'Đổi' : 'Edit'}
                          </span>
                        </button>
                        {previewAvatar && (
                          <button
                            type="button"
                            onClick={() => setEditAvatar(null)}
                            className="text-[10px] border-0 bg-transparent cursor-pointer"
                            style={{ color: 'var(--fg-faint)' }}
                          >
                            {isVi ? 'Xoá ảnh' : 'Remove'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Row 2: Username (3 months / 90d cooldown) */}
                    <div className="py-4 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                          {isVi ? 'Tên người dùng' : 'Username'}
                        </label>
                        <span className="text-[11px]" style={{ color: usernameCooldown.locked ? '#f59e0b' : 'var(--fg-faint)' }}>
                          {usernameCooldown.locked
                            ? isVi
                              ? `Còn ${usernameCooldown.daysLeft} ngày (${usernameCooldown.unlockDateStr})`
                              : `${usernameCooldown.daysLeft}d left`
                            : isVi
                              ? '3 tháng/lần (90 ngày)'
                              : '90d cooldown'}
                        </span>
                      </div>
                      <input
                        type="text"
                        value={editUsername}
                        disabled={usernameCooldown.locked}
                        onChange={(e) =>
                          setEditUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))
                        }
                        maxLength={32}
                        className="w-full bg-transparent border-0 p-0 text-sm font-mono outline-none disabled:opacity-55"
                        style={{ color: 'var(--fg)' }}
                      />
                    </div>

                    {/* Row 2b: Immutable UID (Locked) */}
                    {user?.uid && (
                      <div className="py-4 flex items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--fg)' }}>
                            <span>UID</span>
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <rect x="3" y="11" width="18" height="11" rx="2" />
                              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                            </svg>
                          </div>
                          <div className="text-xs font-mono" style={{ color: 'var(--fg-muted)' }}>
                            {user.uid}
                          </div>
                        </div>
                        <span
                          className="text-[11px] px-2.5 py-1 rounded-full border shrink-0"
                          style={{ borderColor: 'var(--line-strong)', color: 'var(--fg-faint)' }}
                        >
                          {isVi ? 'Khoá cứng vĩnh viễn' : 'Permanently locked'}
                        </span>
                      </div>
                    )}

                    {/* Row 3: Bio */}
                    <div className="py-4 space-y-1">
                      <label className="text-sm font-bold block" style={{ color: 'var(--fg)' }}>
                        {isVi ? 'Tiểu sử' : 'Bio'}
                      </label>
                      <textarea
                        rows={2}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        maxLength={240}
                        placeholder={isVi ? '+ Viết tiểu sử' : '+ Write bio'}
                        className="w-full bg-transparent border-0 p-0 text-sm outline-none resize-none"
                        style={{ color: 'var(--fg)' }}
                      />
                    </div>

                    {/* Row 4: Interests (Mối quan tâm) */}
                    <div className="py-4 space-y-2">
                      <label className="text-sm font-bold block" style={{ color: 'var(--fg)' }}>
                        {isVi ? 'Mối quan tâm' : 'Interests'}
                      </label>
                      {editInterests.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {editInterests.map((item) => (
                            <span
                              key={item}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium"
                              style={{ background: 'var(--accent-soft)', color: 'var(--fg)' }}
                            >
                              {item}
                              <button
                                type="button"
                                onClick={() => setEditInterests((prev) => prev.filter((x) => x !== item))}
                                className="border-0 bg-transparent cursor-pointer text-xs leading-none"
                                style={{ color: 'var(--fg-faint)' }}
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editInterestInput}
                          onChange={(e) => setEditInterestInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ',') {
                              e.preventDefault();
                              const v = editInterestInput.trim().slice(0, 28);
                              if (v && !editInterests.includes(v) && editInterests.length < 8) {
                                setEditInterests((prev) => [...prev, v]);
                              }
                              setEditInterestInput('');
                            }
                          }}
                          placeholder={isVi ? 'Thêm mối quan tâm (nhấn Enter: FTC, CAD, AI...)' : 'Add interest (press Enter)...'}
                          className="flex-1 bg-transparent border-0 p-0 text-sm outline-none"
                          style={{ color: 'var(--fg-muted)' }}
                        />
                      </div>
                    </div>

                    {/* Row 5: Link (Liên kết) */}
                    <div className="py-4 space-y-1">
                      <label className="text-sm font-bold block" style={{ color: 'var(--fg)' }}>
                        {isVi ? 'Liên kết' : 'Link'}
                      </label>
                      <input
                        type="text"
                        value={editWebsiteUrl}
                        onChange={(e) => setEditWebsiteUrl(e.target.value)}
                        maxLength={200}
                        placeholder={isVi ? '+ Thêm liên kết (GitHub, Instagram, Website...)' : '+ Add link'}
                        className="w-full bg-transparent border-0 p-0 text-sm outline-none"
                        style={{ color: 'var(--fg-muted)' }}
                      />
                    </div>

                    {/* Row 6: Toggle Show recent views */}
                    <div className="py-4 flex items-center justify-between gap-4">
                      <div className="space-y-0.5">
                        <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                          {isVi ? 'Hiển thị lượt xem gần đây' : 'Show recent views'}
                        </div>
                        <p className="text-xs leading-snug" style={{ color: 'var(--fg-faint)' }}>
                          {isVi
                            ? 'Hiển thị công khai lượt xem gần đây trên trang cá nhân của bạn.'
                            : 'Publicly display recent view counts on your profile.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={editShowRecentViews}
                        onClick={() => setEditShowRecentViews((v) => !v)}
                        className="w-11 h-6 rounded-full p-0.5 border-0 cursor-pointer transition shrink-0 flex items-center"
                        style={{
                          background: editShowRecentViews ? 'var(--fg)' : 'var(--line-strong)',
                          justifyContent: editShowRecentViews ? 'flex-end' : 'flex-start',
                        }}
                      >
                        <span
                          className="w-5 h-5 rounded-full block transition"
                          style={{ background: 'var(--bg)' }}
                        />
                      </button>
                    </div>

                    {/* Row 7: Profile Privacy */}
                    <div className="pt-4 flex items-center justify-between gap-4">
                      <div className="space-y-0.5">
                        <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                          {isVi ? 'Quyền riêng tư của trang cá nhân' : 'Profile privacy'}
                        </div>
                        <p className="text-xs leading-snug" style={{ color: 'var(--fg-faint)' }}>
                          {isVi
                            ? 'Khi bật riêng tư, chỉ người theo dõi mới có thể nhìn thấy thread của bạn.'
                            : 'When private, only followers can view your threads.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditIsPrivate((v) => !v)}
                        className="shrink-0 px-3 py-1 rounded-full border text-xs font-semibold cursor-pointer"
                        style={{
                          background: editIsPrivate ? 'var(--accent-soft)' : 'transparent',
                          borderColor: 'var(--line-strong)',
                          color: 'var(--fg)',
                        }}
                      >
                        {editIsPrivate ? (isVi ? 'Riêng tư' : 'Private') : isVi ? 'Công khai' : 'Public'}
                      </button>
                    </div>
                  </div>

                  {profileErr && (
                    <div className="px-6 pb-2 text-xs font-medium" style={{ color: '#ef4444' }}>
                      {profileErr}
                    </div>
                  )}

                  {/* Full-width Done button (Xong) */}
                  <div className="p-5 pt-2">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="w-full h-11 rounded-2xl text-sm font-bold border-0 cursor-pointer transition hover:brightness-95 disabled:opacity-60"
                      style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                    >
                      {savingProfile ? (isVi ? 'Đang lưu...' : 'Saving...') : isVi ? 'Xong' : 'Done'}
                    </button>
                  </div>
                </motion.form>
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lucian #038 2-Level Sliding Context Menu for Threads */}
      {ctxMenu && (
        <PostContextMenu
          post={ctxMenu.post}
          isVi={isVi}
          canDelete={
            isAdminUser ||
            (!!user && ctxMenu.post.authorHandle.toLowerCase() === user.username.toLowerCase())
          }
          isReposted={!!repostedIds[ctxMenu.post.id]}
          x={ctxMenu.x}
          y={ctxMenu.y}
          onClose={() => setCtxMenu(null)}
          onToggleBookmark={() => toggleBookmark(ctxMenu.post.id)}
          onToggleRepost={() => toggleRepost(ctxMenu.post.id)}
          onCopyLink={() => handleSharePost(ctxMenu.post)}
          onCopyText={() => {
            const text = `${ctxMenu.post.title ? `${ctxMenu.post.title}\n` : ''}${ctxMenu.post.body}`;
            navigator.clipboard?.writeText(text).catch(() => {});
            pushToast({
              title: isVi ? 'Đã sao chép nội dung bài viết' : 'Copied thread text',
              type: 'success',
            });
          }}
          onDeleteOrHide={() => {
            const p = ctxMenu.post;
            const canDel =
              isAdminUser || (!!user && p.authorHandle.toLowerCase() === user.username.toLowerCase());
            if (canDel) {
              const idx = posts.findIndex((item) => item.id === p.id);
              setDeleteCandidate({ post: p, index: idx < 0 ? 0 : idx });
            } else {
              setHiddenPostIds((prev) => ({ ...prev, [p.id]: true }));
              pushToast({
                title: isVi ? 'Đã ẩn bài viết khỏi bảng tin' : 'Thread hidden from feed',
                type: 'info',
              });
            }
          }}
        />
      )}

      {/* Lucian #003 Hold-to-Delete Confirmation Modal with Undo */}
      <HoldToDeleteModal
        open={!!deleteCandidate}
        isVi={isVi}
        badgeText={
          deleteCandidate?.post.codeSnippet
            ? 'CODE'
            : deleteCandidate?.post.attachments && deleteCandidate.post.attachments.length > 0
              ? 'FILE'
              : 'POST'
        }
        title={
          deleteCandidate?.post.title ||
          deleteCandidate?.post.body.slice(0, 52) ||
          (isVi ? 'Bài viết cộng đồng' : 'Community thread')
        }
        subtitle={
          deleteCandidate
            ? `@${deleteCandidate.post.authorHandle} · ${deleteCandidate.post.votes} ${
                isVi ? 'lượt thích' : 'likes'
              } · ${deleteCandidate.post.comments.length} ${isVi ? 'bình luận' : 'replies'}`
            : ''
        }
        onConfirmDelete={() => {
          if (!deleteCandidate) return;
          setPosts((prev) => prev.filter((item) => item.id !== deleteCandidate.post.id));
        }}
        onUndoDelete={() => {
          if (!deleteCandidate) return;
          setPosts((prev) => {
            if (prev.some((item) => item.id === deleteCandidate.post.id)) return prev;
            const copy = [...prev];
            copy.splice(Math.min(deleteCandidate.index, copy.length), 0, deleteCandidate.post);
            return copy;
          });
        }}
        onClose={(committed) => {
          const target = deleteCandidate;
          setDeleteCandidate(null);
          if (committed && target) {
            void apiClient.deletePost(target.post.id).catch(() => {});
            pushToast({
              title: isVi ? 'Đã xóa bài viết' : 'Thread deleted',
              type: 'info',
            });
          }
        }}
      />

      {/* Threads Mobile Slide-Out "Bảng feed" Drawer (< lg) */}
      <div
        className={`f3-mth-dim lg:hidden ${mobileDrawerOpen ? 'is-open' : ''}`}
        aria-hidden={!mobileDrawerOpen}
        onClick={() => setMobileDrawerOpen(false)}
      />
      <aside
        className={`f3-mth-drawer lg:hidden ${mobileDrawerOpen ? 'is-open' : ''}`}
        aria-hidden={!mobileDrawerOpen}
        aria-label={isVi ? 'Bảng feed F3DN' : 'F3DN Feeds'}
        data-lenis-prevent
        onWheel={(e) => e.stopPropagation()}
      >
        <div className="f3-mth-drawer-hd">
          <h2>{isVi ? 'Bảng feed' : 'Feeds'}</h2>
          <button
            type="button"
            className="f3-mth-icbtn"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label={isVi ? 'Đóng' : 'Close'}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        {/* 2 Quick Icon Pills: Liked & Saved */}
        <div className="f3-mth-quick-row">
          <button
            type="button"
            className={`f3-mth-quick-btn ${navView === 'liked' ? 'is-active' : ''}`}
            onClick={() => {
              switchNavView('liked');
              setMobileDrawerOpen(false);
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill={navView === 'liked' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20.5s-7.5-4.8-9.5-9.2C1.2 8.2 3.2 5 6.5 5c2 0 3.5 1.1 5.5 3.1C14 6.1 15.5 5 17.5 5c3.3 0 5.3 3.2 4 6.3-2 4.4-9.5 9.2-9.5 9.2Z" />
            </svg>
            <span>{isVi ? 'Đã thích' : 'Liked'}</span>
          </button>
          <button
            type="button"
            className={`f3-mth-quick-btn ${navView === 'saved' ? 'is-active' : ''}`}
            onClick={() => {
              switchNavView('saved');
              setMobileDrawerOpen(false);
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill={navView === 'saved' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-3.8L6 21V4.5Z" />
            </svg>
            <span>{isVi ? 'Đã lưu' : 'Saved'}</span>
          </button>
        </div>

        {/* Main Feed Switcher Card */}
        <div className="f3-mth-group">
          <button
            type="button"
            className={`f3-mth-item ${navView === 'for-you' && threadSection === 'all' ? 'is-active' : ''}`}
            onClick={() => {
              setNavView('for-you');
              setThreadSection('all');
              setMobileDrawerOpen(false);
            }}
          >
            <span>{isVi ? 'Dành cho bạn' : 'For you'}</span>
            <small>{posts.length}</small>
          </button>
          <button
            type="button"
            className={`f3-mth-item ${navView === 'following' ? 'is-active' : ''}`}
            onClick={() => {
              switchNavView('following');
              setMobileDrawerOpen(false);
            }}
          >
            <span>{isVi ? 'Đang theo dõi' : 'Following'}</span>
          </button>
          <button
            type="button"
            className={`f3-mth-item ${navView === 'for-you' && threadSection === 'qa' ? 'is-active' : ''}`}
            onClick={() => {
              setNavView('for-you');
              setThreadSection('qa');
              setMobileDrawerOpen(false);
            }}
          >
            <span>{isVi ? 'Hỏi đáp FTC' : 'FTC Q&A'}</span>
          </button>
          <button
            type="button"
            className={`f3-mth-item ${navView === 'for-you' && threadSection === 'general' ? 'is-active' : ''}`}
            onClick={() => {
              setNavView('for-you');
              setThreadSection('general');
              setMobileDrawerOpen(false);
            }}
          >
            <span>{isVi ? 'Trò chuyện' : 'General'}</span>
          </button>
          <button
            type="button"
            className={`f3-mth-item ${navView === 'for-you' && threadSection === 'admin-share' ? 'is-active' : ''}`}
            onClick={() => {
              setNavView('for-you');
              setThreadSection('admin-share');
              setMobileDrawerOpen(false);
            }}
          >
            <span>{isVi ? 'Admin F3DN' : 'F3DN Admin'}</span>
          </button>
        </div>

        {/* Extra Tools Card */}
        <div className="f3-mth-group">
          <button
            type="button"
            className={`f3-mth-item ${navView === 'messages' ? 'is-active' : ''}`}
            onClick={() => {
              switchNavView('messages');
              setMobileDrawerOpen(false);
            }}
          >
            <span>{isVi ? 'Tin nhắn riêng (DM)' : 'Direct Messages'}</span>
          </button>
          <button
            type="button"
            className={`f3-mth-item ${navView === 'rooms' ? 'is-active' : ''}`}
            onClick={() => {
              switchNavView('rooms');
              setMobileDrawerOpen(false);
            }}
          >
            <span>{isVi ? 'Nhóm Chat & Lịch giao lưu' : 'Group Chat & Scrimmages'}</span>
          </button>
          <button
            type="button"
            className={`f3-mth-item ${navView === 'insights' ? 'is-active' : ''}`}
            onClick={() => {
              setNavView('insights');
              setMobileDrawerOpen(false);
            }}
          >
            <span>{isVi ? 'Thông tin chi tiết' : 'Insights'}</span>
          </button>
          {isAdminUser && (
            <button
              type="button"
              className={`f3-mth-item ${navView === 'admin-users' ? 'is-active' : ''}`}
              onClick={() => {
                setNavView('admin-users');
                setMobileDrawerOpen(false);
              }}
            >
              <span>{isVi ? 'Quản lý UID' : 'UID & Roles'}</span>
            </button>
          )}
        </div>
      </aside>

      {/* Native Threads 5-Icon Mobile Bottom Tab Bar (Phones / Tablets < lg) */}
      <nav
        className="f3-mobile-comm-bar lg:hidden"
        aria-label={isVi ? 'Thanh điều hướng Cộng đồng di động' : 'Mobile Community navigation'}
      >
        <button
          type="button"
          className={`f3-mobile-comm-btn ${navView === 'for-you' || navView === 'following' ? 'is-active' : ''}`}
          onClick={() => setNavView('for-you')}
          aria-label={isVi ? 'Bảng tin' : 'Feed'}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill={navView === 'for-you' || navView === 'following' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 11l8-6.5 8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H14.5v-5h-5v5H5.5A1.5 1.5 0 0 1 4 19Z" />
          </svg>
        </button>

        <button
          type="button"
          className={`f3-mobile-comm-btn ${navView === 'search' ? 'is-active' : ''}`}
          onClick={() => setNavView('search')}
          aria-label={isVi ? 'Tìm kiếm' : 'Search'}
        >
          <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={navView === 'search' ? '2.4' : '1.9'} strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.8-3.8" />
          </svg>
        </button>

        <button
          type="button"
          className="f3-mobile-comm-btn is-create"
          onClick={handleOpenComposer}
          aria-label={isVi ? 'Thread mới' : 'New thread'}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>

        <button
          type="button"
          className={`f3-mobile-comm-btn ${navView === 'activity' ? 'is-active' : ''}`}
          onClick={() => setNavView('activity')}
          aria-label={isVi ? 'Hoạt động' : 'Activity'}
        >
          <svg width="23" height="23" viewBox="0 0 24 24" fill={navView === 'activity' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 20.5s-7.5-4.8-9.5-9.2C1.2 8.2 3.2 5 6.5 5c2 0 3.5 1.1 5.5 3.1C14 6.1 15.5 5 17.5 5c3.3 0 5.3 3.2 4 6.3-2 4.4-9.5 9.2-9.5 9.2Z" />
          </svg>
          {navView !== 'activity' && <span className="f3-mobile-comm-dot" aria-hidden="true" />}
        </button>

        <button
          type="button"
          className={`f3-mobile-comm-btn ${navView === 'profile' ? 'is-active' : ''}`}
          onClick={() => {
            if (!user) {
              setAuthModalOpen(true);
              return;
            }
            setNavView('profile');
          }}
          aria-label={isVi ? 'Hồ sơ' : 'Profile'}
        >
          <svg width="23" height="23" viewBox="0 0 24 24" fill={navView === 'profile' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="8" r="4" />
            <path d="M4.5 20c1.2-3.9 4.1-5.8 7.5-5.8s6.3 1.9 7.5 5.8" />
          </svg>
        </button>
      </nav>
    </section>
  );
};
