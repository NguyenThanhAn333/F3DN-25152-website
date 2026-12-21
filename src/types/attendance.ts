export type AttendanceDepartment = 'tech' | 'non-tech';
export type AttendanceWorkMode = 'lab' | 'online';
export type AttendancePunctuality = 'on-time' | 'late' | 'free';
export type AttendanceFaceStatus = 'none' | 'pending' | 'approved' | 'rejected';
export type AttendanceAuthMethod = 'passkey' | 'face' | 'kiosk-face' | 'kiosk-pin' | 'account';

export interface SubteamOption {
  id: string;
  labelVi: string;
  labelEn: string;
}

export const ATTENDANCE_SUBTEAMS: Record<AttendanceDepartment, SubteamOption[]> = {
  tech: [
    { id: 'mechanical', labelVi: 'Cơ khí', labelEn: 'Mechanical' },
    { id: 'programming', labelVi: 'Lập trình', labelEn: 'Programming' },
    { id: 'cad', labelVi: 'Thiết kế CAD', labelEn: 'CAD Design' },
    { id: 'electronics', labelVi: 'Điện tử / Hệ thống', labelEn: 'Electronics & Systems' },
  ],
  'non-tech': [
    { id: 'media', labelVi: 'Truyền thông', labelEn: 'Media & PR' },
    { id: 'outreach', labelVi: 'Đối ngoại / Outreach', labelEn: 'Outreach' },
    { id: 'finance', labelVi: 'Tài chính / Hậu cần', labelEn: 'Finance & Logistics' },
    { id: 'design', labelVi: 'Portfolio / Design', labelEn: 'Portfolio & Design' },
  ],
};

export function getDepartmentLabel(dept: AttendanceDepartment, isVi: boolean): string {
  return dept === 'tech' ? (isVi ? 'Ban Tech' : 'Tech Dept') : isVi ? 'Ban Non-Tech' : 'Non-Tech Dept';
}

export function getSubteamLabel(dept: AttendanceDepartment, subteamId: string, isVi: boolean): string {
  const list = ATTENDANCE_SUBTEAMS[dept] || [];
  const found = list.find((s) => s.id === subteamId);
  if (!found) return subteamId;
  return isVi ? found.labelVi : found.labelEn;
}

export interface AttendancePasskeyItem {
  id: string;
  deviceName: string;
  createdAt: string;
  transports?: string[];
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
  dueDate: string;
  dueDateDisplay: string;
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

export interface AttendanceDeadlinesResponse {
  ok: boolean;
  sheetUrl: string;
  spreadsheetId: string;
  fetchedAt: string;
  cached: boolean;
  kpiNote?: string;
  sourceTabs: Array<{ name: string; gid: string; count: number }>;
  items: AttendanceDeadlineItem[];
  summary: {
    total: number;
    overdue: number;
    today: number;
    dueSoon: number;
    upcoming: number;
    completed: number;
    taskCount: number;
    photoDutyCount: number;
  };
  errorCode?: 'INVALID_URL' | 'SHEET_PRIVATE' | 'FETCH_FAILED' | 'EMPTY_SHEET';
  error?: string;
  adminHint?: string;
}

export interface AttendancePublicProfile {
  userId: string;
  department: AttendanceDepartment;
  subteam: string;
  className?: string;
  studentCode?: string;
  memberRole?: string;
  hasFace: boolean;
  faceStatus: AttendanceFaceStatus;
  faceEnrolledAt?: string;
  faceReviewedAt?: string;
  hasPersonalPin: boolean;
  updatedAt: string;
}

export interface OfficialFtcMemberOption {
  id?: string;
  studentCode: string;
  fullName: string;
  className: string;
  department: AttendanceDepartment;
}

export interface OfficialFtcSuggestedProfile {
  displayName: string;
  className: string;
  studentCode: string;
  department: AttendanceDepartment;
}

export interface AttendanceAllowedMemberItem {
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

export interface OfficialFtcRosterStatusRow {
  id: string;
  email: string;
  displayName: string;
  studentCode: string;
  fullName: string;
  className: string;
  department: AttendanceDepartment;
  enabled: boolean;
  addedBy?: string;
  createdAt?: string;
  updatedAt?: string;
  linked: boolean;
  linkedUserId?: string;
  linkedUsername?: string;
  linkedDisplayName?: string;
  subteam?: string;
  hasFace: boolean;
  faceStatus: AttendanceFaceStatus;
  hasPasskey: boolean;
  passkeysCount: number;
  passkeys?: AttendancePasskeyItem[];
  setupStatus?: AttendanceSetupStatus | null;
  isActiveNow: boolean;
  totalMinutes: number;
}

export interface AttendanceSessionItem {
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

export interface AttendanceRecordItem {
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

export interface AttendanceActiveMember {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  department: AttendanceDepartment;
  subteam: string;
  workMode: AttendanceWorkMode;
  sessionTitle?: string;
  punctuality: AttendancePunctuality;
  checkInAt: string;
  goal: string;
}

export interface AttendanceBootstrapResponse {
  authenticated: boolean;
  isAdmin: boolean;
  isAllowedMember: boolean;
  setupStatus?: AttendanceSetupStatus | null;
  me: {
    userId: string;
    username: string;
    displayName: string;
    avatarUrl?: string;
    passkeysCount: number;
    passkeys?: AttendancePasskeyItem[];
    profile: AttendancePublicProfile | null;
    suggestedProfile?: OfficialFtcSuggestedProfile | null;
    faceDescriptor: number[] | null;
  } | null;
  officialRoster?: OfficialFtcMemberOption[];
  activeRecord: AttendanceRecordItem | null;
  myRecords: AttendanceRecordItem[];
  sessions: AttendanceSessionItem[];
  activeNow: AttendanceActiveMember[];
  activeCount?: number;
  config: {
    faceMatchThreshold: number;
    requireFaceApproval: boolean;
    defaultGraceMinutes: number;
    hasCustomKioskPin: boolean;
    deadlineSheetUrl?: string;
  };
  rosterSummary: {
    totalProfiles: number;
    techCount: number;
    nonTechCount: number;
  };
}

export interface KioskMemberItem {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  department: AttendanceDepartment;
  subteam: string;
  className?: string;
  studentCode?: string;
  memberRole?: string;
  faceStatus: AttendanceFaceStatus;
  faceDescriptor: number[] | null;
  hasPasskey: boolean;
  hasPersonalPin: boolean;
  setupStatus?: AttendanceSetupStatus;
  activeRecord: {
    id: string;
    checkInAt: string;
    workMode: AttendanceWorkMode;
    goal: string;
    sessionTitle?: string;
  } | null;
}

export interface AttendanceAdminMemberRow {
  userId: string;
  uid: string;
  username: string;
  displayName: string;
  email: string;
  avatarUrl?: string;
  role: 'member' | 'admin';
  passkeysCount: number;
  passkeys?: AttendancePasskeyItem[];
  setupStatus?: AttendanceSetupStatus;
  profile: AttendancePublicProfile | null;
  totalShifts: number;
  totalMinutes: number;
  isActiveNow: boolean;
}

export interface AttendancePasskeyVerifiedUser {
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
}

export interface RecognizedIdentityResult {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  department: AttendanceDepartment;
  subteam: string;
  className?: string;
  studentCode?: string;
  memberRole?: string;
  method: 'passkey' | 'face-1to1' | 'face-1toN' | 'pin';
  matchPercent?: number;
  faceDistance?: number;
  livenessPassed?: boolean;
  deviceName?: string;
  hasActiveShift?: boolean;
  activeShiftGoal?: string;
  recognizedAt: string;
}

export interface AttendanceAdminOverviewResponse {
  stats: {
    activeCount: number;
    totalRecords: number;
    totalMinutes: number;
    techMinutes: number;
    nonTechMinutes: number;
    onTimeCount: number;
    lateCount: number;
    onTimeRate: number;
  };
  activeNow: AttendanceRecordItem[];
  records: AttendanceRecordItem[];
  sessions: AttendanceSessionItem[];
  members: AttendanceAdminMemberRow[];
  allowedMembers?: OfficialFtcRosterStatusRow[];
  officialRosterStatus?: OfficialFtcRosterStatusRow[];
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
}
