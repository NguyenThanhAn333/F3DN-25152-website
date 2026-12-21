import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import {
  FEEDBACK_WEB_FORM_URL,
  type FeedbackWebSubmission,
  fetchAttendanceDeadlines,
  fetchFeedbackWebSubmitters,
  hasMemberSubmittedFeedback,
  isFeedbackWebItem,
  normalizeViText,
  resolveAutoDocUrl,
} from './deadlines.js';
import { isMailConfigured, sendCustomEmail } from './mailer.js';
import {
  createDefaultAllowedMembers,
  createDefaultAttendanceState,
  createDefaultReminderBotConfig,
  createDefaultTeamManagementState,
  mutateDb,
  normalizeReminderBotConfig,
  readDb,
} from './store.js';
import type {
  AttendanceAllowedMember,
  AttendanceDepartment,
  DatabaseState,
  DbUser,
  ReminderBotConfig,
  ReminderChannel,
  ReminderDeliveryLog,
  ReminderDeliveryStatus,
  TeamTask,
} from './types.js';

export interface ReminderDigestItem {
  id: string;
  source: 'team-task' | 'sheet-deadline';
  category?: 'task' | 'photo-duty';
  code?: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  dueDateDisplay: string; // DD/MM/YYYY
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
    department: AttendanceDepartment;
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

export interface PublicReminderBotConfig {
  enabled: boolean;
  gmailEnabled: boolean;
  zaloEnabled: boolean;
  zaloDmEnabled: boolean;
  zaloGroupEnabled: boolean;
  zaloGroupId: string;
  zaloMode: 'webhook' | 'oa';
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

export interface SheetSyncMeta {
  enabled: boolean;
  ok: boolean;
  fetchedAt?: string;
  itemCount: number;
  error?: string;
  errorCode?: string;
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

export interface ReminderPreviewResult {
  dateKey: string;
  daysBefore: number;
  sheetSync: SheetSyncMeta;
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

export interface ReminderSendEntryResult {
  memberId: string;
  memberName: string;
  channel: ReminderChannel;
  status: ReminderDeliveryStatus;
  itemCount: number;
  provider?: string;
  error?: string;
}

export interface ReminderRunResult {
  ok: boolean;
  dateKey: string;
  lastRunAt?: string;
  skipped?: boolean;
  reason?: string;
  sheetSync: SheetSyncMeta;
  summary: {
    targetedMembers: number;
    sent: number;
    failed: number;
    skipped: number;
  };
  results: ReminderSendEntryResult[];
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const OUTBOUND_TIMEOUT_MS = 12_000;
const MAX_REMINDER_LOGS = 300;
export const MAX_CUSTOM_MESSAGE_LEN = 4000;

export function truncateUtf16Safe(input: string, maxLen = MAX_CUSTOM_MESSAGE_LEN): string {
  if (input.length <= maxLen) return input;
  const sliced = input.slice(0, maxLen);
  const lastCode = sliced.charCodeAt(sliced.length - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
    return sliced.slice(0, -1);
  }
  return sliced;
}

export function getNowVnParts(nowMs = Date.now()): {
  dateKey: string;
  displayDate: string;
  hour: number;
  minute: number;
} {
  const vn = new Date(nowMs + 7 * 60 * 60 * 1000);
  const y = vn.getUTCFullYear();
  const m = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const d = String(vn.getUTCDate()).padStart(2, '0');
  return {
    dateKey: `${y}-${m}-${d}`,
    displayDate: `${d}/${m}/${y}`,
    hour: vn.getUTCHours(),
    minute: vn.getUTCMinutes(),
  };
}

export function diffDaysIso(dueIso: string, todayIso: string): number | null {
  if (!ISO_DATE_RE.test(dueIso) || !ISO_DATE_RE.test(todayIso)) return null;
  const dueMs = Date.parse(`${dueIso}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  if (!Number.isFinite(dueMs) || !Number.isFinite(todayMs)) return null;
  return Math.round((dueMs - todayMs) / 86_400_000);
}

function formatIsoToDmy(iso: string): string {
  if (!ISO_DATE_RE.test(iso)) return iso;
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function maskSecret(secret: string): string {
  const trimmed = (secret || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 6) return '••••••';
  return `••••${trimmed.slice(-4)}`;
}

export function sanitizeReminderConfigForClient(cfg: ReminderBotConfig): PublicReminderBotConfig {
  const normalized = normalizeReminderBotConfig(cfg);
  return {
    enabled: normalized.enabled,
    gmailEnabled: normalized.gmailEnabled,
    zaloEnabled: normalized.zaloEnabled,
    zaloDmEnabled: normalized.zaloDmEnabled,
    zaloGroupEnabled: normalized.zaloGroupEnabled,
    zaloGroupId: normalized.zaloGroupId,
    zaloMode: normalized.zaloMode,
    zaloWebhookUrl: normalized.zaloWebhookUrl,
    hasZaloWebhookSecret: Boolean(normalized.zaloWebhookSecret),
    zaloWebhookSecretPreview: maskSecret(normalized.zaloWebhookSecret),
    hasZaloOaToken: Boolean(normalized.zaloOaAccessToken),
    zaloOaTokenPreview: maskSecret(normalized.zaloOaAccessToken),
    zaloUserIdByMemberId: { ...normalized.zaloUserIdByMemberId },
    daysBefore: normalized.daysBefore,
    sendHourVn: normalized.sendHourVn,
    sendMinuteVn: normalized.sendMinuteVn,
    includeTeamTasks: normalized.includeTeamTasks,
    includeSheetDeadlines: normalized.includeSheetDeadlines,
    lastRunAt: normalized.lastRunAt,
    lastAutoRunDateVn: normalized.lastAutoRunDateVn,
  };
}

export function normalizeZaloGroupId(rawGroupId: string): string {
  const trimmed = (rawGroupId || '').trim();
  if (!trimmed) return '';
  const stripped = trimmed.replace(/^(?:group:\s*)+/i, '').trim();
  return stripped ? `group:${stripped}` : '';
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateIp(ip: string): boolean {
  const cleaned = ip.trim().toLowerCase();
  if (!cleaned) return true;
  if (net.isIPv4(cleaned)) return isPrivateIpv4(cleaned);
  if (net.isIPv6(cleaned)) {
    if (cleaned === '::1' || cleaned === '::') return true;
    if (cleaned.startsWith('fc') || cleaned.startsWith('fd')) return true; // ULA fc00::/7
    if (
      cleaned.startsWith('fe8') ||
      cleaned.startsWith('fe9') ||
      cleaned.startsWith('fea') ||
      cleaned.startsWith('feb')
    ) {
      return true; // link-local fe80::/10
    }
    if (cleaned.startsWith('ff')) return true; // multicast ff00::/8
    if (cleaned.startsWith('64:ff9b:')) return true; // NAT64 well-known prefix
    if (cleaned.startsWith('100::')) return true; // discard-only prefix
    const v4MappedDotted = cleaned.match(/^(?:::ffff:|(?:0:){5}ffff:)(\d+\.\d+\.\d+\.\d+)$/);
    if (v4MappedDotted) return isPrivateIpv4(v4MappedDotted[1]);
    // WHATWG URL normalizes ::ffff:127.0.0.1 -> ::ffff:7f00:1
    const v4MappedHex = cleaned.match(/^(?:::ffff:|(?:0:){5}ffff:)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (v4MappedHex) {
      const hi = parseInt(v4MappedHex[1], 16);
      const lo = parseInt(v4MappedHex[2], 16);
      const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isPrivateIpv4(ipv4);
    }
    return false;
  }
  return true;
}

export async function validateExternalWebhookUrl(
  rawUrl: string,
  opts?: { resolveDns?: boolean }
): Promise<{ valid: boolean; normalizedUrl?: string; error?: string }> {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Chưa cấu hình Zalo Webhook URL.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Zalo Webhook URL không hợp lệ.' };
  }

  const allowLoopbackForTest = process.env.F3DN_TEST_ALLOW_LOOPBACK_WEBHOOK === '1';

  if (parsed.protocol !== 'https:' && !(allowLoopbackForTest && parsed.protocol === 'http:')) {
    return { valid: false, error: 'Zalo Webhook URL bắt buộc dùng giao thức HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Webhook URL không được chứa thông tin đăng nhập (user:pass).' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) {
    return { valid: false, error: 'Webhook URL thiếu tên miền.' };
  }

  if (!allowLoopbackForTest) {
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.arpa')
    ) {
      return { valid: false, error: 'Không cho phép gọi Webhook tới địa chỉ nội bộ hoặc localhost.' };
    }

    if (net.isIP(host)) {
      if (isPrivateIp(host)) {
        return { valid: false, error: 'Không cho phép gọi Webhook tới IP nội bộ (SSRF protection).' };
      }
    } else if (opts?.resolveDns) {
      try {
        const records = await dns.lookup(host, { all: true });
        if (!records.length) {
          return { valid: false, error: 'Không phân giải được DNS của Webhook URL.' };
        }
        for (const rec of records) {
          if (isPrivateIp(rec.address)) {
            return { valid: false, error: 'Tên miền Webhook trỏ tới IP nội bộ (SSRF protection).' };
          }
        }
      } catch {
        return { valid: false, error: 'Không thể phân giải DNS cho Webhook URL.' };
      }
    }
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

/**
 * Matches a Google Sheet assignee string against an F3DN team member using
 * Vietnamese word-boundary matching so "An" does NOT match "Lê Bá Thiện Nhân".
 */
export function matchesSheetAssignee(assignee: string, member: AttendanceAllowedMember): boolean {
  const normAssignee = normalizeViText(assignee);
  const normMemberName = normalizeViText(member.displayName);
  if (!normAssignee || !normMemberName) return false;

  if (
    normAssignee.includes('toan doi') ||
    normAssignee === 'all' ||
    normAssignee.includes('ca doi')
  ) {
    return true;
  }

  if (normAssignee === normMemberName) return true;

  const memberEmail = (member.email || '').trim().toLowerCase();
  const memberCode = (member.studentCode || '').trim().toLowerCase();
  const memberTokens = normMemberName.split(' ').filter(Boolean);

  const rawParts = normAssignee
    .split(/[,;/&+\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const paddedMe = ` ${normMemberName} `;
  return rawParts.some((rawPart) => {
    const trimmedRaw = rawPart.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '').trim();
    if (!trimmedRaw) return false;
    if (trimmedRaw === normMemberName) return true;
    if (memberEmail && trimmedRaw === memberEmail) return true;
    if (memberCode && trimmedRaw === memberCode) return true;

    // Strip parenthetical annotations such as "An (Tech)" or "Nguyễn Thành An (10A1)"
    const cleanPart = rawPart
      .replace(/\([^)]*\)/g, ' ')
      .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleanPart.length < 2) return false;
    if (cleanPart === normMemberName) return true;

    // Full member name contained as whole words (e.g. "Leader Nguyễn Thành An")
    if (` ${cleanPart} `.includes(paddedMe)) return true;

    // Suffix match on word boundary: matches given name ("An") or middle+given ("Thành An"),
    // while preventing middle-name ("Thành" -> "Nguyễn Thành An") or surname ("Nguyễn") collisions.
    if (normMemberName.endsWith(` ${cleanPart}`)) return true;

    // Surname + given name shorthand (e.g. "Nguyễn An" -> "Nguyễn Thành An")
    const partTokens = cleanPart.split(' ').filter(Boolean);
    if (
      partTokens.length === 2 &&
      memberTokens.length >= 2 &&
      partTokens[0] === memberTokens[0] &&
      partTokens[1] === memberTokens[memberTokens.length - 1]
    ) {
      return true;
    }

    return false;
  });
}

function matchesTeamTaskAssignee(
  task: TeamTask,
  member: AttendanceAllowedMember,
  matchedUser?: DbUser
): boolean {
  if (!Array.isArray(task.assignees) || task.assignees.length === 0) return false;
  const memberEmail = member.email.trim().toLowerCase();
  const normMemberName = normalizeViText(member.displayName);

  return task.assignees.some((a) => {
    if (!a) return false;
    if (a.memberKey === member.id) return true;
    if (matchedUser && a.userId && a.userId === matchedUser.id) return true;
    if (matchedUser && a.memberKey === `user_${matchedUser.id}`) return true;
    if (a.memberKey.trim().toLowerCase() === memberEmail) return true;
    if (a.displayName && normalizeViText(a.displayName) === normMemberName) return true;
    return false;
  });
}

function teamTaskStatusLabel(status: TeamTask['status']): string {
  switch (status) {
    case 'todo':
      return 'Chưa bắt đầu';
    case 'in_progress':
      return 'Đang làm';
    case 'review_requested':
      return 'Chờ Mentor duyệt';
    case 'changes_requested':
      return 'Cần chỉnh sửa';
    case 'completed':
      return 'Hoàn thành';
    default:
      return status;
  }
}

function getSiteBaseUrl(): string {
  return (process.env.PUBLIC_SITE_URL || 'https://25152.vn').replace(/\/+$/, '');
}

function computeDigestFingerprint(items: ReminderDigestItem[]): string {
  const raw = items
    .map((i) => `${i.source}:${i.id}:${i.dueDate}`)
    .sort()
    .join('|');
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
}

function formatDaysLeftVi(daysLeft: number): string {
  if (daysLeft < 0) return `Quá hạn ${Math.abs(daysLeft)} ngày`;
  if (daysLeft === 0) return 'Hạn HÔM NAY';
  if (daysLeft === 1) return 'Còn 1 ngày';
  return `Còn ${daysLeft} ngày`;
}

function extractPersonalZaloUid(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^group:/i.test(trimmed)) return '';
  return trimmed;
}

const MENTION_WORD_CHAR_RE = /[\p{L}\p{N}\p{M}_]/u;

function isMentionBoundaryOk(text: string, start: number, end: number): boolean {
  const prevChar = start > 0 ? text[start - 1] : '';
  const nextChar = end < text.length ? text[end] : '';
  if (prevChar && MENTION_WORD_CHAR_RE.test(prevChar)) return false;
  if (nextChar && MENTION_WORD_CHAR_RE.test(nextChar)) return false;
  return true;
}

export function computeZaloMentionsForText(
  text: string,
  members: Array<
    Pick<AttendanceAllowedMember, 'displayName'> & { id?: string; zaloUserId?: string }
  >,
  zaloUserIdByMemberId?: Record<string, string>
): ZaloGroupMention[] {
  if (!text || !Array.isArray(members) || members.length === 0) return [];

  const seenTokens = new Set<string>();
  const candidates: Array<{ token: string; displayName: string; uid: string }> = [];

  for (const member of members) {
    const displayName = (member.displayName || '').trim();
    if (!displayName) continue;
    const rawUid =
      member.zaloUserId !== undefined
        ? member.zaloUserId
        : member.id && zaloUserIdByMemberId
          ? zaloUserIdByMemberId[member.id]
          : '';
    const uid = extractPersonalZaloUid(rawUid);
    if (!uid) continue;

    const token = `@${displayName}`;
    if (seenTokens.has(token)) continue;
    seenTokens.add(token);
    candidates.push({ token, displayName, uid });
  }

  // Match longer names first to prevent prefix collisions (e.g. "@Nguyễn Văn An Khang" vs "@Nguyễn Văn An")
  candidates.sort((a, b) => b.token.length - a.token.length);

  const occupied: Array<[number, number]> = [];
  const mentions: ZaloGroupMention[] = [];

  for (const cand of candidates) {
    let from = 0;
    while (from < text.length) {
      const idx = text.indexOf(cand.token, from);
      if (idx === -1) break;
      const end = idx + cand.token.length;
      const overlaps = occupied.some(([s, e]) => idx < e && end > s);
      if (!overlaps && isMentionBoundaryOk(text, idx, end)) {
        occupied.push([idx, end]);
        mentions.push({
          uid: cand.uid,
          pos: idx,
          len: cand.token.length,
          displayName: cand.displayName,
        });
        from = end;
      } else {
        from = idx + 1;
      }
    }
  }

  mentions.sort((a, b) => a.pos - b.pos);
  return mentions;
}

function findFeedbackWebFormUrl(items: ReminderDigestItem[]): string | undefined {
  for (const item of items) {
    if (item.docUrl === FEEDBACK_WEB_FORM_URL) return FEEDBACK_WEB_FORM_URL;
    const normCode = (item.code || '').trim().toUpperCase();
    if (normCode === 'FTC-001' || normalizeViText(item.title).includes('feedback web')) {
      return item.docUrl || FEEDBACK_WEB_FORM_URL;
    }
  }
  return undefined;
}

export function buildMemberReminderMessageText(
  member: MemberReminderDigest['member'],
  items: ReminderDigestItem[],
  summary: MemberReminderDigest['summary'],
  displayDate: string
): string {
  const siteBase = getSiteBaseUrl();
  const overdue = items.filter((i) => i.urgency === 'overdue');
  const today = items.filter((i) => i.urgency === 'today');
  const upcoming = items.filter((i) => i.urgency === 'upcoming');

  const classSuffix = member.className ? ` (${member.className})` : '';
  const lines: string[] = [
    `📌 F3DN #25152 · NHẮC DEADLINE`,
    `📅 Ngày ${displayDate}`,
    `────────────────────`,
    `Xin chào ${member.displayName}${classSuffix},`,
    `Bạn có ${summary.total} nhiệm vụ cần chú ý (${summary.overdue} quá hạn · ${summary.today} hôm nay · ${summary.upcoming} sắp đến hạn):`,
  ];

  const appendGroup = (header: string, list: ReminderDigestItem[]) => {
    if (list.length === 0) return;
    lines.push('', header);
    for (const item of list) {
      const tag = item.source === 'team-task' ? '[Team]' : `[Sheet${item.code ? ` ${item.code}` : ''}]`;
      lines.push(`• ${tag} ${item.title}`);
      lines.push(`  ↳ Hạn ${item.dueDateDisplay} (${formatDaysLeftVi(item.daysLeft)})`);
    }
  };

  appendGroup('🔴 QUÁ HẠN:', overdue);
  appendGroup('🟠 HẠN HÔM NAY:', today);
  appendGroup('🔵 SẮP ĐẾN HẠN:', upcoming);

  const feedbackFormUrl = findFeedbackWebFormUrl(items);

  lines.push(
    '',
    `────────────────────`,
    ...(feedbackFormUrl ? [`📝 Form Feedback web: ${feedbackFormUrl}`] : []),
    `🔗 Quản lý đội: ${siteBase}/#/team`,
    `🔗 Điểm danh & Deadlines: ${siteBase}/#/attendance`,
    `— F3DN #25152 Deadline Bot`
  );

  return lines.join('\n');
}

export const buildZaloMessageText = buildMemberReminderMessageText;

export function buildGroupReminderMessageText(
  digests: MemberReminderDigest[],
  dateKeyOrDisplayDate: string,
  overallSummary?: ReminderPreviewResult['summary']
): GroupReminderPreview {
  const summary: ReminderPreviewResult['summary'] = overallSummary ?? {
    membersWithDeadlines: digests.length,
    totalItems: digests.reduce((sum, d) => sum + d.summary.total, 0),
    overdue: digests.reduce((sum, d) => sum + d.summary.overdue, 0),
    today: digests.reduce((sum, d) => sum + d.summary.today, 0),
    upcoming: digests.reduce((sum, d) => sum + d.summary.upcoming, 0),
  };

  if (digests.length === 0) {
    return {
      messageText: '',
      mentions: [],
      memberCount: 0,
      summary,
    };
  }

  const displayDate = ISO_DATE_RE.test(dateKeyOrDisplayDate)
    ? formatIsoToDmy(dateKeyOrDisplayDate)
    : dateKeyOrDisplayDate;
  const siteBase = getSiteBaseUrl();

  const headerLines: string[] = [
    `📌 F3DN #25152 · TỔNG HỢP DEADLINE`,
    `📅 Ngày ${displayDate} · ${summary.membersWithDeadlines} thành viên · ${summary.totalItems} nhiệm vụ`,
    `🔴 ${summary.overdue} quá hạn · 🟠 ${summary.today} hôm nay · 🔵 ${summary.upcoming} sắp đến hạn`,
    `━━━━━━━━━━━━━━━━━━━━`,
  ];

  let text = headerLines.join('\n');
  const mentions: ZaloGroupMention[] = [];

  for (const digest of digests) {
    const statsParts: string[] = [];
    if (digest.summary.overdue > 0) statsParts.push(`${digest.summary.overdue} quá hạn`);
    if (digest.summary.today > 0) statsParts.push(`${digest.summary.today} hôm nay`);
    if (digest.summary.upcoming > 0) statsParts.push(`${digest.summary.upcoming} sắp đến hạn`);

    const classSuffix = digest.member.className ? ` (${digest.member.className})` : '';
    const cleanName = (digest.member.displayName || '').trim();
    const mentionToken = `@${cleanName}`;

    text += '\n\n';
    const mentionPos = text.length;
    text += `${mentionToken}${classSuffix} — ${statsParts.join(' · ')}`;

    const personalUid = extractPersonalZaloUid(digest.member.zaloUserId);
    if (personalUid && cleanName) {
      mentions.push({
        uid: personalUid,
        pos: mentionPos,
        len: mentionToken.length,
        displayName: cleanName,
      });
    }

    for (const item of digest.items) {
      const icon = item.urgency === 'overdue' ? '🔴' : item.urgency === 'today' ? '🟠' : '🔵';
      const tag = item.source === 'team-task' ? '[Team]' : `[Sheet${item.code ? ` ${item.code}` : ''}]`;
      text += `\n  • ${icon} ${tag} ${item.title} — ${item.dueDateDisplay} (${formatDaysLeftVi(item.daysLeft)})`;
    }
  }

  const feedbackFormUrl = findFeedbackWebFormUrl(digests.flatMap((d) => d.items));

  text +=
    '\n\n' +
    [
      `━━━━━━━━━━━━━━━━━━━━`,
      ...(feedbackFormUrl ? [`📝 Form Feedback web: ${feedbackFormUrl}`] : []),
      `🔗 Quản lý đội: ${siteBase}/#/team`,
      `🔗 Điểm danh & Deadlines: ${siteBase}/#/attendance`,
      `— F3DN #25152 Deadline Bot`,
    ].join('\n');

  return {
    messageText: text,
    mentions,
    memberCount: digests.length,
    summary,
  };
}

function computeGroupDigestFingerprint(
  digests: MemberReminderDigest[],
  normalizedGroupId: string
): string {
  const raw = [
    normalizedGroupId,
    ...digests.map((d) => `${d.member.id}:${d.fingerprint}`).sort(),
  ].join('|');
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
}

function escapeHtml(raw: string): string {
  return (raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildReminderEmailSubject(digest: MemberReminderDigest): string {
  const { summary, member } = digest;
  if (summary.overdue > 0) {
    return `[F3DN #25152] ${summary.overdue} việc quá hạn (${summary.total} deadline) — ${member.displayName}`;
  }
  if (summary.today > 0) {
    return `[F3DN #25152] ${summary.today} việc hạn hôm nay (${summary.total} deadline) — ${member.displayName}`;
  }
  return `[F3DN #25152] Nhắc ${summary.total} deadline sắp tới — ${member.displayName}`;
}

export function buildReminderEmailHtml(
  digest: MemberReminderDigest,
  displayDate: string
): string {
  const siteBase = getSiteBaseUrl();
  const logoUrl = `${siteBase}/Images/Web%20images/F3DN%20logo.jpg`;
  const subject = buildReminderEmailSubject(digest);

  const overdue = digest.items.filter((i) => i.urgency === 'overdue');
  const today = digest.items.filter((i) => i.urgency === 'today');
  const upcoming = digest.items.filter((i) => i.urgency === 'upcoming');

  const renderGroup = (
    title: string,
    accentBg: string,
    accentColor: string,
    borderColor: string,
    list: ReminderDigestItem[]
  ): string => {
    if (list.length === 0) return '';
    const rows = list
      .map((item) => {
        const sourceBadge =
          item.source === 'team-task'
            ? 'Team Task'
            : item.code
              ? `Sheet · ${escapeHtml(item.code)}`
              : 'Google Sheet';
        const safeDocUrl =
          item.docUrl && /^https?:\/\//i.test(item.docUrl.trim()) ? item.docUrl.trim() : '';
        const docLink = safeDocUrl
          ? ` &nbsp;·&nbsp; <a href="${escapeHtml(safeDocUrl)}" target="_blank" rel="noopener noreferrer" style="color: #1d4ed8; text-decoration: underline;">Tài liệu</a>`
          : '';
        return `
          <tr>
            <td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0;">
              <div style="font-size: 13.5px; font-weight: 700; color: #0f172a; line-height: 1.4;">
                ${escapeHtml(item.title)}
              </div>
              <div style="margin-top: 4px; font-size: 11.5px; color: #475569; line-height: 1.5;">
                <span style="display: inline-block; padding: 1px 7px; border-radius: 999px; background-color: #e2e8f0; color: #1e293b; font-weight: 600; font-size: 10.5px;">${sourceBadge}</span>
                &nbsp;·&nbsp;
                <strong style="color: ${accentColor};">${escapeHtml(item.dueDateDisplay)} (${escapeHtml(formatDaysLeftVi(item.daysLeft))})</strong>
                &nbsp;·&nbsp;
                <span>${escapeHtml(item.statusLabel)}</span>${docLink}
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    return `
      <tr>
        <td style="padding: 0 20px 14px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #ffffff; border-radius: 16px; border: 1px solid ${borderColor}; overflow: hidden;">
            <tr>
              <td style="background-color: ${accentBg}; padding: 10px 14px; font-size: 12px; font-weight: 800; letter-spacing: 0.04em; color: ${accentColor};">
                ${title} (${list.length})
              </td>
            </tr>
            ${rows}
          </table>
        </td>
      </tr>
    `;
  };

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin: 0; padding: 20px 12px; background-color: #040a1f; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 580px; margin: 0 auto;">
    <tr>
      <td style="border-radius: 28px; overflow: hidden; background-color: #07133a; background-image: radial-gradient(circle at 50% 10%, #1d4ed8 0%, #0b1e5a 46%, #050d29 100%); box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
          <!-- Brand Header -->
          <tr>
            <td align="center" style="padding: 28px 24px 12px;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align: middle; padding-right: 10px;">
                    <img src="${logoUrl}" alt="F3DN #25152" width="34" height="34" style="display: block; width: 34px; height: 34px; border-radius: 50%; background-color: #ffffff; border: 2px solid #5b9dff; object-fit: cover;" />
                  </td>
                  <td style="vertical-align: middle; font-size: 19px; font-weight: 800; letter-spacing: 0.02em; color: #f4f8ff;">
                    F3DN <span style="font-weight: 600; color: #93c5fd; font-size: 13px;">#25152 · DEADLINE BOT</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Headline -->
          <tr>
            <td align="center" style="padding: 4px 24px 16px;">
              <h1 style="margin: 0; font-size: 26px; line-height: 1.25; font-weight: 800; color: #eef4ff;">
                Nhắc Deadline Cá Nhân
              </h1>
              <p style="margin: 8px 0 0; font-size: 13.5px; color: #bfdbfe;">
                Xin chào <strong>${escapeHtml(digest.member.displayName)}</strong>${digest.member.className ? ` · Lớp ${escapeHtml(digest.member.className)}` : ''} · Ngày ${escapeHtml(displayDate)}
              </p>
            </td>
          </tr>

          <!-- Summary Strip -->
          <tr>
            <td align="center" style="padding: 0 20px 18px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #dce8ff; border-radius: 18px; padding: 14px 16px;">
                <tr>
                  <td align="center" width="33%" style="padding: 4px;">
                    <div style="font-size: 22px; font-weight: 900; color: #b91c1c;">${digest.summary.overdue}</div>
                    <div style="font-size: 11px; font-weight: 700; color: #1e3a8a; text-transform: uppercase;">🔴 Quá hạn</div>
                  </td>
                  <td align="center" width="33%" style="padding: 4px; border-left: 1px solid #bfdbfe; border-right: 1px solid #bfdbfe;">
                    <div style="font-size: 22px; font-weight: 900; color: #c2410c;">${digest.summary.today}</div>
                    <div style="font-size: 11px; font-weight: 700; color: #1e3a8a; text-transform: uppercase;">🟠 Hôm nay</div>
                  </td>
                  <td align="center" width="33%" style="padding: 4px;">
                    <div style="font-size: 22px; font-weight: 900; color: #1d4ed8;">${digest.summary.upcoming}</div>
                    <div style="font-size: 11px; font-weight: 700; color: #1e3a8a; text-transform: uppercase;">🔵 Sắp đến hạn</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Task Groups -->
          ${renderGroup('🔴 QUÁ HẠN CẦN XỬ LÝ NGAY', '#fee2e2', '#b91c1c', '#fecaca', overdue)}
          ${renderGroup('🟠 HẠN CHÓT HÔM NAY', '#ffedd5', '#c2410c', '#fed7aa', today)}
          ${renderGroup('🔵 SẮP ĐẾN HẠN', '#dbeafe', '#1d4ed8', '#bfdbfe', upcoming)}

          <!-- Action Buttons -->
          <tr>
            <td align="center" style="padding: 6px 20px 24px;">
              <a href="${siteBase}/#/team" target="_blank" rel="noopener noreferrer" style="display: inline-block; margin: 4px 6px; background-color: #2563eb; color: #ffffff; font-size: 13px; font-weight: 700; text-decoration: none; padding: 11px 22px; border-radius: 999px;">
                Mở Quản lý đội (#/team)
              </a>
              <a href="${siteBase}/#/attendance" target="_blank" rel="noopener noreferrer" style="display: inline-block; margin: 4px 6px; background-color: #e0ecff; color: #0f256e; font-size: 13px; font-weight: 700; text-decoration: none; padding: 11px 22px; border-radius: 999px;">
                Xem Deadlines (#/attendance)
              </a>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td align="center" style="background-color: #ffffff; border-radius: 26px 26px 0 0; padding: 18px 24px 22px;">
              <p style="margin: 0; font-size: 11.5px; line-height: 1.6; color: #64748b;">
                Email nhắc deadline tự động dành riêng cho <strong>${escapeHtml(digest.member.displayName)}</strong>.<br />
                Đội tuyển Robotics FPT 3 Da Nang · FIRST Tech Challenge #25152 · <a href="${siteBase}" style="color: #1d4ed8; text-decoration: none; font-weight: 700;">25152.vn</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

export async function buildMemberReminderDigests(
  db: DatabaseState,
  config: ReminderBotConfig,
  opts?: { forceSheetSync?: boolean; memberId?: string; todayIso?: string }
): Promise<ReminderPreviewResult> {
  const vnNow = getNowVnParts();
  const dateKey = opts?.todayIso && ISO_DATE_RE.test(opts.todayIso) ? opts.todayIso : vnNow.dateKey;
  const displayDate = formatIsoToDmy(dateKey);
  const cfg = normalizeReminderBotConfig(config);

  const allowedMembers =
    db.attendance && Array.isArray(db.attendance.allowedMembers)
      ? db.attendance.allowedMembers
      : createDefaultAllowedMembers();
  const enabledMembers = allowedMembers.filter(
    (m) => m.enabled && (!opts?.memberId || m.id === opts.memberId)
  );

  const usersByEmail = new Map<string, DbUser>();
  for (const u of db.users || []) {
    const em = (u.email || '').trim().toLowerCase();
    if (em) usersByEmail.set(em, u);
  }

  const teamTasks = cfg.includeTeamTasks
    ? (db.teamManagement?.tasks || []).filter(
        (t) => t.status !== 'completed' && Boolean(t.dueDate && ISO_DATE_RE.test(t.dueDate))
      )
    : [];

  let sheetSync: SheetSyncMeta = {
    enabled: cfg.includeSheetDeadlines,
    ok: true,
    itemCount: 0,
  };
  let sheetItems: Awaited<ReturnType<typeof fetchAttendanceDeadlines>>['items'] = [];
  let feedbackSubmitters: FeedbackWebSubmission[] = [];

  if (cfg.includeSheetDeadlines) {
    try {
      const [snap, submitters] = await Promise.all([
        fetchAttendanceDeadlines(
          db.attendance?.config?.deadlineSheetUrl,
          allowedMembers,
          { force: opts?.forceSheetSync }
        ),
        fetchFeedbackWebSubmitters(undefined, { force: opts?.forceSheetSync }),
      ]);
      sheetItems = snap.items.filter((i) => i.status !== 'completed' && Boolean(i.dueDate));
      feedbackSubmitters = submitters;
      sheetSync = {
        enabled: true,
        ok: snap.ok,
        fetchedAt: snap.fetchedAt,
        itemCount: sheetItems.length,
        error: snap.error,
        errorCode: snap.errorCode,
      };
    } catch (err) {
      sheetSync = {
        enabled: true,
        ok: false,
        itemCount: 0,
        error: err instanceof Error ? err.message : 'Failed to fetch Google Sheet deadlines',
        errorCode: 'FETCH_FAILED',
      };
    }
  }

  const existingLogs = db.teamManagement?.reminderLogs || [];
  const digests: MemberReminderDigest[] = [];

  for (const member of enabledMembers) {
    const matchedUser = usersByEmail.get(member.email.trim().toLowerCase());
    const items: ReminderDigestItem[] = [];

    // Source 1: Team Management Tasks
    for (const task of teamTasks) {
      if (!task.dueDate) continue;
      if (!matchesTeamTaskAssignee(task, member, matchedUser)) continue;
      const daysLeft = diffDaysIso(task.dueDate, dateKey);
      if (daysLeft === null || daysLeft > cfg.daysBefore) continue;

      const urgency: ReminderDigestItem['urgency'] =
        daysLeft < 0 ? 'overdue' : daysLeft === 0 ? 'today' : 'upcoming';

      items.push({
        id: task.id,
        source: 'team-task',
        title: task.title,
        dueDate: task.dueDate,
        dueDateDisplay: formatIsoToDmy(task.dueDate),
        daysLeft,
        urgency,
        priority: task.priority,
        statusLabel: teamTaskStatusLabel(task.status),
        docUrl: resolveAutoDocUrl(undefined, task.title),
      });
    }

    // Source 2: Google Sheet Deadlines
    for (const dl of sheetItems) {
      if (!matchesSheetAssignee(dl.assignee, member)) continue;
      // Auto-skip Feedback web (FTC-001) if member already submitted the Feedback Google Form
      if (isFeedbackWebItem(dl.title, dl.code) && hasMemberSubmittedFeedback(member.displayName, feedbackSubmitters)) {
        continue;
      }
      const daysLeft = diffDaysIso(dl.dueDate, dateKey);
      if (daysLeft === null || daysLeft > cfg.daysBefore) continue;

      const urgency: ReminderDigestItem['urgency'] =
        daysLeft < 0 ? 'overdue' : daysLeft === 0 ? 'today' : 'upcoming';

      items.push({
        id: dl.id,
        source: 'sheet-deadline',
        category: dl.category,
        code: dl.code,
        title: dl.title,
        dueDate: dl.dueDate,
        dueDateDisplay: dl.dueDateDisplay || formatIsoToDmy(dl.dueDate),
        daysLeft,
        urgency,
        priority: dl.priority,
        statusLabel: dl.rawStatus || 'Chưa hoàn thành',
        sourceTab: dl.sourceTab,
        docUrl: resolveAutoDocUrl(dl.docUrl, dl.title, dl.code),
      });
    }

    if (items.length === 0) continue;

    // Sort: most overdue first, then today, then soonest upcoming
    items.sort((a, b) => {
      if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
      if (a.source !== b.source) return a.source === 'team-task' ? -1 : 1;
      return a.title.localeCompare(b.title);
    });

    const summary = {
      total: items.length,
      overdue: items.filter((i) => i.urgency === 'overdue').length,
      today: items.filter((i) => i.urgency === 'today').length,
      upcoming: items.filter((i) => i.urgency === 'upcoming').length,
    };

    const fingerprint = computeDigestFingerprint(items);
    const memberInfo: MemberReminderDigest['member'] = {
      id: member.id,
      displayName: member.displayName,
      email: member.email,
      className: member.className,
      studentCode: member.studentCode,
      department: member.department,
      zaloUserId: cfg.zaloUserIdByMemberId[member.id] || '',
    };

    const alreadySentGmail = existingLogs.some(
      (l) =>
        l.dateKey === dateKey &&
        l.memberId === member.id &&
        l.channel === 'gmail' &&
        l.status === 'sent' &&
        l.fingerprint === fingerprint
    );
    const alreadySentZalo = existingLogs.some(
      (l) =>
        l.dateKey === dateKey &&
        l.memberId === member.id &&
        l.channel === 'zalo' &&
        l.status === 'sent' &&
        l.fingerprint === fingerprint
    );

    digests.push({
      member: memberInfo,
      dateKey,
      fingerprint,
      summary,
      items,
      messageText: buildZaloMessageText(memberInfo, items, summary, displayDate),
      alreadySentToday: {
        gmail: alreadySentGmail,
        zalo: alreadySentZalo,
      },
    });
  }

  // Sort members: most overdue first, then most total tasks, then name
  digests.sort((a, b) => {
    if (a.summary.overdue !== b.summary.overdue) return b.summary.overdue - a.summary.overdue;
    if (a.summary.today !== b.summary.today) return b.summary.today - a.summary.today;
    if (a.summary.total !== b.summary.total) return b.summary.total - a.summary.total;
    return a.member.displayName.localeCompare(b.member.displayName);
  });

  const overallSummary = {
    membersWithDeadlines: digests.length,
    totalItems: digests.reduce((sum, d) => sum + d.summary.total, 0),
    overdue: digests.reduce((sum, d) => sum + d.summary.overdue, 0),
    today: digests.reduce((sum, d) => sum + d.summary.today, 0),
    upcoming: digests.reduce((sum, d) => sum + d.summary.upcoming, 0),
  };

  const groupPreview = buildGroupReminderMessageText(digests, dateKey, overallSummary);

  return {
    dateKey,
    daysBefore: cfg.daysBefore,
    sheetSync,
    mailConfigured: isMailConfigured(),
    summary: overallSummary,
    groupPreview,
    digests,
  };
}

async function sendGmailForDigest(
  digest: MemberReminderDigest
): Promise<{ sent: boolean; provider?: string; error?: string }> {
  if (!digest.member.email) {
    return { sent: false, error: 'Thành viên chưa có địa chỉ email.' };
  }
  const displayDate = formatIsoToDmy(digest.dateKey);
  const subject = buildReminderEmailSubject(digest);
  const html = buildReminderEmailHtml(digest, displayDate);
  const text = digest.messageText;
  const res = await sendCustomEmail({
    to: digest.member.email,
    subject,
    html,
    text,
  });
  return {
    sent: res.sent,
    provider: res.provider,
    error: res.error,
  };
}

async function sendZaloForDigest(
  digest: MemberReminderDigest,
  config: ReminderBotConfig
): Promise<{ sent: boolean; provider?: string; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OUTBOUND_TIMEOUT_MS);

  try {
    if (config.zaloMode === 'oa') {
      const token = (config.zaloOaAccessToken || '').trim();
      const zaloUserId = (digest.member.zaloUserId || '').trim();
      if (!token) {
        return { sent: false, provider: 'zalo-oa', error: 'Chưa cấu hình Zalo OA Access Token.' };
      }
      if (!zaloUserId) {
        return {
          sent: false,
          provider: 'zalo-oa',
          error: `Chưa gắn Zalo User ID cho ${digest.member.displayName}.`,
        };
      }

      const resp = await fetch('https://openapi.zalo.me/v3.0/oa/message/cs', {
        method: 'POST',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          access_token: token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          recipient: { user_id: zaloUserId },
          message: { text: digest.messageText.slice(0, 2000) },
        }),
      });
      const rawText = await resp.text().catch(() => '');
      if (!resp.ok) {
        return {
          sent: false,
          provider: 'zalo-oa',
          error: `Zalo OA HTTP ${resp.status}: ${rawText.slice(0, 160)}`,
        };
      }
      try {
        const parsed = JSON.parse(rawText) as { error?: number; message?: string };
        if (typeof parsed.error === 'number' && parsed.error !== 0) {
          return {
            sent: false,
            provider: 'zalo-oa',
            error: `Zalo OA error ${parsed.error}: ${parsed.message || 'Unknown error'}`,
          };
        }
      } catch {
        // non-JSON 200 response
      }
      return { sent: true, provider: 'zalo-oa' };
    }

    // Webhook mode (n8n / Make / zca-js / custom bridge)
    const validation = await validateExternalWebhookUrl(config.zaloWebhookUrl, { resolveDns: true });
    if (!validation.valid || !validation.normalizedUrl) {
      return {
        sent: false,
        provider: 'zalo-webhook',
        error: validation.error || 'Zalo Webhook URL không hợp lệ.',
      };
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'F3DN-Deadline-Bot/1.0',
    };
    if (config.zaloWebhookSecret.trim()) {
      headers['X-Webhook-Secret'] = config.zaloWebhookSecret.trim();
    }

    const resp = await fetch(validation.normalizedUrl, {
      method: 'POST',
      redirect: 'manual',
      signal: controller.signal,
      headers,
      body: JSON.stringify({
        event: 'deadline_reminder',
        sentAt: new Date().toISOString(),
        dateKey: digest.dateKey,
        member: {
          id: digest.member.id,
          displayName: digest.member.displayName,
          className: digest.member.className,
          studentCode: digest.member.studentCode,
          department: digest.member.department,
          zaloUserId: digest.member.zaloUserId,
        },
        summary: digest.summary,
        items: digest.items,
        messageText: digest.messageText,
      }),
    });

    if (resp.status >= 300 && resp.status < 400) {
      return {
        sent: false,
        provider: 'zalo-webhook',
        error: `Webhook không được phép chuyển hướng (HTTP ${resp.status}) để đảm bảo an toàn SSRF.`,
      };
    }

    if (!resp.ok) {
      const body = await resp.text().catch(() => '');
      return {
        sent: false,
        provider: 'zalo-webhook',
        error: `Webhook HTTP ${resp.status}: ${body.slice(0, 160)}`,
      };
    }

    return { sent: true, provider: 'zalo-webhook' };
  } catch (err) {
    return {
      sent: false,
      provider: config.zaloMode === 'oa' ? 'zalo-oa' : 'zalo-webhook',
      error: err instanceof Error ? err.message : 'Lỗi kết nối Zalo',
    };
  } finally {
    clearTimeout(timer);
  }
}

const GROUP_RECIPIENT_ID = 'zalo_group';
const GROUP_DISPLAY_NAME = 'Nhóm Zalo F3DN';

async function sendZaloForGroup(
  preview: ReminderPreviewResult,
  config: ReminderBotConfig,
  normalizedGroupId: string,
  override?: { messageText: string; mentions: ZaloGroupMention[] }
): Promise<{ sent: boolean; provider?: string; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OUTBOUND_TIMEOUT_MS);

  try {
    if (config.zaloMode === 'oa') {
      return {
        sent: false,
        provider: 'zalo-oa',
        error:
          'Zalo OA API v3 không hỗ trợ gửi vào Nhóm Zalo. Vui lòng chuyển sang chế độ Zalo Webhook (zca-js/n8n).',
      };
    }

    if (!normalizedGroupId) {
      return {
        sent: false,
        provider: 'zalo-webhook',
        error: 'Chưa cấu hình Zalo Group ID.',
      };
    }

    const validation = await validateExternalWebhookUrl(config.zaloWebhookUrl, { resolveDns: true });
    if (!validation.valid || !validation.normalizedUrl) {
      return {
        sent: false,
        provider: 'zalo-webhook',
        error: validation.error || 'Zalo Webhook URL không hợp lệ.',
      };
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'F3DN-Deadline-Bot/1.0',
    };
    if (config.zaloWebhookSecret.trim()) {
      headers['X-Webhook-Secret'] = config.zaloWebhookSecret.trim();
    }

    const groupPayload = preview.groupPreview;
    const messageText = override ? override.messageText : groupPayload.messageText;
    const rawMentions = override ? override.mentions : groupPayload.mentions;
    const mentions = rawMentions.map(({ pos, uid, len }) => ({ pos, uid, len }));
    const groupItems = preview.digests.flatMap((d) =>
      d.items.map((item) => ({
        ...item,
        memberId: d.member.id,
        memberName: d.member.displayName,
        className: d.member.className,
        department: d.member.department,
      }))
    );

    const resp = await fetch(validation.normalizedUrl, {
      method: 'POST',
      redirect: 'manual',
      signal: controller.signal,
      headers,
      body: JSON.stringify({
        event: 'deadline_reminder_group',
        sentAt: new Date().toISOString(),
        dateKey: preview.dateKey,
        member: {
          id: 'group',
          displayName: GROUP_DISPLAY_NAME,
          department: 'all',
          zaloUserId: normalizedGroupId,
        },
        summary: preview.summary,
        membersCount: preview.digests.length,
        items: groupItems,
        messageText,
        mentions,
      }),
    });

    if (resp.status >= 300 && resp.status < 400) {
      return {
        sent: false,
        provider: 'zalo-webhook',
        error: `Webhook không được phép chuyển hướng (HTTP ${resp.status}) để đảm bảo an toàn SSRF.`,
      };
    }

    if (!resp.ok) {
      const body = await resp.text().catch(() => '');
      return {
        sent: false,
        provider: 'zalo-webhook',
        error: `Webhook HTTP ${resp.status}: ${body.slice(0, 160)}`,
      };
    }

    return { sent: true, provider: 'zalo-webhook' };
  } catch (err) {
    return {
      sent: false,
      provider: config.zaloMode === 'oa' ? 'zalo-oa' : 'zalo-webhook',
      error: err instanceof Error ? err.message : 'Lỗi kết nối Zalo',
    };
  } finally {
    clearTimeout(timer);
  }
}

let reminderRunQueue: Promise<unknown> = Promise.resolve();

export function runDeadlineReminders(opts: {
  channels?: ReminderChannel[];
  memberId?: string;
  target?: 'all' | 'group';
  customMessageText?: string;
  force?: boolean;
  triggeredBy: 'cron' | 'manual' | 'scheduler';
  forceSheetSync?: boolean;
  respectEnabledFlag?: boolean;
}): Promise<ReminderRunResult> {
  const task = reminderRunQueue.then(() => runDeadlineRemindersInternal(opts));
  reminderRunQueue = task.then(
    () => undefined,
    () => undefined
  );
  return task;
}

async function runDeadlineRemindersInternal(opts: {
  channels?: ReminderChannel[];
  memberId?: string;
  target?: 'all' | 'group';
  customMessageText?: string;
  force?: boolean;
  triggeredBy: 'cron' | 'manual' | 'scheduler';
  forceSheetSync?: boolean;
  respectEnabledFlag?: boolean;
}): Promise<ReminderRunResult> {
  const dbSnapshot = await readDb();
  const teamSnap = dbSnapshot.teamManagement || createDefaultTeamManagementState();
  const cfg = normalizeReminderBotConfig(teamSnap.reminderBot);
  const vnNow = getNowVnParts();

  if (opts.respectEnabledFlag && !cfg.enabled) {
    return {
      ok: true,
      dateKey: vnNow.dateKey,
      skipped: true,
      reason: 'BOT_DISABLED',
      sheetSync: { enabled: cfg.includeSheetDeadlines, ok: true, itemCount: 0 },
      summary: { targetedMembers: 0, sent: 0, failed: 0, skipped: 0 },
      results: [],
    };
  }

  const isGroupOnly = opts.target === 'group' || opts.memberId === '__group__';
  const effectiveMemberId = isGroupOnly ? undefined : opts.memberId;
  const customMessage =
    typeof opts.customMessageText === 'string'
      ? truncateUtf16Safe(opts.customMessageText.trim(), MAX_CUSTOM_MESSAGE_LEN)
      : '';

  const activeChannels: ReminderChannel[] =
    opts.channels && opts.channels.length > 0
      ? Array.from(new Set(opts.channels))
      : isGroupOnly
        ? (['zalo'] as ReminderChannel[])
        : ([
            ...(cfg.gmailEnabled ? (['gmail'] as const) : []),
            ...(cfg.zaloEnabled ? (['zalo'] as const) : []),
          ] as ReminderChannel[]);

  if (activeChannels.length === 0) {
    return {
      ok: true,
      dateKey: vnNow.dateKey,
      skipped: true,
      reason: 'NO_CHANNEL_ENABLED',
      sheetSync: { enabled: cfg.includeSheetDeadlines, ok: true, itemCount: 0 },
      summary: { targetedMembers: 0, sent: 0, failed: 0, skipped: 0 },
      results: [],
    };
  }

  const preview = await buildMemberReminderDigests(dbSnapshot, cfg, {
    forceSheetSync: opts.forceSheetSync,
    memberId: effectiveMemberId,
  });

  const results: ReminderSendEntryResult[] = [];
  const newLogs: ReminderDeliveryLog[] = [];
  let sentCount = 0;
  let failedCount = 0;
  let skippedCount = 0;

  if (!isGroupOnly) {
    for (const digest of preview.digests) {
      for (const channel of activeChannels) {
        if (channel === 'zalo' && !cfg.zaloDmEnabled) {
          if (effectiveMemberId) {
            failedCount += 1;
            results.push({
              memberId: digest.member.id,
              memberName: digest.member.displayName,
              channel: 'zalo',
              status: 'failed',
              itemCount: digest.summary.total,
              provider: cfg.zaloMode === 'oa' ? 'zalo-oa' : 'zalo-webhook',
              error:
                'Chức năng gửi Inbox riêng từng thành viên đang tắt. Hãy bật lại trong cấu hình nếu muốn gửi riêng.',
            });
          }
          continue;
        }

        const isCustomSingle = Boolean(effectiveMemberId && customMessage);
        const effectiveFingerprint = isCustomSingle
          ? crypto
              .createHash('sha256')
              .update(`${digest.fingerprint}|${customMessage}`)
              .digest('hex')
              .slice(0, 16)
          : digest.fingerprint;
        const existingMemberLogs = dbSnapshot.teamManagement?.reminderLogs || [];
        const alreadySent = isCustomSingle
          ? existingMemberLogs.some(
              (l) =>
                l.dateKey === digest.dateKey &&
                l.memberId === digest.member.id &&
                l.channel === channel &&
                l.status === 'sent' &&
                l.fingerprint === effectiveFingerprint
            )
          : channel === 'gmail'
            ? digest.alreadySentToday.gmail
            : digest.alreadySentToday.zalo;

        if (!opts.force && alreadySent) {
          skippedCount += 1;
          results.push({
            memberId: digest.member.id,
            memberName: digest.member.displayName,
            channel,
            status: 'skipped',
            itemCount: digest.summary.total,
          });
          continue;
        }

        const effectiveDigest = isCustomSingle
          ? { ...digest, messageText: customMessage }
          : digest;

        const sendRes =
          channel === 'gmail'
            ? await sendGmailForDigest(effectiveDigest)
            : await sendZaloForDigest(effectiveDigest, cfg);

        const status: ReminderDeliveryStatus = sendRes.sent ? 'sent' : 'failed';
        if (status === 'sent') sentCount += 1;
        else failedCount += 1;

        results.push({
          memberId: digest.member.id,
          memberName: digest.member.displayName,
          channel,
          status,
          itemCount: digest.summary.total,
          provider: sendRes.provider,
          error: sendRes.error,
        });

        newLogs.push({
          id: `remlog_${crypto.randomBytes(6).toString('hex')}`,
          dateKey: digest.dateKey,
          memberId: digest.member.id,
          memberName: digest.member.displayName,
          memberEmail: digest.member.email,
          channel,
          status,
          itemCount: digest.summary.total,
          fingerprint: effectiveFingerprint,
          provider: sendRes.provider,
          error: sendRes.error,
          triggeredBy: opts.triggeredBy,
          sentAt: new Date().toISOString(),
        });
      }
    }
  }

  // Zalo Group summary delivery (1 aggregated POST for the whole team)
  const normalizedGroupId = normalizeZaloGroupId(cfg.zaloGroupId);
  if (isGroupOnly && !activeChannels.includes('zalo')) {
    failedCount += 1;
    results.push({
      memberId: GROUP_RECIPIENT_ID,
      memberName: GROUP_DISPLAY_NAME,
      channel: 'zalo',
      status: 'failed',
      itemCount: preview.summary.totalItems,
      provider: cfg.zaloMode === 'oa' ? 'zalo-oa' : 'zalo-webhook',
      error: 'Gửi nhắc vào Nhóm chỉ hỗ trợ kênh Zalo.',
    });
  }
  const shouldAttemptGroup =
    activeChannels.includes('zalo') &&
    (isGroupOnly || (!effectiveMemberId && cfg.zaloGroupEnabled && Boolean(normalizedGroupId)));

  if (shouldAttemptGroup) {
    if (isGroupOnly && (!cfg.zaloGroupEnabled || !normalizedGroupId)) {
      const errMsg = !cfg.zaloGroupEnabled
        ? 'Chức năng gửi vào Nhóm Zalo đang tắt. Hãy bật và lưu cấu hình trước.'
        : 'Chưa cấu hình Zalo Group ID.';
      failedCount += 1;
      results.push({
        memberId: GROUP_RECIPIENT_ID,
        memberName: GROUP_DISPLAY_NAME,
        channel: 'zalo',
        status: 'failed',
        itemCount: preview.summary.totalItems,
        provider: cfg.zaloMode === 'oa' ? 'zalo-oa' : 'zalo-webhook',
        error: errMsg,
      });
    } else if ((preview.digests.length > 0 || (isGroupOnly && Boolean(customMessage))) && normalizedGroupId) {
      const baseFingerprint = computeGroupDigestFingerprint(preview.digests, normalizedGroupId);
      const groupFingerprint =
        isGroupOnly && customMessage
          ? crypto
              .createHash('sha256')
              .update(`${baseFingerprint}|${customMessage}`)
              .digest('hex')
              .slice(0, 16)
          : baseFingerprint;
      const existingLogs = dbSnapshot.teamManagement?.reminderLogs || [];
      const alreadySentGroupToday = existingLogs.some(
        (l) =>
          l.dateKey === preview.dateKey &&
          l.memberId === GROUP_RECIPIENT_ID &&
          l.channel === 'zalo' &&
          l.status === 'sent' &&
          l.fingerprint === groupFingerprint
      );

      if (!opts.force && alreadySentGroupToday) {
        skippedCount += 1;
        results.push({
          memberId: GROUP_RECIPIENT_ID,
          memberName: GROUP_DISPLAY_NAME,
          channel: 'zalo',
          status: 'skipped',
          itemCount: preview.summary.totalItems,
        });
      } else {
        let groupOverride: { messageText: string; mentions: ZaloGroupMention[] } | undefined;
        if (isGroupOnly && customMessage) {
          const allowedMembers =
            dbSnapshot.attendance && Array.isArray(dbSnapshot.attendance.allowedMembers)
              ? dbSnapshot.attendance.allowedMembers
              : createDefaultAllowedMembers();
          const enabledAllowedMembers = allowedMembers.filter((m) => m.enabled);
          const computedMentions = computeZaloMentionsForText(
            customMessage,
            enabledAllowedMembers,
            cfg.zaloUserIdByMemberId
          );
          groupOverride = {
            messageText: customMessage,
            mentions: computedMentions,
          };
        }
        const sendRes = await sendZaloForGroup(preview, cfg, normalizedGroupId, groupOverride);
        const status: ReminderDeliveryStatus = sendRes.sent ? 'sent' : 'failed';
        if (status === 'sent') sentCount += 1;
        else failedCount += 1;

        results.push({
          memberId: GROUP_RECIPIENT_ID,
          memberName: GROUP_DISPLAY_NAME,
          channel: 'zalo',
          status,
          itemCount: preview.summary.totalItems,
          provider: sendRes.provider,
          error: sendRes.error,
        });

        newLogs.push({
          id: `remlog_${crypto.randomBytes(6).toString('hex')}`,
          dateKey: preview.dateKey,
          memberId: GROUP_RECIPIENT_ID,
          memberName: GROUP_DISPLAY_NAME,
          memberEmail: normalizedGroupId,
          channel: 'zalo',
          status,
          itemCount: preview.summary.totalItems,
          fingerprint: groupFingerprint,
          provider: sendRes.provider,
          error: sendRes.error,
          triggeredBy: opts.triggeredBy,
          sentAt: new Date().toISOString(),
        });
      }
    }
  }

  const nowIso = new Date().toISOString();
  await mutateDb((db) => {
    if (!db.teamManagement) {
      db.teamManagement = createDefaultTeamManagementState();
    }
    if (!db.attendance) {
      db.attendance = createDefaultAttendanceState();
    }
    const botCfg = normalizeReminderBotConfig(db.teamManagement.reminderBot);
    botCfg.lastRunAt = nowIso;
    if (opts.triggeredBy !== 'manual') {
      botCfg.lastAutoRunDateVn = preview.dateKey;
    }
    db.teamManagement.reminderBot = botCfg;

    const existing = Array.isArray(db.teamManagement.reminderLogs)
      ? db.teamManagement.reminderLogs
      : [];
    db.teamManagement.reminderLogs = [...newLogs.reverse(), ...existing].slice(
      0,
      MAX_REMINDER_LOGS
    );
  });

  return {
    ok: true,
    dateKey: preview.dateKey,
    lastRunAt: nowIso,
    sheetSync: preview.sheetSync,
    summary: {
      targetedMembers: preview.digests.length,
      sent: sentCount,
      failed: failedCount,
      skipped: skippedCount,
    },
    results,
  };
}

export interface ZaloDirectoryFriend {
  name: string;
  userId: string;
}

export interface ZaloDirectoryGroup {
  name: string;
  groupId: string;
}

export interface ZaloDirectoryResult {
  ok: boolean;
  friends: ZaloDirectoryFriend[];
  groups: ZaloDirectoryGroup[];
  error?: string;
  statusCode?: number;
  code?: string;
}

export interface DirectZaloMentionInput {
  uid: string;
  displayName: string;
}

export interface DirectZaloSendResult {
  ok: boolean;
  sent: boolean;
  targetId: string;
  targetName: string;
  isGroup: boolean;
  mentionsCount: number;
  mentions: ZaloGroupMention[];
  provider?: string;
  error?: string;
  statusCode?: number;
  code?: string;
  log?: ReminderDeliveryLog;
}

const DIRECT_NUMERIC_ID_RE = /^\d{1,40}$/;

export function normalizeDirectZaloTargetId(
  rawTargetId: string
): { valid: boolean; normalizedId: string; isGroup: boolean; error?: string } {
  const trimmed = (rawTargetId || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      normalizedId: '',
      isGroup: false,
      error: 'Vui lòng nhập Zalo User ID hoặc Group ID (group:<id>).',
    };
  }
  if (/^group:/i.test(trimmed)) {
    const normalized = normalizeZaloGroupId(trimmed);
    const inner = normalized.slice('group:'.length);
    if (!inner || !DIRECT_NUMERIC_ID_RE.test(inner)) {
      return {
        valid: false,
        normalizedId: '',
        isGroup: true,
        error: 'Zalo Group ID không hợp lệ (cần định dạng group:<dãy số>).',
      };
    }
    return { valid: true, normalizedId: normalized, isGroup: true };
  }
  if (!DIRECT_NUMERIC_ID_RE.test(trimmed)) {
    return {
      valid: false,
      normalizedId: '',
      isGroup: false,
      error: 'Zalo User ID không hợp lệ (chỉ gồm chữ số, hoặc dùng group:<id> cho Nhóm).',
    };
  }
  return { valid: true, normalizedId: trimmed, isGroup: false };
}

export function deriveZaloDirectoryUrl(normalizedWebhookUrl: string): string {
  const parsed = new URL(normalizedWebhookUrl);
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  parsed.pathname = cleanPath.endsWith('/ids') ? cleanPath : `${cleanPath}/ids`;
  return parsed.toString();
}

export async function fetchZaloDirectory(config: ReminderBotConfig): Promise<ZaloDirectoryResult> {
  const cfg = normalizeReminderBotConfig(config);
  if (cfg.zaloMode !== 'webhook') {
    return {
      ok: false,
      friends: [],
      groups: [],
      statusCode: 400,
      code: 'ZALO_MODE_NOT_WEBHOOK',
      error:
        'Lấy danh bạ Zalo chỉ hỗ trợ chế độ Zalo Webhook (zca-js bridge). Vui lòng chuyển sang chế độ Webhook trong Cấu hình Bot.',
    };
  }

  const validation = await validateExternalWebhookUrl(cfg.zaloWebhookUrl, { resolveDns: true });
  if (!validation.valid || !validation.normalizedUrl) {
    return {
      ok: false,
      friends: [],
      groups: [],
      statusCode: 400,
      code: 'INVALID_WEBHOOK_URL',
      error: validation.error || 'Chưa cấu hình Zalo Webhook URL hợp lệ.',
    };
  }

  const idsUrl = deriveZaloDirectoryUrl(validation.normalizedUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35_000);

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'F3DN-Deadline-Bot/1.0',
    };
    if (cfg.zaloWebhookSecret.trim()) {
      headers['X-Webhook-Secret'] = cfg.zaloWebhookSecret.trim();
    }

    const resp = await fetch(idsUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers,
    });

    if (resp.status >= 300 && resp.status < 400) {
      return {
        ok: false,
        friends: [],
        groups: [],
        statusCode: 502,
        code: 'WEBHOOK_REDIRECT',
        error: `Zalo Bridge không được phép chuyển hướng (HTTP ${resp.status}) để đảm bảo an toàn SSRF.`,
      };
    }

    if (resp.status === 503) {
      return {
        ok: false,
        friends: [],
        groups: [],
        statusCode: 503,
        code: 'BRIDGE_NOT_READY',
        error:
          'Zalo Bridge chưa đăng nhập QR hoặc đang khởi động (HTTP 503). Vui lòng kiểm tra trạng thái đăng nhập trên Zalo Bridge.',
      };
    }

    if (resp.status === 401 || resp.status === 403) {
      return {
        ok: false,
        friends: [],
        groups: [],
        statusCode: 502,
        code: 'BRIDGE_AUTH_FAILED',
        error: `Zalo Bridge từ chối xác thực (HTTP ${resp.status}). Kiểm tra lại X-Webhook-Secret trong Cấu hình Bot.`,
      };
    }

    const rawText = await resp.text().catch(() => '');
    if (!resp.ok) {
      return {
        ok: false,
        friends: [],
        groups: [],
        statusCode: 502,
        code: 'BRIDGE_HTTP_ERROR',
        error: `Zalo Bridge lỗi HTTP ${resp.status}: ${rawText.slice(0, 160)}`,
      };
    }

    let parsed: unknown = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return {
        ok: false,
        friends: [],
        groups: [],
        statusCode: 502,
        code: 'BRIDGE_INVALID_JSON',
        error: 'Zalo Bridge trả về dữ liệu không phải JSON hợp lệ.',
      };
    }

    const obj = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    if (obj.ok === false) {
      const bridgeErr = typeof obj.error === 'string' && obj.error.trim() ? obj.error.trim() : '';
      return {
        ok: false,
        friends: [],
        groups: [],
        statusCode: 502,
        code: 'BRIDGE_REPORTED_ERROR',
        error: bridgeErr
          ? `Zalo Bridge báo lỗi: ${bridgeErr.slice(0, 160)}`
          : 'Zalo Bridge trả về trạng thái lỗi.',
      };
    }
    const rawFriends = Array.isArray(obj.friends) ? obj.friends : [];
    const rawGroups = Array.isArray(obj.groups) ? obj.groups : [];

    const friends: ZaloDirectoryFriend[] = [];
    const seenFriendIds = new Set<string>();
    for (const item of rawFriends) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const userId = String(rec.userId ?? rec.id ?? '').trim();
      if (!userId || seenFriendIds.has(userId)) continue;
      seenFriendIds.add(userId);
      const name = String(rec.name ?? rec.displayName ?? '').trim() || userId;
      friends.push({ name, userId });
    }

    const groups: ZaloDirectoryGroup[] = [];
    const seenGroupIds = new Set<string>();
    for (const item of rawGroups) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const rawGroupId = String(rec.groupId ?? rec.id ?? '').trim();
      const groupId = normalizeZaloGroupId(rawGroupId);
      if (!groupId || seenGroupIds.has(groupId)) continue;
      seenGroupIds.add(groupId);
      const name = String(rec.name ?? rec.groupName ?? '').trim() || groupId;
      groups.push({ name, groupId });
    }

    return { ok: true, friends, groups };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      friends: [],
      groups: [],
      statusCode: isAbort ? 504 : 502,
      code: isAbort ? 'BRIDGE_TIMEOUT' : 'BRIDGE_NETWORK_ERROR',
      error: isAbort
        ? 'Hết thời gian kết nối Zalo Bridge (35s). Bridge có thể đang khởi động lại, vui lòng thử lại sau vài giây.'
        : err instanceof Error
          ? err.message
          : 'Không thể kết nối tới Zalo Bridge.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function sendDirectZaloMessage(opts: {
  targetId: string;
  targetName?: string;
  messageText: string;
  extraMentions?: DirectZaloMentionInput[];
}): Promise<DirectZaloSendResult> {
  const targetCheck = normalizeDirectZaloTargetId(opts.targetId);
  if (!targetCheck.valid) {
    return {
      ok: false,
      sent: false,
      targetId: '',
      targetName: '',
      isGroup: targetCheck.isGroup,
      mentionsCount: 0,
      mentions: [],
      statusCode: 400,
      code: 'INVALID_TARGET_ID',
      error: targetCheck.error || 'Target ID không hợp lệ.',
    };
  }

  const trimmedMessage = (opts.messageText || '').trim();
  if (!trimmedMessage) {
    return {
      ok: false,
      sent: false,
      targetId: targetCheck.normalizedId,
      targetName: (opts.targetName || '').trim() || targetCheck.normalizedId,
      isGroup: targetCheck.isGroup,
      mentionsCount: 0,
      mentions: [],
      statusCode: 400,
      code: 'INVALID_MESSAGE_TEXT',
      error: 'Nội dung tin nhắn không được để trống.',
    };
  }

  const safeMessageText = truncateUtf16Safe(trimmedMessage, MAX_CUSTOM_MESSAGE_LEN);
  const safeTargetName =
    (opts.targetName || '').trim().slice(0, 120) || targetCheck.normalizedId;

  const dbSnapshot = await readDb();
  const teamSnap = dbSnapshot.teamManagement || createDefaultTeamManagementState();
  const cfg = normalizeReminderBotConfig(teamSnap.reminderBot);

  if (cfg.zaloMode !== 'webhook') {
    return {
      ok: false,
      sent: false,
      targetId: targetCheck.normalizedId,
      targetName: safeTargetName,
      isGroup: targetCheck.isGroup,
      mentionsCount: 0,
      mentions: [],
      provider: 'zalo-oa',
      statusCode: 400,
      code: 'ZALO_MODE_NOT_WEBHOOK',
      error:
        'Nhắn Zalo trực tiếp chỉ hỗ trợ chế độ Zalo Webhook (zca-js bridge). Vui lòng chuyển sang chế độ Webhook trong Cấu hình Bot.',
    };
  }

  const validation = await validateExternalWebhookUrl(cfg.zaloWebhookUrl, { resolveDns: true });
  if (!validation.valid || !validation.normalizedUrl) {
    return {
      ok: false,
      sent: false,
      targetId: targetCheck.normalizedId,
      targetName: safeTargetName,
      isGroup: targetCheck.isGroup,
      mentionsCount: 0,
      mentions: [],
      provider: 'zalo-webhook',
      statusCode: 400,
      code: 'INVALID_WEBHOOK_URL',
      error: validation.error || 'Chưa cấu hình Zalo Webhook URL hợp lệ.',
    };
  }

  let computedMentions: ZaloGroupMention[] = [];
  if (targetCheck.isGroup) {
    const allowedMembers =
      dbSnapshot.attendance && Array.isArray(dbSnapshot.attendance.allowedMembers)
        ? dbSnapshot.attendance.allowedMembers
        : createDefaultAllowedMembers();
    const candidates: Array<{ displayName: string; zaloUserId: string }> = [];
    for (const m of allowedMembers) {
      if (!m.enabled) continue;
      const uid = extractPersonalZaloUid(cfg.zaloUserIdByMemberId[m.id]);
      if (uid && m.displayName.trim()) {
        candidates.push({ displayName: m.displayName.trim(), zaloUserId: uid });
      }
    }
    if (Array.isArray(opts.extraMentions)) {
      for (const em of opts.extraMentions.slice(0, 200)) {
        if (!em || typeof em !== 'object') continue;
        const uid = extractPersonalZaloUid(typeof em.uid === 'string' ? em.uid : '');
        const displayName = typeof em.displayName === 'string' ? em.displayName.trim() : '';
        if (uid && displayName) {
          candidates.push({ displayName, zaloUserId: uid });
        }
      }
    }
    computedMentions = computeZaloMentionsForText(safeMessageText, candidates);
  }

  const webhookMentions = computedMentions.map(({ pos, uid, len }) => ({ pos, uid, len }));
  const sentAt = new Date().toISOString();
  const vnNow = getNowVnParts();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OUTBOUND_TIMEOUT_MS);

  let sent = false;
  let sendError: string | undefined;
  let statusCode = 200;
  let errorCode: string | undefined;

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'F3DN-Deadline-Bot/1.0',
    };
    if (cfg.zaloWebhookSecret.trim()) {
      headers['X-Webhook-Secret'] = cfg.zaloWebhookSecret.trim();
    }

    const resp = await fetch(validation.normalizedUrl, {
      method: 'POST',
      redirect: 'manual',
      signal: controller.signal,
      headers,
      body: JSON.stringify({
        event: 'direct_message',
        sentAt,
        member: {
          id: 'direct',
          displayName: safeTargetName,
          department: 'all',
          zaloUserId: targetCheck.normalizedId,
        },
        messageText: safeMessageText,
        mentions: webhookMentions,
      }),
    });

    if (resp.status >= 300 && resp.status < 400) {
      statusCode = 502;
      errorCode = 'WEBHOOK_REDIRECT';
      sendError = `Webhook không được phép chuyển hướng (HTTP ${resp.status}) để đảm bảo an toàn SSRF.`;
    } else if (resp.status === 503) {
      statusCode = 503;
      errorCode = 'BRIDGE_NOT_READY';
      sendError =
        'Zalo Bridge chưa đăng nhập QR hoặc đang khởi động (HTTP 503). Vui lòng kiểm tra Zalo Bridge.';
    } else if (resp.status === 401 || resp.status === 403) {
      statusCode = 502;
      errorCode = 'BRIDGE_AUTH_FAILED';
      sendError = `Zalo Bridge từ chối xác thực (HTTP ${resp.status}). Kiểm tra lại X-Webhook-Secret trong Cấu hình Bot.`;
    } else if (!resp.ok) {
      const bodyText = await resp.text().catch(() => '');
      statusCode = 502;
      errorCode = 'BRIDGE_HTTP_ERROR';
      sendError = `Webhook HTTP ${resp.status}: ${bodyText.slice(0, 160)}`;
    } else {
      const bodyText = await resp.text().catch(() => '');
      let bridgeReportedFailure = false;
      if (bodyText.trim()) {
        try {
          const parsedBody = JSON.parse(bodyText) as Record<string, unknown>;
          if (parsedBody && typeof parsedBody === 'object' && parsedBody.ok === false) {
            bridgeReportedFailure = true;
            statusCode = 502;
            errorCode = 'BRIDGE_REPORTED_ERROR';
            const bridgeErr =
              typeof parsedBody.error === 'string' && parsedBody.error.trim()
                ? parsedBody.error.trim()
                : '';
            sendError = bridgeErr
              ? `Zalo Bridge báo lỗi: ${bridgeErr.slice(0, 160)}`
              : 'Zalo Bridge trả về trạng thái gửi thất bại.';
          }
        } catch {
          // Non-JSON 2xx response is accepted as success
        }
      }
      if (!bridgeReportedFailure) {
        sent = true;
      }
    }
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    statusCode = isAbort ? 504 : 502;
    errorCode = isAbort ? 'BRIDGE_TIMEOUT' : 'BRIDGE_NETWORK_ERROR';
    sendError = isAbort
      ? 'Hết thời gian gửi tin nhắn qua Zalo Bridge (12s).'
      : err instanceof Error
        ? err.message
        : 'Lỗi kết nối Zalo Bridge.';
  } finally {
    clearTimeout(timer);
  }

  const logEntry: ReminderDeliveryLog = {
    id: `remlog_${crypto.randomBytes(6).toString('hex')}`,
    dateKey: vnNow.dateKey,
    memberId: targetCheck.isGroup ? 'direct_group' : 'direct_user',
    memberName: safeTargetName,
    memberEmail: targetCheck.normalizedId,
    channel: 'zalo',
    status: sent ? 'sent' : 'failed',
    itemCount: 1,
    fingerprint: crypto
      .createHash('sha256')
      .update(`direct|${targetCheck.normalizedId}|${safeMessageText}|${sentAt}`)
      .digest('hex')
      .slice(0, 16),
    provider: 'zalo-webhook',
    error: sendError,
    triggeredBy: 'manual',
    sentAt,
  };

  await mutateDb((db) => {
    if (!db.teamManagement) {
      db.teamManagement = createDefaultTeamManagementState();
    }
    const existing = Array.isArray(db.teamManagement.reminderLogs)
      ? db.teamManagement.reminderLogs
      : [];
    db.teamManagement.reminderLogs = [logEntry, ...existing].slice(0, MAX_REMINDER_LOGS);
  });

  return {
    ok: sent,
    sent,
    targetId: targetCheck.normalizedId,
    targetName: safeTargetName,
    isGroup: targetCheck.isGroup,
    mentionsCount: computedMentions.length,
    mentions: computedMentions,
    provider: 'zalo-webhook',
    error: sendError,
    statusCode,
    code: errorCode,
    log: logEntry,
  };
}

let schedulerRunning = false;

/**
 * Called periodically by api/dev-server.ts (VPS deployment) to trigger the
 * daily reminder bot once per VN day once the configured VN hour:minute arrives.
 */
export async function checkAndRunScheduledReminders(): Promise<void> {
  if (schedulerRunning) return;
  schedulerRunning = true;
  try {
    const db = await readDb();
    const cfg = normalizeReminderBotConfig(db.teamManagement?.reminderBot);
    const vn = getNowVnParts();
    const currentMinutes = vn.hour * 60 + vn.minute;

    // Auto-close any stale attendance shifts (> 6h / past session end / past midnight VN)
    try {
      const { persistAutoClosedStaleShifts } = await import('./attendance.js');
      const closedShifts = await persistAutoClosedStaleShifts();
      if (closedShifts > 0) {
        console.log(`[F3DN Attendance] Auto-closed ${closedShifts} stale active shift(s).`);
      }
    } catch (attErr) {
      console.error('[F3DN Attendance] Auto-close scheduler error:', attErr);
    }

    // Auto-send Weekly Mentor Task Summary once per week on Sunday >= 19:00 VN
    try {
      const vnDate = new Date(Date.now() + 7 * 60 * 60 * 1000);
      const isSundayVn = vnDate.getUTCDay() === 0;
      if (isSundayVn && currentMinutes >= 19 * 60) {
        const { getMondayOfWeek, sendWeeklyMentorTaskSummary } = await import('./team.js');
        const thisWeekStart = getMondayOfWeek(vn.dateKey);
        if (db.teamManagement?.lastWeeklyMentorDigestWeek !== thisWeekStart) {
          const wRes = await sendWeeklyMentorTaskSummary({
            weekStart: thisWeekStart,
            triggeredBy: 'scheduler',
            sendEmail: true,
          });
          console.log(
            `[F3DN Weekly Mentor Digest] Auto-sent (${thisWeekStart}): tasks=${wRes.summary.totalTasks}, notified=${wRes.notifiedCount}, emailSent=${wRes.emailSent}`
          );
        }
      }
    } catch (weeklyErr) {
      console.error('[F3DN Weekly Mentor Digest] Scheduler error:', weeklyErr);
    }

    if (!cfg.enabled) return;
    if (!cfg.gmailEnabled && !cfg.zaloEnabled) return;
    if (cfg.lastAutoRunDateVn === vn.dateKey) return;

    const targetMinutes = cfg.sendHourVn * 60 + cfg.sendMinuteVn;
    if (currentMinutes < targetMinutes) return;

    const res = await runDeadlineReminders({
      triggeredBy: 'scheduler',
      force: false,
      respectEnabledFlag: true,
    });
    console.log(
      `[F3DN Reminder Bot] Scheduled run (${res.dateKey}): sent=${res.summary.sent}, failed=${res.summary.failed}, skipped=${res.summary.skipped}`
    );
  } catch (err) {
    console.error('[F3DN Reminder Bot] Scheduler error:', err);
  } finally {
    schedulerRunning = false;
  }
}

export { createDefaultReminderBotConfig };
