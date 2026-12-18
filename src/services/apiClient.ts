import type {
  ChatAttachment,
  ChatMessage,
  CommunityComment,
  CommunityPost,
  CommunityUser,
  CustomGalleryImage,
  CustomTeamMember,
  GroupChatMessage,
  GroupChatRoom,
  PostCodeSnippet,
  ScrimmageEvent,
  SiteConfig,
  SiteContentOverrides,
  ThreadSection,
} from '../types';
import type { GamesProgressState } from '../features/games/ftcDeckData';
import type { AiChatMessage } from '../features/ai/types';
import type {
  AttendanceAdminOverviewResponse,
  AttendanceAllowedMemberItem,
  AttendanceBootstrapResponse,
  AttendanceDeadlinesResponse,
  AttendanceDepartment,
  AttendancePasskeyItem,
  AttendancePublicProfile,
  AttendanceRecordItem,
  AttendanceSessionItem,
  AttendanceSetupStatus,
  AttendanceWorkMode,
  KioskMemberItem,
} from '../types/attendance';
import type {
  PublicReminderBotConfig,
  ReminderChannel,
  ReminderConfigResponse,
  ReminderPreviewResponse,
  ReminderSendResponse,
  ReminderZaloMode,
  TeamBootstrapResponse,
  TeamDepartmentScope,
  TeamMentorItem,
  TeamParticipantDepartment,
  TeamScheduleSlot,
  TeamSlotAttendanceStatus,
  TeamSlotKey,
  TeamSlotTemplate,
  TeamTask,
  TeamTaskPriority,
  TeamTaskStatus,
  TeamWeeklyStats,
  WeeklyMentorTaskSummary,
  ZaloDirectoryResponse,
  ZaloDirectSendResponse,
} from '../types/team';

const CLIENT_ID_KEY = 'f3dn_client_id_v1';

function getClientId(): string {
  if (typeof window === 'undefined') return 'ssr';
  try {
    let id = window.localStorage.getItem(CLIENT_ID_KEY);
    if (!id) {
      id = `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      window.localStorage.setItem(CLIENT_ID_KEY, id);
    }
    return id;
  } catch {
    return 'anon';
  }
}

export class ApiError extends Error {
  status: number;
  field?: string;
  code?: string;
  data?: Record<string, unknown>;
  networkError: boolean;

  constructor(
    message: string,
    status: number,
    field?: string,
    networkError = false,
    code?: string,
    data?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.field = field;
    this.code = code;
    this.data = data;
    this.networkError = networkError;
  }
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-F3DN-Client': getClientId(),
    ...(init.headers as Record<string, string> | undefined),
  };
  if (init.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError('Network unavailable', 0, undefined, true);
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const errObj =
      data && typeof data === 'object'
        ? (data as Record<string, unknown> & { error?: string; field?: string; code?: string })
        : {};
    throw new ApiError(
      typeof errObj.error === 'string' && errObj.error ? errObj.error : `HTTP ${res.status}`,
      res.status,
      typeof errObj.field === 'string' ? errObj.field : undefined,
      false,
      typeof errObj.code === 'string' ? errObj.code : undefined,
      errObj
    );
  }

  return data as T;
}

export const apiClient = {
  // Metrics
  recordVisit: () => requestJson<{ visitors: number }>('/api/metrics/visit', { method: 'POST' }),
  getMetrics: () =>
    requestJson<{ visitors: number; postsCount: number; membersCount: number; chatCount: number }>('/api/metrics'),

  // Auth & Profile
  getAuthProviders: () => requestJson<{ google: boolean }>('/api/auth/providers'),
  getMe: () => requestJson<{ user: CommunityUser | null; followedHandles?: string[] }>('/api/auth/me'),
  register: (payload: { username: string; email: string; password: string; displayName?: string }) =>
    requestJson<{ user: CommunityUser; followedHandles: string[] }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email?: string; username?: string; password: string }) =>
    requestJson<{
      user?: CommunityUser;
      followedHandles?: string[];
      requires2fa?: boolean;
      pendingToken?: string;
      username?: string;
      displayName?: string;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateProfile: (payload: {
    displayName?: string;
    username?: string;
    bio?: string;
    avatarUrl?: string | null;
    interests?: string[];
    websiteUrl?: string;
    showRecentViews?: boolean;
    isPrivateProfile?: boolean;
  }) =>
    requestJson<{ user: CommunityUser }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    requestJson<{ ok: boolean; user: CommunityUser }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  deactivateAccount: () => requestJson<{ ok: boolean }>('/api/auth/deactivate', { method: 'POST' }),
  deleteOwnAccount: () => requestJson<{ ok: boolean }>('/api/auth/account', { method: 'DELETE' }),

  // Community Posts
  getPosts: (section?: ThreadSection | 'all') =>
    requestJson<{ posts: CommunityPost[] }>(
      section && section !== 'all'
        ? `/api/community/posts?section=${encodeURIComponent(section)}`
        : '/api/community/posts'
    ),
  createPost: (
    payload: {
      section?: ThreadSection;
      title: string;
      body: string;
      tags: string[];
      attachments?: ChatAttachment[];
      codeSnippet?: PostCodeSnippet;
      activityType?: 'photo' | 'code' | 'activity';
      author?: string;
      authorHandle?: string;
    },
    adminKey?: string
  ) =>
    requestJson<{ post: CommunityPost }>('/api/community/posts', {
      method: 'POST',
      headers: adminKey ? { 'X-Admin-Key': adminKey } : undefined,
      body: JSON.stringify(payload),
    }),
  deletePost: (postId: string) =>
    requestJson<{ ok: boolean; id: string }>(`/api/community/posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
    }),
  toggleVote: (postId: string) =>
    requestJson<{ post: CommunityPost }>(`/api/community/posts/${encodeURIComponent(postId)}/vote`, {
      method: 'POST',
    }),
  toggleBookmark: (postId: string) =>
    requestJson<{ post: CommunityPost }>(`/api/community/posts/${encodeURIComponent(postId)}/bookmark`, {
      method: 'POST',
    }),
  toggleRepost: (postId: string) =>
    requestJson<{ post: CommunityPost }>(`/api/community/posts/${encodeURIComponent(postId)}/repost`, {
      method: 'POST',
    }),
  addReaction: (postId: string, emoji: string) =>
    requestJson<{ post: CommunityPost }>(`/api/community/posts/${encodeURIComponent(postId)}/react`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    }),
  addComment: (postId: string, body: string, author?: string, parentId?: string) =>
    requestJson<{ comment: CommunityComment; post: CommunityPost }>(
      `/api/community/posts/${encodeURIComponent(postId)}/comments`,
      {
        method: 'POST',
        body: JSON.stringify({ body, author, ...(parentId ? { parentId } : {}) }),
      }
    ),

  // Follows
  getFollows: () => requestJson<{ followed: string[] }>('/api/community/follows'),
  toggleFollow: (handle: string) =>
    requestJson<{ followed: string[] | null; localOnly?: boolean }>('/api/community/follows/toggle', {
      method: 'POST',
      body: JSON.stringify({ handle }),
    }),

  // Chat
  getChat: (since?: string) =>
    requestJson<{ messages: ChatMessage[] }>(
      since ? `/api/community/chat?since=${encodeURIComponent(since)}` : '/api/community/chat'
    ),
  sendChat: (payload: { body: string; attachments?: ChatAttachment[]; author?: string }) =>
    requestJson<{ message: ChatMessage }>('/api/community/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Contact
  submitContact: (payload: { name: string; email: string; message: string }) =>
    requestJson<{ ok: boolean; id: string; createdAt: string }>('/api/contact', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Games
  submitGameScore: (payload: {
    mode: 'quiz' | 'match' | 'blast';
    score: number;
    accuracy?: number;
    durationSec?: number;
    playerName?: string;
    playerHandle?: string;
  }) =>
    requestJson<{ entry: { id: string } }>('/api/games/score', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getGameProgress: () => requestJson<{ progress: GamesProgressState | null }>('/api/games/progress'),
  saveGameProgress: (progress: GamesProgressState) =>
    requestJson<{ progress: GamesProgressState }>('/api/games/progress', {
      method: 'PUT',
      body: JSON.stringify(progress),
    }),

  // AI Bot History
  getAiHistory: () => requestJson<{ messages: AiChatMessage[] }>('/api/ai/history'),
  saveAiHistory: (messages: AiChatMessage[]) =>
    requestJson<{ ok: boolean; count: number; messages: AiChatMessage[] }>('/api/ai/history', {
      method: 'PUT',
      body: JSON.stringify({ messages }),
    }),
  clearAiHistory: () => requestJson<{ ok: boolean }>('/api/ai/history', { method: 'DELETE' }),

  // Admin UID & Role Management
  adminListUsers: (q?: string) =>
    requestJson<{ users: Array<CommunityUser & { createdAt?: string }>; total: number }>(
      q ? `/api/admin/users?q=${encodeURIComponent(q)}` : '/api/admin/users'
    ),
  adminSetUserRole: (uid: string, role: 'admin' | 'member') =>
    requestJson<{ ok: boolean; user: CommunityUser }>('/api/admin/users/role', {
      method: 'POST',
      body: JSON.stringify({ uid, role }),
    }),

  // User Full History & Export
  getUserHistory: () =>
    requestJson<{
      likedPosts: CommunityPost[];
      bookmarkedPosts: CommunityPost[];
      repostedPosts: CommunityPost[];
      myPosts: CommunityPost[];
      activity: Array<{ id: string; type: string; targetId?: string; summary: string; createdAt: string }>;
      counts: { likes: number; bookmarks: number; reposts: number; posts: number; chat: number; aiMessages: number };
    }>('/api/user/history'),
  exportUserData: () => requestJson<Record<string, unknown>>('/api/user/export'),

  // Private Direct Messages (Instagram-style 1-on-1 DMs)
  searchDmUsers: (q?: string) =>
    requestJson<{
      users: Array<{
        id: string;
        uid?: string;
        username: string;
        displayName: string;
        avatarUrl?: string;
        role: 'member' | 'admin';
        bio?: string;
      }>;
    }>(q ? `/api/dm/users?q=${encodeURIComponent(q)}` : '/api/dm/users'),
  getDmThreads: () =>
    requestJson<{
      threads: Array<{
        peer: {
          id: string;
          uid?: string;
          username: string;
          displayName: string;
          avatarUrl?: string;
          role: 'member' | 'admin';
        };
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
      }>;
    }>('/api/dm/threads'),
  getDmMessages: (peerId: string) =>
    requestJson<{
      messages: Array<{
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
      }>;
      peer: {
        id: string;
        uid?: string;
        username: string;
        displayName: string;
        avatarUrl?: string;
        role: 'member' | 'admin';
        bio?: string;
      } | null;
    }>(`/api/dm/messages?peerId=${encodeURIComponent(peerId)}`),
  sendDmMessage: (
    toUserId: string,
    body: string,
    options?: {
      voice?: { duration: string; bars: number[] };
      attachments?: ChatAttachment[];
      sticker?: { id: string; label: string };
      gifUrl?: string;
    }
  ) =>
    requestJson<{
      message: {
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
      };
    }>('/api/dm/messages', {
      method: 'POST',
      body: JSON.stringify({ toUserId, body, ...(options || {}) }),
    }),

  // Exclusive Owner Control Panel APIs (vunguyen4490@gmail.com & lebathiennhan2010@gmail.com)
  ownerGetOverview: () => requestJson<OwnerOverviewResponse>('/api/owner/overview'),
  ownerExportBackup: () =>
    requestJson<{ exportedAt: string; exportedBy: string; data: unknown }>('/api/owner/export'),
  ownerSetVisitors: (visitors: number) =>
    requestJson<{ ok: boolean; visitors: number }>('/api/owner/visitors', {
      method: 'POST',
      body: JSON.stringify({ visitors }),
    }),
  ownerDeleteUser: (id: string) =>
    requestJson<{ ok: boolean; id: string }>(`/api/owner/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  ownerDeleteContact: (id: string) =>
    requestJson<{ ok: boolean; id: string }>(`/api/owner/contacts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  ownerDeleteChat: (id: string) =>
    requestJson<{ ok: boolean; id: string }>(`/api/owner/chat/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Public Site Config & Owner Site/Gallery CMS
  getSiteConfig: () => requestJson<{ config: SiteConfig }>('/api/site/config'),
  ownerUpdateSiteConfig: (payload: {
    simEnabled?: boolean;
    simUrl?: string;
    overrides?: { Vietnamese?: SiteContentOverrides; English?: SiteContentOverrides };
    hiddenImageFiles?: string[];
    teamMembers?: CustomTeamMember[];
    resetOverrides?: boolean;
  }) =>
    requestJson<{ ok: boolean; config: SiteConfig }>('/api/owner/site-config', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Group Chat Rooms & Scrimmage Schedule
  getGroupRooms: () => requestJson<{ rooms: GroupChatRoom[] }>('/api/community/rooms'),
  createGroupRoom: (payload: { name: string; description?: string }) =>
    requestJson<{ room: GroupChatRoom }>('/api/community/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  toggleJoinGroupRoom: (roomId: string) =>
    requestJson<{ room: GroupChatRoom; joined: boolean }>(
      `/api/community/rooms/${encodeURIComponent(roomId)}/join`,
      { method: 'POST', body: JSON.stringify({}) }
    ),
  sendGroupRoomMessage: (roomId: string, body: string) =>
    requestJson<{ room: GroupChatRoom; message: GroupChatMessage }>(
      `/api/community/rooms/${encodeURIComponent(roomId)}/messages`,
      { method: 'POST', body: JSON.stringify({ body }) }
    ),
  getScrimmageEvents: () => requestJson<{ events: ScrimmageEvent[] }>('/api/community/scrimmages'),
  createScrimmageEvent: (payload: {
    title: string;
    date: string;
    time?: string;
    location?: string;
    type?: 'scrimmage' | 'outreach' | 'workshop';
    description?: string;
  }) =>
    requestJson<{ event: ScrimmageEvent }>('/api/community/scrimmages', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  toggleScrimmageRsvp: (eventId: string) =>
    requestJson<{ event: ScrimmageEvent; joined: boolean }>(
      `/api/community/scrimmages/${encodeURIComponent(eventId)}/rsvp`,
      { method: 'POST', body: JSON.stringify({}) }
    ),
  ownerAddGalleryImage: (payload: {
    categoryId: string;
    url: string;
    descriptionVi: string;
    descriptionEn?: string;
  }) =>
    requestJson<{ ok: boolean; image: CustomGalleryImage; config: SiteConfig }>('/api/owner/gallery/images', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  ownerDeleteGalleryImage: (id: string) =>
    requestJson<{ ok: boolean; config: SiteConfig }>(`/api/owner/gallery/images/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  ownerToggleHideGalleryImage: (file: string, hidden?: boolean) =>
    requestJson<{ ok: boolean; config: SiteConfig }>('/api/owner/gallery/toggle-hide', {
      method: 'POST',
      body: JSON.stringify({ file, hidden }),
    }),

  // Real WebAuthn Passkey APIs
  listPasskeys: () =>
    requestJson<{
      passkeys: Array<{ id: string; deviceName: string; createdAt: string }>;
    }>('/api/auth/passkey/list'),
  deletePasskey: (id: string) =>
    requestJson<{ ok: boolean; user: CommunityUser }>(`/api/auth/passkey/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  getPasskeyRegisterOptions: () =>
    requestJson<{ options: unknown }>('/api/auth/passkey/register/options', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  verifyPasskeyRegister: (response: unknown, deviceName: string) =>
    requestJson<{
      ok: boolean;
      user: CommunityUser;
      passkey: { id: string; deviceName: string; createdAt: string };
    }>('/api/auth/passkey/register/verify', {
      method: 'POST',
      body: JSON.stringify({ response, deviceName }),
    }),
  getPasskeyLoginOptions: (identifier?: string) =>
    requestJson<{ options: unknown }>('/api/auth/passkey/login/options', {
      method: 'POST',
      body: JSON.stringify({ identifier: identifier || '' }),
    }),
  verifyPasskeyLogin: (response: unknown) =>
    requestJson<{ ok: boolean; user: CommunityUser }>('/api/auth/passkey/login/verify', {
      method: 'POST',
      body: JSON.stringify({ response }),
    }),

  // Two-Factor Authentication (2FA · TOTP Authenticator)
  setup2fa: () =>
    requestJson<{ secret: string; otpauthUri: string }>('/api/auth/2fa/setup', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  enable2fa: (code: string) =>
    requestJson<{ ok: boolean; user: CommunityUser; backupCodes: string[] }>('/api/auth/2fa/enable', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  disable2fa: (code: string) =>
    requestJson<{ ok: boolean; user: CommunityUser }>('/api/auth/2fa/disable', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  verify2faLogin: (pendingToken: string, code: string) =>
    requestJson<{
      ok: boolean;
      user: CommunityUser;
      followedHandles?: string[];
      usedBackupCode?: boolean;
    }>('/api/auth/2fa/verify-login', {
      method: 'POST',
      body: JSON.stringify({ pendingToken, code }),
    }),

  // Email OTP (Password Reset & Passwordless Email Login)
  requestEmailOtp: (email: string, purpose: 'reset' | 'login') =>
    requestJson<{ ok: boolean; sent: boolean; provider?: string; expiresInSec?: number }>('/api/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ email, purpose }),
    }),
  resetPasswordWithOtp: (email: string, code: string, newPassword: string) =>
    requestJson<{ ok: boolean }>('/api/auth/otp/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, code, newPassword }),
    }),
  loginWithEmailOtp: (email: string, code: string) =>
    requestJson<{ ok: boolean; user: CommunityUser; followedHandles?: string[] }>('/api/auth/otp/login', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    }),

  // Attendance & Biometric Worklog
  getAttendanceBootstrap: () =>
    requestJson<AttendanceBootstrapResponse>('/api/attendance/bootstrap'),
  getAttendanceDeadlines: (opts?: { force?: boolean }) =>
    requestJson<AttendanceDeadlinesResponse>(
      `/api/attendance/deadlines${opts?.force ? '?force=1' : ''}`
    ),
  deleteAttendancePasskey: (credentialId: string) =>
    requestJson<{ ok: boolean; passkeys: AttendancePasskeyItem[]; setupStatus?: AttendanceSetupStatus }>(
      `/api/attendance/passkeys/${encodeURIComponent(credentialId)}`,
      { method: 'DELETE' }
    ),
  updateAttendanceProfile: (payload: {
    displayName?: string;
    department: AttendanceDepartment;
    subteam: string;
    className?: string;
    studentCode?: string;
    memberRole?: string;
    personalPin?: string;
  }) =>
    requestJson<{ ok: boolean; profile: AttendancePublicProfile; displayName?: string }>('/api/attendance/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  enrollAttendanceFace: (descriptor: number[], livenessPassed: boolean) =>
    requestJson<{ ok: boolean; profile: AttendancePublicProfile }>('/api/attendance/face/enroll', {
      method: 'POST',
      body: JSON.stringify({ descriptor, livenessPassed }),
    }),
  deleteAttendanceFace: () =>
    requestJson<{ ok: boolean; profile: AttendancePublicProfile | null }>('/api/attendance/face', {
      method: 'DELETE',
    }),
  getAttendancePasskeyOptions: (opts?: { userId?: string; discoverable?: boolean }, kioskToken?: string) =>
    requestJson<{ options: unknown; discoverable?: boolean }>('/api/attendance/verify-passkey/options', {
      method: 'POST',
      headers: kioskToken ? { 'X-Kiosk-Token': kioskToken } : undefined,
      body: JSON.stringify({
        ...(opts?.userId ? { userId: opts.userId } : {}),
        ...(opts?.discoverable ? { discoverable: true } : {}),
      }),
    }),
  verifyAttendancePasskey: (response: unknown, opts?: { autoSignIn?: boolean }) =>
    requestJson<{
      ok: boolean;
      biometricToken: string;
      verifiedUser: {
        id: string;
        username: string;
        displayName: string;
        avatarUrl?: string;
        department: AttendanceDepartment;
        subteam: string;
        className?: string;
        studentCode?: string;
        memberRole?: string;
        deviceName?: string;
        hasActiveShift?: boolean;
        activeShift?: {
          id: string;
          checkInAt: string;
          workMode: AttendanceWorkMode;
          goal: string;
          sessionTitle?: string;
        } | null;
      };
    }>('/api/attendance/verify-passkey/verify', {
      method: 'POST',
      body: JSON.stringify({ response, ...(opts?.autoSignIn ? { autoSignIn: true } : {}) }),
    }),
  attendanceCheckIn: (
    payload: {
      verificationMode?: 'byod' | 'kiosk';
      userId?: string;
      department?: AttendanceDepartment;
      subteam?: string;
      workMode: AttendanceWorkMode;
      sessionId?: string;
      goal: string;
      biometricToken?: string;
      faceDescriptor?: number[];
      livenessPassed?: boolean;
      personalPin?: string;
    },
    kioskToken?: string
  ) =>
    requestJson<{ ok: boolean; record: AttendanceRecordItem }>('/api/attendance/check-in', {
      method: 'POST',
      headers: kioskToken ? { 'X-Kiosk-Token': kioskToken } : undefined,
      body: JSON.stringify(payload),
    }),
  attendanceCheckOut: (
    payload: {
      verificationMode?: 'byod' | 'kiosk';
      userId?: string;
      worklog: string;
      biometricToken?: string;
      faceDescriptor?: number[];
      livenessPassed?: boolean;
      personalPin?: string;
    },
    kioskToken?: string
  ) =>
    requestJson<{ ok: boolean; record: AttendanceRecordItem }>('/api/attendance/check-out', {
      method: 'POST',
      headers: kioskToken ? { 'X-Kiosk-Token': kioskToken } : undefined,
      body: JSON.stringify(payload),
    }),
  attendanceMakeup: (payload: {
    department?: AttendanceDepartment;
    subteam?: string;
    workMode: AttendanceWorkMode;
    sessionId?: string;
    checkInAt: string;
    checkOutAt: string;
    goal: string;
    worklog: string;
    biometricToken?: string;
    faceDescriptor?: number[];
    livenessPassed?: boolean;
  }) =>
    requestJson<{ ok: boolean; record: AttendanceRecordItem }>('/api/attendance/makeup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  unlockAttendanceKiosk: (pin: string) =>
    requestJson<{ ok: boolean; kioskToken: string; faceMatchThreshold: number }>(
      '/api/attendance/kiosk/unlock',
      {
        method: 'POST',
        body: JSON.stringify({ pin }),
      }
    ),
  verifyAttendanceKioskPin: (pin: string) =>
    requestJson<{ ok: boolean }>('/api/attendance/kiosk/verify-pin', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),
  verifyAttendanceKioskMemberPin: (userId: string, personalPin: string, kioskToken?: string) =>
    requestJson<{ ok: boolean }>('/api/attendance/kiosk/verify-member-pin', {
      method: 'POST',
      headers: kioskToken ? { 'X-Kiosk-Token': kioskToken } : undefined,
      body: JSON.stringify({ userId, personalPin }),
    }),
  getAttendanceKioskRoster: (kioskToken?: string) =>
    requestJson<{
      members: KioskMemberItem[];
      sessions: AttendanceSessionItem[];
      faceMatchThreshold: number;
    }>('/api/attendance/kiosk/roster', {
      headers: kioskToken ? { 'X-Kiosk-Token': kioskToken } : undefined,
    }),
  updateAttendanceKioskRecordNote: (
    payload: {
      recordId: string;
      userId: string;
      goal?: string;
      worklog?: string;
    },
    kioskToken?: string
  ) =>
    requestJson<{ ok: boolean; record: AttendanceRecordItem }>('/api/attendance/kiosk/record-note', {
      method: 'POST',
      headers: kioskToken ? { 'X-Kiosk-Token': kioskToken } : undefined,
      body: JSON.stringify(payload),
    }),

  // Attendance Admin
  getAttendanceAdminOverview: (params?: { department?: string; from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params?.department) qs.set('department', params.department);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<AttendanceAdminOverviewResponse>(`/api/attendance/admin/overview${suffix}`);
  },
  createAttendanceSession: (payload: {
    title: string;
    description?: string;
    departmentScope: 'all' | AttendanceDepartment;
    startTime: string;
    endTime: string;
    lateGraceMinutes: number;
  }) =>
    requestJson<{ ok: boolean; session: AttendanceSessionItem }>('/api/attendance/admin/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteAttendanceSession: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/attendance/admin/sessions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  adminAdjustAttendanceRecord: (
    id: string,
    payload: {
      checkInAt?: string;
      checkOutAt?: string | null;
      workMode?: AttendanceWorkMode;
      punctuality?: 'on-time' | 'late' | 'free';
      goal?: string;
      worklog?: string;
      editNote?: string;
    }
  ) =>
    requestJson<{ ok: boolean; record: AttendanceRecordItem }>(
      `/api/attendance/admin/records/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),
  adminDeleteAttendanceRecord: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/attendance/admin/records/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  adminReviewAttendanceFace: (userId: string, action: 'approve' | 'reject' | 'reset') =>
    requestJson<{ ok: boolean; profile: AttendancePublicProfile }>(
      `/api/attendance/admin/face/${encodeURIComponent(userId)}`,
      {
        method: 'POST',
        body: JSON.stringify({ action }),
      }
    ),
  adminDeleteAttendancePasskey: (userId: string, credentialId: string) =>
    requestJson<{ ok: boolean; passkeys: AttendancePasskeyItem[] }>(
      `/api/attendance/admin/passkeys/${encodeURIComponent(userId)}/${encodeURIComponent(credentialId)}`,
      { method: 'DELETE' }
    ),
  adminSyncAttendanceDeadlines: (sheetUrl?: string) =>
    requestJson<AttendanceDeadlinesResponse>('/api/attendance/admin/deadlines/sync', {
      method: 'POST',
      body: JSON.stringify(sheetUrl ? { sheetUrl } : {}),
    }),
  adminUpdateAttendanceConfig: (payload: {
    newKioskPin?: string;
    requireFaceApproval?: boolean;
    faceMatchThreshold?: number;
    defaultGraceMinutes?: number;
    deadlineSheetUrl?: string;
    sheetsExportUrl?: string;
    rotateSheetsToken?: boolean;
  }) =>
    requestJson<{
      ok: boolean;
      config: {
        faceMatchThreshold: number;
        requireFaceApproval: boolean;
        defaultGraceMinutes: number;
        hasCustomKioskPin: boolean;
        kioskPinUpdatedAt?: string;
        deadlineSheetUrl?: string;
        sheetsFeedToken?: string;
        sheetsExportUrl?: string;
      };
    }>('/api/attendance/admin/config', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  adminSyncMembersFromSheet: (sheetUrl?: string) =>
    requestJson<{
      ok: boolean;
      sheetUrl: string;
      membersAdded: number;
      membersUpdated: number;
      mentorsAdded: number;
      mentorsUpdated: number;
      totalMembers: number;
      totalMentors: number;
    }>('/api/attendance/admin/members/sync-sheet', {
      method: 'POST',
      body: JSON.stringify(sheetUrl ? { sheetUrl } : {}),
    }),
  adminAddAttendanceMember: (payload: {
    email: string;
    displayName: string;
    className?: string;
    studentCode?: string;
    department: AttendanceDepartment;
  }) =>
    requestJson<{ ok: boolean; member: AttendanceAllowedMemberItem }>('/api/attendance/admin/members', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateAttendanceMember: (
    id: string,
    payload: {
      email?: string;
      displayName?: string;
      className?: string;
      studentCode?: string;
      department?: AttendanceDepartment;
      enabled?: boolean;
    }
  ) =>
    requestJson<{ ok: boolean; member: AttendanceAllowedMemberItem }>(
      `/api/attendance/admin/members/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),
  adminDeleteAttendanceMember: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/attendance/admin/members/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Team Management (/api/team/*)
  getTeamBootstrap: (weekStart?: string) => {
    const q = weekStart ? `?weekStart=${encodeURIComponent(weekStart)}` : '';
    return requestJson<TeamBootstrapResponse>(`/api/team/bootstrap${q}`);
  },
  upsertTeamScheduleSlot: (payload: {
    date: string;
    slotKey: TeamSlotKey;
    enabled: boolean;
    startTime: string;
    endTime: string;
    title?: string;
    note?: string;
    departmentScope: TeamDepartmentScope;
  }) =>
    requestJson<{ ok: boolean; slot: TeamScheduleSlot; weeklyStats: TeamWeeklyStats }>(
      '/api/team/schedule/slot',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),
  updateTeamSlotTemplates: (payload: {
    weekStart: string;
    slotTemplates?: TeamSlotTemplate[];
    resetDefault?: boolean;
  }) =>
    requestJson<{
      ok: boolean;
      slotTemplates: TeamSlotTemplate[];
      weekStart: string;
      slots: TeamScheduleSlot[];
      weeklyStats: TeamWeeklyStats;
    }>('/api/team/schedule/templates', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  bulkUpdateTeamWeekSchedule: (payload: {
    weekStart: string;
    action: 'copy-prev-week' | 'quick-open' | 'clear-week' | 'set-slots';
    dayOffsets?: number[];
    slotKeys?: TeamSlotKey[];
    slotIds?: string[];
    enabled?: boolean;
    departmentScope?: TeamDepartmentScope;
    title?: string;
  }) =>
    requestJson<{
      ok: boolean;
      updatedCount: number;
      weekStart: string;
      slots: TeamScheduleSlot[];
      weeklyStats: TeamWeeklyStats;
    }>('/api/team/schedule/week/bulk', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  pickTeamScheduleSlot: (slotId: string, payload: { action: 'pick' | 'unpick'; note?: string }) =>
    requestJson<{ ok: boolean; slot: TeamScheduleSlot; weeklyStats: TeamWeeklyStats }>(
      `/api/team/schedule/slot/${encodeURIComponent(slotId)}/pick`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  saveTeamSlotAttendance: (
    slotId: string,
    entries: Array<{
      memberKey: string;
      displayName?: string;
      department?: TeamParticipantDepartment;
      status: TeamSlotAttendanceStatus | null;
      note?: string;
    }>
  ) =>
    requestJson<{ ok: boolean; slot: TeamScheduleSlot; weeklyStats: TeamWeeklyStats }>(
      `/api/team/schedule/slot/${encodeURIComponent(slotId)}/attendance`,
      {
        method: 'PUT',
        body: JSON.stringify({ entries }),
      }
    ),
  createTeamTask: (payload: {
    title: string;
    description: string;
    department: TeamDepartmentScope;
    assigneeKeys: string[];
    dueDate?: string;
    priority: TeamTaskPriority;
  }) =>
    requestJson<{ ok: boolean; task: TeamTask }>('/api/team/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTeamTask: (
    taskId: string,
    payload: {
      title?: string;
      description?: string;
      department?: TeamDepartmentScope;
      assigneeKeys?: string[];
      dueDate?: string | null;
      priority?: TeamTaskPriority;
      status?: TeamTaskStatus;
    }
  ) =>
    requestJson<{ ok: boolean; task: TeamTask }>(`/api/team/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteTeamTask: (taskId: string) =>
    requestJson<{ ok: boolean }>(`/api/team/tasks/${encodeURIComponent(taskId)}`, {
      method: 'DELETE',
    }),
  submitTeamTaskReport: (
    taskId: string,
    payload: {
      summary: string;
      proofUrl?: string;
      markStatus?: 'in_progress' | 'completed';
      requestFeedback?: boolean;
    }
  ) =>
    requestJson<{ ok: boolean; task: TeamTask }>(
      `/api/team/tasks/${encodeURIComponent(taskId)}/report`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  getWeeklyMentorTaskSummary: (weekStart?: string) => {
    const qs = weekStart ? `?weekStart=${encodeURIComponent(weekStart)}` : '';
    return requestJson<{
      ok: boolean;
      summary: WeeklyMentorTaskSummary;
      emailConfigured: boolean;
    }>(`/api/team/tasks/weekly-summary${qs}`);
  },
  sendWeeklyMentorTaskSummary: (payload?: { weekStart?: string; sendEmail?: boolean }) =>
    requestJson<{
      ok: boolean;
      summary: WeeklyMentorTaskSummary;
      notifiedCount: number;
      emailSent: number;
      emailFailed: number;
      emailConfigured: boolean;
    }>('/api/team/tasks/weekly-summary/send', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),
  updateTeamTaskStatus: (taskId: string, status: 'todo' | 'in_progress' | 'completed') =>
    requestJson<{ ok: boolean; task: TeamTask }>(
      `/api/team/tasks/${encodeURIComponent(taskId)}/status`,
      {
        method: 'POST',
        body: JSON.stringify({ status }),
      }
    ),
  requestTeamTaskFeedback: (taskId: string, message: string) =>
    requestJson<{ ok: boolean; task: TeamTask }>(
      `/api/team/tasks/${encodeURIComponent(taskId)}/feedback-request`,
      {
        method: 'POST',
        body: JSON.stringify({ message }),
      }
    ),
  replyTeamTaskFeedback: (
    taskId: string,
    payload: { message: string; decision?: 'comment' | 'approve' | 'request_changes' }
  ) =>
    requestJson<{ ok: boolean; task: TeamTask }>(
      `/api/team/tasks/${encodeURIComponent(taskId)}/feedback`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  markTeamNotificationsRead: (payload: { id?: string; all?: boolean }) =>
    requestJson<{ ok: boolean; unreadCount: number }>('/api/team/notifications/read', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  addTeamMentor: (payload: { email: string; displayName: string; specialty?: string }) =>
    requestJson<{ ok: boolean; mentor: TeamMentorItem }>('/api/team/mentors', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTeamMentor: (
    mentorId: string,
    payload: { displayName?: string; specialty?: string; enabled?: boolean }
  ) =>
    requestJson<{ ok: boolean; mentor: TeamMentorItem }>(
      `/api/team/mentors/${encodeURIComponent(mentorId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),
  deleteTeamMentor: (mentorId: string) =>
    requestJson<{ ok: boolean }>(`/api/team/mentors/${encodeURIComponent(mentorId)}`, {
      method: 'DELETE',
    }),

  // Deadline Reminder Bot (/api/team/reminders/*)
  getTeamReminderConfig: () =>
    requestJson<ReminderConfigResponse>('/api/team/reminders/config'),
  updateTeamReminderConfig: (payload: {
    enabled?: boolean;
    gmailEnabled?: boolean;
    zaloEnabled?: boolean;
    zaloDmEnabled?: boolean;
    zaloGroupEnabled?: boolean;
    zaloGroupId?: string;
    zaloMode?: ReminderZaloMode;
    zaloWebhookUrl?: string;
    zaloWebhookSecret?: string;
    clearZaloWebhookSecret?: boolean;
    zaloOaAccessToken?: string;
    clearZaloOaToken?: boolean;
    zaloUserIdByMemberId?: Record<string, string>;
    daysBefore?: number;
    sendHourVn?: number;
    sendMinuteVn?: number;
    includeTeamTasks?: boolean;
    includeSheetDeadlines?: boolean;
  }) =>
    requestJson<{ ok: boolean; config: PublicReminderBotConfig }>('/api/team/reminders/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getTeamReminderPreview: (forceSheet = false) =>
    requestJson<ReminderPreviewResponse>(
      `/api/team/reminders/preview${forceSheet ? '?forceSheet=1' : ''}`
    ),
  sendTeamReminders: (payload: {
    channels?: ReminderChannel[];
    memberId?: string;
    target?: 'all' | 'group';
    customMessageText?: string;
    force?: boolean;
    forceSheet?: boolean;
  }) =>
    requestJson<ReminderSendResponse>('/api/team/reminders/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getZaloDirectory: () =>
    requestJson<ZaloDirectoryResponse>('/api/team/reminders/zalo-directory'),
  sendZaloDirectMessage: (payload: {
    targetId: string;
    targetName?: string;
    messageText: string;
    extraMentions?: Array<{ uid: string; displayName: string }>;
  }) =>
    requestJson<ZaloDirectSendResponse>('/api/team/reminders/zalo-direct', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export interface OwnerOverviewResponse {
  ownerEmail: string;
  ownerEmails: string[];
  storageMode: 'kv' | 'file';
  timestamp: string;
  stats: {
    visitors: number;
    usersCount: number;
    adminsCount: number;
    postsCount: number;
    chatCount: number;
    contactsCount: number;
    dmCount: number;
    gameScoresCount: number;
  };
  users: Array<CommunityUser & { createdAt: string }>;
  posts: Array<{
    id: string;
    section: string;
    title: string;
    body: string;
    author: string;
    authorHandle: string;
    votes: number;
    commentsCount: number;
    createdAt: string;
  }>;
  contacts: Array<{
    id: string;
    name: string;
    email: string;
    message: string;
    createdAt: string;
  }>;
  chat: Array<{
    id: string;
    author: string;
    body: string;
    createdAt: string;
  }>;
  activityLog: Array<{
    id: string;
    actorId: string;
    type: string;
    summary: string;
    createdAt: string;
  }>;
  siteConfig?: SiteConfig;
}
