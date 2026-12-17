export type TeamMemberRole = 'owner' | 'admin' | 'mentor' | 'member';
export type TeamSlotKey = 'noon' | 'afternoon' | 'evening';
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
  | 'task_completed';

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
  slots: TeamScheduleSlot[];
  weeklyStats: TeamWeeklyStats;
  roster: TeamRosterItem[];
  mentors: TeamMentorItem[];
  tasks: TeamTask[];
  notifications: TeamNotification[];
  unreadCount: number;
}

export const TEAM_SLOT_META: Record<
  TeamSlotKey,
  {
    labelVi: string;
    labelEn: string;
    defaultStart: string;
    defaultEnd: string;
  }
> = {
  noon: { labelVi: 'Ca Trưa', labelEn: 'Noon', defaultStart: '11:30', defaultEnd: '13:30' },
  afternoon: { labelVi: 'Ca Chiều', labelEn: 'Afternoon', defaultStart: '14:00', defaultEnd: '17:30' },
  evening: { labelVi: 'Ca Tối', labelEn: 'Evening', defaultStart: '18:30', defaultEnd: '21:30' },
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
