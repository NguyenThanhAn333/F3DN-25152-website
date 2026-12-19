export type TeamMemberRole = 'owner' | 'admin' | 'mentor' | 'member';
export type TeamSlotKey = string;

export interface TeamSlotTemplate {
  key: TeamSlotKey;
  labelVi: string;
  labelEn: string;
  startTime: string;
  endTime: string;
}
export type TeamDepartmentScope = 'all' | 'tech' | 'non-tech';
export type TeamParticipantDepartment = 'tech' | 'non-tech' | 'mentor';
export type TeamSlotAttendanceStatus = 'present' | 'late' | 'excused' | 'absent';
export type TeamTaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TeamTaskStatus =
  | 'todo'
  | 'in_progress'
  | 'review_requested'
  | 'changes_requested'
  | 'completed';

export type TeamNotificationType =
  | 'task_assigned'
  | 'task_report'
  | 'feedback_requested'
  | 'feedback_replied'
  | 'task_approved'
  | 'task_changes_requested'
  | 'task_completed'
  | 'weekly_mentor_digest';

export interface TeamIdentity {
  userId: string;
  username: string;
  displayName: string;
  teamRole: TeamMemberRole;
  canManage: boolean;
  canManageMentors: boolean;
  memberKey: string;
  department: TeamParticipantDepartment;
  className?: string;
  studentCode?: string;
}

export interface TeamRosterItem {
  memberKey: string;
  userId?: string;
  displayName: string;
  department: TeamParticipantDepartment;
  teamRole: TeamMemberRole;
  className?: string;
  studentCode?: string;
  specialty?: string;
}

export interface TeamMentorItem {
  id: string;
  displayName: string;
  specialty?: string;
  enabled: boolean;
  email?: string;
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
  id: string;
  weekStart: string;
  date: string;
  slotKey: TeamSlotKey;
  enabled: boolean;
  startTime: string;
  endTime: string;
  title?: string;
  note?: string;
  departmentScope: TeamDepartmentScope;
  signups: TeamSlotSignup[];
  attendance: Record<string, TeamSlotAttendanceEntry>;
  updatedBy?: string;
  updatedAt: string;
}

export interface TeamMemberWeeklyStat {
  memberKey: string;
  displayName: string;
  department: TeamParticipantDepartment;
  teamRole: TeamMemberRole;
  signedUp: number;
  present: number;
  late: number;
  excused: number;
  absent: number;
  unmarked: number;
}

export interface TeamDepartmentWeeklyAgg {
  members: number;
  signedUp: number;
  present: number;
  late: number;
  excused: number;
  absent: number;
  unmarked: number;
}

export interface TeamWeeklyStats {
  overall: {
    openSlots: number;
    totalSignups: number;
    present: number;
    late: number;
    excused: number;
    absent: number;
    unmarked: number;
  };
  byDepartment: {
    tech: TeamDepartmentWeeklyAgg;
    'non-tech': TeamDepartmentWeeklyAgg;
    mentor: TeamDepartmentWeeklyAgg;
  };
  byMember: TeamMemberWeeklyStat[];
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

export interface WeeklyMentorMemberTaskItem {
  id: string;
  date: string;
  dateDisplay: string;
  title: string;
  status: TeamTaskStatus;
  completed: boolean;
  feedbackRequested: boolean;
  latestProofUrl?: string;
}

export interface WeeklyMentorMemberSummary {
  memberKey: string;
  displayName: string;
  department: TeamParticipantDepartment;
  className?: string;
  totalTasks: number;
  incompleteCount: number;
  completedCount: number;
  tasks: WeeklyMentorMemberTaskItem[];
}

export interface WeeklyMentorTaskSummary {
  weekStart: string;
  weekEnd: string;
  totalTasks: number;
  totalIncomplete: number;
  totalCompleted: number;
  members: WeeklyMentorMemberSummary[];
  summaryText: string;
  lastSentWeek?: string;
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
  dueDate?: string;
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

export interface TeamBootstrapResponse {
  me: TeamIdentity;
  today: string;
  weekStart: string;
  weekDays: string[];
  slotTemplates?: TeamSlotTemplate[];
  slots: TeamScheduleSlot[];
  weeklyStats: TeamWeeklyStats;
  roster: TeamRosterItem[];
  mentors: TeamMentorItem[];
  tasks: TeamTask[];
  notifications: TeamNotification[];
  unreadCount: number;
}

export const DEFAULT_TEAM_SLOT_TEMPLATES: TeamSlotTemplate[] = [
  { key: 'morning', labelVi: 'Ca Sáng', labelEn: 'Morning Shift', startTime: '07:30', endTime: '11:45' },
  { key: 'noon', labelVi: 'Ca Trưa', labelEn: 'Midday Shift', startTime: '11:45', endTime: '13:35' },
  { key: 'afternoon', labelVi: 'Ca Chiều 1', labelEn: 'Afternoon Shift 1', startTime: '13:35', endTime: '16:05' },
  { key: 'afternoon2', labelVi: 'Ca Chiều 2', labelEn: 'Afternoon Shift 2', startTime: '16:15', endTime: '17:30' },
  { key: 'evening', labelVi: 'Ca Tối', labelEn: 'Evening Shift', startTime: '19:00', endTime: '21:30' },
];

export const TEAM_SLOT_META: Record<
  string,
  {
    labelVi: string;
    labelEn: string;
    defaultStart: string;
    defaultEnd: string;
  }
> = {
  morning: { labelVi: 'Ca Sáng', labelEn: 'Morning Shift', defaultStart: '07:30', defaultEnd: '11:45' },
  noon: { labelVi: 'Ca Trưa', labelEn: 'Midday Shift', defaultStart: '11:45', defaultEnd: '13:35' },
  afternoon: { labelVi: 'Ca Chiều 1', labelEn: 'Afternoon Shift 1', defaultStart: '13:35', defaultEnd: '16:05' },
  afternoon2: { labelVi: 'Ca Chiều 2', labelEn: 'Afternoon Shift 2', defaultStart: '16:15', defaultEnd: '17:30' },
  evening: { labelVi: 'Ca Tối', labelEn: 'Evening Shift', defaultStart: '19:00', defaultEnd: '21:30' },
};

export function getTeamRoleLabel(role: TeamMemberRole, isVi: boolean): string {
  if (role === 'owner') return 'Owner';
  if (role === 'admin') return 'Admin';
  if (role === 'mentor') return 'Mentor';
  return isVi ? 'Thành viên' : 'Member';
}

export function getDeptScopeLabel(scope: TeamDepartmentScope, isVi: boolean): string {
  if (scope === 'tech') return isVi ? 'Ban Tech' : 'Tech';
  if (scope === 'non-tech') return isVi ? 'Ban Non-Tech' : 'Non-Tech';
  return isVi ? 'Toàn đội' : 'All Team';
}

export function getParticipantDeptLabel(dept: TeamParticipantDepartment, isVi: boolean): string {
  if (dept === 'mentor') return 'Mentor';
  if (dept === 'non-tech') return isVi ? 'Non-Tech' : 'Non-Tech';
  return isVi ? 'Tech' : 'Tech';
}

export type ReminderZaloMode = 'webhook' | 'oa';
export type ReminderChannel = 'gmail' | 'zalo';
export type ReminderDeliveryStatus = 'sent' | 'failed' | 'skipped';

export interface PublicReminderBotConfig {
  enabled: boolean;
  gmailEnabled: boolean;
  zaloEnabled: boolean;
  zaloDmEnabled: boolean;
  zaloGroupEnabled: boolean;
  zaloGroupId: string;
  zaloMode: ReminderZaloMode;
  zaloWebhookUrl: string;
  hasZaloWebhookSecret: boolean;
  zaloWebhookSecretPreview: string;
  hasZaloOaToken: boolean;
  zaloOaTokenPreview: string;
  zaloUserIdByMemberId: Record<string, string>;
  daysBefore: number;
  sendHourVn: number;
  sendMinuteVn: number;
  includeTeamTasks: boolean;
  includeSheetDeadlines: boolean;
  lastRunAt?: string;
  lastAutoRunDateVn?: string;
}

export interface ReminderBotMemberRow {
  id: string;
  displayName: string;
  email: string;
  className: string;
  studentCode: string;
  department: 'tech' | 'non-tech';
  zaloUserId: string;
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

export interface ReminderConfigResponse {
  ok: boolean;
  config: PublicReminderBotConfig;
  mailConfigured: boolean;
  cronConfigured: boolean;
  members: ReminderBotMemberRow[];
  logs: ReminderDeliveryLog[];
}

export interface ReminderDigestItem {
  id: string;
  source: 'team-task' | 'sheet-deadline';
  category?: 'task' | 'photo-duty';
  code?: string;
  title: string;
  dueDate: string;
  dueDateDisplay: string;
  daysLeft: number;
  urgency: 'overdue' | 'today' | 'upcoming';
  priority?: string;
  statusLabel: string;
  sourceTab?: string;
  docUrl?: string;
}

export interface MemberReminderDigest {
  member: {
    id: string;
    displayName: string;
    email: string;
    className: string;
    studentCode: string;
    department: 'tech' | 'non-tech';
    zaloUserId: string;
  };
  dateKey: string;
  fingerprint: string;
  summary: {
    total: number;
    overdue: number;
    today: number;
    upcoming: number;
  };
  items: ReminderDigestItem[];
  messageText: string;
  alreadySentToday: {
    gmail: boolean;
    zalo: boolean;
  };
}

export interface ZaloGroupMention {
  uid: string;
  pos: number;
  len: number;
  displayName: string;
}

export interface GroupReminderPreview {
  messageText: string;
  mentions: ZaloGroupMention[];
  memberCount: number;
  summary: {
    membersWithDeadlines: number;
    totalItems: number;
    overdue: number;
    today: number;
    upcoming: number;
  };
}

export interface ReminderPreviewResponse {
  ok: boolean;
  dateKey: string;
  daysBefore: number;
  sheetSync: {
    enabled: boolean;
    ok: boolean;
    fetchedAt?: string;
    itemCount: number;
    error?: string;
    errorCode?: string;
  };
  mailConfigured: boolean;
  summary: {
    membersWithDeadlines: number;
    totalItems: number;
    overdue: number;
    today: number;
    upcoming: number;
  };
  groupPreview: GroupReminderPreview;
  digests: MemberReminderDigest[];
}

export interface ReminderSendResponse {
  ok: boolean;
  dateKey: string;
  lastRunAt?: string;
  skipped?: boolean;
  reason?: string;
  summary: {
    targetedMembers: number;
    sent: number;
    failed: number;
    skipped: number;
  };
  results: Array<{
    memberId: string;
    memberName: string;
    channel: ReminderChannel;
    status: ReminderDeliveryStatus;
    itemCount: number;
    provider?: string;
    error?: string;
  }>;
  logs: ReminderDeliveryLog[];
}

export interface ZaloDirectoryFriend {
  name: string;
  userId: string;
}

export interface ZaloDirectoryGroup {
  name: string;
  groupId: string;
}

export interface ZaloDirectoryResponse {
  ok: boolean;
  friends: ZaloDirectoryFriend[];
  groups: ZaloDirectoryGroup[];
}

export interface ZaloDirectSendResponse {
  ok: boolean;
  sent: boolean;
  targetId: string;
  targetName: string;
  isGroup: boolean;
  mentionsCount: number;
  mentions: ZaloGroupMention[];
  provider?: string;
  error?: string;
  log?: ReminderDeliveryLog;
  logs: ReminderDeliveryLog[];
}
