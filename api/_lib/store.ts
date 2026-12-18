import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AttendanceAllowedMember,
  AttendanceState,
  ClientCommunityPost,
  DatabaseState,
  DbUser,
  GroupChatRoom,
  ReminderBotConfig,
  ReminderDeliveryLog,
  ScrimmageEvent,
  SiteConfig,
  StoredCommunityPost,
  TeamManagementState,
  TeamMentor,
  TeamNotification,
  TeamScheduleSlot,
  TeamSlotTemplate,
  TeamTask,
} from './types.js';

export const F3DN_OWNER_EMAILS = [
  'vunguyen4490@gmail.com',
  'lebathiennhan2010@gmail.com',
] as const;
export const F3DN_COMMUNITY_ADMIN_EMAIL = 'f3dn43.25152@gmail.com';
export const F3DN_ROOT_ADMIN_EMAIL = F3DN_COMMUNITY_ADMIN_EMAIL;
export const F3DN_SPECIAL_UID = 'F3DN43#25152';

const KV_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const KV_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
const KV_STATE_KEY = 'f3dn:25152:db:v1';

const IS_VERCEL = process.env.VERCEL === '1';
const LOCAL_DB_PATH = IS_VERCEL
  ? '/tmp/f3dn-25152-db.json'
  : path.join(process.cwd(), 'data', 'f3dn-db.json');

export function getStorageMode(): 'kv' | 'file' {
  return KV_URL && KV_TOKEN ? 'kv' : 'file';
}

export const DEFAULT_KIOSK_PIN = '25152';
export const DEFAULT_DEADLINE_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/1Fla3kmnN6Q5BVxns6B1K5XwOTaYV-oqIEXx9AonEPB8/edit?gid=0#gid=0';

export function hashAttendancePin(pin: string): string {
  return crypto.createHash('sha256').update(`f3dn:att:pin:v1:${pin.trim()}`).digest('hex');
}

const SEED_ALLOWED_FTC_MEMBERS: ReadonlyArray<{
  displayName: string;
  className: string;
  studentCode: string;
  email: string;
  department: 'tech' | 'non-tech';
}> = [
  // Ban Non-Tech (5)
  {
    displayName: 'Nguyễn Trương Yến Oanh',
    className: '11A1',
    studentCode: 'FHH31814',
    email: 'oanhntyfhh31814@gmail.com',
    department: 'non-tech',
  },
  {
    displayName: 'Trần Ngọc Tấn Khởi',
    className: '10A1',
    studentCode: 'FHH33090',
    email: 'khoitntfhh33090@gmail.com',
    department: 'non-tech',
  },
  {
    displayName: 'Phạm Hà My',
    className: '11A1',
    studentCode: 'FHH31705',
    email: 'hamypham212@gmail.com',
    department: 'non-tech',
  },
  {
    displayName: 'Nguyễn Trần Bảo Ngọc',
    className: '10A12',
    studentCode: 'FHH32797',
    email: 'hellobaongoc123@gmail.com',
    department: 'non-tech',
  },
  {
    displayName: 'Nguyễn Hoàng Hải Nam',
    className: '10A2',
    studentCode: 'FHH32147',
    email: 'hoanghainam414@gmail.com',
    department: 'non-tech',
  },
  // Ban Tech (9)
  {
    displayName: 'Nguyễn Thành Long',
    className: '10A2',
    studentCode: 'FHH32513',
    email: 'langnv.ndh114@gmail.com',
    department: 'tech',
  },
  {
    displayName: 'Lê Bá Thiện Nhân',
    className: '11A2',
    studentCode: 'FHH31692',
    email: 'lebathiennhan2010@gmail.com',
    department: 'tech',
  },
  {
    displayName: 'Nguyễn Thành An',
    className: '10A2',
    studentCode: 'FHH32153',
    email: 'bolego0406@gmail.com',
    department: 'tech',
  },
  {
    displayName: 'Phan Đặng Nguyên Minh',
    className: '10A6',
    studentCode: 'FHH32934',
    email: 'minhpdnfhh32934@gmail.com',
    department: 'tech',
  },
  {
    displayName: 'Tạ Ngọc Lộc',
    className: '11A6',
    studentCode: 'FHH31735',
    email: 'ngoclocta6@gmail.com',
    department: 'tech',
  },
  {
    displayName: 'Lê Năng Phú',
    className: '10A6',
    studentCode: 'FHH32150',
    email: 'phulnfhh32150@gmail.com',
    department: 'tech',
  },
  {
    displayName: 'Trương Công Minh Quân',
    className: '12A1',
    studentCode: 'FHH31518',
    email: 'truongcongminhquan09@gmail.com',
    department: 'tech',
  },
  {
    displayName: 'Trần Nguyên Bách',
    className: '11A3',
    studentCode: 'FHH31704',
    email: 'bachnguyentran2010@gmail.com',
    department: 'tech',
  },
  {
    displayName: 'Nguyễn Thắng',
    className: '11A3',
    studentCode: 'FHH31714',
    email: 'thangnfhh31714@gmail.com',
    department: 'tech',
  },
];

export function createDefaultAllowedMembers(): AttendanceAllowedMember[] {
  const now = new Date().toISOString();
  return SEED_ALLOWED_FTC_MEMBERS.map((m) => ({
    id: `am_${m.studentCode.toLowerCase()}`,
    email: m.email.trim().toLowerCase(),
    displayName: m.displayName,
    className: m.className,
    studentCode: m.studentCode,
    department: m.department,
    enabled: true,
    addedBy: 'seed',
    createdAt: now,
    updatedAt: now,
  }));
}

export function createDefaultAttendanceState(): AttendanceState {
  return {
    allowedMembers: createDefaultAllowedMembers(),
    profilesByUserId: {},
    sessions: [],
    records: [],
    config: {
      kioskPinHash: hashAttendancePin(DEFAULT_KIOSK_PIN),
      hasCustomKioskPin: false,
      requireFaceApproval: false,
      faceMatchThreshold: 0.52,
      defaultGraceMinutes: 10,
      deadlineSheetUrl: DEFAULT_DEADLINE_SHEET_URL,
      sheetsFeedToken: crypto.randomBytes(16).toString('hex'),
      sheetsExportUrl: '',
    },
  };
}

export function normalizeAttendanceState(raw: Partial<AttendanceState> | null | undefined): AttendanceState {
  const def = createDefaultAttendanceState();
  if (!raw || typeof raw !== 'object') return def;
  const rawCfg = raw.config && typeof raw.config === 'object' ? raw.config : undefined;
  const now = new Date().toISOString();
  const normalizedAllowed: AttendanceAllowedMember[] = Array.isArray(raw.allowedMembers)
    ? raw.allowedMembers
        .filter((item): item is AttendanceAllowedMember => Boolean(item && typeof item === 'object'))
        .map((item, idx) => ({
          id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `am_migrated_${idx}`,
          email: typeof item.email === 'string' ? item.email.trim().toLowerCase() : '',
          displayName: typeof item.displayName === 'string' ? item.displayName.trim() : '',
          className: typeof item.className === 'string' ? item.className.trim() : '',
          studentCode: typeof item.studentCode === 'string' ? item.studentCode.trim().toUpperCase() : '',
          department: (item.department === 'non-tech' ? 'non-tech' : 'tech') as AttendanceAllowedMember['department'],
          enabled: typeof item.enabled === 'boolean' ? item.enabled : true,
          addedBy: typeof item.addedBy === 'string' ? item.addedBy : undefined,
          createdAt: typeof item.createdAt === 'string' ? item.createdAt : now,
          updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : now,
        }))
        .filter((item) => Boolean(item.email && item.displayName))
    : def.allowedMembers;

  return {
    allowedMembers: normalizedAllowed,
    profilesByUserId:
      raw.profilesByUserId && typeof raw.profilesByUserId === 'object' && !Array.isArray(raw.profilesByUserId)
        ? raw.profilesByUserId
        : {},
    sessions: Array.isArray(raw.sessions) ? raw.sessions : [],
    records: Array.isArray(raw.records) ? raw.records : [],
    config: {
      kioskPinHash:
        typeof rawCfg?.kioskPinHash === 'string' && rawCfg.kioskPinHash.length >= 32
          ? rawCfg.kioskPinHash
          : def.config.kioskPinHash,
      kioskPinUpdatedAt: typeof rawCfg?.kioskPinUpdatedAt === 'string' ? rawCfg.kioskPinUpdatedAt : undefined,
      hasCustomKioskPin: Boolean(rawCfg?.hasCustomKioskPin),
      requireFaceApproval: typeof rawCfg?.requireFaceApproval === 'boolean' ? rawCfg.requireFaceApproval : false,
      faceMatchThreshold:
        typeof rawCfg?.faceMatchThreshold === 'number' &&
        Number.isFinite(rawCfg.faceMatchThreshold) &&
        rawCfg.faceMatchThreshold >= 0.3 &&
        rawCfg.faceMatchThreshold <= 0.75
          ? rawCfg.faceMatchThreshold
          : 0.52,
      defaultGraceMinutes:
        typeof rawCfg?.defaultGraceMinutes === 'number' &&
        Number.isFinite(rawCfg.defaultGraceMinutes) &&
        rawCfg.defaultGraceMinutes >= 0 &&
        rawCfg.defaultGraceMinutes <= 120
          ? Math.round(rawCfg.defaultGraceMinutes)
          : 10,
      deadlineSheetUrl:
        typeof rawCfg?.deadlineSheetUrl === 'string' && rawCfg.deadlineSheetUrl.trim()
          ? rawCfg.deadlineSheetUrl.trim()
          : DEFAULT_DEADLINE_SHEET_URL,
      sheetsFeedToken:
        typeof rawCfg?.sheetsFeedToken === 'string' && rawCfg.sheetsFeedToken.trim().length >= 16
          ? rawCfg.sheetsFeedToken.trim()
          : def.config.sheetsFeedToken,
      sheetsExportUrl:
        typeof rawCfg?.sheetsExportUrl === 'string' ? rawCfg.sheetsExportUrl.trim() : '',
    },
  };
}

export function createDefaultReminderBotConfig(): ReminderBotConfig {
  return {
    enabled: false,
    gmailEnabled: true,
    zaloEnabled: false,
    zaloDmEnabled: true,
    zaloGroupEnabled: false,
    zaloGroupId: '',
    zaloMode: 'webhook',
    zaloWebhookUrl: '',
    zaloWebhookSecret: '',
    zaloOaAccessToken: '',
    zaloUserIdByMemberId: {},
    daysBefore: 3,
    sendHourVn: 7,
    sendMinuteVn: 30,
    includeTeamTasks: true,
    includeSheetDeadlines: true,
  };
}

export function normalizeReminderBotConfig(
  raw: Partial<ReminderBotConfig> | null | undefined
): ReminderBotConfig {
  const def = createDefaultReminderBotConfig();
  if (!raw || typeof raw !== 'object') return def;

  const daysBefore =
    typeof raw.daysBefore === 'number' && Number.isFinite(raw.daysBefore)
      ? Math.max(1, Math.min(14, Math.round(raw.daysBefore)))
      : def.daysBefore;
  const sendHourVn =
    typeof raw.sendHourVn === 'number' && Number.isFinite(raw.sendHourVn)
      ? Math.max(0, Math.min(23, Math.round(raw.sendHourVn)))
      : def.sendHourVn;
  const sendMinuteVn =
    typeof raw.sendMinuteVn === 'number' && Number.isFinite(raw.sendMinuteVn)
      ? Math.max(0, Math.min(59, Math.round(raw.sendMinuteVn)))
      : def.sendMinuteVn;

  const zaloUserIdByMemberId: Record<string, string> = {};
  if (
    raw.zaloUserIdByMemberId &&
    typeof raw.zaloUserIdByMemberId === 'object' &&
    !Array.isArray(raw.zaloUserIdByMemberId)
  ) {
    for (const [k, v] of Object.entries(raw.zaloUserIdByMemberId)) {
      if (typeof k === 'string' && typeof v === 'string') {
        const cleanK = k.trim().slice(0, 80);
        const cleanV = v.trim().slice(0, 120);
        if (cleanK && cleanV) {
          zaloUserIdByMemberId[cleanK] = cleanV;
        }
      }
    }
  }

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : def.enabled,
    gmailEnabled: typeof raw.gmailEnabled === 'boolean' ? raw.gmailEnabled : def.gmailEnabled,
    zaloEnabled: typeof raw.zaloEnabled === 'boolean' ? raw.zaloEnabled : def.zaloEnabled,
    zaloDmEnabled: typeof raw.zaloDmEnabled === 'boolean' ? raw.zaloDmEnabled : def.zaloDmEnabled,
    zaloGroupEnabled:
      typeof raw.zaloGroupEnabled === 'boolean' ? raw.zaloGroupEnabled : def.zaloGroupEnabled,
    zaloGroupId: typeof raw.zaloGroupId === 'string' ? raw.zaloGroupId.trim().slice(0, 120) : '',
    zaloMode: raw.zaloMode === 'oa' ? 'oa' : 'webhook',
    zaloWebhookUrl: typeof raw.zaloWebhookUrl === 'string' ? raw.zaloWebhookUrl.trim().slice(0, 500) : '',
    zaloWebhookSecret:
      typeof raw.zaloWebhookSecret === 'string' ? raw.zaloWebhookSecret.trim().slice(0, 256) : '',
    zaloOaAccessToken:
      typeof raw.zaloOaAccessToken === 'string' ? raw.zaloOaAccessToken.trim().slice(0, 1024) : '',
    zaloUserIdByMemberId,
    daysBefore,
    sendHourVn,
    sendMinuteVn,
    includeTeamTasks:
      typeof raw.includeTeamTasks === 'boolean' ? raw.includeTeamTasks : def.includeTeamTasks,
    includeSheetDeadlines:
      typeof raw.includeSheetDeadlines === 'boolean'
        ? raw.includeSheetDeadlines
        : def.includeSheetDeadlines,
    lastRunAt: typeof raw.lastRunAt === 'string' ? raw.lastRunAt : undefined,
    lastAutoRunDateVn:
      typeof raw.lastAutoRunDateVn === 'string' ? raw.lastAutoRunDateVn : undefined,
  };
}

export const DEFAULT_TEAM_SLOT_TEMPLATES: readonly TeamSlotTemplate[] = [
  { key: 'morning', labelVi: 'Ca Sáng', labelEn: 'Morning Shift', startTime: '07:30', endTime: '11:45' },
  { key: 'noon', labelVi: 'Ca Trưa', labelEn: 'Midday Shift', startTime: '11:45', endTime: '13:35' },
  { key: 'afternoon', labelVi: 'Ca Chiều 1', labelEn: 'Afternoon Shift 1', startTime: '13:35', endTime: '16:05' },
  { key: 'afternoon2', labelVi: 'Ca Chiều 2', labelEn: 'Afternoon Shift 2', startTime: '16:15', endTime: '17:30' },
  { key: 'evening', labelVi: 'Ca Tối', labelEn: 'Evening Shift', startTime: '19:00', endTime: '21:30' },
];

export function normalizeTeamSlotTemplates(raw: unknown): TeamSlotTemplate[] {
  const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;
  const keyRe = /^[a-z0-9][a-z0-9_-]{1,31}$/i;
  if (!Array.isArray(raw)) {
    return DEFAULT_TEAM_SLOT_TEMPLATES.map((t) => ({ ...t }));
  }
  const seen = new Set<string>();
  const out: TeamSlotTemplate[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<TeamSlotTemplate>;
    const key = typeof obj.key === 'string' ? obj.key.trim() : '';
    const labelVi = typeof obj.labelVi === 'string' ? obj.labelVi.trim().slice(0, 60) : '';
    const labelEn = typeof obj.labelEn === 'string' && obj.labelEn.trim() ? obj.labelEn.trim().slice(0, 60) : labelVi;
    const startTime = typeof obj.startTime === 'string' ? obj.startTime.trim() : '';
    const endTime = typeof obj.endTime === 'string' ? obj.endTime.trim() : '';
    if (!keyRe.test(key) || seen.has(key) || !labelVi || !timeRe.test(startTime) || !timeRe.test(endTime) || startTime >= endTime) {
      continue;
    }
    seen.add(key);
    out.push({ key, labelVi, labelEn, startTime, endTime });
    if (out.length >= 12) break;
  }
  return out.length > 0 ? out : DEFAULT_TEAM_SLOT_TEMPLATES.map((t) => ({ ...t }));
}

export function createDefaultTeamManagementState(): TeamManagementState {
  return {
    mentors: [],
    slotTemplates: DEFAULT_TEAM_SLOT_TEMPLATES.map((t) => ({ ...t })),
    scheduleSlots: {},
    tasks: [],
    notifications: [],
    reminderBot: createDefaultReminderBotConfig(),
    reminderLogs: [],
  };
}

export function normalizeTeamManagementState(
  raw: Partial<TeamManagementState> | null | undefined
): TeamManagementState {
  const def = createDefaultTeamManagementState();
  if (!raw || typeof raw !== 'object') return def;
  const now = new Date().toISOString();

  const mentors: TeamMentor[] = Array.isArray(raw.mentors)
    ? raw.mentors
        .filter((m): m is TeamMentor => Boolean(m && typeof m === 'object'))
        .map((m, idx) => ({
          id: typeof m.id === 'string' && m.id.trim() ? m.id.trim() : `mentor_${idx}`,
          email: typeof m.email === 'string' ? m.email.trim().toLowerCase() : '',
          displayName: typeof m.displayName === 'string' ? m.displayName.trim() : '',
          specialty: typeof m.specialty === 'string' && m.specialty.trim() ? m.specialty.trim() : undefined,
          enabled: typeof m.enabled === 'boolean' ? m.enabled : true,
          addedBy: typeof m.addedBy === 'string' ? m.addedBy : undefined,
          createdAt: typeof m.createdAt === 'string' ? m.createdAt : now,
          updatedAt: typeof m.updatedAt === 'string' ? m.updatedAt : now,
        }))
        .filter((m) => Boolean(m.email && m.displayName))
    : [];

  const scheduleSlots: Record<string, TeamScheduleSlot> = {};
  if (raw.scheduleSlots && typeof raw.scheduleSlots === 'object' && !Array.isArray(raw.scheduleSlots)) {
    for (const [key, slot] of Object.entries(raw.scheduleSlots)) {
      if (!slot || typeof slot !== 'object') continue;
      if (typeof slot.date !== 'string' || !slot.date) continue;
      if (typeof slot.slotKey !== 'string' || !/^[a-z0-9][a-z0-9_-]{1,31}$/i.test(slot.slotKey)) continue;
      scheduleSlots[key] = {
        ...slot,
        id: typeof slot.id === 'string' && slot.id ? slot.id : key,
        enabled: Boolean(slot.enabled),
        departmentScope:
          slot.departmentScope === 'tech' || slot.departmentScope === 'non-tech' ? slot.departmentScope : 'all',
        signups: Array.isArray(slot.signups) ? slot.signups : [],
        attendance:
          slot.attendance && typeof slot.attendance === 'object' && !Array.isArray(slot.attendance)
            ? slot.attendance
            : {},
        updatedAt: typeof slot.updatedAt === 'string' ? slot.updatedAt : now,
      };
    }
  }

  const tasks: TeamTask[] = Array.isArray(raw.tasks)
    ? raw.tasks
        .filter((t): t is TeamTask => Boolean(t && typeof t === 'object' && typeof t.id === 'string' && t.title))
        .map((t) => ({
          ...t,
          department: t.department === 'tech' || t.department === 'non-tech' ? t.department : 'all',
          priority:
            t.priority === 'low' || t.priority === 'medium' || t.priority === 'high' || t.priority === 'urgent'
              ? t.priority
              : 'medium',
          status:
            t.status === 'todo' ||
            t.status === 'in_progress' ||
            t.status === 'review_requested' ||
            t.status === 'changes_requested' ||
            t.status === 'completed'
              ? t.status
              : 'todo',
          feedbackRequested: Boolean(t.feedbackRequested),
          assignees: Array.isArray(t.assignees) ? t.assignees : [],
          reports: Array.isArray(t.reports) ? t.reports : [],
          feedbackThread: Array.isArray(t.feedbackThread) ? t.feedbackThread : [],
          createdAt: typeof t.createdAt === 'string' ? t.createdAt : now,
          updatedAt: typeof t.updatedAt === 'string' ? t.updatedAt : now,
        }))
    : [];

  const notifications: TeamNotification[] = Array.isArray(raw.notifications)
    ? raw.notifications
        .filter(
          (n): n is TeamNotification =>
            Boolean(n && typeof n === 'object' && typeof n.id === 'string' && typeof n.recipientKey === 'string')
        )
        .slice(0, 1000)
    : [];

  const reminderBot = normalizeReminderBotConfig(raw.reminderBot);

  const reminderLogs: ReminderDeliveryLog[] = Array.isArray(raw.reminderLogs)
    ? raw.reminderLogs
        .filter(
          (l): l is ReminderDeliveryLog =>
            Boolean(
              l &&
                typeof l === 'object' &&
                typeof l.id === 'string' &&
                typeof l.memberId === 'string' &&
                (l.channel === 'gmail' || l.channel === 'zalo')
            )
        )
        .slice(0, 300)
    : [];

  const slotTemplates = normalizeTeamSlotTemplates(raw.slotTemplates);

  return {
    mentors,
    slotTemplates,
    scheduleSlots,
    tasks,
    notifications,
    reminderBot,
    reminderLogs,
  };
}

export function createDefaultSiteConfig(): SiteConfig {
  return {
    simEnabled: true,
    simUrl: 'https://sim.25152.vn/',
    overrides: {
      Vietnamese: {},
      English: {},
    },
    customImages: [],
    hiddenImageFiles: [],
    teamMembers: [],
  };
}

export function normalizeSiteConfig(raw: Partial<SiteConfig> | null | undefined): SiteConfig {
  const def = createDefaultSiteConfig();
  if (!raw || typeof raw !== 'object') return def;
  return {
    simEnabled: typeof raw.simEnabled === 'boolean' ? raw.simEnabled : true,
    simUrl: typeof raw.simUrl === 'string' && raw.simUrl.trim() ? raw.simUrl.trim() : def.simUrl,
    overrides: {
      Vietnamese:
        raw.overrides?.Vietnamese && typeof raw.overrides.Vietnamese === 'object'
          ? raw.overrides.Vietnamese
          : {},
      English:
        raw.overrides?.English && typeof raw.overrides.English === 'object'
          ? raw.overrides.English
          : {},
    },
    customImages: Array.isArray(raw.customImages) ? raw.customImages : [],
    hiddenImageFiles: Array.isArray(raw.hiddenImageFiles) ? raw.hiddenImageFiles : [],
    teamMembers: Array.isArray(raw.teamMembers) ? raw.teamMembers : [],
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function createSeedGroupRooms(): GroupChatRoom[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'room-ftc-general',
      name: 'F3DN Robotics Lab',
      description: 'Phòng thảo luận chung về cơ khí CAD, lập trình Java/Autonomous và chiến thuật FTC.',
      createdBy: 'f3dn.25152',
      memberHandles: ['f3dn.25152'],
      videoRoomSlug: 'F3DN25152-RoboticsLab',
      messages: [
        {
          id: 'gmsg-1',
          roomId: 'room-ftc-general',
          author: 'FTC_F3DN.43',
          authorHandle: 'f3dn.25152',
          body: 'Chào mừng đến với phòng Group Chat F3DN Robotics Lab! Bạn có thể trao đổi kỹ thuật hoặc bấm "Gọi Video" để họp trực tiếp ngay.',
          createdAt: now,
        },
      ],
      createdAt: now,
    },
    {
      id: 'room-decode-strategy',
      name: 'DECODE 2025–2026 Strategy',
      description: 'Phân tích luật thi đấu DECODE, chấm điểm liên minh và lịch tập luyện cùng các đội bạn.',
      createdBy: 'f3dn.25152',
      memberHandles: ['f3dn.25152'],
      videoRoomSlug: 'F3DN25152-DecodeStrategy',
      messages: [
        {
          id: 'gmsg-2',
          roomId: 'room-decode-strategy',
          author: 'FTC_F3DN.43',
          authorHandle: 'f3dn.25152',
          body: 'Chia sẻ ý tưởng Autonomous & EndGame mùa giải DECODE tại đây nhé!',
          createdAt: now,
        },
      ],
      createdAt: now,
    },
  ];
}

export function createSeedScrimmageEvents(): ScrimmageEvent[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'scrim-1',
      title: 'FTC Weekly Scrimmage & Robot Inspection',
      date: '2026-05-03',
      time: '14:00 – 17:30 (GMT+7)',
      location: 'Beta Building · FPT University Đà Nẵng & Online Jitsi',
      type: 'scrimmage',
      description: 'Giao lưu thi đấu thử nghiệm robot trên sa bàn chuẩn FTC, kiểm tra kích thước 18x18x18 inch và tối ưu chiến thuật liên minh.',
      rsvpHandles: ['f3dn.25152'],
      videoRoomSlug: 'F3DN25152-WeeklyScrimmage',
      createdAt: now,
    },
    {
      id: 'scrim-2',
      title: 'Workshop CAD Onshape & FTC Autonomous 101',
      date: '2026-05-10',
      time: '19:30 – 21:00 (GMT+7)',
      location: 'Online · Jitsi Meet F3DN',
      type: 'workshop',
      description: 'Hướng dẫn thiết kế cơ cấu cơ khí chuẩn FTC bằng Onshape và cấu trúc code RoadRunner / Mecanum Drive.',
      rsvpHandles: ['f3dn.25152'],
      videoRoomSlug: 'F3DN25152-CadAutoWorkshop',
      createdAt: now,
    },
    {
      id: 'scrim-3',
      title: 'STEM Outreach & Robotics Demo Day',
      date: '2026-05-24',
      time: '08:30 – 11:30 (GMT+7)',
      location: 'THPT FPT Đà Nẵng',
      type: 'outreach',
      description: 'Ngày hội trải nghiệm điều khiển robot FTC, giao lưu cùng học sinh và giới thiệu kho học liệu STEM F3DN.',
      rsvpHandles: ['f3dn.25152'],
      createdAt: now,
    },
  ];
}

function createSeedState(): DatabaseState {
  const now = Date.now();
  return {
    visitors: 128,
    users: [],
    posts: [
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
        votedBy: [],
        bookmarkedBy: [],
        repostedBy: [],
        reactions: { '🤖': 5, '🔥': 3 },
        comments: [
          {
            id: 'c-1',
            author: 'F3DN',
            body: 'Hẹn gặp các đội bạn tại mùa giải FIRST Tech Challenge năm nay!',
            createdAt: new Date(now - 1000 * 60 * 120).toISOString(),
          },
        ],
        createdAt: new Date(now - 1000 * 60 * 180).toISOString(),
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
        votedBy: [],
        bookmarkedBy: [],
        repostedBy: [],
        reactions: { '⚡': 6, '❤️': 4 },
        comments: [],
        createdAt: new Date(now - 1000 * 60 * 260).toISOString(),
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
        votedBy: [],
        bookmarkedBy: [],
        repostedBy: [],
        reactions: { '⚡': 4 },
        comments: [],
        createdAt: new Date(now - 1000 * 60 * 420).toISOString(),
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
        votedBy: [],
        bookmarkedBy: [],
        repostedBy: [],
        reactions: { '🔧': 3 },
        comments: [],
        createdAt: new Date(now - 1000 * 60 * 780).toISOString(),
      },
    ],
    chat: [
      {
        id: 'chat-1',
        author: 'F3DN Bot',
        body: 'Chào mừng đến với phòng chat thời gian thực của F3DN #25152! Tin nhắn hiện đã được đồng bộ trực tiếp qua máy chủ backend.',
        createdAt: new Date(now - 1000 * 60 * 30).toISOString(),
      },
    ],
    contacts: [],
    directMessages: [],
    gameScores: [],
    gameProgressByUser: {},
    aiHistoryByActor: {},
    activityLog: [],
    siteConfig: createDefaultSiteConfig(),
    groupRooms: createSeedGroupRooms(),
    scrimmageEvents: createSeedScrimmageEvents(),
    attendance: createDefaultAttendanceState(),
    teamManagement: createDefaultTeamManagementState(),
  };
}

export function allocateNextUid(db: DatabaseState): string {
  const used = new Set((db.users || []).map((u) => u.uid).filter(Boolean));
  let seq = typeof db.nextUidSeq === 'number' && db.nextUidSeq >= 1 ? Math.floor(db.nextUidSeq) : 1;
  let candidate = `25152${String(seq).padStart(4, '0')}`;
  while (used.has(candidate)) {
    seq += 1;
    candidate = `25152${String(seq).padStart(4, '0')}`;
  }
  db.nextUidSeq = seq + 1;
  return candidate;
}

export function resolveUidForUser(db: DatabaseState, email?: string, currentUid?: string): string {
  if ((email || '').trim().toLowerCase() === F3DN_ROOT_ADMIN_EMAIL) {
    return F3DN_SPECIAL_UID;
  }
  if (currentUid && currentUid !== F3DN_SPECIAL_UID) {
    return currentUid;
  }
  return allocateNextUid(db);
}

function ensureRootAdminAccount(state: DatabaseState): void {
  const existing = state.users.find(
    (u) => u.email.trim().toLowerCase() === F3DN_ROOT_ADMIN_EMAIL
  );
  if (existing) {
    existing.uid = F3DN_SPECIAL_UID;
    existing.role = 'admin';
    if (!existing.displayName) existing.displayName = 'FTC_F3DN.43';
    return;
  }
  const now = new Date().toISOString();
  const salt = crypto.randomBytes(16).toString('hex');
  const seedSecret = process.env.F3DN_ADMIN_PASSWORD || crypto.randomBytes(24).toString('hex');
  const hash = crypto.scryptSync(seedSecret, salt, 64).toString('hex');
  const rootAdmin: DbUser = {
    id: 'u_f3dn43_25152_admin',
    uid: F3DN_SPECIAL_UID,
    username: 'f3dn.25152',
    email: F3DN_ROOT_ADMIN_EMAIL,
    displayName: 'FTC_F3DN.43',
    role: 'admin',
    bio: 'FPT 3 Da Nang · FTC Team #25152 — Community Admin Account',
    passwordHash: hash,
    passwordSalt: salt,
    followedHandles: ['f3dn.25152'],
    createdAt: now,
    updatedAt: now,
  };
  state.users.unshift(rootAdmin);
}

function normalizeState(raw: Partial<DatabaseState> | null | undefined): DatabaseState {
  const seed = createSeedState();
  if (!raw || typeof raw !== 'object') {
    ensureRootAdminAccount(seed);
    return seed;
  }
  const state: DatabaseState = {
    visitors: typeof raw.visitors === 'number' && Number.isFinite(raw.visitors) ? raw.visitors : seed.visitors,
    nextUidSeq: typeof raw.nextUidSeq === 'number' && Number.isFinite(raw.nextUidSeq) ? raw.nextUidSeq : 1,
    users: Array.isArray(raw.users) ? raw.users : [],
    posts: Array.isArray(raw.posts) && raw.posts.length > 0 ? raw.posts : seed.posts,
    chat: Array.isArray(raw.chat) && raw.chat.length > 0 ? raw.chat : seed.chat,
    directMessages: Array.isArray(raw.directMessages) ? raw.directMessages : [],
    contacts: Array.isArray(raw.contacts) ? raw.contacts : [],
    gameScores: Array.isArray(raw.gameScores) ? raw.gameScores : [],
    gameProgressByUser:
      raw.gameProgressByUser && typeof raw.gameProgressByUser === 'object' ? raw.gameProgressByUser : {},
    aiHistoryByActor:
      raw.aiHistoryByActor && typeof raw.aiHistoryByActor === 'object' ? raw.aiHistoryByActor : {},
    activityLog: Array.isArray(raw.activityLog) ? raw.activityLog : [],
    siteConfig: normalizeSiteConfig(raw.siteConfig),
    groupRooms: Array.isArray(raw.groupRooms) && raw.groupRooms.length > 0 ? raw.groupRooms : createSeedGroupRooms(),
    scrimmageEvents:
      Array.isArray(raw.scrimmageEvents) && raw.scrimmageEvents.length > 0
        ? raw.scrimmageEvents
        : createSeedScrimmageEvents(),
    emailOtps: Array.isArray(raw.emailOtps) ? raw.emailOtps.filter((o) => o && o.expiresAt > Date.now()) : [],
    attendance: normalizeAttendanceState(raw.attendance),
    teamManagement: normalizeTeamManagementState(raw.teamManagement),
  };
  ensureRootAdminAccount(state);
  // Backfill immutable UIDs for any existing users who don't have one yet
  for (const u of state.users) {
    u.uid = resolveUidForUser(state, u.email, u.uid);
  }
  return state;
}

async function kvGet(): Promise<DatabaseState | null> {
  if (!KV_URL || !KV_TOKEN) return null;
  const res = await fetch(`${KV_URL.replace(/\/$/, '')}/get/${encodeURIComponent(KV_STATE_KEY)}`, {
    headers: { Authorization: `Bearer ${KV_TOKEN}` },
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { result?: string | null };
  if (!json.result) return null;
  try {
    return normalizeState(JSON.parse(json.result) as Partial<DatabaseState>);
  } catch {
    return null;
  }
}

async function kvSet(state: DatabaseState): Promise<void> {
  if (!KV_URL || !KV_TOKEN) return;
  await fetch(`${KV_URL.replace(/\/$/, '')}/set/${encodeURIComponent(KV_STATE_KEY)}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${KV_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(state),
  });
}

let memoryCache: DatabaseState | null = null;
let writeQueue: Promise<unknown> = Promise.resolve();

async function loadFromDisk(): Promise<DatabaseState> {
  try {
    const raw = await fs.readFile(LOCAL_DB_PATH, 'utf8');
    return normalizeState(JSON.parse(raw) as Partial<DatabaseState>);
  } catch {
    const seed = createSeedState();
    await saveToDisk(seed).catch(() => {});
    return seed;
  }
}

async function saveToDisk(state: DatabaseState): Promise<void> {
  const dir = path.dirname(LOCAL_DB_PATH);
  await fs.mkdir(dir, { recursive: true });
  const tmpPath = `${LOCAL_DB_PATH}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  await fs.rename(tmpPath, LOCAL_DB_PATH);
}

export async function readDb(): Promise<DatabaseState> {
  if (getStorageMode() === 'kv') {
    try {
      const remote = await kvGet();
      if (remote) {
        memoryCache = remote;
        return remote;
      }
    } catch {
      // Fallback to cache/seed if KV temporarily unreachable
    }
    if (!memoryCache) {
      memoryCache = createSeedState();
      await kvSet(memoryCache).catch(() => {});
    }
    return memoryCache;
  }

  if (!memoryCache) {
    memoryCache = await loadFromDisk();
  }
  return memoryCache;
}

export function mutateDb<T>(mutator: (db: DatabaseState) => T | Promise<T>): Promise<T> {
  const task = writeQueue.then(async () => {
    const db = await readDb();
    const result = await mutator(db);
    memoryCache = db;
    if (getStorageMode() === 'kv') {
      await kvSet(db).catch(() => {});
    } else {
      await saveToDisk(db).catch(() => {});
    }
    return result;
  });
  writeQueue = task.catch(() => {});
  return task;
}

export function serializePostForActor(
  post: StoredCommunityPost,
  actorId: string | null,
  users?: DatabaseState['users']
): ClientCommunityPost {
  let authorAvatar: string | undefined;
  if (users && users.length > 0) {
    const matched = users.find(
      (u) =>
        (post.authorId && u.id === post.authorId) ||
        u.username.toLowerCase() === post.authorHandle.toLowerCase()
    );
    authorAvatar = matched?.avatarUrl;
  }
  return {
    id: post.id,
    section: post.section || 'general',
    title: post.title,
    body: post.body,
    author: post.author,
    authorHandle: post.authorHandle,
    authorAvatar,
    tags: post.tags,
    attachments: post.attachments,
    codeSnippet: post.codeSnippet,
    activityType: post.activityType,
    votes: post.votes,
    voted: actorId ? post.votedBy.includes(actorId) : false,
    bookmarked: actorId ? post.bookmarkedBy.includes(actorId) : false,
    reposted: actorId ? post.repostedBy.includes(actorId) : false,
    reactions: post.reactions || {},
    comments: post.comments || [],
    createdAt: post.createdAt,
  };
}
