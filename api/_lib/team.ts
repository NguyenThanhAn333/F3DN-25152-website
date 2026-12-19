import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { getSessionFromRequest } from './auth.js';
import { readJsonBody, sanitizeString, sendJson } from './http.js';
import { isMailConfigured, sendCustomEmail } from './mailer.js';
import {
  buildMemberReminderDigests,
  type DirectZaloMentionInput,
  fetchZaloDirectory,
  MAX_CUSTOM_MESSAGE_LEN,
  runDeadlineReminders,
  sanitizeReminderConfigForClient,
  sendDirectZaloMessage,
  truncateUtf16Safe,
  validateExternalWebhookUrl,
} from './reminderBot.js';
import {
  createDefaultAllowedMembers,
  createDefaultAttendanceState,
  createDefaultTeamManagementState,
  DEFAULT_TEAM_SLOT_TEMPLATES,
  mutateDb,
  normalizeReminderBotConfig,
  normalizeTeamSlotTemplates,
  readDb,
} from './store.js';
import type {
  ActivityEvent,
  AttendanceAllowedMember,
  DatabaseState,
  DbUser,
  ReminderChannel,
  TeamDepartmentScope,
  TeamManagementState,
  TeamMemberRole,
  TeamMentor,
  TeamNotification,
  TeamNotificationType,
  TeamParticipantDepartment,
  TeamScheduleSlot,
  TeamSlotAttendanceEntry,
  TeamSlotAttendanceStatus,
  TeamSlotKey,
  TeamSlotTemplate,
  TeamTask,
  TeamTaskAssignee,
  TeamTaskFeedbackEntry,
  TeamTaskPriority,
  TeamTaskReport,
  TeamTaskStatus,
} from './types.js';

export interface TeamHandlerHelpers {
  isAdminIdentity: (email?: string, username?: string) => boolean;
  isOwnerIdentity: (email?: string) => boolean;
  pushActivity: (
    db: DatabaseState,
    actorId: string,
    type: ActivityEvent['type'],
    summary: string,
    targetId?: string
  ) => void;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_HM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const SLOT_KEY_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/i;

function getTeamSlotTemplates(team: TeamManagementState): TeamSlotTemplate[] {
  return normalizeTeamSlotTemplates(team.slotTemplates);
}

function getSlotDefaultTimes(
  team: TeamManagementState,
  slotKey: TeamSlotKey
): { startTime: string; endTime: string } {
  const templates = getTeamSlotTemplates(team);
  const found =
    templates.find((t) => t.key === slotKey) ||
    DEFAULT_TEAM_SLOT_TEMPLATES.find((t) => t.key === slotKey);
  return found
    ? { startTime: found.startTime, endTime: found.endTime }
    : { startTime: '13:35', endTime: '16:05' };
}

const UNAUTH_ERROR = 'Vui lòng đăng nhập tài khoản thành viên hoặc Mentor đội F3DN để truy cập.';
const FORBIDDEN_ERROR =
  'Khu vực Quản lý đội chỉ dành riêng cho Thành viên chính thức và Mentor đội F3DN #25152.';
const MANAGER_ONLY_ERROR = 'Chức năng này chỉ dành cho Mentor, Admin hoặc Owner đội F3DN.';
const ADMIN_ONLY_ERROR = 'Chỉ Owner hoặc Admin đội F3DN mới có quyền quản lý danh sách Mentor.';

function safeDecode(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

function getTodayIsoVn(): string {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function parseIsoUtc(iso: string): Date | null {
  if (!ISO_DATE_RE.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

function formatUtcIso(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMondayOfWeek(isoDate?: string | null): string {
  const base = (isoDate && parseIsoUtc(isoDate)) || parseIsoUtc(getTodayIsoVn())!;
  const day = base.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMon = (day + 6) % 7;
  base.setUTCDate(base.getUTCDate() - diffToMon);
  return formatUtcIso(base);
}

function addDaysIso(isoDate: string, days: number): string {
  const dt = parseIsoUtc(isoDate);
  if (!dt) return isoDate;
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatUtcIso(dt);
}

function getWeekDays(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDaysIso(weekStart, i));
}

function ensureTeamState(db: DatabaseState): TeamManagementState {
  if (!db.teamManagement) {
    db.teamManagement = createDefaultTeamManagementState();
  }
  if (!Array.isArray(db.teamManagement.mentors)) db.teamManagement.mentors = [];
  if (!db.teamManagement.scheduleSlots || typeof db.teamManagement.scheduleSlots !== 'object') {
    db.teamManagement.scheduleSlots = {};
  }
  if (!Array.isArray(db.teamManagement.tasks)) db.teamManagement.tasks = [];
  if (!Array.isArray(db.teamManagement.notifications)) db.teamManagement.notifications = [];
  return db.teamManagement;
}

function getAllowedMembers(db: DatabaseState): AttendanceAllowedMember[] {
  if (!db.attendance) {
    db.attendance = createDefaultAttendanceState();
  }
  if (!Array.isArray(db.attendance.allowedMembers)) {
    db.attendance.allowedMembers = createDefaultAllowedMembers();
  }
  return db.attendance.allowedMembers;
}

interface ResolvedTeamIdentity {
  allowed: boolean;
  user: DbUser;
  teamRole: TeamMemberRole | 'none';
  canManage: boolean;
  canManageMentors: boolean;
  memberKey: string;
  displayName: string;
  department: TeamParticipantDepartment;
  className?: string;
  studentCode?: string;
}

function resolveTeamIdentity(
  user: DbUser | null | undefined,
  db: DatabaseState,
  helpers: TeamHandlerHelpers
): ResolvedTeamIdentity | null {
  if (!user) return null;
  const email = (user.email || '').trim().toLowerCase();
  const isOwner = helpers.isOwnerIdentity(email);
  const isAdmin = user.role === 'admin' || helpers.isAdminIdentity(email, user.username);
  const allowedMember = getAllowedMembers(db).find(
    (m) => m.enabled && m.email.trim().toLowerCase() === email
  );
  const team = ensureTeamState(db);
  const mentor = team.mentors.find(
    (m) => m.enabled && m.email.trim().toLowerCase() === email
  );

  let teamRole: TeamMemberRole | 'none' = 'none';
  if (isOwner) teamRole = 'owner';
  else if (isAdmin) teamRole = 'admin';
  else if (mentor) teamRole = 'mentor';
  else if (allowedMember) teamRole = 'member';

  const allowed = teamRole !== 'none';
  const canManage = teamRole === 'owner' || teamRole === 'admin' || teamRole === 'mentor';
  const canManageMentors = teamRole === 'owner' || teamRole === 'admin';
  const memberKey = allowedMember?.id || mentor?.id || `user_${user.id}`;
  const department: TeamParticipantDepartment =
    allowedMember?.department || (canManage ? 'mentor' : 'tech');
  const displayName =
    allowedMember?.displayName || mentor?.displayName || user.displayName || user.username;

  return {
    allowed,
    user,
    teamRole,
    canManage,
    canManageMentors,
    memberKey,
    displayName,
    department,
    className: allowedMember?.className,
    studentCode: allowedMember?.studentCode,
  };
}

interface RosterItem {
  memberKey: string;
  userId?: string;
  displayName: string;
  department: TeamParticipantDepartment;
  teamRole: TeamMemberRole;
  className?: string;
  studentCode?: string;
  specialty?: string;
}

function buildTeamRoster(db: DatabaseState, helpers: TeamHandlerHelpers): RosterItem[] {
  const allowed = getAllowedMembers(db).filter((m) => m.enabled);
  const team = ensureTeamState(db);
  const enabledMentors = team.mentors.filter((m) => m.enabled);
  const usersByEmail = new Map<string, DbUser>();
  for (const u of db.users || []) {
    const em = (u.email || '').trim().toLowerCase();
    if (em) usersByEmail.set(em, u);
  }
  const mentorsByEmail = new Map<string, TeamMentor>();
  for (const m of enabledMentors) {
    mentorsByEmail.set(m.email.trim().toLowerCase(), m);
  }

  const seenEmails = new Set<string>();
  const roster: RosterItem[] = [];

  for (const m of allowed) {
    const em = m.email.trim().toLowerCase();
    seenEmails.add(em);
    const matchedUser = usersByEmail.get(em);
    const matchedMentor = mentorsByEmail.get(em);
    const isOwner = helpers.isOwnerIdentity(em);
    const isAdmin =
      matchedUser?.role === 'admin' || helpers.isAdminIdentity(em, matchedUser?.username);
    const teamRole: TeamMemberRole = isOwner
      ? 'owner'
      : isAdmin
        ? 'admin'
        : matchedMentor
          ? 'mentor'
          : 'member';
    roster.push({
      memberKey: m.id,
      userId: matchedUser?.id,
      displayName: m.displayName,
      department: m.department,
      teamRole,
      className: m.className || undefined,
      studentCode: m.studentCode || undefined,
      specialty: matchedMentor?.specialty,
    });
  }

  for (const mentor of enabledMentors) {
    const em = mentor.email.trim().toLowerCase();
    if (seenEmails.has(em)) continue;
    seenEmails.add(em);
    const matchedUser = usersByEmail.get(em);
    const isOwner = helpers.isOwnerIdentity(em);
    const isAdmin =
      matchedUser?.role === 'admin' || helpers.isAdminIdentity(em, matchedUser?.username);
    roster.push({
      memberKey: mentor.id,
      userId: matchedUser?.id,
      displayName: mentor.displayName,
      department: 'mentor',
      teamRole: isOwner ? 'owner' : isAdmin ? 'admin' : 'mentor',
      specialty: mentor.specialty,
    });
  }

  for (const u of db.users || []) {
    const em = (u.email || '').trim().toLowerCase();
    if (!em || seenEmails.has(em)) continue;
    const isOwner = helpers.isOwnerIdentity(em);
    const isAdmin = u.role === 'admin' || helpers.isAdminIdentity(em, u.username);
    if (!isOwner && !isAdmin) continue;
    seenEmails.add(em);
    roster.push({
      memberKey: `user_${u.id}`,
      userId: u.id,
      displayName: u.displayName || u.username,
      department: 'mentor',
      teamRole: isOwner ? 'owner' : 'admin',
    });
  }

  return roster;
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

function formatIsoToDm(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}` : iso;
}

function escapeHtmlBasic(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildWeeklyMentorTaskSummary(
  db: DatabaseState,
  weekStartInput?: string | null,
  helpers?: TeamHandlerHelpers
): WeeklyMentorTaskSummary {
  const team = ensureTeamState(db);
  const weekStart = getMondayOfWeek(weekStartInput || undefined);
  const weekEnd = addDaysIso(weekStart, 6);

  const memberMap = new Map<string, WeeklyMentorMemberSummary>();
  if (helpers) {
    for (const r of buildTeamRoster(db, helpers)) {
      if (r.department === 'mentor') continue;
      memberMap.set(r.memberKey, {
        memberKey: r.memberKey,
        displayName: r.displayName,
        department: r.department,
        className: r.className,
        totalTasks: 0,
        incompleteCount: 0,
        completedCount: 0,
        tasks: [],
      });
    }
  } else {
    for (const m of getAllowedMembers(db).filter((x) => x.enabled)) {
      memberMap.set(m.id, {
        memberKey: m.id,
        displayName: m.displayName,
        department: m.department,
        className: m.className,
        totalTasks: 0,
        incompleteCount: 0,
        completedCount: 0,
        tasks: [],
      });
    }
  }

  let totalTasks = 0;
  let totalIncomplete = 0;
  let totalCompleted = 0;

  for (const task of team.tasks) {
    const rawDate =
      task.dueDate && parseIsoUtc(task.dueDate)
        ? task.dueDate
        : (task.createdAt || '').slice(0, 10);
    if (!rawDate || rawDate < weekStart || rawDate > weekEnd) continue;

    const isDone = task.status === 'completed';
    totalTasks += 1;
    if (isDone) totalCompleted += 1;
    else totalIncomplete += 1;

    const assignees =
      task.assignees.length > 0
        ? task.assignees
        : [
            {
              memberKey: '__unassigned__',
              displayName: 'Chưa phân công',
              department: 'tech' as TeamParticipantDepartment,
            },
          ];

    for (const a of assignees) {
      let bucket = memberMap.get(a.memberKey);
      if (!bucket) {
        bucket = {
          memberKey: a.memberKey,
          displayName: a.displayName,
          department: a.department,
          totalTasks: 0,
          incompleteCount: 0,
          completedCount: 0,
          tasks: [],
        };
        memberMap.set(a.memberKey, bucket);
      }
      bucket.totalTasks += 1;
      if (isDone) bucket.completedCount += 1;
      else bucket.incompleteCount += 1;
      bucket.tasks.push({
        id: task.id,
        date: rawDate,
        dateDisplay: formatIsoToDm(rawDate),
        title: task.title,
        status: task.status,
        completed: isDone,
        feedbackRequested: Boolean(task.feedbackRequested),
        latestProofUrl: task.reports.find((r) => Boolean(r.proofUrl))?.proofUrl,
      });
    }
  }

  const members = Array.from(memberMap.values())
    .map((m) => ({
      ...m,
      tasks: m.tasks.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, 'vi')),
    }))
    .sort((a, b) => {
      if (b.incompleteCount !== a.incompleteCount) return b.incompleteCount - a.incompleteCount;
      if (b.totalTasks !== a.totalTasks) return b.totalTasks - a.totalTasks;
      return a.displayName.localeCompare(b.displayName, 'vi');
    });

  const activeMembers = members.filter((m) => m.totalTasks > 0);
  const headerRange = `${formatIsoToDm(weekStart)} – ${formatIsoToDm(weekEnd)}/${weekEnd.slice(0, 4)}`;
  const lines: string[] = [
    `TỔNG HỢP TASK TUẦN (${headerRange}) · F3DN #25152`,
    `Tổng: ${totalTasks} task · Hoàn thành: ${totalCompleted} · Chưa hoàn thành: ${totalIncomplete}`,
    '',
  ];

  if (activeMembers.length === 0) {
    lines.push('Chưa có task nào được giao trong tuần này.');
  } else {
    for (const m of activeMembers) {
      lines.push(
        `${m.displayName}  |  Tổng số task: ${m.totalTasks}  |  Số chưa hoàn thành: ${m.incompleteCount}`
      );
      for (const t of m.tasks) {
        const tag = t.completed ? 'Đã xong' : t.feedbackRequested ? 'Chờ Feedback' : 'Chưa xong';
        lines.push(
          `  • Ngày ${t.dateDisplay} — ${t.title} [${tag}]${t.latestProofUrl ? ` · ${t.latestProofUrl}` : ''}`
        );
      }
      lines.push('');
    }
  }

  return {
    weekStart,
    weekEnd,
    totalTasks,
    totalIncomplete,
    totalCompleted,
    members,
    summaryText: lines.join('\n').trim(),
    lastSentWeek: team.lastWeeklyMentorDigestWeek,
  };
}

export async function sendWeeklyMentorTaskSummary(opts: {
  weekStart?: string;
  triggeredBy: 'manual' | 'scheduler';
  actorName?: string;
  sendEmail?: boolean;
  helpers?: TeamHandlerHelpers;
}): Promise<{
  ok: boolean;
  summary: WeeklyMentorTaskSummary;
  notifiedCount: number;
  emailSent: number;
  emailFailed: number;
  emailConfigured: boolean;
}> {
  let summary!: WeeklyMentorTaskSummary;
  let notifiedCount = 0;
  let mentorEmails: string[] = [];

  await mutateDb((db) => {
    const team = ensureTeamState(db);
    summary = buildWeeklyMentorTaskSummary(db, opts.weekStart, opts.helpers);

    const managerKeys = opts.helpers
      ? getManagerKeys(db, opts.helpers)
      : Array.from(
          new Set([
            ...team.mentors.filter((m) => m.enabled).map((m) => m.id),
            ...(db.users || []).filter((u) => u.role === 'admin').map((u) => `user_${u.id}`),
          ])
        );

    const rangeLabel = `${formatIsoToDm(summary.weekStart)}–${formatIsoToDm(summary.weekEnd)}`;
    const activeCount = summary.members.filter((m) => m.totalTasks > 0).length;
    pushTeamNotifications(team, managerKeys, {
      type: 'weekly_mentor_digest',
      title: `Tổng hợp Task tuần ${rangeLabel}`,
      message: `${summary.totalTasks} task (${summary.totalIncomplete} chưa xong) · ${activeCount} thành viên. Xem chi tiết trong tab Task & Báo cáo.`,
      actorName: opts.actorName || 'F3DN Weekly Bot',
    });
    notifiedCount = managerKeys.length;
    team.lastWeeklyMentorDigestWeek = summary.weekStart;
    summary.lastSentWeek = summary.weekStart;

    mentorEmails = Array.from(
      new Set(
        team.mentors
          .filter((m) => m.enabled && EMAIL_RE.test((m.email || '').trim()))
          .map((m) => m.email.trim().toLowerCase())
      )
    );
  });

  const emailConfigured = isMailConfigured();
  let emailSent = 0;
  let emailFailed = 0;

  if (opts.sendEmail !== false && emailConfigured && mentorEmails.length > 0) {
    const rangeLabel = `${formatIsoToDm(summary.weekStart)} – ${formatIsoToDm(summary.weekEnd)}/${summary.weekEnd.slice(0, 4)}`;
    const subject = `[F3DN #25152] Tổng hợp Task tuần ${rangeLabel} (${summary.totalIncomplete} chưa xong)`;
    const activeMembers = summary.members.filter((m) => m.totalTasks > 0);
    const htmlBlocks =
      activeMembers.length === 0
        ? '<p style="color:#475569;">Chưa có task nào trong tuần này.</p>'
        : activeMembers
            .map(
              (m) => `
          <div style="margin-bottom:14px;padding:12px 14px;border:1px solid #cbd5e1;border-radius:10px;background:#ffffff;">
            <div style="font-size:14px;font-weight:700;color:#0f172a;">
              ${escapeHtmlBasic(m.displayName)}
              <span style="font-weight:500;color:#475569;font-size:12px;"> — Tổng: ${m.totalTasks} · Chưa xong: <strong style="color:${m.incompleteCount > 0 ? '#dc2626' : '#16a34a'};">${m.incompleteCount}</strong></span>
            </div>
            <ul style="margin:6px 0 0;padding-left:18px;font-size:13px;color:#334155;">
              ${m.tasks
                .map(
                  (t) =>
                    `<li><strong>Ngày ${escapeHtmlBasic(t.dateDisplay)}</strong> — ${escapeHtmlBasic(t.title)} <span style="color:${t.completed ? '#16a34a' : '#d97706'};">[${t.completed ? 'Đã xong' : t.feedbackRequested ? 'Chờ Feedback' : 'Chưa xong'}]</span>${t.latestProofUrl ? ` · <a href="${escapeHtmlBasic(t.latestProofUrl)}" target="_blank" rel="noopener noreferrer" style="color:#2563eb;">Link kết quả</a>` : ''}</li>`
                )
                .join('')}
            </ul>
          </div>`
            )
            .join('');

    const html = `<!doctype html><html><body style="font-family:Segoe UI,Arial,sans-serif;background:#f1f5f9;padding:20px;color:#0f172a;">
      <div style="max-width:640px;margin:0 auto;background:#f8fafc;border-radius:14px;padding:20px;border:1px solid #e2e8f0;">
        <h2 style="margin:0 0 6px;font-size:18px;">Tổng hợp Task tuần ${escapeHtmlBasic(rangeLabel)}</h2>
        <p style="margin:0 0 16px;font-size:13px;color:#475569;">Tổng: <strong>${summary.totalTasks}</strong> · Đã xong: <strong>${summary.totalCompleted}</strong> · Chưa hoàn thành: <strong style="color:#dc2626;">${summary.totalIncomplete}</strong></p>
        ${htmlBlocks}
        <p style="margin:16px 0 0;font-size:12px;color:#64748b;">Xem chi tiết tại <a href="https://25152.vn/#/team">25152.vn/#/team</a> · F3DN #25152</p>
      </div>
    </body></html>`;

    for (const to of mentorEmails) {
      const mailRes = await sendCustomEmail({ to, subject, html, text: summary.summaryText });
      if (mailRes.sent) emailSent += 1;
      else emailFailed += 1;
    }
  }

  return {
    ok: true,
    summary,
    notifiedCount,
    emailSent,
    emailFailed,
    emailConfigured,
  };
}

function getManagerKeys(db: DatabaseState, helpers: TeamHandlerHelpers): string[] {
  const roster = buildTeamRoster(db, helpers);
  return Array.from(
    new Set(
      roster
        .filter((r) => r.teamRole === 'owner' || r.teamRole === 'admin' || r.teamRole === 'mentor')
        .map((r) => r.memberKey)
    )
  );
}

function pushTeamNotifications(
  team: TeamManagementState,
  recipientKeys: string[],
  payload: {
    type: TeamNotificationType;
    taskId?: string;
    title: string;
    message: string;
    actorName: string;
  },
  excludeKey?: string
): void {
  const now = new Date().toISOString();
  const unique = Array.from(new Set(recipientKeys.filter((k) => Boolean(k) && k !== excludeKey)));
  for (const recipientKey of unique) {
    const notif: TeamNotification = {
      id: `tn_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      recipientKey,
      type: payload.type,
      taskId: payload.taskId,
      title: payload.title.slice(0, 140),
      message: payload.message.slice(0, 320),
      actorName: payload.actorName.slice(0, 80),
      read: false,
      createdAt: now,
    };
    team.notifications.unshift(notif);
  }
  if (team.notifications.length > 1000) {
    team.notifications.length = 1000;
  }
}

function buildMaterializedSlot(
  team: TeamManagementState,
  date: string,
  slotKey: TeamSlotKey
): TeamScheduleSlot {
  const id = `${date}_${slotKey}`;
  const existing = team.scheduleSlots[id];
  if (existing) return existing;
  const def = getSlotDefaultTimes(team, slotKey);
  return {
    id,
    weekStart: getMondayOfWeek(date),
    date,
    slotKey,
    enabled: false,
    startTime: def.startTime,
    endTime: def.endTime,
    departmentScope: 'all',
    signups: [],
    attendance: {},
    updatedAt: '',
  };
}

function getWeekSlots(team: TeamManagementState, weekStart: string): TeamScheduleSlot[] {
  const days = getWeekDays(weekStart);
  const templates = getTeamSlotTemplates(team);
  const result: TeamScheduleSlot[] = [];
  for (const date of days) {
    for (const tpl of templates) {
      result.push(buildMaterializedSlot(team, date, tpl.key));
    }
  }
  return result;
}

function computeWeeklyStats(slots: TeamScheduleSlot[], roster: RosterItem[]) {
  const perMemberMap = new Map<
    string,
    {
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
  >();

  for (const r of roster) {
    perMemberMap.set(r.memberKey, {
      memberKey: r.memberKey,
      displayName: r.displayName,
      department: r.department,
      teamRole: r.teamRole,
      signedUp: 0,
      present: 0,
      late: 0,
      excused: 0,
      absent: 0,
      unmarked: 0,
    });
  }

  const ensureEntry = (
    memberKey: string,
    displayName: string,
    department: TeamParticipantDepartment
  ) => {
    let row = perMemberMap.get(memberKey);
    if (!row) {
      row = {
        memberKey,
        displayName,
        department,
        teamRole: department === 'mentor' ? 'mentor' : 'member',
        signedUp: 0,
        present: 0,
        late: 0,
        excused: 0,
        absent: 0,
        unmarked: 0,
      };
      perMemberMap.set(memberKey, row);
    }
    return row;
  };

  let openSlots = 0;
  let totalSignups = 0;

  for (const slot of slots) {
    if (slot.enabled) openSlots += 1;
    const signupKeys = new Set<string>();
    for (const s of slot.signups) {
      signupKeys.add(s.memberKey);
      totalSignups += 1;
      const row = ensureEntry(s.memberKey, s.displayName, s.department);
      row.signedUp += 1;
      if (!slot.attendance[s.memberKey]) {
        row.unmarked += 1;
      }
    }
    for (const att of Object.values(slot.attendance)) {
      const row = ensureEntry(att.memberKey, att.displayName, att.department);
      if (att.status === 'present') row.present += 1;
      else if (att.status === 'late') row.late += 1;
      else if (att.status === 'excused') row.excused += 1;
      else if (att.status === 'absent') row.absent += 1;
    }
  }

  const byMember = Array.from(perMemberMap.values()).sort((a, b) => {
    const scoreA = a.present + a.late + a.signedUp;
    const scoreB = b.present + b.late + b.signedUp;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return a.displayName.localeCompare(b.displayName, 'vi');
  });

  const makeDeptAgg = () => ({
    members: 0,
    signedUp: 0,
    present: 0,
    late: 0,
    excused: 0,
    absent: 0,
    unmarked: 0,
  });

  const byDepartment = {
    tech: makeDeptAgg(),
    'non-tech': makeDeptAgg(),
    mentor: makeDeptAgg(),
  };

  const overall = {
    openSlots,
    totalSignups,
    present: 0,
    late: 0,
    excused: 0,
    absent: 0,
    unmarked: 0,
  };

  for (const m of byMember) {
    const bucket = byDepartment[m.department] || byDepartment.tech;
    bucket.members += 1;
    bucket.signedUp += m.signedUp;
    bucket.present += m.present;
    bucket.late += m.late;
    bucket.excused += m.excused;
    bucket.absent += m.absent;
    bucket.unmarked += m.unmarked;

    overall.present += m.present;
    overall.late += m.late;
    overall.excused += m.excused;
    overall.absent += m.absent;
    overall.unmarked += m.unmarked;
  }

  return {
    overall,
    byDepartment,
    byMember,
  };
}

function serializeMentors(mentors: TeamMentor[], includeEmail: boolean) {
  return mentors.map((m) => ({
    id: m.id,
    displayName: m.displayName,
    specialty: m.specialty,
    enabled: m.enabled,
    ...(includeEmail ? { email: m.email } : {}),
    addedBy: m.addedBy,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
  }));
}

async function parseJsonOrError(
  req: IncomingMessage,
  res: ServerResponse
): Promise<Record<string, unknown> | null> {
  try {
    return await readJsonBody(req);
  } catch (err) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'Dữ liệu gửi lên vượt quá giới hạn cho phép.' });
      return null;
    }
    sendJson(res, 400, { error: 'Dữ liệu JSON không hợp lệ.' });
    return null;
  }
}

function sanitizeSafeUrl(raw: unknown): string | undefined {
  const s = sanitizeString(raw, 500);
  if (!s) return undefined;
  if (/^https?:\/\/[^\s]+$/i.test(s)) return s;
  // Auto-prepend https:// when members paste Google/GitHub links without protocol
  if (/^(?:www\.|[a-z0-9-]+\.[a-z]{2,})\/[^\s]*$/i.test(s)) {
    return `https://${s}`;
  }
  return undefined;
}

function sanitizeSlotKey(raw: unknown): TeamSlotKey | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return SLOT_KEY_RE.test(trimmed) ? trimmed : null;
}

function sanitizeDepartmentScope(raw: unknown): TeamDepartmentScope {
  if (raw === 'tech' || raw === 'non-tech') return raw;
  return 'all';
}

function sanitizePriority(raw: unknown): TeamTaskPriority {
  if (raw === 'low' || raw === 'medium' || raw === 'high' || raw === 'urgent') return raw;
  return 'medium';
}

function sanitizeTaskStatus(raw: unknown): TeamTaskStatus | null {
  if (
    raw === 'todo' ||
    raw === 'in_progress' ||
    raw === 'review_requested' ||
    raw === 'changes_requested' ||
    raw === 'completed'
  ) {
    return raw;
  }
  return null;
}

function sanitizeAttendanceStatus(raw: unknown): TeamSlotAttendanceStatus | null {
  if (raw === 'present' || raw === 'late' || raw === 'excused' || raw === 'absent') return raw;
  return null;
}

function parseSlotId(slotId: string): { date: string; slotKey: TeamSlotKey } | null {
  const sep = slotId.indexOf('_');
  if (sep <= 0) return null;
  const date = slotId.slice(0, sep);
  const keyRaw = slotId.slice(sep + 1);
  if (!parseIsoUtc(date)) return null;
  const slotKey = sanitizeSlotKey(keyRaw);
  if (!slotKey) return null;
  return { date, slotKey };
}

function verifyCronSecret(req: IncomingMessage): boolean {
  const expected = (process.env.CRON_SECRET || '').trim();
  if (!expected) return false;

  const authHeader =
    typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const headerToken =
    typeof req.headers['x-cron-secret'] === 'string' ? req.headers['x-cron-secret'].trim() : '';
  const candidate = bearerToken || headerToken;
  if (!candidate) return false;

  const a = crypto.createHash('sha256').update(expected).digest();
  const b = crypto.createHash('sha256').update(candidate).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function handleTeamRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  method: string,
  helpers: TeamHandlerHelpers
): Promise<boolean> {
  if (!path.startsWith('/api/team')) return false;

  // ---------------------------------------------------------------------------
  // 0. GET / POST /api/team/reminders/cron (CRON_SECRET or Admin/Owner session)
  // ---------------------------------------------------------------------------
  if (path === '/api/team/reminders/cron' && (method === 'GET' || method === 'POST')) {
    const cronAuthorized = verifyCronSecret(req);
    let adminAuthorized = false;
    let isLoggedInNonAdmin = false;

    if (!cronAuthorized) {
      const cronSession = getSessionFromRequest(req);
      if (cronSession) {
        const dbForCron = await readDb();
        const dbUserForCron = dbForCron.users.find((u) => u.id === cronSession.id);
        const cronIdentity = resolveTeamIdentity(dbUserForCron, dbForCron, helpers);
        if (cronIdentity?.canManageMentors) {
          adminAuthorized = true;
        } else if (cronIdentity) {
          isLoggedInNonAdmin = true;
        }
      }
    }

    if (!cronAuthorized && !adminAuthorized) {
      sendJson(
        res,
        isLoggedInNonAdmin ? 403 : 401,
        {
          error: isLoggedInNonAdmin
            ? 'Chỉ Admin/Owner hoặc Cron Secret hợp lệ mới được chạy endpoint cron.'
            : 'Thiếu xác thực Cron Secret hoặc phiên Admin/Owner hợp lệ.',
          code: isLoggedInNonAdmin ? 'ADMIN_ONLY' : 'CRON_UNAUTHORIZED',
        }
      );
      return true;
    }

    const cronUrl = new URL(req.url || path, 'http://localhost');
    let force = cronUrl.searchParams.get('force') === '1';
    if (method === 'POST') {
      try {
        const rawBody = await readJsonBody(req);
        if (rawBody && typeof rawBody === 'object' && (rawBody as Record<string, unknown>).force === true) {
          force = true;
        }
      } catch {
        // empty body is valid for cron POST
      }
    }

    const runResult = await runDeadlineReminders({
      triggeredBy: 'cron',
      force,
      respectEnabledFlag: !force,
    });
    sendJson(res, 200, runResult);
    return true;
  }

  // Strict auth gate for ALL /api/team/* endpoints
  const session = getSessionFromRequest(req);
  if (!session) {
    sendJson(res, 401, { error: UNAUTH_ERROR, code: 'UNAUTHENTICATED' });
    return true;
  }

  const dbSnapshot = await readDb();
  const dbUser = dbSnapshot.users.find((u) => u.id === session.id);
  const identity = resolveTeamIdentity(dbUser, dbSnapshot, helpers);
  if (!identity) {
    sendJson(res, 401, { error: UNAUTH_ERROR, code: 'UNAUTHENTICATED' });
    return true;
  }
  if (!identity.allowed) {
    sendJson(res, 403, { error: FORBIDDEN_ERROR, code: 'FORBIDDEN' });
    return true;
  }

  const url = new URL(req.url || path, 'http://localhost');

  // ---------------------------------------------------------------------------
  // 1. GET /api/team/bootstrap?weekStart=YYYY-MM-DD
  // ---------------------------------------------------------------------------
  if (path === '/api/team/bootstrap' && method === 'GET') {
    const requestedWeek = url.searchParams.get('weekStart');
    const weekStart = getMondayOfWeek(requestedWeek);
    const weekDays = getWeekDays(weekStart);
    const team = ensureTeamState(dbSnapshot);
    const roster = buildTeamRoster(dbSnapshot, helpers);
    const slots = getWeekSlots(team, weekStart);
    const weeklyStats = computeWeeklyStats(slots, roster);
    const allMyNotifications = team.notifications.filter(
      (n) => n.recipientKey === identity.memberKey
    );
    const unreadCount = allMyNotifications.filter((n) => !n.read).length;
    const myNotifications = allMyNotifications.slice(0, 80);

    const tasks = [...team.tasks].sort((a, b) => {
      if (a.feedbackRequested !== b.feedbackRequested) return a.feedbackRequested ? -1 : 1;
      return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    });

    sendJson(res, 200, {
      me: {
        userId: identity.user.id,
        username: identity.user.username,
        displayName: identity.displayName,
        teamRole: identity.teamRole,
        canManage: identity.canManage,
        canManageMentors: identity.canManageMentors,
        memberKey: identity.memberKey,
        department: identity.department,
        className: identity.className,
        studentCode: identity.studentCode,
      },
      today: getTodayIsoVn(),
      weekStart,
      weekDays,
      slotTemplates: getTeamSlotTemplates(team),
      slots,
      weeklyStats,
      roster,
      mentors: serializeMentors(team.mentors, identity.canManageMentors),
      tasks,
      notifications: myNotifications,
      unreadCount,
    });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 1b. PUT /api/team/schedule/templates (Manager only: create/edit/delete shift templates)
  // ---------------------------------------------------------------------------
  if (path === '/api/team/schedule/templates' && method === 'PUT') {
    if (!identity.canManage) {
      sendJson(res, 403, { error: MANAGER_ONLY_ERROR, code: 'MANAGER_ONLY' });
      return true;
    }
    const body = await parseJsonOrError(req, res);
    if (!body) return true;

    const resetDefault = body.resetDefault === true;
    const weekStart = getMondayOfWeek(typeof body.weekStart === 'string' ? body.weekStart : undefined);
    let nextTemplates: TeamSlotTemplate[] = [];

    if (resetDefault) {
      nextTemplates = DEFAULT_TEAM_SLOT_TEMPLATES.map((t) => ({ ...t }));
    } else {
      if (!Array.isArray(body.slotTemplates) || body.slotTemplates.length === 0) {
        sendJson(res, 400, { error: 'Cần có ít nhất 1 khung giờ làm việc.' });
        return true;
      }
      if (body.slotTemplates.length > 12) {
        sendJson(res, 400, { error: 'Tối đa 12 khung giờ làm việc.' });
        return true;
      }
      const seen = new Set<string>();
      for (let i = 0; i < body.slotTemplates.length; i += 1) {
        const item = body.slotTemplates[i];
        if (!item || typeof item !== 'object') {
          sendJson(res, 400, { error: `Khung giờ #${i + 1} không hợp lệ.` });
          return true;
        }
        const rawKey = sanitizeString((item as Record<string, unknown>).key, 32) || `slot_${Date.now().toString(36)}_${i}`;
        const key = sanitizeSlotKey(rawKey);
        const labelVi = sanitizeString((item as Record<string, unknown>).labelVi, 60);
        const labelEn = sanitizeString((item as Record<string, unknown>).labelEn, 60) || labelVi;
        const startTime = sanitizeString((item as Record<string, unknown>).startTime, 8);
        const endTime = sanitizeString((item as Record<string, unknown>).endTime, 8);
        if (!key) {
          sendJson(res, 400, { error: `Mã khung giờ #${i + 1} không hợp lệ.` });
          return true;
        }
        if (seen.has(key)) {
          sendJson(res, 400, { error: `Trùng mã khung giờ "${key}".` });
          return true;
        }
        if (!labelVi) {
          sendJson(res, 400, { error: `Vui lòng nhập tên cho khung giờ #${i + 1}.` });
          return true;
        }
        if (!TIME_HM_RE.test(startTime) || !TIME_HM_RE.test(endTime) || startTime >= endTime) {
          sendJson(res, 400, {
            error: `Giờ bắt đầu/kết thúc của "${labelVi}" không hợp lệ (giờ kết thúc phải sau giờ bắt đầu).`,
          });
          return true;
        }
        seen.add(key);
        nextTemplates.push({ key, labelVi, labelEn, startTime, endTime });
      }
    }

    let slots: TeamScheduleSlot[] = [];
    let weeklyStats: ReturnType<typeof computeWeeklyStats> | null = null;
    await mutateDb((db) => {
      const team = ensureTeamState(db);
      team.slotTemplates = nextTemplates;
      const roster = buildTeamRoster(db, helpers);
      slots = getWeekSlots(team, weekStart);
      weeklyStats = computeWeeklyStats(slots, roster);
      helpers.pushActivity(
        db,
        identity.user.id,
        'team',
        `${identity.displayName} đã cập nhật ${nextTemplates.length} khung giờ lịch tuần`
      );
    });

    sendJson(res, 200, {
      ok: true,
      slotTemplates: nextTemplates,
      weekStart,
      slots,
      weeklyStats,
    });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 2. PUT /api/team/schedule/slot (Manager only: configure a day's shift slot)
  // ---------------------------------------------------------------------------
  if (path === '/api/team/schedule/slot' && method === 'PUT') {
    if (!identity.canManage) {
      sendJson(res, 403, { error: MANAGER_ONLY_ERROR, code: 'MANAGER_ONLY' });
      return true;
    }
    const body = await parseJsonOrError(req, res);
    if (!body) return true;

    const date = sanitizeString(body.date, 16);
    const slotKey = sanitizeSlotKey(body.slotKey);
    if (!parseIsoUtc(date) || !slotKey) {
      sendJson(res, 400, { error: 'Ngày hoặc mã khung giờ không hợp lệ.' });
      return true;
    }
    const def = getSlotDefaultTimes(ensureTeamState(dbSnapshot), slotKey);
    const startTime = sanitizeString(body.startTime, 8) || def.startTime;
    const endTime = sanitizeString(body.endTime, 8) || def.endTime;
    if (!TIME_HM_RE.test(startTime) || !TIME_HM_RE.test(endTime) || startTime >= endTime) {
      sendJson(res, 400, { error: 'Khung giờ bắt đầu/kết thúc không hợp lệ (HH:mm, giờ kết thúc phải sau giờ bắt đầu).' });
      return true;
    }

    const enabled = typeof body.enabled === 'boolean' ? body.enabled : true;
    const title = sanitizeString(body.title, 100) || undefined;
    const note = sanitizeString(body.note, 280) || undefined;
    const departmentScope = sanitizeDepartmentScope(body.departmentScope);
    const slotId = `${date}_${slotKey}`;
    const weekStart = getMondayOfWeek(date);

    let savedSlot: TeamScheduleSlot | null = null;
    let weeklyStats: ReturnType<typeof computeWeeklyStats> | null = null;

    await mutateDb((db) => {
      const team = ensureTeamState(db);
      const prev = team.scheduleSlots[slotId];
      const next: TeamScheduleSlot = {
        id: slotId,
        weekStart,
        date,
        slotKey,
        enabled,
        startTime,
        endTime,
        title,
        note,
        departmentScope,
        signups: prev?.signups || [],
        attendance: prev?.attendance || {},
        updatedBy: identity.displayName,
        updatedAt: new Date().toISOString(),
      };
      team.scheduleSlots[slotId] = next;
      savedSlot = next;
      const roster = buildTeamRoster(db, helpers);
      weeklyStats = computeWeeklyStats(getWeekSlots(team, weekStart), roster);
      helpers.pushActivity(
        db,
        identity.user.id,
        'team',
        `${enabled ? 'Mở' : 'Đóng'} lịch ca ${slotKey} ngày ${date}`,
        slotId
      );
    });

    sendJson(res, 200, { ok: true, slot: savedSlot, weeklyStats });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 3. POST /api/team/schedule/week/bulk (Manager only: copy-prev-week / quick-open)
  // ---------------------------------------------------------------------------
  if (path === '/api/team/schedule/week/bulk' && method === 'POST') {
    if (!identity.canManage) {
      sendJson(res, 403, { error: MANAGER_ONLY_ERROR, code: 'MANAGER_ONLY' });
      return true;
    }
    const body = await parseJsonOrError(req, res);
    if (!body) return true;

    const rawWeekStart = sanitizeString(body.weekStart, 16);
    if (!parseIsoUtc(rawWeekStart)) {
      sendJson(res, 400, { error: 'Ngày bắt đầu tuần (weekStart) không hợp lệ (YYYY-MM-DD).' });
      return true;
    }
    const weekStart = getMondayOfWeek(rawWeekStart);
    const action = sanitizeString(body.action, 32);
    if (
      action !== 'copy-prev-week' &&
      action !== 'quick-open' &&
      action !== 'clear-week' &&
      action !== 'set-slots'
    ) {
      sendJson(res, 400, { error: 'Hành động không hợp lệ.' });
      return true;
    }

    let updatedCount = 0;
    let slots: TeamScheduleSlot[] = [];
    let weeklyStats: ReturnType<typeof computeWeeklyStats> | null = null;

    await mutateDb((db) => {
      const team = ensureTeamState(db);
      const targetDays = getWeekDays(weekStart);
      const now = new Date().toISOString();

      if (action === 'copy-prev-week') {
        const prevWeekStart = addDaysIso(weekStart, -7);
        const prevDays = getWeekDays(prevWeekStart);
        const activeKeys = getTeamSlotTemplates(team).map((t) => t.key);
        for (let i = 0; i < 7; i += 1) {
          const prevDate = prevDays[i];
          const targetDate = targetDays[i];
          for (const slotKey of activeKeys) {
            const prevSlot = team.scheduleSlots[`${prevDate}_${slotKey}`];
            if (!prevSlot || !prevSlot.enabled) continue;
            const targetId = `${targetDate}_${slotKey}`;
            const existing = team.scheduleSlots[targetId];
            team.scheduleSlots[targetId] = {
              id: targetId,
              weekStart,
              date: targetDate,
              slotKey,
              enabled: true,
              startTime: prevSlot.startTime,
              endTime: prevSlot.endTime,
              title: prevSlot.title,
              note: prevSlot.note,
              departmentScope: prevSlot.departmentScope,
              signups: existing?.signups || [],
              attendance: existing?.attendance || {},
              updatedBy: identity.displayName,
              updatedAt: now,
            };
            updatedCount += 1;
          }
        }
      } else if (action === 'quick-open') {
        const rawDays = Array.isArray(body.dayOffsets) ? body.dayOffsets : [0, 1, 2, 3, 4, 5];
        const dayOffsets = rawDays
          .map((d) => Number(d))
          .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
        const rawSlotKeys = Array.isArray(body.slotKeys) ? body.slotKeys : ['afternoon', 'evening'];
        const slotKeys = rawSlotKeys
          .map((k) => sanitizeSlotKey(k))
          .filter((k): k is TeamSlotKey => Boolean(k));
        const departmentScope = sanitizeDepartmentScope(body.departmentScope);
        const title = sanitizeString(body.title, 100) || undefined;

        for (const offset of dayOffsets) {
          const targetDate = targetDays[offset];
          for (const slotKey of slotKeys) {
            const targetId = `${targetDate}_${slotKey}`;
            const existing = team.scheduleSlots[targetId];
            const def = getSlotDefaultTimes(team, slotKey);
            team.scheduleSlots[targetId] = {
              id: targetId,
              weekStart,
              date: targetDate,
              slotKey,
              enabled: true,
              startTime: existing?.startTime || def.startTime,
              endTime: existing?.endTime || def.endTime,
              title: title ?? existing?.title,
              note: existing?.note,
              departmentScope,
              signups: existing?.signups || [],
              attendance: existing?.attendance || {},
              updatedBy: identity.displayName,
              updatedAt: now,
            };
            updatedCount += 1;
          }
        }
      } else if (action === 'set-slots') {
        const rawIds = Array.isArray(body.slotIds) ? body.slotIds : [];
        const targetEnabled = typeof body.enabled === 'boolean' ? body.enabled : true;
        const departmentScope = sanitizeDepartmentScope(body.departmentScope);
        const weekDaySet = new Set(targetDays);
        const seenIds = new Set<string>();

        for (const rawId of rawIds) {
          if (typeof rawId !== 'string') continue;
          const slotId = rawId.trim();
          if (!slotId || seenIds.has(slotId)) continue;
          const parsed = parseSlotId(slotId);
          if (!parsed || !weekDaySet.has(parsed.date)) continue;
          seenIds.add(slotId);

          const existing = team.scheduleSlots[slotId];
          if (targetEnabled) {
            const def = getSlotDefaultTimes(team, parsed.slotKey);
            team.scheduleSlots[slotId] = {
              id: slotId,
              weekStart,
              date: parsed.date,
              slotKey: parsed.slotKey,
              enabled: true,
              startTime: existing?.startTime || def.startTime,
              endTime: existing?.endTime || def.endTime,
              title: existing?.title,
              note: existing?.note,
              departmentScope: existing?.departmentScope || departmentScope,
              signups: existing?.signups || [],
              attendance: existing?.attendance || {},
              updatedBy: identity.displayName,
              updatedAt: now,
            };
            updatedCount += 1;
          } else if (existing && existing.enabled) {
            existing.enabled = false;
            existing.updatedBy = identity.displayName;
            existing.updatedAt = now;
            updatedCount += 1;
          }
        }
      } else if (action === 'clear-week') {
        const activeKeys = getTeamSlotTemplates(team).map((t) => t.key);
        for (const targetDate of targetDays) {
          for (const slotKey of activeKeys) {
            const targetId = `${targetDate}_${slotKey}`;
            const existing = team.scheduleSlots[targetId];
            if (existing && existing.enabled) {
              existing.enabled = false;
              existing.updatedBy = identity.displayName;
              existing.updatedAt = now;
              updatedCount += 1;
            }
          }
        }
      }

      slots = getWeekSlots(team, weekStart);
      const roster = buildTeamRoster(db, helpers);
      weeklyStats = computeWeeklyStats(slots, roster);
      helpers.pushActivity(
        db,
        identity.user.id,
        'team',
        `Cập nhật nhanh lịch tuần ${weekStart} (${action}, ${updatedCount} ca)`
      );
    });

    sendJson(res, 200, { ok: true, updatedCount, weekStart, slots, weeklyStats });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 4. POST /api/team/schedule/slot/:slotId/pick (Any team member / mentor)
  // ---------------------------------------------------------------------------
  const pickMatch = path.match(/^\/api\/team\/schedule\/slot\/([^/]+)\/pick$/);
  if (pickMatch && method === 'POST') {
    const slotId = safeDecode(pickMatch[1]);
    const parsed = slotId ? parseSlotId(slotId) : null;
    if (!slotId || !parsed) {
      sendJson(res, 400, { error: 'Mã ca làm việc không hợp lệ.' });
      return true;
    }
    const body = await parseJsonOrError(req, res);
    if (!body) return true;
    const action = body.action === 'unpick' ? 'unpick' : 'pick';
    const note = sanitizeString(body.note, 180) || undefined;

    let errorStatus = 0;
    let errorMsg = '';
    let updatedSlot: TeamScheduleSlot | null = null;
    let weeklyStats: ReturnType<typeof computeWeeklyStats> | null = null;

    await mutateDb((db) => {
      const team = ensureTeamState(db);
      const slot = team.scheduleSlots[slotId];
      if (action === 'pick') {
        if (!slot || !slot.enabled) {
          errorStatus = 400;
          errorMsg = 'Ca làm việc này hiện chưa được mở đăng ký.';
          return;
        }
        const existingIdx = slot.signups.findIndex((s) => s.memberKey === identity.memberKey);
        const signup = {
          memberKey: identity.memberKey,
          userId: identity.user.id,
          displayName: identity.displayName,
          department: identity.department,
          note,
          pickedAt: new Date().toISOString(),
        };
        if (existingIdx >= 0) {
          slot.signups[existingIdx] = signup;
        } else {
          slot.signups.push(signup);
        }
        slot.updatedAt = new Date().toISOString();
        updatedSlot = slot;
      } else {
        if (!slot) {
          errorStatus = 404;
          errorMsg = 'Không tìm thấy ca làm việc.';
          return;
        }
        slot.signups = slot.signups.filter((s) => s.memberKey !== identity.memberKey);
        slot.updatedAt = new Date().toISOString();
        updatedSlot = slot;
      }

      const roster = buildTeamRoster(db, helpers);
      weeklyStats = computeWeeklyStats(getWeekSlots(team, getMondayOfWeek(parsed.date)), roster);
    });

    if (errorStatus) {
      sendJson(res, errorStatus, { error: errorMsg });
      return true;
    }
    sendJson(res, 200, { ok: true, slot: updatedSlot, weeklyStats });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 5. PUT /api/team/schedule/slot/:slotId/attendance (Manager only)
  // ---------------------------------------------------------------------------
  const attMatch = path.match(/^\/api\/team\/schedule\/slot\/([^/]+)\/attendance$/);
  if (attMatch && method === 'PUT') {
    if (!identity.canManage) {
      sendJson(res, 403, { error: MANAGER_ONLY_ERROR, code: 'MANAGER_ONLY' });
      return true;
    }
    const slotId = safeDecode(attMatch[1]);
    const parsed = slotId ? parseSlotId(slotId) : null;
    if (!slotId || !parsed) {
      sendJson(res, 400, { error: 'Mã ca làm việc không hợp lệ.' });
      return true;
    }
    const body = await parseJsonOrError(req, res);
    if (!body) return true;

    const rawEntries = Array.isArray(body.entries) ? body.entries : [];
    if (rawEntries.length === 0) {
      sendJson(res, 400, { error: 'Danh sách điểm danh trống.' });
      return true;
    }

    let updatedSlot: TeamScheduleSlot | null = null;
    let weeklyStats: ReturnType<typeof computeWeeklyStats> | null = null;

    await mutateDb((db) => {
      const team = ensureTeamState(db);
      const roster = buildTeamRoster(db, helpers);
      const rosterByKey = new Map(roster.map((r) => [r.memberKey, r]));
      const now = new Date().toISOString();

      let slot = team.scheduleSlots[slotId];
      if (!slot) {
        const def = getSlotDefaultTimes(team, parsed.slotKey);
        slot = {
          id: slotId,
          weekStart: getMondayOfWeek(parsed.date),
          date: parsed.date,
          slotKey: parsed.slotKey,
          enabled: true,
          startTime: def.startTime,
          endTime: def.endTime,
          departmentScope: 'all',
          signups: [],
          attendance: {},
          updatedBy: identity.displayName,
          updatedAt: now,
        };
        team.scheduleSlots[slotId] = slot;
      }

      const signupKeys = new Set(slot.signups.map((s) => s.memberKey));

      for (const raw of rawEntries) {
        if (!raw || typeof raw !== 'object') continue;
        const obj = raw as Record<string, unknown>;
        const memberKey = sanitizeString(obj.memberKey, 80);
        if (!memberKey) continue;

        if (obj.status === null || obj.status === '') {
          delete slot.attendance[memberKey];
          continue;
        }
        const status = sanitizeAttendanceStatus(obj.status);
        if (!status) continue;

        const rosterMatch = rosterByKey.get(memberKey);
        const signupMatch = slot.signups.find((s) => s.memberKey === memberKey);
        const displayName =
          rosterMatch?.displayName ||
          signupMatch?.displayName ||
          sanitizeString(obj.displayName, 80) ||
          memberKey;
        const department: TeamParticipantDepartment =
          rosterMatch?.department ||
          signupMatch?.department ||
          (obj.department === 'non-tech' || obj.department === 'mentor' ? obj.department : 'tech');
        const note = sanitizeString(obj.note, 220) || undefined;

        const entry: TeamSlotAttendanceEntry = {
          memberKey,
          userId: rosterMatch?.userId || signupMatch?.userId,
          displayName,
          department,
          status,
          note,
          wasSignedUp: signupKeys.has(memberKey),
          markedBy: identity.displayName,
          markedAt: now,
        };
        slot.attendance[memberKey] = entry;
      }

      slot.updatedBy = identity.displayName;
      slot.updatedAt = now;
      updatedSlot = slot;
      weeklyStats = computeWeeklyStats(getWeekSlots(team, getMondayOfWeek(parsed.date)), roster);
      helpers.pushActivity(
        db,
        identity.user.id,
        'team',
        `Điểm danh ca ${parsed.slotKey} ngày ${parsed.date} (${Object.keys(slot.attendance).length} người)`,
        slotId
      );
    });

    sendJson(res, 200, { ok: true, slot: updatedSlot, weeklyStats });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 6. POST /api/team/tasks (Manager only: create & assign task)
  // ---------------------------------------------------------------------------
  if (path === '/api/team/tasks' && method === 'POST') {
    if (!identity.canManage) {
      sendJson(res, 403, { error: MANAGER_ONLY_ERROR, code: 'MANAGER_ONLY' });
      return true;
    }
    const body = await parseJsonOrError(req, res);
    if (!body) return true;

    const title = sanitizeString(body.title, 160);
    const description = sanitizeString(body.description, 2000);
    if (!title) {
      sendJson(res, 400, { error: 'Vui lòng nhập tiêu đề Task.' });
      return true;
    }
    const department = sanitizeDepartmentScope(body.department);
    const priority = sanitizePriority(body.priority);
    const dueDateRaw = sanitizeString(body.dueDate, 16);
    const dueDate = dueDateRaw && parseIsoUtc(dueDateRaw) ? dueDateRaw : undefined;
    const rawAssigneeKeys = Array.isArray(body.assigneeKeys) ? body.assigneeKeys : [];
    const assigneeKeys = Array.from(
      new Set(rawAssigneeKeys.map((k) => sanitizeString(k, 80)).filter(Boolean))
    );

    let createdTask: TeamTask | null = null;

    await mutateDb((db) => {
      const team = ensureTeamState(db);
      const roster = buildTeamRoster(db, helpers);
      const rosterByKey = new Map(roster.map((r) => [r.memberKey, r]));
      const assignees: TeamTaskAssignee[] = assigneeKeys
        .map((k) => rosterByKey.get(k))
        .filter((r): r is RosterItem => Boolean(r))
        .map((r) => ({
          memberKey: r.memberKey,
          userId: r.userId,
          displayName: r.displayName,
          department: r.department,
        }));

      const now = new Date().toISOString();
      const task: TeamTask = {
        id: `task_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        title,
        description,
        department,
        assignees,
        dueDate,
        priority,
        status: 'todo',
        feedbackRequested: false,
        reports: [],
        feedbackThread: [],
        createdByKey: identity.memberKey,
        createdByName: identity.displayName,
        createdAt: now,
        updatedAt: now,
      };
      team.tasks.unshift(task);
      createdTask = task;

      if (assignees.length > 0) {
        pushTeamNotifications(
          team,
          assignees.map((a) => a.memberKey),
          {
            type: 'task_assigned',
            taskId: task.id,
            title: `Task mới: ${task.title}`,
            message: `${identity.displayName} vừa giao Task cho bạn${dueDate ? ` (hạn ${dueDate})` : ''}.`,
            actorName: identity.displayName,
          },
          identity.memberKey
        );
      }

      helpers.pushActivity(
        db,
        identity.user.id,
        'team',
        `Giao Task "${task.title}" (${assignees.length} người phụ trách)`,
        task.id
      );
    });

    sendJson(res, 201, { ok: true, task: createdTask });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 6b. GET /api/team/tasks/weekly-summary & POST /api/team/tasks/weekly-summary/send
  // ---------------------------------------------------------------------------
  if (path === '/api/team/tasks/weekly-summary' && method === 'GET') {
    if (!identity.canManage) {
      sendJson(res, 403, { error: MANAGER_ONLY_ERROR, code: 'MANAGER_ONLY' });
      return true;
    }
    const weekStartParam = url.searchParams.get('weekStart');
    const db = await readDb();
    const summary = buildWeeklyMentorTaskSummary(db, weekStartParam, helpers);
    sendJson(res, 200, { ok: true, summary, emailConfigured: isMailConfigured() });
    return true;
  }

  if (path === '/api/team/tasks/weekly-summary/send' && method === 'POST') {
    if (!identity.canManage) {
      sendJson(res, 403, { error: MANAGER_ONLY_ERROR, code: 'MANAGER_ONLY' });
      return true;
    }
    const body = await parseJsonOrError(req, res);
    if (!body) return true;
    const weekStart = sanitizeString(body.weekStart, 16) || undefined;
    const sendEmail = body.sendEmail !== false;
    const result = await sendWeeklyMentorTaskSummary({
      weekStart,
      triggeredBy: 'manual',
      actorName: identity.displayName,
      sendEmail,
      helpers,
    });
    await mutateDb((db) => {
      helpers.pushActivity(
        db,
        identity.user.id,
        'team',
        `Gửi tổng hợp Task tuần ${result.summary.weekStart} tới Mentor (${result.notifiedCount} thông báo, ${result.emailSent} email)`
      );
    });
    sendJson(res, 200, result);
    return true;
  }

  // ---------------------------------------------------------------------------
  // 7. PATCH /api/team/tasks/:id & DELETE /api/team/tasks/:id (Manager only)
  // ---------------------------------------------------------------------------
  const taskSingleMatch = path.match(/^\/api\/team\/tasks\/([^/]+)$/);
  if (taskSingleMatch && method === 'PATCH') {
    if (!identity.canManage) {
      sendJson(res, 403, { error: MANAGER_ONLY_ERROR, code: 'MANAGER_ONLY' });
      return true;
    }
    const taskId = safeDecode(taskSingleMatch[1]);
    if (!taskId) {
      sendJson(res, 400, { error: 'ID Task không hợp lệ.' });
      return true;
    }
    const body = await parseJsonOrError(req, res);
    if (!body) return true;

    let updatedTask: TeamTask | null = null;
    await mutateDb((db) => {
      const team = ensureTeamState(db);
      const task = team.tasks.find((t) => t.id === taskId);
      if (!task) return;

      if (typeof body.title === 'string') {
        const t = sanitizeString(body.title, 160);
        if (t) task.title = t;
      }
      if (typeof body.description === 'string') {
        task.description = sanitizeString(body.description, 2000);
      }
      if (body.department !== undefined) {
        task.department = sanitizeDepartmentScope(body.department);
      }
      if (body.priority !== undefined) {
        task.priority = sanitizePriority(body.priority);
      }
      if (body.dueDate !== undefined) {
        const d = sanitizeString(body.dueDate, 16);
        task.dueDate = d && parseIsoUtc(d) ? d : undefined;
      }
      if (body.status !== undefined) {
        const st = sanitizeTaskStatus(body.status);
        if (st) {
          task.status = st;
          if (st === 'completed') {
            if (!task.completedAt) {
              task.completedAt = new Date().toISOString();
              task.completedBy = identity.displayName;
            }
          } else {
            task.completedAt = undefined;
            task.completedBy = undefined;
            task.approvedAt = undefined;
            task.approvedBy = undefined;
          }
          if (st !== 'review_requested') {
            task.feedbackRequested = false;
          }
        }
      }
      if (Array.isArray(body.assigneeKeys)) {
        const prevKeys = new Set(task.assignees.map((a) => a.memberKey));
        const roster = buildTeamRoster(db, helpers);
        const rosterByKey = new Map(roster.map((r) => [r.memberKey, r]));
        const nextKeys = Array.from(
          new Set(body.assigneeKeys.map((k) => sanitizeString(k, 80)).filter(Boolean))
        );
        task.assignees = nextKeys
          .map((k) => rosterByKey.get(k))
          .filter((r): r is RosterItem => Boolean(r))
          .map((r) => ({
            memberKey: r.memberKey,
            userId: r.userId,
            displayName: r.displayName,
            department: r.department,
          }));

        const newlyAdded = nextKeys.filter((k) => !prevKeys.has(k));
        if (newlyAdded.length > 0) {
          pushTeamNotifications(
            team,
            newlyAdded,
            {
              type: 'task_assigned',
              taskId: task.id,
              title: `Task mới: ${task.title}`,
              message: `${identity.displayName} đã thêm bạn vào Task này.`,
              actorName: identity.displayName,
            },
            identity.memberKey
          );
        }
      }

      task.updatedAt = new Date().toISOString();
      updatedTask = task;
    });

    if (!updatedTask) {
      sendJson(res, 404, { error: 'Không tìm thấy Task.' });
      return true;
    }
    sendJson(res, 200, { ok: true, task: updatedTask });
    return true;
  }

  if (taskSingleMatch && method === 'DELETE') {
    if (!identity.canManage) {
      sendJson(res, 403, { error: MANAGER_ONLY_ERROR, code: 'MANAGER_ONLY' });
      return true;
    }
    const taskId = safeDecode(taskSingleMatch[1]);
    if (!taskId) {
      sendJson(res, 400, { error: 'ID Task không hợp lệ.' });
      return true;
    }
    let deleted = false;
    await mutateDb((db) => {
      const team = ensureTeamState(db);
      const before = team.tasks.length;
      team.tasks = team.tasks.filter((t) => t.id !== taskId);
      deleted = team.tasks.length < before;
      if (deleted) {
        team.notifications = team.notifications.filter((n) => n.taskId !== taskId);
        helpers.pushActivity(db, identity.user.id, 'team', `Xóa Task ${taskId}`, taskId);
      }
    });
    if (!deleted) {
      sendJson(res, 404, { error: 'Không tìm thấy Task.' });
      return true;
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 8. POST /api/team/tasks/:id/report (Member / Mentor: submit progress report)
  // ---------------------------------------------------------------------------
  const reportMatch = path.match(/^\/api\/team\/tasks\/([^/]+)\/report$/);
  if (reportMatch && method === 'POST') {
    const taskId = safeDecode(reportMatch[1]);
    if (!taskId) {
      sendJson(res, 400, { error: 'ID Task không hợp lệ.' });
      return true;
    }
    const body = await parseJsonOrError(req, res);
    if (!body) return true;

    const rawProofUrl = sanitizeString(body.proofUrl, 500);
    const proofUrl = sanitizeSafeUrl(rawProofUrl);
    if (rawProofUrl && !proofUrl) {
      sendJson(res, 400, {
        error: 'Link báo cáo không hợp lệ (hãy dán link Google Docs / Drive / Sheets đầy đủ).',
      });
      return true;
    }
    const summaryInput = sanitizeString(body.summary, 1500);
    if (!summaryInput && !proofUrl) {
      sendJson(res, 400, {
        error: 'Vui lòng nhập nội dung báo cáo hoặc dán link Google kết quả.',
      });
      return true;
    }
    const summary = summaryInput || 'Đã nộp báo cáo kết quả qua link';
    const markStatusRaw = sanitizeString(body.markStatus, 32);
    const markStatus =
      markStatusRaw === 'in_progress' || markStatusRaw === 'completed' ? markStatusRaw : undefined;
    const requestFeedback = Boolean(body.requestFeedback);

    let updatedTask: TeamTask | null = null;

    await mutateDb((db) => {
      const team = ensureTeamState(db);
      const task = team.tasks.find((t) => t.id === taskId);
      if (!task) return;

      const now = new Date().toISOString();
      const report: TeamTaskReport = {
        id: `rep_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        authorKey: identity.memberKey,
        authorName: identity.displayName,
        summary,
        proofUrl,
        createdAt: now,
      };
      task.reports.unshift(report);

      if (markStatus === 'completed') {
        task.status = 'completed';
        task.feedbackRequested = requestFeedback;
        task.completedAt = now;
        task.completedBy = identity.displayName;
      } else if (requestFeedback) {
        task.status = 'review_requested';
        task.feedbackRequested = true;
      } else if (markStatus === 'in_progress' || task.status === 'todo' || task.status === 'changes_requested') {
        task.status = 'in_progress';
        task.feedbackRequested = false;
        task.completedAt = undefined;
        task.completedBy = undefined;
        task.approvedAt = undefined;
        task.approvedBy = undefined;
      }

      if (requestFeedback) {
        task.feedbackThread.push({
          id: `fb_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
          kind: 'request',
          authorKey: identity.memberKey,
          authorName: identity.displayName,
          authorRole: identity.teamRole as TeamMemberRole,
          message: summary,
          createdAt: now,
        });
      }

      task.updatedAt = now;
      updatedTask = task;

      const managerKeys = getManagerKeys(db, helpers);
      pushTeamNotifications(
        team,
        managerKeys,
        {
          type: requestFeedback
            ? 'feedback_requested'
            : markStatus === 'completed'
              ? 'task_completed'
              : 'task_report',
          taskId: task.id,
          title: requestFeedback
            ? `Cần Feedback (${markStatus === 'completed' ? 'Đã xong' : 'Báo cáo'}): ${task.title}`
            : markStatus === 'completed'
              ? `Hoàn thành Task: ${task.title}`
              : `Báo cáo mới: ${task.title}`,
          message: `${identity.displayName}: ${summary.slice(0, 180)}`,
          actorName: identity.displayName,
        },
        identity.memberKey
      );
    });

    if (!updatedTask) {
      sendJson(res, 404, { error: 'Không tìm thấy Task.' });
      return true;
    }
    sendJson(res, 200, { ok: true, task: updatedTask });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 9. POST /api/team/tasks/:id/status (Member / Mentor: check completed / change status)
  // ---------------------------------------------------------------------------
  const statusMatch = path.match(/^\/api\/team\/tasks\/([^/]+)\/status$/);
  if (statusMatch && method === 'POST') {
    const taskId = safeDecode(statusMatch[1]);
    if (!taskId) {
      sendJson(res, 400, { error: 'ID Task không hợp lệ.' });
      return true;
    }
    const body = await parseJsonOrError(req, res);
    if (!body) return true;

    const nextStatus = sanitizeTaskStatus(body.status);
    if (!nextStatus || (nextStatus !== 'todo' && nextStatus !== 'in_progress' && nextStatus !== 'completed')) {
      sendJson(res, 400, { error: 'Trạng thái không hợp lệ (todo / in_progress / completed).' });
      return true;
    }

    let updatedTask: TeamTask | null = null;

    await mutateDb((db) => {
      const team = ensureTeamState(db);
      const task = team.tasks.find((t) => t.id === taskId);
      if (!task) return;

      const now = new Date().toISOString();
      const prevStatus = task.status;
      task.status = nextStatus;
      task.feedbackRequested = false;
      if (nextStatus === 'completed') {
        task.completedAt = now;
        task.completedBy = identity.displayName;
      } else {
        task.completedAt = undefined;
        task.completedBy = undefined;
        task.approvedAt = undefined;
        task.approvedBy = undefined;
      }
      task.updatedAt = now;
      updatedTask = task;

      if (nextStatus === 'completed' && prevStatus !== 'completed') {
        const managerKeys = getManagerKeys(db, helpers);
        pushTeamNotifications(
          team,
          managerKeys,
          {
            type: 'task_completed',
            taskId: task.id,
            title: `Check hoàn thành: ${task.title}`,
            message: `${identity.displayName} đã đánh dấu hoàn thành Task.`,
            actorName: identity.displayName,
          },
          identity.memberKey
        );
      }
    });

    if (!updatedTask) {
      sendJson(res, 404, { error: 'Không tìm thấy Task.' });
      return true;
    }
    sendJson(res, 200, { ok: true, task: updatedTask });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 10. POST /api/team/tasks/:id/feedback-request (Member / Mentor)
  // ---------------------------------------------------------------------------
  const fbReqMatch = path.match(/^\/api\/team\/tasks\/([^/]+)\/feedback-request$/);
  if (fbReqMatch && method === 'POST') {
    const taskId = safeDecode(fbReqMatch[1]);
    if (!taskId) {
      sendJson(res, 400, { error: 'ID Task không hợp lệ.' });
      return true;
    }
    const body = await parseJsonOrError(req, res);
    if (!body) return true;

    const message = sanitizeString(body.message, 1500);
    if (!message) {
      sendJson(res, 400, { error: 'Vui lòng nhập nội dung câu hỏi hoặc phần cần Mentor góp ý.' });
      return true;
    }

    let updatedTask: TeamTask | null = null;

    await mutateDb((db) => {
      const team = ensureTeamState(db);
      const task = team.tasks.find((t) => t.id === taskId);
      if (!task) return;

      const now = new Date().toISOString();
      const entry: TeamTaskFeedbackEntry = {
        id: `fb_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        kind: 'request',
        authorKey: identity.memberKey,
        authorName: identity.displayName,
        authorRole: identity.teamRole as TeamMemberRole,
        message,
        createdAt: now,
      };
      task.feedbackThread.push(entry);
      task.feedbackRequested = true;
      task.status = 'review_requested';
      task.updatedAt = now;
      updatedTask = task;

      const managerKeys = getManagerKeys(db, helpers);
      pushTeamNotifications(
        team,
        managerKeys,
        {
          type: 'feedback_requested',
          taskId: task.id,
          title: `Yêu cầu Feedback: ${task.title}`,
          message: `${identity.displayName}: ${message.slice(0, 180)}`,
          actorName: identity.displayName,
        },
        identity.memberKey
      );
    });

    if (!updatedTask) {
      sendJson(res, 404, { error: 'Không tìm thấy Task.' });
      return true;
    }
    sendJson(res, 200, { ok: true, task: updatedTask });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 11. POST /api/team/tasks/:id/feedback (Manager only: reply / approve / request changes)
  // ---------------------------------------------------------------------------
  const fbReplyMatch = path.match(/^\/api\/team\/tasks\/([^/]+)\/feedback$/);
  if (fbReplyMatch && method === 'POST') {
    if (!identity.canManage) {
      sendJson(res, 403, { error: MANAGER_ONLY_ERROR, code: 'MANAGER_ONLY' });
      return true;
    }
    const taskId = safeDecode(fbReplyMatch[1]);
    if (!taskId) {
      sendJson(res, 400, { error: 'ID Task không hợp lệ.' });
      return true;
    }
    const body = await parseJsonOrError(req, res);
    if (!body) return true;

    const decisionRaw = sanitizeString(body.decision, 32);
    const decision: 'comment' | 'approve' | 'request_changes' =
      decisionRaw === 'approve' || decisionRaw === 'request_changes' ? decisionRaw : 'comment';
    const message =
      sanitizeString(body.message, 1500) ||
      (decision === 'approve' ? 'Đã duyệt hoàn thành Task.' : '');
    if (!message) {
      sendJson(res, 400, { error: 'Vui lòng nhập nội dung phản hồi Feedback.' });
      return true;
    }

    let updatedTask: TeamTask | null = null;

    await mutateDb((db) => {
      const team = ensureTeamState(db);
      const task = team.tasks.find((t) => t.id === taskId);
      if (!task) return;

      const now = new Date().toISOString();
      const entry: TeamTaskFeedbackEntry = {
        id: `fb_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        kind:
          decision === 'approve'
            ? 'approve'
            : decision === 'request_changes'
              ? 'request_changes'
              : 'feedback',
        authorKey: identity.memberKey,
        authorName: identity.displayName,
        authorRole: identity.teamRole as TeamMemberRole,
        message,
        createdAt: now,
      };
      task.feedbackThread.push(entry);

      if (decision === 'approve') {
        task.status = 'completed';
        task.feedbackRequested = false;
        task.approvedAt = now;
        task.approvedBy = identity.displayName;
        if (!task.completedAt) {
          task.completedAt = now;
          task.completedBy = identity.displayName;
        }
      } else if (decision === 'request_changes') {
        task.status = 'changes_requested';
        task.feedbackRequested = false;
        task.approvedAt = undefined;
        task.approvedBy = undefined;
      } else {
        task.feedbackRequested = false;
        if (task.status === 'review_requested') {
          task.status = 'in_progress';
        }
      }
      task.updatedAt = now;
      updatedTask = task;

      // Notify assignees (and any member who requested feedback)
      const recipientKeys = [
        ...task.assignees.map((a) => a.memberKey),
        ...task.feedbackThread.filter((f) => f.kind === 'request').map((f) => f.authorKey),
      ];
      const notifType: TeamNotificationType =
        decision === 'approve'
          ? 'task_approved'
          : decision === 'request_changes'
            ? 'task_changes_requested'
            : 'feedback_replied';
      const notifTitle =
        decision === 'approve'
          ? `Đã duyệt hoàn thành: ${task.title}`
          : decision === 'request_changes'
            ? `Cần chỉnh sửa: ${task.title}`
            : `Phản hồi Feedback: ${task.title}`;

      pushTeamNotifications(
        team,
        recipientKeys,
        {
          type: notifType,
          taskId: task.id,
          title: notifTitle,
          message: `${identity.displayName}: ${message.slice(0, 180)}`,
          actorName: identity.displayName,
        },
        identity.memberKey
      );
    });

    if (!updatedTask) {
      sendJson(res, 404, { error: 'Không tìm thấy Task.' });
      return true;
    }
    sendJson(res, 200, { ok: true, task: updatedTask });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 12. POST /api/team/notifications/read
  // ---------------------------------------------------------------------------
  if (path === '/api/team/notifications/read' && method === 'POST') {
    const body = await parseJsonOrError(req, res);
    if (!body) return true;
    const markAll = Boolean(body.all);
    const id = sanitizeString(body.id, 80);

    let unreadCount = 0;
    await mutateDb((db) => {
      const team = ensureTeamState(db);
      for (const n of team.notifications) {
        if (n.recipientKey !== identity.memberKey) continue;
        if (markAll || (id && n.id === id)) {
          n.read = true;
        }
      }
      unreadCount = team.notifications.filter(
        (n) => n.recipientKey === identity.memberKey && !n.read
      ).length;
    });

    sendJson(res, 200, { ok: true, unreadCount });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 13. Mentor Management (/api/team/mentors) — Owner / Admin only
  // ---------------------------------------------------------------------------
  if (path === '/api/team/mentors' && method === 'POST') {
    if (!identity.canManageMentors) {
      sendJson(res, 403, { error: ADMIN_ONLY_ERROR, code: 'ADMIN_ONLY' });
      return true;
    }
    const body = await parseJsonOrError(req, res);
    if (!body) return true;

    const email = sanitizeString(body.email, 160).toLowerCase();
    const displayName = sanitizeString(body.displayName, 100);
    const specialty = sanitizeString(body.specialty, 120) || undefined;
    if (!EMAIL_RE.test(email) || !displayName) {
      sendJson(res, 400, { error: 'Vui lòng nhập email hợp lệ và họ tên Mentor.' });
      return true;
    }

    let conflict = false;
    let created: TeamMentor | null = null;
    await mutateDb((db) => {
      const team = ensureTeamState(db);
      if (team.mentors.some((m) => m.email.trim().toLowerCase() === email)) {
        conflict = true;
        return;
      }
      const now = new Date().toISOString();
      const mentor: TeamMentor = {
        id: `mentor_${crypto.randomBytes(4).toString('hex')}`,
        email,
        displayName,
        specialty,
        enabled: true,
        addedBy: identity.displayName,
        createdAt: now,
        updatedAt: now,
      };
      team.mentors.push(mentor);
      created = mentor;
      helpers.pushActivity(
        db,
        identity.user.id,
        'team',
        `Thêm Mentor ${displayName}`,
        mentor.id
      );
    });

    if (conflict) {
      sendJson(res, 409, { error: 'Email Mentor này đã tồn tại trong danh sách.' });
      return true;
    }
    sendJson(res, 201, { ok: true, mentor: created });
    return true;
  }

  const mentorMatch = path.match(/^\/api\/team\/mentors\/([^/]+)$/);
  if (mentorMatch && method === 'PATCH') {
    if (!identity.canManageMentors) {
      sendJson(res, 403, { error: ADMIN_ONLY_ERROR, code: 'ADMIN_ONLY' });
      return true;
    }
    const mentorId = safeDecode(mentorMatch[1]);
    if (!mentorId) {
      sendJson(res, 400, { error: 'ID Mentor không hợp lệ.' });
      return true;
    }
    const body = await parseJsonOrError(req, res);
    if (!body) return true;

    let updated: TeamMentor | null = null;
    await mutateDb((db) => {
      const team = ensureTeamState(db);
      const mentor = team.mentors.find((m) => m.id === mentorId);
      if (!mentor) return;
      if (typeof body.displayName === 'string') {
        const name = sanitizeString(body.displayName, 100);
        if (name) mentor.displayName = name;
      }
      if (body.specialty !== undefined) {
        mentor.specialty = sanitizeString(body.specialty, 120) || undefined;
      }
      if (typeof body.enabled === 'boolean') {
        mentor.enabled = body.enabled;
      }
      mentor.updatedAt = new Date().toISOString();
      updated = mentor;
    });

    if (!updated) {
      sendJson(res, 404, { error: 'Không tìm thấy Mentor.' });
      return true;
    }
    sendJson(res, 200, { ok: true, mentor: updated });
    return true;
  }

  if (mentorMatch && method === 'DELETE') {
    if (!identity.canManageMentors) {
      sendJson(res, 403, { error: ADMIN_ONLY_ERROR, code: 'ADMIN_ONLY' });
      return true;
    }
    const mentorId = safeDecode(mentorMatch[1]);
    if (!mentorId) {
      sendJson(res, 400, { error: 'ID Mentor không hợp lệ.' });
      return true;
    }
    let deleted = false;
    await mutateDb((db) => {
      const team = ensureTeamState(db);
      const before = team.mentors.length;
      team.mentors = team.mentors.filter((m) => m.id !== mentorId);
      deleted = team.mentors.length < before;
      if (deleted) {
        helpers.pushActivity(db, identity.user.id, 'team', `Xóa Mentor ${mentorId}`, mentorId);
      }
    });
    if (!deleted) {
      sendJson(res, 404, { error: 'Không tìm thấy Mentor.' });
      return true;
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 13. GET /api/team/reminders/config (Mentor / Admin / Owner)
  // ---------------------------------------------------------------------------
  if (path === '/api/team/reminders/config' && method === 'GET') {
    if (!identity.canManage) {
      sendJson(res, 403, { error: MANAGER_ONLY_ERROR, code: 'MANAGER_ONLY' });
      return true;
    }
    const team = ensureTeamState(dbSnapshot);
    const cfg = normalizeReminderBotConfig(team.reminderBot);
    const allowedMembers = getAllowedMembers(dbSnapshot)
      .filter((m) => m.enabled)
      .map((m) => ({
        id: m.id,
        displayName: m.displayName,
        email: m.email,
        className: m.className,
        studentCode: m.studentCode,
        department: m.department,
        zaloUserId: cfg.zaloUserIdByMemberId[m.id] || '',
      }));

    sendJson(res, 200, {
      ok: true,
      config: sanitizeReminderConfigForClient(cfg),
      mailConfigured: isMailConfigured(),
      cronConfigured: Boolean(process.env.CRON_SECRET?.trim()),
      members: allowedMembers,
      logs: Array.isArray(team.reminderLogs) ? team.reminderLogs.slice(0, 120) : [],
    });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 14. PUT /api/team/reminders/config (Mentor / Admin / Owner)
  // ---------------------------------------------------------------------------
  if (path === '/api/team/reminders/config' && method === 'PUT') {
    if (!identity.canManage) {
      sendJson(res, 403, { error: MANAGER_ONLY_ERROR, code: 'MANAGER_ONLY' });
      return true;
    }
    const body = await parseJsonOrError(req, res);
    if (!body) return true;

    const rawWebhookUrl =
      typeof body.zaloWebhookUrl === 'string' ? body.zaloWebhookUrl.trim() : undefined;
    if (rawWebhookUrl) {
      const check = await validateExternalWebhookUrl(rawWebhookUrl, { resolveDns: false });
      if (!check.valid) {
        sendJson(res, 400, {
          error: check.error || 'Zalo Webhook URL không hợp lệ.',
          code: 'INVALID_WEBHOOK_URL',
        });
        return true;
      }
    }

    let updatedConfig = normalizeReminderBotConfig(undefined);
    await mutateDb((db) => {
      const team = ensureTeamState(db);
      const current = normalizeReminderBotConfig(team.reminderBot);

      if (typeof body.enabled === 'boolean') current.enabled = body.enabled;
      if (typeof body.gmailEnabled === 'boolean') current.gmailEnabled = body.gmailEnabled;
      if (typeof body.zaloEnabled === 'boolean') current.zaloEnabled = body.zaloEnabled;
      if (typeof body.zaloDmEnabled === 'boolean') current.zaloDmEnabled = body.zaloDmEnabled;
      if (typeof body.zaloGroupEnabled === 'boolean') current.zaloGroupEnabled = body.zaloGroupEnabled;
      if (typeof body.zaloGroupId === 'string') {
        current.zaloGroupId = body.zaloGroupId.trim().slice(0, 120);
      }
      if (body.zaloMode === 'webhook' || body.zaloMode === 'oa') {
        current.zaloMode = body.zaloMode;
      }
      if (rawWebhookUrl !== undefined) {
        current.zaloWebhookUrl = rawWebhookUrl.slice(0, 500);
      }

      if (body.clearZaloWebhookSecret === true) {
        current.zaloWebhookSecret = '';
      } else if (typeof body.zaloWebhookSecret === 'string' && body.zaloWebhookSecret.trim()) {
        current.zaloWebhookSecret = body.zaloWebhookSecret.trim().slice(0, 256);
      }

      if (body.clearZaloOaToken === true) {
        current.zaloOaAccessToken = '';
      } else if (typeof body.zaloOaAccessToken === 'string' && body.zaloOaAccessToken.trim()) {
        current.zaloOaAccessToken = body.zaloOaAccessToken.trim().slice(0, 1024);
      }

      if (typeof body.daysBefore === 'number' && Number.isFinite(body.daysBefore)) {
        current.daysBefore = Math.max(1, Math.min(14, Math.round(body.daysBefore)));
      }
      if (typeof body.sendHourVn === 'number' && Number.isFinite(body.sendHourVn)) {
        current.sendHourVn = Math.max(0, Math.min(23, Math.round(body.sendHourVn)));
      }
      if (typeof body.sendMinuteVn === 'number' && Number.isFinite(body.sendMinuteVn)) {
        current.sendMinuteVn = Math.max(0, Math.min(59, Math.round(body.sendMinuteVn)));
      }
      if (typeof body.includeTeamTasks === 'boolean') {
        current.includeTeamTasks = body.includeTeamTasks;
      }
      if (typeof body.includeSheetDeadlines === 'boolean') {
        current.includeSheetDeadlines = body.includeSheetDeadlines;
      }

      if (
        body.zaloUserIdByMemberId &&
        typeof body.zaloUserIdByMemberId === 'object' &&
        !Array.isArray(body.zaloUserIdByMemberId)
      ) {
        const nextMap: Record<string, string> = {};
        for (const [k, v] of Object.entries(body.zaloUserIdByMemberId as Record<string, unknown>)) {
          if (typeof k === 'string' && typeof v === 'string') {
            const cleanK = k.trim().slice(0, 80);
            const cleanV = v.trim().slice(0, 120);
            if (cleanK && cleanV) nextMap[cleanK] = cleanV;
          }
        }
        current.zaloUserIdByMemberId = nextMap;
      }

      team.reminderBot = current;
      updatedConfig = current;
      helpers.pushActivity(
        db,
        identity.user.id,
        'team',
        'Cập nhật cấu hình F3DN Deadline Reminder Bot'
      );
    });

    sendJson(res, 200, {
      ok: true,
      config: sanitizeReminderConfigForClient(updatedConfig),
    });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 15. GET /api/team/reminders/preview?forceSheet=1 (Mentor / Admin / Owner)
  // ---------------------------------------------------------------------------
  if (path === '/api/team/reminders/preview' && method === 'GET') {
    if (!identity.canManage) {
      sendJson(res, 403, { error: MANAGER_ONLY_ERROR, code: 'MANAGER_ONLY' });
      return true;
    }
    const team = ensureTeamState(dbSnapshot);
    const cfg = normalizeReminderBotConfig(team.reminderBot);
    const forceSheetSync = url.searchParams.get('forceSheet') === '1';
    const preview = await buildMemberReminderDigests(dbSnapshot, cfg, { forceSheetSync });
    sendJson(res, 200, { ok: true, ...preview });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 16. POST /api/team/reminders/send (Mentor / Admin / Owner)
  // ---------------------------------------------------------------------------
  if (path === '/api/team/reminders/send' && method === 'POST') {
    if (!identity.canManage) {
      sendJson(res, 403, { error: MANAGER_ONLY_ERROR, code: 'MANAGER_ONLY' });
      return true;
    }
    const body = await parseJsonOrError(req, res);
    if (!body) return true;

    let channels: ReminderChannel[] | undefined;
    if (body.channels !== undefined) {
      if (!Array.isArray(body.channels)) {
        sendJson(res, 400, {
          error: 'Trường channels phải là mảng gồm gmail và/hoặc zalo.',
          code: 'INVALID_CHANNELS',
        });
        return true;
      }
      const filtered = body.channels.filter(
        (c): c is ReminderChannel => c === 'gmail' || c === 'zalo'
      );
      if (filtered.length === 0) {
        sendJson(res, 400, {
          error: 'Vui lòng chọn ít nhất một kênh gửi hợp lệ (gmail hoặc zalo).',
          code: 'INVALID_CHANNELS',
        });
        return true;
      }
      channels = Array.from(new Set(filtered));
    }
    const memberId =
      typeof body.memberId === 'string' && body.memberId.trim()
        ? body.memberId.trim().slice(0, 80)
        : undefined;
    const target: 'all' | 'group' | undefined =
      body.target === 'group' ? 'group' : body.target === 'all' ? 'all' : undefined;
    let customMessageText: string | undefined;
    if (body.customMessageText !== undefined) {
      if (typeof body.customMessageText !== 'string') {
        sendJson(res, 400, {
          error: 'Nội dung tin nhắn tùy chỉnh (customMessageText) phải là chuỗi văn bản.',
          code: 'INVALID_CUSTOM_MESSAGE',
        });
        return true;
      }
      const trimmedCustom = body.customMessageText.trim();
      if (trimmedCustom) {
        customMessageText = truncateUtf16Safe(trimmedCustom, MAX_CUSTOM_MESSAGE_LEN);
      }
    }
    const force = body.force === true;
    const forceSheetSync = body.forceSheet === true;

    const runRes = await runDeadlineReminders({
      channels,
      memberId,
      target,
      customMessageText,
      force,
      forceSheetSync,
      triggeredBy: 'manual',
      respectEnabledFlag: false,
    });

    await mutateDb((db) => {
      helpers.pushActivity(
        db,
        identity.user.id,
        'team',
        `Chạy Bot nhắc deadline (${runRes.summary.sent} thành công, ${runRes.summary.failed} lỗi, ${runRes.summary.skipped} bỏ qua)`
      );
    });

    const latestDb = await readDb();
    const latestLogs = Array.isArray(latestDb.teamManagement?.reminderLogs)
      ? latestDb.teamManagement.reminderLogs.slice(0, 120)
      : [];

    sendJson(res, 200, {
      ...runRes,
      logs: latestLogs,
    });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 17. GET /api/team/reminders/zalo-directory (Mentor / Admin / Owner)
  // ---------------------------------------------------------------------------
  if (path === '/api/team/reminders/zalo-directory' && method === 'GET') {
    if (!identity.canManage) {
      sendJson(res, 403, { error: MANAGER_ONLY_ERROR, code: 'MANAGER_ONLY' });
      return true;
    }
    const team = ensureTeamState(dbSnapshot);
    const cfg = normalizeReminderBotConfig(team.reminderBot);
    const dirRes = await fetchZaloDirectory(cfg);
    if (!dirRes.ok) {
      sendJson(res, dirRes.statusCode || 502, {
        ok: false,
        error: dirRes.error || 'Không thể tải danh bạ Zalo.',
        code: dirRes.code || 'ZALO_DIRECTORY_FAILED',
        friends: [],
        groups: [],
      });
      return true;
    }
    sendJson(res, 200, {
      ok: true,
      friends: dirRes.friends,
      groups: dirRes.groups,
    });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 18. POST /api/team/reminders/zalo-direct (Mentor / Admin / Owner)
  // ---------------------------------------------------------------------------
  if (path === '/api/team/reminders/zalo-direct' && method === 'POST') {
    if (!identity.canManage) {
      sendJson(res, 403, { error: MANAGER_ONLY_ERROR, code: 'MANAGER_ONLY' });
      return true;
    }
    const body = await parseJsonOrError(req, res);
    if (!body) return true;

    if (typeof body.targetId !== 'string' || !body.targetId.trim()) {
      sendJson(res, 400, {
        ok: false,
        error: 'Vui lòng cung cấp targetId hợp lệ (dãy số userId hoặc group:<id>).',
        code: 'INVALID_TARGET_ID',
      });
      return true;
    }
    if (typeof body.messageText !== 'string' || !body.messageText.trim()) {
      sendJson(res, 400, {
        ok: false,
        error: 'Nội dung tin nhắn (messageText) không được để trống.',
        code: 'INVALID_MESSAGE_TEXT',
      });
      return true;
    }

    let extraMentions: DirectZaloMentionInput[] | undefined;
    if (body.extraMentions !== undefined) {
      if (!Array.isArray(body.extraMentions)) {
        sendJson(res, 400, {
          ok: false,
          error: 'Trường extraMentions phải là mảng { uid, displayName }.',
          code: 'INVALID_EXTRA_MENTIONS',
        });
        return true;
      }
      extraMentions = [];
      for (const item of body.extraMentions.slice(0, 200)) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const uid = typeof rec.uid === 'string' ? rec.uid.trim() : '';
        const displayName = typeof rec.displayName === 'string' ? rec.displayName.trim() : '';
        if (uid && displayName) {
          extraMentions.push({ uid, displayName });
        }
      }
    }

    const targetName =
      typeof body.targetName === 'string' && body.targetName.trim()
        ? body.targetName.trim().slice(0, 120)
        : undefined;

    const sendRes = await sendDirectZaloMessage({
      targetId: body.targetId,
      targetName,
      messageText: body.messageText,
      extraMentions,
    });

    if (sendRes.log) {
      await mutateDb((db) => {
        helpers.pushActivity(
          db,
          identity.user.id,
          'team',
          `Nhắn Zalo trực tiếp tới ${sendRes.targetName} (${sendRes.sent ? 'thành công' : 'thất bại'})`
        );
      });
    }

    const latestDb = await readDb();
    const latestLogs = Array.isArray(latestDb.teamManagement?.reminderLogs)
      ? latestDb.teamManagement.reminderLogs.slice(0, 120)
      : [];

    if (!sendRes.sent) {
      sendJson(res, sendRes.statusCode || 502, {
        ok: false,
        sent: false,
        targetId: sendRes.targetId,
        targetName: sendRes.targetName,
        isGroup: sendRes.isGroup,
        mentionsCount: sendRes.mentionsCount,
        mentions: sendRes.mentions,
        provider: sendRes.provider,
        error: sendRes.error || 'Gửi tin nhắn Zalo thất bại.',
        code: sendRes.code || 'ZALO_DIRECT_FAILED',
        log: sendRes.log,
        logs: latestLogs,
      });
      return true;
    }

    sendJson(res, 200, {
      ok: true,
      sent: true,
      targetId: sendRes.targetId,
      targetName: sendRes.targetName,
      isGroup: sendRes.isGroup,
      mentionsCount: sendRes.mentionsCount,
      mentions: sendRes.mentions,
      provider: sendRes.provider,
      log: sendRes.log,
      logs: latestLogs,
    });
    return true;
  }

  return false;
}
