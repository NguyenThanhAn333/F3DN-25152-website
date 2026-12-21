export interface StoredPasskey {
  id: string;
  publicKey: string;
  counter: number;
  transports?: string[];
  deviceName: string;
  createdAt: string;
}

export interface DbUser {
  id: string;
  uid: string;
  username: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
  googleSub?: string;
  role: 'member' | 'admin';
  bio: string;
  passwordHash: string;
  passwordSalt: string;
  passkeys?: StoredPasskey[];
  followedHandles: string[];
  usernameChangedAt?: string;
  displayNameChangedAt?: string;
  interests?: string[];
  websiteUrl?: string;
  showRecentViews?: boolean;
  isPrivateProfile?: boolean;
  totpEnabled?: boolean;
  totpSecret?: string;
  totpPendingSecret?: string;
  totpBackupCodeHashes?: string[];
  totpEnabledAt?: string;
  preferences?: {
    lang?: 'Vietnamese' | 'English';
    theme?: 'dark' | 'light';
  };
  createdAt: string;
  updatedAt: string;
}

export interface PublicUser {
  id: string;
  uid?: string;
  username: string;
  email?: string;
  displayName: string;
  avatarUrl?: string;
  role: 'member' | 'guest' | 'admin';
  isOwner?: boolean;
  passkeysCount?: number;
  bio?: string;
  usernameChangedAt?: string;
  displayNameChangedAt?: string;
  interests?: string[];
  websiteUrl?: string;
  showRecentViews?: boolean;
  isPrivateProfile?: boolean;
  totpEnabled?: boolean;
  totpEnabledAt?: string;
  totpBackupCodesLeft?: number;
}

export interface CommunityComment {
  id: string;
  parentId?: string;
  author: string;
  authorId?: string;
  body: string;
  createdAt: string;
}

export type ThreadSection = 'qa' | 'general' | 'admin-share';

export interface PostCodeSnippet {
  lang: string;
  code: string;
}

export interface StoredCommunityPost {
  id: string;
  section?: ThreadSection;
  title: string;
  body: string;
  author: string;
  authorHandle: string;
  authorId?: string;
  tags: string[];
  attachments?: ChatAttachment[];
  codeSnippet?: PostCodeSnippet;
  activityType?: 'photo' | 'code' | 'activity';
  votes: number;
  votedBy: string[];
  bookmarkedBy: string[];
  repostedBy: string[];
  reactions: Record<string, number>;
  reactedBy?: Record<string, string[]>;
  comments: CommunityComment[];
  createdAt: string;
}

export interface ClientCommunityPost {
  id: string;
  section: ThreadSection;
  title: string;
  body: string;
  author: string;
  authorHandle: string;
  authorAvatar?: string;
  tags: string[];
  attachments?: ChatAttachment[];
  codeSnippet?: PostCodeSnippet;
  activityType?: 'photo' | 'code' | 'activity';
  votes: number;
  voted: boolean;
  bookmarked: boolean;
  reposted: boolean;
  reactions: Record<string, number>;
  comments: CommunityComment[];
  createdAt: string;
}

export interface ChatAttachment {
  name: string;
  size: number;
  ext: string;
  previewUrl?: string;
}

export interface StoredChatMessage {
  id: string;
  author: string;
  authorId?: string;
  body: string;
  attachments?: ChatAttachment[];
  createdAt: string;
}

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  message: string;
  ip?: string;
  createdAt: string;
}

export interface GameScoreEntry {
  id: string;
  playerName: string;
  playerHandle: string;
  mode: 'quiz' | 'match' | 'blast';
  score: number;
  accuracy?: number;
  durationSec?: number;
  createdAt: string;
}

export interface GamesProgressPayload {
  knownIds: string[];
  learningIds: string[];
  bestQuizScore: number;
  bestQuizAccuracy: number;
  bestMatchTimes: Record<string, number>;
  bestBlastScore: number;
  totalSessions: number;
  updatedAt?: string;
}

export interface StoredAiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  meta?: {
    source?: 'online' | 'offline';
    model?: string;
    citations?: Array<{ id: string; title: string; category: string }>;
    thoughts?: string[];
    elapsedMs?: number;
    stopped?: boolean;
  };
}

export interface ActivityEvent {
  id: string;
  actorId: string;
  type: 'like' | 'unlike' | 'bookmark' | 'unbookmark' | 'repost' | 'unrepost' | 'reaction' | 'comment' | 'post' | 'follow' | 'unfollow' | 'chat' | 'owner' | 'security' | 'attendance' | 'team';
  targetId?: string;
  summary: string;
  createdAt: string;
}

export interface StoredDirectMessage {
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
  sticker?: {
    id: string;
    label: string;
  };
  gifUrl?: string;
  voice?: {
    duration: string;
    bars: number[];
  };
  readByRecipient: boolean;
  createdAt: string;
}

export interface CustomGalleryImage {
  id: string;
  categoryId: string;
  url: string;
  descriptionVi: string;
  descriptionEn: string;
  createdAt: string;
}

export interface SiteContentOverrides {
  heroBadge?: string;
  heroCtaPrimary?: string;
  heroCtaSecondary?: string;
  aboutHeading?: string;
  aboutIntro?: string;
  achievementsHeading?: string;
  contactTitle?: string;
  contactEmail?: string;
  contactAddress?: string;
  footerNote?: string;
}

export interface CustomTeamMember {
  id: string;
  name: string;
  role: string;
  avatarUrl?: string;
  bio?: string;
  group?: 'leader' | 'member';
}

export interface GroupChatMessage {
  id: string;
  roomId: string;
  author: string;
  authorHandle: string;
  authorAvatar?: string;
  body: string;
  createdAt: string;
}

export interface GroupChatRoom {
  id: string;
  name: string;
  description: string;
  createdBy: string;
  memberHandles: string[];
  videoRoomSlug: string;
  messages: GroupChatMessage[];
  createdAt: string;
}

export interface ScrimmageEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  location: string;
  type: 'scrimmage' | 'outreach' | 'workshop';
  description: string;
  rsvpHandles: string[];
  videoRoomSlug?: string;
  createdAt: string;
}

export interface SiteConfig {
  simEnabled: boolean;
  simUrl: string;
  overrides: {
    Vietnamese: SiteContentOverrides;
    English: SiteContentOverrides;
  };
  customImages: CustomGalleryImage[];
  hiddenImageFiles: string[];
  teamMembers?: CustomTeamMember[];
  updatedAt?: string;
}

export interface EmailOtpRecord {
  email: string;
  purpose: 'reset' | 'login';
  codeHash: string;
  expiresAt: number;
  attempts: number;
  createdAt: number;
}

export type AttendanceDepartment = 'tech' | 'non-tech';
export type AttendanceWorkMode = 'lab' | 'online';
export type AttendancePunctuality = 'on-time' | 'late' | 'free';
export type AttendanceFaceStatus = 'none' | 'pending' | 'approved' | 'rejected';
export type AttendanceAuthMethod = 'passkey' | 'face' | 'kiosk-face' | 'kiosk-pin' | 'account';

export interface AttendanceMemberProfile {
  userId: string;
  department: AttendanceDepartment;
  subteam: string;
  className?: string;
  studentCode?: string;
  memberRole?: string;
  faceDescriptor?: number[];
  faceStatus: AttendanceFaceStatus;
  faceEnrolledAt?: string;
  faceReviewedAt?: string;
  faceReviewedBy?: string;
  kioskPinHash?: string;
  updatedAt: string;
}

export interface AttendanceSession {
  id: string;
  title: string;
  description?: string;
  departmentScope: 'all' | AttendanceDepartment;
  startTime: string;
  endTime: string;
  lateGraceMinutes: number;
  createdBy: string;
  createdAt: string;
  archived?: boolean;
}

export interface AttendanceEditEntry {
  editedAt: string;
  editedBy: string;
  note: string;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  department: AttendanceDepartment;
  subteam: string;
  workMode: AttendanceWorkMode;
  sessionId?: string;
  sessionTitle?: string;
  punctuality: AttendancePunctuality;
  lateMinutes?: number;
  checkInAt: string;
  checkOutAt?: string;
  durationMinutes?: number;
  goal: string;
  worklog?: string;
  authMethods: AttendanceAuthMethod[];
  verificationMode: 'byod' | 'kiosk';
  faceDistance?: number;
  livenessPassed?: boolean;
  status: 'active' | 'completed' | 'adjusted';
  isMakeup?: boolean;
  editHistory?: AttendanceEditEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceConfig {
  kioskPinHash: string;
  kioskPinUpdatedAt?: string;
  hasCustomKioskPin?: boolean;
  requireFaceApproval: boolean;
  faceMatchThreshold: number;
  defaultGraceMinutes: number;
  deadlineSheetUrl?: string;
  sheetsFeedToken?: string;
  sheetsExportUrl?: string;
}

export type AttendanceSetupMissingItem = 'profile' | 'face' | 'passkey';

export interface AttendanceSetupStatus {
  isComplete: boolean;
  hasProfile: boolean;
  hasFace: boolean;
  facePendingApproval: boolean;
  faceRejected: boolean;
  hasPasskey: boolean;
  missing: AttendanceSetupMissingItem[];
}

export type AttendanceDeadlineStatus = 'overdue' | 'today' | 'upcoming' | 'completed';
export type AttendanceDeadlineCategory = 'task' | 'photo-duty';

export interface AttendanceDeadlineItem {
  id: string;
  code?: string;
  title: string;
  category: AttendanceDeadlineCategory;
  assignee: string;
  department: 'all' | AttendanceDepartment;
  priority?: string;
  assignedDate?: string;
  dueDate: string; // YYYY-MM-DD
  dueDateDisplay: string; // DD/MM/YYYY
  dayOfWeek?: string;
  rawStatus: string;
  status: AttendanceDeadlineStatus;
  daysLeft: number | null;
  isDueSoon: boolean;
  progress?: number;
  notes?: string;
  docUrl?: string;
  sourceTab: string;
  submittedMembers?: string[];
  pendingMembers?: string[];
}

export interface AttendanceAllowedMember {
  id: string;
  email: string;
  displayName: string;
  className: string;
  studentCode: string;
  department: AttendanceDepartment;
  enabled: boolean;
  addedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceState {
  allowedMembers: AttendanceAllowedMember[];
  profilesByUserId: Record<string, AttendanceMemberProfile>;
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
  config: AttendanceConfig;
}

export type TeamMemberRole = 'owner' | 'admin' | 'mentor' | 'member';
export type TeamSlotKey = string;

export interface TeamSlotTemplate {
  key: TeamSlotKey;
  labelVi: string;
  labelEn: string;
  startTime: string;
  endTime: string;
}
export type TeamDepartmentScope = 'all' | AttendanceDepartment;
export type TeamParticipantDepartment = AttendanceDepartment | 'mentor';
export type TeamSlotAttendanceStatus = 'present' | 'late' | 'excused' | 'absent';
export type TeamTaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TeamTaskStatus = 'todo' | 'in_progress' | 'review_requested' | 'changes_requested' | 'completed';
export type TeamNotificationType =
  | 'task_assigned'
  | 'task_report'
  | 'feedback_requested'
  | 'feedback_replied'
  | 'task_approved'
  | 'task_changes_requested'
  | 'task_completed'
  | 'weekly_mentor_digest';

export interface TeamMentor {
  id: string;
  email: string;
  displayName: string;
  specialty?: string;
  enabled: boolean;
  addedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TeamSlotSignup {
  memberKey: string;
  userId?: string;
  displayName: string;
  department: TeamParticipantDepartment;
  note?: string;
  pickedAt: string;
}

export interface TeamSlotAttendanceEntry {
  memberKey: string;
  userId?: string;
  displayName: string;
  department: TeamParticipantDepartment;
  status: TeamSlotAttendanceStatus;
  note?: string;
  wasSignedUp: boolean;
  markedBy: string;
  markedAt: string;
}

export interface TeamScheduleSlot {
  id: string; // `${date}_${slotKey}`
  weekStart: string; // YYYY-MM-DD (Monday)
  date: string; // YYYY-MM-DD
  slotKey: TeamSlotKey;
  enabled: boolean;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  title?: string;
  note?: string;
  departmentScope: TeamDepartmentScope;
  signups: TeamSlotSignup[];
  attendance: Record<string, TeamSlotAttendanceEntry>;
  updatedBy?: string;
  updatedAt: string;
}

export interface TeamTaskAssignee {
  memberKey: string;
  userId?: string;
  displayName: string;
  department: TeamParticipantDepartment;
}

export interface TeamTaskReport {
  id: string;
  authorKey: string;
  authorName: string;
  summary: string;
  proofUrl?: string;
  createdAt: string;
}

export interface TeamTaskFeedbackEntry {
  id: string;
  kind: 'request' | 'feedback' | 'approve' | 'request_changes';
  authorKey: string;
  authorName: string;
  authorRole: TeamMemberRole;
  message: string;
  createdAt: string;
}

export interface TeamTask {
  id: string;
  title: string;
  description: string;
  department: TeamDepartmentScope;
  assignees: TeamTaskAssignee[];
  dueDate?: string; // YYYY-MM-DD
  priority: TeamTaskPriority;
  status: TeamTaskStatus;
  feedbackRequested: boolean;
  reports: TeamTaskReport[];
  feedbackThread: TeamTaskFeedbackEntry[];
  completedAt?: string;
  completedBy?: string;
  approvedAt?: string;
  approvedBy?: string;
  createdByKey: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface TeamNotification {
  id: string;
  recipientKey: string;
  type: TeamNotificationType;
  taskId?: string;
  title: string;
  message: string;
  actorName: string;
  read: boolean;
  createdAt: string;
}

export type ReminderZaloMode = 'webhook' | 'oa';
export type ReminderChannel = 'gmail' | 'zalo';
export type ReminderDeliveryStatus = 'sent' | 'failed' | 'skipped';

export interface ReminderBotConfig {
  enabled: boolean;
  gmailEnabled: boolean;
  zaloEnabled: boolean;
  zaloDmEnabled: boolean;
  zaloGroupEnabled: boolean;
  zaloGroupId: string;
  zaloMode: ReminderZaloMode;
  zaloWebhookUrl: string;
  zaloWebhookSecret: string;
  zaloOaAccessToken: string;
  zaloUserIdByMemberId: Record<string, string>;
  daysBefore: number;
  sendHourVn: number;
  sendMinuteVn: number;
  includeTeamTasks: boolean;
  includeSheetDeadlines: boolean;
  lastRunAt?: string;
  lastAutoRunDateVn?: string;
}

export interface ReminderDeliveryLog {
  id: string;
  dateKey: string;
  memberId: string;
  memberName: string;
  memberEmail: string;
  channel: ReminderChannel;
  status: ReminderDeliveryStatus;
  itemCount: number;
  fingerprint: string;
  provider?: string;
  error?: string;
  triggeredBy: 'cron' | 'manual' | 'scheduler';
  sentAt: string;
}

export interface TeamManagementState {
  mentors: TeamMentor[];
  slotTemplates?: TeamSlotTemplate[];
  scheduleSlots: Record<string, TeamScheduleSlot>;
  tasks: TeamTask[];
  notifications: TeamNotification[];
  reminderBot?: ReminderBotConfig;
  reminderLogs?: ReminderDeliveryLog[];
  lastWeeklyMentorDigestWeek?: string;
}

export interface DatabaseState {
  visitors: number;
  nextUidSeq?: number;
  users: DbUser[];
  posts: StoredCommunityPost[];
  chat: StoredChatMessage[];
  directMessages?: StoredDirectMessage[];
  contacts: ContactSubmission[];
  gameScores: GameScoreEntry[];
  gameProgressByUser: Record<string, GamesProgressPayload>;
  aiHistoryByActor: Record<string, StoredAiMessage[]>;
  activityLog: ActivityEvent[];
  siteConfig?: SiteConfig;
  groupRooms?: GroupChatRoom[];
  scrimmageEvents?: ScrimmageEvent[];
  emailOtps?: EmailOtpRecord[];
  attendance?: AttendanceState;
  teamManagement?: TeamManagementState;
}
