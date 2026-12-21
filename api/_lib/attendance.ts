import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
} from '@simplewebauthn/server';
import {
  buildClearWebAuthnChallengeCookie,
  buildSessionCookieHeader,
  buildWebAuthnChallengeCookie,
  createSessionToken,
  getSessionFromRequest,
  readWebAuthnChallenge,
  toPublicUser,
} from './auth.js';
import {
  checkRateLimit,
  getClientIp,
  readJsonBody,
  sanitizeString,
  sendJson,
} from './http.js';
import {
  createDefaultAllowedMembers,
  createDefaultAttendanceState,
  createDefaultTeamManagementState,
  DEFAULT_DEADLINE_SHEET_URL,
  hashAttendancePin,
  mutateDb,
  readDb,
} from './store.js';
import {
  clearDeadlinesCache,
  fetchAttendanceDeadlines,
  fetchMembersFromFormSheet,
  parseGoogleSheetUrl,
} from './deadlines.js';
import type {
  AttendanceAllowedMember,
  AttendanceAuthMethod,
  AttendanceDepartment,
  AttendanceMemberProfile,
  AttendancePunctuality,
  AttendanceRecord,
  AttendanceSession,
  AttendanceSetupMissingItem,
  AttendanceSetupStatus,
  AttendanceState,
  AttendanceWorkMode,
  DatabaseState,
  DbUser,
} from './types.js';

const TOKEN_SECRET = process.env.SESSION_SECRET || 'f3dn-25152-dev-hmac-secret-change-in-prod';
const BIOMETRIC_TOKEN_TTL_MS = 5 * 60 * 1000; // 5 minutes
const KIOSK_TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

const VALID_SUBTEAMS: Record<AttendanceDepartment, string[]> = {
  tech: ['mechanical', 'programming', 'cad', 'electronics'],
  'non-tech': ['media', 'outreach', 'finance', 'design'],
};

const NOT_ALLOWED_ERROR =
  'Tài khoản của bạn chưa được Admin thêm vào danh sách chấm công F3DN. Vui lòng liên hệ Leader/Admin để được thêm vào danh sách.';

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function safeDecodeUriComponent(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

function getAllowedMembersList(att: AttendanceState): AttendanceAllowedMember[] {
  if (!Array.isArray(att.allowedMembers)) {
    att.allowedMembers = createDefaultAllowedMembers();
  }
  return att.allowedMembers;
}

function toPublicAllowedRoster(att: AttendanceState) {
  return getAllowedMembersList(att)
    .filter((m) => m.enabled)
    .map((m) => ({
      id: m.id,
      studentCode: m.studentCode,
      fullName: m.displayName,
      className: m.className,
      department: m.department,
    }));
}

function findAllowedMemberByEmail(
  att: AttendanceState,
  email?: string,
  opts?: { includeDisabled?: boolean }
): AttendanceAllowedMember | undefined {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) return undefined;
  return getAllowedMembersList(att).find(
    (m) => m.email.trim().toLowerCase() === clean && (opts?.includeDisabled || m.enabled)
  );
}

function isUserAllowedForAttendance(
  user: DbUser | null | undefined,
  att: AttendanceState,
  helpers: AttendanceHandlerHelpers
): boolean {
  if (!user) return false;
  if (user.role === 'admin' || helpers.isAdminIdentity(user.email, user.username)) {
    return true;
  }
  return Boolean(findAllowedMemberByEmail(att, user.email));
}

function sanitizeStudentCode(raw: unknown): string {
  return sanitizeString(raw, 24)
    .toUpperCase()
    .replace(/[^0-9A-Z\-_]/g, '');
}

function signToken(payloadObj: Record<string, unknown>): string {
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySignedToken<T extends { exp?: number; purpose?: string }>(
  token: string | undefined | null,
  expectedPurpose: string
): T | null {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const dotIdx = token.indexOf('.');
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as T;
    if (!parsed || parsed.purpose !== expectedPurpose) return null;
    if (typeof parsed.exp === 'number' && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function createBiometricToken(userId: string): string {
  return signToken({
    purpose: 'att_biometric',
    userId,
    exp: Date.now() + BIOMETRIC_TOKEN_TTL_MS,
  });
}

export function verifyBiometricToken(token: string | undefined | null): { userId: string } | null {
  const parsed = verifySignedToken<{ userId?: string; exp?: number; purpose?: string }>(token, 'att_biometric');
  if (!parsed || typeof parsed.userId !== 'string') return null;
  return { userId: parsed.userId };
}

export function createKioskToken(kioskPinHash: string): string {
  return signToken({
    purpose: 'att_kiosk',
    pinFp: kioskPinHash.slice(0, 16),
    exp: Date.now() + KIOSK_TOKEN_TTL_MS,
  });
}

export function verifyKioskToken(token: string | undefined | null, currentKioskPinHash: string): boolean {
  const parsed = verifySignedToken<{ purpose?: string; pinFp?: string; exp?: number }>(token, 'att_kiosk');
  if (!parsed || typeof parsed.pinFp !== 'string') return false;
  return parsed.pinFp === currentKioskPinHash.slice(0, 16);
}

const MAX_SHIFT_DURATION_MINUTES = 6 * 60; // 6 hours hard cap to prevent overnight/20h runaway shifts
const SESSION_OVERTIME_GRACE_MINUTES = 45;

function computeMaxShiftEndMs(
  record: AttendanceRecord,
  sessions: AttendanceSession[]
): number | null {
  const checkInMs = Date.parse(record.checkInAt);
  if (!Number.isFinite(checkInMs)) return null;

  let maxEndMs = checkInMs + MAX_SHIFT_DURATION_MINUTES * 60_000;

  // Never let an active shift cross midnight VN time (23:59 of check-in day)
  const checkInVnDate = new Date(checkInMs + 7 * 3600_000).toISOString().slice(0, 10);

  if (record.sessionId) {
    const sess = sessions.find((s) => s.id === record.sessionId);
    if (sess && sess.endTime) {
      const sessionEndMs = /^\d{2}:\d{2}$/.test(sess.endTime)
        ? Date.parse(`${checkInVnDate}T${sess.endTime}:00+07:00`)
        : Date.parse(sess.endTime);
      if (Number.isFinite(sessionEndMs) && sessionEndMs > checkInMs) {
        maxEndMs = Math.min(maxEndMs, sessionEndMs + SESSION_OVERTIME_GRACE_MINUTES * 60_000);
      }
    }
  }

  const endOfDayVnMs = Date.parse(`${checkInVnDate}T23:59:00+07:00`);
  if (Number.isFinite(endOfDayVnMs) && endOfDayVnMs > checkInMs) {
    maxEndMs = Math.min(maxEndMs, endOfDayVnMs);
  }

  return maxEndMs;
}

export function autoCloseStaleAttendanceRecords(
  db: DatabaseState,
  nowMs = Date.now()
): number {
  const att = getAttendanceState(db);
  let closedCount = 0;

  for (const r of att.records) {
    if (r.status !== 'active') continue;
    const checkInMs = Date.parse(r.checkInAt);
    const maxEndMs = computeMaxShiftEndMs(r, att.sessions);
    if (!Number.isFinite(checkInMs) || maxEndMs === null) continue;
    if (nowMs < maxEndMs) continue;

    const clampedMinutes = Math.max(
      1,
      Math.min(MAX_SHIFT_DURATION_MINUTES, Math.round((maxEndMs - checkInMs) / 60_000))
    );
    const closedAtIso = new Date(maxEndMs).toISOString();
    const nowIso = new Date(nowMs).toISOString();

    r.checkOutAt = closedAtIso;
    r.durationMinutes = clampedMinutes;
    r.status = 'adjusted';
    if (!r.worklog || !r.worklog.trim()) {
      r.worklog = 'Tự động đóng ca (quá giới hạn tối đa 6 giờ / quên Check-out).';
    }
    r.editHistory = [
      ...(r.editHistory || []),
      {
        editedBy: 'Hệ thống',
        editedAt: nowIso,
        note: `Tự động đóng ca do treo máy quá thời gian cho phép (chốt ${clampedMinutes} phút).`,
      },
    ];
    r.updatedAt = nowIso;
    closedCount += 1;
  }

  return closedCount;
}

export async function persistAutoClosedStaleShifts(): Promise<number> {
  const snapshot = await readDb();
  const att = getAttendanceState(snapshot);
  const nowMs = Date.now();
  const hasStale = att.records.some((r) => {
    if (r.status !== 'active') return false;
    const maxEndMs = computeMaxShiftEndMs(r, att.sessions);
    return maxEndMs !== null && nowMs >= maxEndMs;
  });
  if (!hasStale) return 0;

  let closed = 0;
  await mutateDb((db) => {
    closed = autoCloseStaleAttendanceRecords(db, nowMs);
  });
  return closed;
}

function getAttendanceState(db: DatabaseState): AttendanceState {
  if (!db.attendance) {
    db.attendance = createDefaultAttendanceState();
  }
  return db.attendance;
}

export function sanitizeDescriptor(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.length !== 128) return null;
  const out: number[] = [];
  for (let i = 0; i < 128; i += 1) {
    const v = Number(raw[i]);
    if (!Number.isFinite(v) || Math.abs(v) > 10) return null;
    out.push(Number(v.toFixed(6)));
  }
  return out;
}

export function euclideanDistance(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return Infinity;
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

function sanitizeDepartment(raw: unknown): AttendanceDepartment | null {
  if (raw === 'tech' || raw === 'non-tech') return raw;
  return null;
}

function sanitizeSubteam(dept: AttendanceDepartment, raw: unknown): string {
  const clean = sanitizeString(raw, 40).toLowerCase();
  if (VALID_SUBTEAMS[dept].includes(clean)) return clean;
  return VALID_SUBTEAMS[dept][0];
}

function sanitizeWorkMode(raw: unknown): AttendanceWorkMode {
  return raw === 'online' ? 'online' : 'lab';
}

function serializePublicProfile(profile: AttendanceMemberProfile | undefined) {
  if (!profile) return null;
  return {
    userId: profile.userId,
    department: profile.department,
    subteam: profile.subteam,
    className: profile.className || '',
    studentCode: profile.studentCode || '',
    memberRole: profile.memberRole || '',
    hasFace: Array.isArray(profile.faceDescriptor) && profile.faceDescriptor.length === 128,
    faceStatus: profile.faceStatus,
    faceEnrolledAt: profile.faceEnrolledAt,
    faceReviewedAt: profile.faceReviewedAt,
    hasPersonalPin: Boolean(profile.kioskPinHash),
    updatedAt: profile.updatedAt,
  };
}

function serializePublicPasskeys(user: DbUser) {
  return (user.passkeys || []).map((pk) => ({
    id: pk.id,
    deviceName: pk.deviceName || 'Passkey',
    createdAt: pk.createdAt,
    transports: pk.transports,
  }));
}

function computeAttendanceSetupStatus(user: DbUser, att: AttendanceState): AttendanceSetupStatus {
  const profile = att.profilesByUserId[user.id];
  const hasProfile = Boolean(profile);
  const hasFaceVector = Boolean(profile?.faceDescriptor && profile.faceDescriptor.length === 128);
  const faceRejected = profile?.faceStatus === 'rejected';
  const facePendingApproval =
    hasFaceVector && !faceRejected && att.config.requireFaceApproval && profile?.faceStatus !== 'approved';
  const hasFace = hasFaceVector && !faceRejected && !facePendingApproval;
  const hasPasskey = (user.passkeys || []).length > 0;

  const missing: AttendanceSetupMissingItem[] = [];
  if (!hasProfile) missing.push('profile');
  if (!hasFace) missing.push('face');
  if (!hasPasskey) missing.push('passkey');

  return {
    isComplete: missing.length === 0,
    hasProfile,
    hasFace,
    facePendingApproval,
    faceRejected,
    hasPasskey,
    missing,
  };
}

function formatSetupMissingError(status: AttendanceSetupStatus): string {
  const parts: string[] = [];
  if (!status.hasProfile) parts.push('Lưu Hồ sơ Ban & Tiểu ban');
  if (!status.hasFace) {
    if (status.faceRejected) parts.push('Đăng ký lại Khuôn mặt AI (mẫu cũ bị từ chối)');
    else if (status.facePendingApproval) parts.push('Chờ Admin duyệt Khuôn mặt AI');
    else parts.push('Đăng ký Khuôn mặt AI 128-d');
  }
  if (!status.hasPasskey) parts.push('Đăng ký Vân tay / Passkey');
  return `Bạn cần hoàn tất Setup bắt buộc trước khi chấm công: ${parts.join(', ')}.`;
}

function getWebAuthnOriginAndRp(req: IncomingMessage): { expectedOrigin: string; rpID: string } {
  const protoHeader = req.headers['x-forwarded-proto'];
  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:5173';
  const proto = typeof protoHeader === 'string' && protoHeader ? protoHeader.split(',')[0].trim() : 'http';
  const host = typeof hostHeader === 'string' ? hostHeader.split(',')[0].trim() : 'localhost:5173';
  const originHeader = typeof req.headers.origin === 'string' && req.headers.origin ? req.headers.origin : `${proto}://${host}`;
  let rpID = 'localhost';
  try {
    rpID = new URL(originHeader).hostname;
  } catch {
    rpID = host.split(':')[0] || 'localhost';
  }
  return { expectedOrigin: originHeader, rpID };
}

function computePunctuality(
  checkInMs: number,
  session: AttendanceSession | undefined
): { punctuality: AttendancePunctuality; lateMinutes?: number } {
  if (!session) return { punctuality: 'free' };
  const startMs = Date.parse(session.startTime);
  if (!Number.isFinite(startMs)) return { punctuality: 'free' };
  const graceMs = Math.max(0, session.lateGraceMinutes || 0) * 60 * 1000;
  if (checkInMs <= startMs + graceMs) {
    return { punctuality: 'on-time', lateMinutes: 0 };
  }
  const lateMinutes = Math.max(1, Math.round((checkInMs - startMs) / 60000));
  return { punctuality: 'late', lateMinutes };
}

async function parseJsonOrReply(req: IncomingMessage, res: ServerResponse): Promise<Record<string, unknown> | null> {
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

export interface AttendanceHandlerHelpers {
  isAdminIdentity: (email?: string, username?: string) => boolean;
  pushActivity: (
    db: DatabaseState,
    actorId: string,
    type: 'attendance',
    summary: string,
    targetId?: string
  ) => void;
}

export async function handleAttendanceRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  method: string,
  helpers: AttendanceHandlerHelpers
): Promise<boolean> {
  if (!path.startsWith('/api/attendance')) return false;

  const url = new URL(req.url || '/', 'http://localhost');
  const session = getSessionFromRequest(req);
  const ip = getClientIp(req);

  const resolveCurrentUser = (db: DatabaseState): DbUser | null => {
    if (!session) return null;
    return db.users.find((u) => u.id === session.id || u.username === session.username) || null;
  };

  const isCurrentAdmin = (db: DatabaseState): boolean => {
    const user = resolveCurrentUser(db);
    if (!user) return false;
    return user.role === 'admin' || helpers.isAdminIdentity(user.email, user.username);
  };

  // ---------------------------------------------------------------------------
  // 0. GET /api/attendance/sheets/feed.csv?token=<sheetsFeedToken>
  //    Live SaaS CSV feed for Google Sheets =IMPORTDATA("...")
  // ---------------------------------------------------------------------------
  if (path === '/api/attendance/sheets/feed.csv' && method === 'GET') {
    await persistAutoClosedStaleShifts();
    const db = await readDb();
    const att = getAttendanceState(db);
    const expectedToken = (att.config.sheetsFeedToken || '').trim();
    const providedToken = (url.searchParams.get('token') || '').trim();

    let tokenValid = false;
    if (expectedToken.length >= 16 && providedToken.length === expectedToken.length) {
      try {
        tokenValid = crypto.timingSafeEqual(Buffer.from(providedToken), Buffer.from(expectedToken));
      } catch {
        tokenValid = false;
      }
    }
    if (!tokenValid) {
      sendJson(res, 401, { error: 'Token Google Sheets feed không hợp lệ hoặc đã bị thu hồi.' });
      return true;
    }

    const deptParam = url.searchParams.get('dept');
    const rangeParam = url.searchParams.get('range') || 'all';
    const nowMs = Date.now();
    const cutoffMs =
      rangeParam === 'week'
        ? nowMs - 7 * 86_400_000
        : rangeParam === 'month'
          ? nowMs - 30 * 86_400_000
          : 0;

    const csvCell = (val: unknown): string => {
      let s = String(val ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };

    const fmtVn = (iso?: string): string => {
      if (!iso) return '';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return iso;
      return d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
    };

    const filtered = att.records
      .filter((r) => {
        if (deptParam === 'tech' || deptParam === 'non-tech') {
          if (r.department !== deptParam) return false;
        }
        if (cutoffMs > 0) {
          const t = Date.parse(r.checkInAt);
          if (Number.isFinite(t) && t < cutoffMs) return false;
        }
        return true;
      })
      .sort((a, b) => Date.parse(b.checkInAt) - Date.parse(a.checkInAt));

    const headers = [
      'ID',
      'Thành viên',
      'Username',
      'Ban',
      'Tiểu ban',
      'Chế độ',
      'Buổi chuẩn',
      'Giờ vào (VN)',
      'Giờ ra (VN)',
      'Thời lượng (phút)',
      'Đúng giờ / Muộn',
      'Muộn (phút)',
      'Xác thực',
      'Mục tiêu',
      'Kết quả Worklog',
      'Trạng thái',
      'Loại ca',
    ];

    const rows = filtered.map((r) => [
      r.id,
      r.displayName,
      r.username,
      r.department === 'tech' ? 'Tech' : 'Non-Tech',
      r.subteam,
      r.workMode === 'lab' ? 'Tại Lab' : 'Online',
      r.sessionTitle || 'Ca tự do',
      fmtVn(r.checkInAt),
      fmtVn(r.checkOutAt),
      r.durationMinutes ?? '',
      r.punctuality === 'on-time' ? 'Đúng giờ' : r.punctuality === 'late' ? 'Đi muộn' : 'Ca tự do',
      r.lateMinutes ?? 0,
      r.authMethods.join('+'),
      r.goal,
      r.worklog || '',
      r.status,
      r.isMakeup ? 'Chấm bù' : 'Trực tiếp',
    ]);

    const csv = '\uFEFF' + [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', 'inline; filename="f3dn-attendance-live.csv"');
    res.end(csv);
    return true;
  }

  // ---------------------------------------------------------------------------
  // 1. GET /api/attendance/bootstrap
  // ---------------------------------------------------------------------------
  if (path === '/api/attendance/bootstrap' && method === 'GET') {
    await persistAutoClosedStaleShifts();
    const db = await readDb();
    const att = getAttendanceState(db);
    const currentUser = resolveCurrentUser(db);
    const isAdmin = currentUser
      ? currentUser.role === 'admin' || helpers.isAdminIdentity(currentUser.email, currentUser.username)
      : false;
    const isAllowedMember = isUserAllowedForAttendance(currentUser, att, helpers);

    const allowedUserIds = new Set(
      db.users.filter((u) => isUserAllowedForAttendance(u, att, helpers)).map((u) => u.id)
    );

    const activeRecords = att.records
      .filter((r) => r.status === 'active' && allowedUserIds.has(r.userId))
      .sort((a, b) => Date.parse(b.checkInAt) - Date.parse(a.checkInAt));

    const enabledAllowed = getAllowedMembersList(att).filter((m) => m.enabled);
    const techCount = enabledAllowed.filter((m) => m.department === 'tech').length;
    const nonTechCount = enabledAllowed.filter((m) => m.department === 'non-tech').length;

    if (!currentUser || !isAllowedMember) {
      sendJson(res, 200, {
        authenticated: Boolean(currentUser),
        isAdmin,
        isAllowedMember: false,
        setupStatus: null,
        me: currentUser
          ? {
              userId: currentUser.id,
              username: currentUser.username,
              displayName: currentUser.displayName,
              avatarUrl: currentUser.avatarUrl,
              passkeysCount: 0,
              passkeys: [],
              profile: null,
              suggestedProfile: null,
              faceDescriptor: null,
            }
          : null,
        officialRoster: [],
        activeRecord: null,
        myRecords: [],
        sessions: [],
        activeNow: [],
        activeCount: currentUser ? 0 : activeRecords.length,
        config: {
          faceMatchThreshold: att.config.faceMatchThreshold,
          requireFaceApproval: att.config.requireFaceApproval,
          defaultGraceMinutes: att.config.defaultGraceMinutes,
          hasCustomKioskPin: Boolean(att.config.hasCustomKioskPin),
          deadlineSheetUrl: att.config.deadlineSheetUrl || DEFAULT_DEADLINE_SHEET_URL,
        },
        rosterSummary: {
          totalProfiles: enabledAllowed.length,
          techCount,
          nonTechCount,
        },
      });
      return true;
    }

    const myProfile = att.profilesByUserId[currentUser.id];
    const myRecords = att.records
      .filter((r) => r.userId === currentUser.id)
      .sort((a, b) => Date.parse(b.checkInAt) - Date.parse(a.checkInAt))
      .slice(0, 60);
    const activeRecord =
      att.records.find((r) => r.userId === currentUser.id && r.status === 'active') || null;

    const activeNow = activeRecords.map((r) => ({
      id: r.id,
      userId: r.userId,
      username: r.username,
      displayName: r.displayName,
      department: r.department,
      subteam: r.subteam,
      workMode: r.workMode,
      sessionTitle: r.sessionTitle,
      punctuality: r.punctuality,
      checkInAt: r.checkInAt,
      goal: r.goal,
    }));

    const sessions = att.sessions
      .filter((s) => !s.archived)
      .sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime))
      .slice(0, 40);

    const matchedAllowed = findAllowedMemberByEmail(att, currentUser.email);
    const setupStatus = computeAttendanceSetupStatus(currentUser, att);
    const myPasskeys = serializePublicPasskeys(currentUser);

    sendJson(res, 200, {
      authenticated: true,
      isAdmin,
      isAllowedMember: true,
      setupStatus,
      me: {
        userId: currentUser.id,
        username: currentUser.username,
        displayName: matchedAllowed?.displayName || currentUser.displayName,
        avatarUrl: currentUser.avatarUrl,
        passkeysCount: myPasskeys.length,
        passkeys: myPasskeys,
        profile: serializePublicProfile(myProfile),
        suggestedProfile: matchedAllowed
          ? {
              displayName: matchedAllowed.displayName,
              className: matchedAllowed.className,
              studentCode: matchedAllowed.studentCode,
              department: matchedAllowed.department,
            }
          : null,
        faceDescriptor: myProfile?.faceDescriptor || null,
      },
      officialRoster: toPublicAllowedRoster(att),
      activeRecord,
      myRecords,
      sessions,
      activeNow,
      activeCount: activeRecords.length,
      config: {
        faceMatchThreshold: att.config.faceMatchThreshold,
        requireFaceApproval: att.config.requireFaceApproval,
        defaultGraceMinutes: att.config.defaultGraceMinutes,
        hasCustomKioskPin: Boolean(att.config.hasCustomKioskPin),
        deadlineSheetUrl: att.config.deadlineSheetUrl || DEFAULT_DEADLINE_SHEET_URL,
      },
      rosterSummary: {
        totalProfiles: enabledAllowed.length,
        techCount,
        nonTechCount,
      },
    });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 1b. GET /api/attendance/deadlines (Google Sheet CSV Sync)
  // ---------------------------------------------------------------------------
  if (path === '/api/attendance/deadlines' && method === 'GET') {
    if (!session) {
      sendJson(res, 401, { error: 'Vui lòng đăng nhập tài khoản F3DN để xem bảng Deadline.' });
      return true;
    }
    await persistAutoClosedStaleShifts();
    const db = await readDb();
    const att = getAttendanceState(db);
    const currentUser = resolveCurrentUser(db);
    if (!isUserAllowedForAttendance(currentUser, att, helpers)) {
      sendJson(res, 403, { error: NOT_ALLOWED_ERROR });
      return true;
    }

    const force = url.searchParams.get('force') === '1' || url.searchParams.get('force') === 'true';
    if (force) {
      const rl = checkRateLimit(`att_deadlines_force:${ip}`, 12, 10 * 60 * 1000);
      if (!rl.allowed) {
        sendJson(res, 429, { error: 'Bạn đồng bộ quá nhanh. Vui lòng đợi ít phút rồi thử lại.' });
        return true;
      }
    }

    const result = await fetchAttendanceDeadlines(
      att.config.deadlineSheetUrl || DEFAULT_DEADLINE_SHEET_URL,
      getAllowedMembersList(att),
      { force }
    );
    sendJson(res, 200, result);
    return true;
  }

  // ---------------------------------------------------------------------------
  // 2. PUT /api/attendance/profile (Only Admin-allowed members or Admin/Owner)
  // ---------------------------------------------------------------------------
  if (path === '/api/attendance/profile' && method === 'PUT') {
    if (!session) {
      sendJson(res, 401, { error: 'Vui lòng đăng nhập để thiết lập hồ sơ chấm công.' });
      return true;
    }
    const body = await parseJsonOrReply(req, res);
    if (!body) return true;

    const requestedDepartment = sanitizeDepartment(body.department);
    const memberRole = sanitizeString(body.memberRole, 48);
    const rawPersonalPin = typeof body.personalPin === 'string' ? body.personalPin.trim() : undefined;
    if (rawPersonalPin !== undefined && rawPersonalPin !== '' && !/^\d{4,6}$/.test(rawPersonalPin)) {
      sendJson(res, 400, { error: 'Mã PIN cá nhân Kiosk phải gồm 4 đến 6 chữ số.' });
      return true;
    }

    const result = await mutateDb<{
      profile?: ReturnType<typeof serializePublicProfile>;
      displayName?: string;
      error?: string;
      status?: number;
    }>((db) => {
      const user = resolveCurrentUser(db);
      if (!user) return { error: 'Không tìm thấy tài khoản.', status: 404 };
      const att = getAttendanceState(db);
      if (!isUserAllowedForAttendance(user, att, helpers)) {
        return { error: NOT_ALLOWED_ERROR, status: 403 };
      }
      const prev = att.profilesByUserId[user.id];
      const now = new Date().toISOString();

      // Identity enforcement from Admin-managed whitelist:
      // If logged-in email matches an enabled allowed member, ALWAYS lock identity fields to that entry.
      const matchedByEmail = findAllowedMemberByEmail(att, user.email);

      const effectiveDepartment = matchedByEmail?.department || requestedDepartment || prev?.department || 'tech';
      const effectiveSubteam = sanitizeSubteam(effectiveDepartment, body.subteam);
      const effectiveDisplayName = matchedByEmail ? matchedByEmail.displayName : user.displayName;
      const effectiveClassName = matchedByEmail ? matchedByEmail.className : prev?.className;
      const effectiveStudentCode = matchedByEmail ? matchedByEmail.studentCode : prev?.studentCode;

      if (effectiveDisplayName && effectiveDisplayName !== user.displayName) {
        user.displayName = effectiveDisplayName;
        user.updatedAt = now;
        for (const rec of att.records) {
          if (rec.userId === user.id && rec.status === 'active') {
            rec.displayName = effectiveDisplayName;
            rec.updatedAt = now;
          }
        }
      }

      const next: AttendanceMemberProfile = {
        userId: user.id,
        department: effectiveDepartment,
        subteam: effectiveSubteam,
        className: effectiveClassName,
        studentCode: effectiveStudentCode,
        memberRole: typeof body.memberRole === 'string' ? memberRole : prev?.memberRole,
        faceDescriptor: prev?.faceDescriptor,
        faceStatus: prev?.faceStatus || 'none',
        faceEnrolledAt: prev?.faceEnrolledAt,
        faceReviewedAt: prev?.faceReviewedAt,
        faceReviewedBy: prev?.faceReviewedBy,
        kioskPinHash:
          rawPersonalPin === ''
            ? undefined
            : rawPersonalPin
              ? hashAttendancePin(`${user.id}:${rawPersonalPin}`)
              : prev?.kioskPinHash,
        updatedAt: now,
      };
      att.profilesByUserId[user.id] = next;
      helpers.pushActivity(
        db,
        user.id,
        'attendance',
        `@${user.username} (${user.displayName}) cập nhật hồ sơ chấm công (${effectiveDepartment === 'tech' ? 'Tech' : 'Non-Tech'} · ${effectiveSubteam})`
      );
      return { profile: serializePublicProfile(next), displayName: user.displayName };
    });

    if (result.error) {
      sendJson(res, result.status || 404, { error: result.error });
      return true;
    }
    sendJson(res, 200, { ok: true, profile: result.profile, displayName: result.displayName });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 3. POST /api/attendance/face/enroll & DELETE /api/attendance/face
  // ---------------------------------------------------------------------------
  if (path === '/api/attendance/face/enroll' && method === 'POST') {
    if (!session) {
      sendJson(res, 401, { error: 'Vui lòng đăng nhập để đăng ký khuôn mặt.' });
      return true;
    }
    const rl = checkRateLimit(`att_face_enroll:${ip}`, 20, 10 * 60 * 1000);
    if (!rl.allowed) {
      sendJson(res, 429, { error: 'Quá nhiều lần đăng ký khuôn mặt. Vui lòng thử lại sau.' });
      return true;
    }
    const body = await parseJsonOrReply(req, res);
    if (!body) return true;

    const descriptor = sanitizeDescriptor(body.descriptor);
    if (!descriptor) {
      sendJson(res, 400, { error: 'Vector đặc trưng khuôn mặt không hợp lệ (cần đúng 128 chiều).' });
      return true;
    }
    const livenessPassed = Boolean(body.livenessPassed);
    if (!livenessPassed) {
      sendJson(res, 400, { error: 'Cần vượt qua kiểm tra người thật (chớp mắt / quay đầu nhẹ) trước khi lưu.' });
      return true;
    }

    const result = await mutateDb<{
      profile?: ReturnType<typeof serializePublicProfile>;
      error?: string;
      status?: number;
    }>((db) => {
      const user = resolveCurrentUser(db);
      if (!user) return { error: 'Không tìm thấy tài khoản.', status: 404 };
      const att = getAttendanceState(db);
      if (!isUserAllowedForAttendance(user, att, helpers)) {
        return { error: NOT_ALLOWED_ERROR, status: 403 };
      }
      const prev = att.profilesByUserId[user.id];
      const matchedAllowed = findAllowedMemberByEmail(att, user.email);
      const now = new Date().toISOString();
      const nextStatus = att.config.requireFaceApproval ? 'pending' : 'approved';
      const fallbackDept = matchedAllowed?.department || prev?.department || 'tech';
      const next: AttendanceMemberProfile = {
        userId: user.id,
        department: fallbackDept,
        subteam: prev?.subteam || VALID_SUBTEAMS[fallbackDept][0],
        className: matchedAllowed?.className || prev?.className,
        studentCode: matchedAllowed?.studentCode || prev?.studentCode,
        memberRole: prev?.memberRole,
        faceDescriptor: descriptor,
        faceStatus: nextStatus,
        faceEnrolledAt: now,
        faceReviewedAt: nextStatus === 'approved' ? now : undefined,
        faceReviewedBy: nextStatus === 'approved' ? 'auto' : undefined,
        kioskPinHash: prev?.kioskPinHash,
        updatedAt: now,
      };
      att.profilesByUserId[user.id] = next;
      helpers.pushActivity(
        db,
        user.id,
        'attendance',
        `@${user.username} đã đăng ký mẫu khuôn mặt 128-d (${nextStatus})`
      );
      return { profile: serializePublicProfile(next) };
    });

    if (result.error) {
      sendJson(res, result.status || 404, { error: result.error });
      return true;
    }
    sendJson(res, 200, { ok: true, profile: result.profile });
    return true;
  }

  if (path === '/api/attendance/face' && method === 'DELETE') {
    if (!session) {
      sendJson(res, 401, { error: 'Vui lòng đăng nhập.' });
      return true;
    }
    const result = await mutateDb<{
      profile?: ReturnType<typeof serializePublicProfile>;
      setupStatus?: AttendanceSetupStatus;
      error?: string;
      status?: number;
    }>((db) => {
      const user = resolveCurrentUser(db);
      if (!user) return { error: 'Không tìm thấy tài khoản.', status: 404 };
      const att = getAttendanceState(db);
      if (!isUserAllowedForAttendance(user, att, helpers)) {
        return { error: NOT_ALLOWED_ERROR, status: 403 };
      }
      const prev = att.profilesByUserId[user.id];
      if (prev) {
        delete prev.faceDescriptor;
        prev.faceStatus = 'none';
        delete prev.faceEnrolledAt;
        delete prev.faceReviewedAt;
        delete prev.faceReviewedBy;
        prev.updatedAt = new Date().toISOString();
        helpers.pushActivity(
          db,
          user.id,
          'attendance',
          `@${user.username} tự xóa mẫu khuôn mặt AI`
        );
      }
      return {
        profile: serializePublicProfile(prev),
        setupStatus: computeAttendanceSetupStatus(user, att),
      };
    });
    if (result.error) {
      sendJson(res, result.status || 404, { error: result.error });
      return true;
    }
    sendJson(res, 200, { ok: true, profile: result.profile, setupStatus: result.setupStatus });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 3b. DELETE /api/attendance/passkeys/:credentialId (Member self-remove Passkey)
  // ---------------------------------------------------------------------------
  const selfDeletePasskeyMatch = path.match(/^\/api\/attendance\/passkeys\/([^/]+)$/);
  if (selfDeletePasskeyMatch && method === 'DELETE') {
    if (!session) {
      sendJson(res, 401, { error: 'Vui lòng đăng nhập.' });
      return true;
    }
    const credentialId = safeDecodeUriComponent(selfDeletePasskeyMatch[1]);
    if (!credentialId) {
      sendJson(res, 400, { error: 'ID Passkey không hợp lệ.' });
      return true;
    }
    const result = await mutateDb<{
      passkeys?: ReturnType<typeof serializePublicPasskeys>;
      setupStatus?: AttendanceSetupStatus;
      error?: string;
      status?: number;
    }>((db) => {
      const user = resolveCurrentUser(db);
      if (!user) return { error: 'Không tìm thấy tài khoản.', status: 404 };
      const att = getAttendanceState(db);
      if (!isUserAllowedForAttendance(user, att, helpers)) {
        return { error: NOT_ALLOWED_ERROR, status: 403 };
      }
      user.passkeys = user.passkeys || [];
      const idx = user.passkeys.findIndex((pk) => pk.id === credentialId);
      if (idx === -1) {
        return { error: 'Không tìm thấy Passkey cần xóa.', status: 404 };
      }
      const [removed] = user.passkeys.splice(idx, 1);
      user.updatedAt = new Date().toISOString();
      helpers.pushActivity(
        db,
        user.id,
        'attendance',
        `@${user.username} tự xóa Passkey "${removed.deviceName || 'Passkey'}"`,
        credentialId
      );
      return {
        passkeys: serializePublicPasskeys(user),
        setupStatus: computeAttendanceSetupStatus(user, att),
      };
    });

    if (result.error) {
      sendJson(res, result.status || 400, { error: result.error });
      return true;
    }
    sendJson(res, 200, { ok: true, passkeys: result.passkeys || [], setupStatus: result.setupStatus });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 4. Passkey Biometric Verification for Attendance (BYOD Step 1, 1-Touch Identify & Kiosk)
  // ---------------------------------------------------------------------------
  if (path === '/api/attendance/verify-passkey/options' && method === 'POST') {
    const body = await parseJsonOrReply(req, res);
    if (!body) return true;
    const db = await readDb();
    let targetUser = resolveCurrentUser(db);

    const kioskTokenHeader = typeof req.headers['x-kiosk-token'] === 'string' ? req.headers['x-kiosk-token'] : '';
    const requestedUserId = sanitizeString(body.userId, 64);
    const attForPk = getAttendanceState(db);
    const hasValidKiosk = verifyKioskToken(kioskTokenHeader, attForPk.config.kioskPinHash);
    if (requestedUserId && hasValidKiosk) {
      targetUser = db.users.find((u) => u.id === requestedUserId) || null;
    }

    const wantDiscoverable = Boolean(body.discoverable) || (!targetUser && !requestedUserId);
    const { rpID } = getWebAuthnOriginAndRp(req);

    if (wantDiscoverable) {
      const options = await generateAuthenticationOptions({
        rpID,
        userVerification: 'preferred',
      });
      sendJson(
        res,
        200,
        { options, discoverable: true },
        { 'Set-Cookie': buildWebAuthnChallengeCookie(options.challenge, '') }
      );
      return true;
    }

    if (!targetUser) {
      sendJson(res, 401, { error: 'Vui lòng đăng nhập hoặc chọn tài khoản hợp lệ.' });
      return true;
    }
    if (!isUserAllowedForAttendance(targetUser, attForPk, helpers)) {
      sendJson(res, 403, { error: NOT_ALLOWED_ERROR });
      return true;
    }
    if (!targetUser.passkeys || targetUser.passkeys.length === 0) {
      sendJson(res, 400, { error: 'Tài khoản này chưa đăng ký Passkey / Vân tay. Hãy đăng ký trước ở khu vực Setup sinh trắc học.' });
      return true;
    }

    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: 'required',
      allowCredentials: targetUser.passkeys.map((pk) => ({
        id: pk.id,
        transports: pk.transports as AuthenticatorTransport[] | undefined,
      })),
    });

    sendJson(
      res,
      200,
      { options, discoverable: false },
      { 'Set-Cookie': buildWebAuthnChallengeCookie(options.challenge, targetUser.id) }
    );
    return true;
  }

  if (path === '/api/attendance/verify-passkey/verify' && method === 'POST') {
    const ch = readWebAuthnChallenge(req);
    if (!ch) {
      sendJson(res, 400, { error: 'Phiên xác thực vân tay đã hết hạn. Vui lòng thử lại.' });
      return true;
    }
    const body = await parseJsonOrReply(req, res);
    if (!body || !body.response) {
      sendJson(res, 400, { error: 'Thiếu dữ liệu xác thực Passkey.' });
      return true;
    }

    const authResponse = body.response as AuthenticationResponseJSON;
    const isDiscoverable = !ch.userId;
    const autoSignIn = Boolean(body.autoSignIn);
    const db = await readDb();

    let user: DbUser | undefined;
    let storedPk: NonNullable<DbUser['passkeys']>[number] | undefined;

    if (ch.userId) {
      user = db.users.find((u) => u.id === ch.userId);
      if (!user || !user.passkeys) {
        sendJson(res, 404, { error: 'Không tìm thấy Passkey của tài khoản.' });
        return true;
      }
      storedPk = user.passkeys.find((pk) => pk.id === authResponse.id);
      if (!storedPk) {
        sendJson(res, 401, { error: 'Passkey không khớp với tài khoản này.' });
        return true;
      }
    } else {
      for (const candidate of db.users) {
        const found = (candidate.passkeys || []).find((pk) => pk.id === authResponse.id);
        if (found) {
          user = candidate;
          storedPk = found;
          break;
        }
      }
      if (!user || !storedPk) {
        sendJson(res, 404, {
          error: 'Không tìm thấy Passkey này trên hệ thống. Hãy đăng nhập rồi đăng ký Passkey trong khu vực Setup.',
        });
        return true;
      }
    }

    const { expectedOrigin, rpID } = getWebAuthnOriginAndRp(req);
    try {
      const verification = await verifyAuthenticationResponse({
        response: authResponse,
        expectedChallenge: ch.challenge,
        expectedOrigin,
        expectedRPID: rpID,
        credential: {
          id: storedPk.id,
          publicKey: new Uint8Array(Buffer.from(storedPk.publicKey, 'base64url')),
          counter: storedPk.counter,
          transports: storedPk.transports as AuthenticatorTransport[] | undefined,
        },
        requireUserVerification: !isDiscoverable,
      });

      if (!verification.verified) {
        sendJson(res, 401, { error: 'Xác thực vân tay / Passkey không thành công.' });
        return true;
      }

      const newCounter = verification.authenticationInfo.newCounter;
      const verifiedUserId = user.id;
      const matchedPkId = storedPk.id;
      await mutateDb((mut) => {
        const u = mut.users.find((x) => x.id === verifiedUserId);
        const pk = u?.passkeys?.find((p) => p.id === matchedPkId);
        if (pk) pk.counter = newCounter;
      });

      const att = getAttendanceState(db);
      if (!isUserAllowedForAttendance(user, att, helpers)) {
        sendJson(
          res,
          403,
          { error: NOT_ALLOWED_ERROR },
          { 'Set-Cookie': buildClearWebAuthnChallengeCookie() }
        );
        return true;
      }
      const profile = att.profilesByUserId[user.id];
      const matchedAllowed = findAllowedMemberByEmail(att, user.email);
      const activeShift = att.records.find((r) => r.userId === user!.id && r.status === 'active') || null;
      const biometricToken = createBiometricToken(user.id);

      const cookies: string[] = [buildClearWebAuthnChallengeCookie()];
      if (autoSignIn) {
        const publicUser = toPublicUser(user);
        cookies.push(buildSessionCookieHeader(createSessionToken(publicUser)));
      }

      sendJson(
        res,
        200,
        {
          ok: true,
          biometricToken,
          verifiedUser: {
            id: user.id,
            username: user.username,
            displayName: matchedAllowed?.displayName || user.displayName,
            avatarUrl: user.avatarUrl,
            department: matchedAllowed?.department || profile?.department || 'tech',
            subteam: profile?.subteam || VALID_SUBTEAMS[matchedAllowed?.department || profile?.department || 'tech'][0],
            className: matchedAllowed?.className || profile?.className || '',
            studentCode: matchedAllowed?.studentCode || profile?.studentCode || '',
            memberRole: profile?.memberRole || '',
            deviceName: storedPk.deviceName || 'Passkey',
            hasActiveShift: Boolean(activeShift),
            activeShift: activeShift
              ? {
                  id: activeShift.id,
                  checkInAt: activeShift.checkInAt,
                  workMode: activeShift.workMode,
                  goal: activeShift.goal,
                  sessionTitle: activeShift.sessionTitle,
                }
              : null,
          },
        },
        { 'Set-Cookie': cookies.length === 1 ? cookies[0] : cookies }
      );
      return true;
    } catch (err) {
      sendJson(res, 401, {
        error: err instanceof Error ? err.message : 'Xác thực vân tay / Passkey thất bại.',
      });
      return true;
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Kiosk Unlock, Verify PIN & Roster
  // ---------------------------------------------------------------------------
  if (path === '/api/attendance/kiosk/unlock' && method === 'POST') {
    const rl = checkRateLimit(`att_kiosk_pin:${ip}`, 15, 10 * 60 * 1000);
    if (!rl.allowed) {
      sendJson(res, 429, { error: 'Nhập sai mã PIN Kiosk quá nhiều lần. Vui lòng đợi vài phút.' });
      return true;
    }
    const body = await parseJsonOrReply(req, res);
    if (!body) return true;
    const pin = sanitizeString(body.pin, 20);
    if (!pin) {
      sendJson(res, 400, { error: 'Vui lòng nhập mã PIN chế độ Kiosk.' });
      return true;
    }

    const db = await readDb();
    const att = getAttendanceState(db);
    if (hashAttendancePin(pin) !== att.config.kioskPinHash) {
      sendJson(res, 401, { error: 'Mã PIN Kiosk không chính xác.' });
      return true;
    }

    const kioskToken = createKioskToken(att.config.kioskPinHash);
    sendJson(res, 200, {
      ok: true,
      kioskToken,
      faceMatchThreshold: att.config.faceMatchThreshold,
    });
    return true;
  }

  if (path === '/api/attendance/kiosk/verify-pin' && method === 'POST') {
    const rl = checkRateLimit(`att_kiosk_pin:${ip}`, 15, 10 * 60 * 1000);
    if (!rl.allowed) {
      sendJson(res, 429, { error: 'Nhập sai mã PIN Kiosk quá nhiều lần. Vui lòng đợi vài phút.' });
      return true;
    }
    const body = await parseJsonOrReply(req, res);
    if (!body) return true;
    const pin = sanitizeString(body.pin, 20);
    const db = await readDb();
    const att = getAttendanceState(db);
    if (!pin || hashAttendancePin(pin) !== att.config.kioskPinHash) {
      sendJson(res, 401, { error: 'Mã PIN Kiosk không chính xác.' });
      return true;
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (path === '/api/attendance/kiosk/verify-member-pin' && method === 'POST') {
    const rl = checkRateLimit(`att_kiosk_member_pin:${ip}`, 20, 10 * 60 * 1000);
    if (!rl.allowed) {
      sendJson(res, 429, { error: 'Thử mã PIN cá nhân quá nhiều lần. Vui lòng đợi vài phút.' });
      return true;
    }
    const kioskTokenHeader = typeof req.headers['x-kiosk-token'] === 'string' ? req.headers['x-kiosk-token'] : '';
    const body = await parseJsonOrReply(req, res);
    if (!body) return true;
    const userId = sanitizeString(body.userId, 64);
    const personalPin = typeof body.personalPin === 'string' ? body.personalPin.trim() : '';

    const db = await readDb();
    const att = getAttendanceState(db);
    if (!verifyKioskToken(kioskTokenHeader, att.config.kioskPinHash) && !isCurrentAdmin(db)) {
      sendJson(res, 401, { error: 'Phiên Kiosk chưa được mở khóa hoặc đã hết hạn.' });
      return true;
    }
    const targetUser = db.users.find((u) => u.id === userId) || null;
    if (!targetUser || !isUserAllowedForAttendance(targetUser, att, helpers)) {
      sendJson(res, 403, { error: NOT_ALLOWED_ERROR });
      return true;
    }
    const expectedHash = att.profilesByUserId[userId]?.kioskPinHash;
    if (!expectedHash) {
      sendJson(res, 400, { error: 'Tài khoản này chưa cài mã PIN cá nhân Kiosk.' });
      return true;
    }
    if (!personalPin || hashAttendancePin(`${userId}:${personalPin}`) !== expectedHash) {
      sendJson(res, 401, { error: 'Mã PIN cá nhân không chính xác.' });
      return true;
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (path === '/api/attendance/kiosk/roster' && method === 'GET') {
    const kioskTokenHeader = typeof req.headers['x-kiosk-token'] === 'string' ? req.headers['x-kiosk-token'] : '';
    const db = await readDb();
    const att = getAttendanceState(db);
    const allowed = verifyKioskToken(kioskTokenHeader, att.config.kioskPinHash) || isCurrentAdmin(db);
    if (!allowed) {
      sendJson(res, 401, { error: 'Phiên Kiosk chưa được mở khóa hoặc đã hết hạn.' });
      return true;
    }

    const activeByUser = new Map<string, AttendanceRecord>();
    for (const r of att.records) {
      if (r.status === 'active') activeByUser.set(r.userId, r);
    }

    const members = db.users
      .filter((u) => isUserAllowedForAttendance(u, att, helpers))
      .map((u) => {
        const profile = att.profilesByUserId[u.id];
        const matchedAllowed = findAllowedMemberByEmail(att, u.email);
        const active = activeByUser.get(u.id) || null;
        const canUseFace =
          Boolean(profile?.faceDescriptor?.length === 128) &&
          profile?.faceStatus !== 'rejected' &&
          (profile?.faceStatus === 'approved' || !att.config.requireFaceApproval);
        const resolvedDept = matchedAllowed?.department || profile?.department || 'tech';
        const setupStatus = computeAttendanceSetupStatus(u, att);
        return {
          userId: u.id,
          username: u.username,
          displayName: matchedAllowed?.displayName || u.displayName,
          avatarUrl: u.avatarUrl,
          department: resolvedDept,
          subteam: profile?.subteam || VALID_SUBTEAMS[resolvedDept][0],
          className: matchedAllowed?.className || profile?.className || '',
          studentCode: matchedAllowed?.studentCode || profile?.studentCode || '',
          memberRole: profile?.memberRole || '',
          faceStatus: profile?.faceStatus || 'none',
          faceDescriptor: canUseFace ? profile?.faceDescriptor : null,
          hasPasskey: (u.passkeys || []).length > 0,
          hasPersonalPin: Boolean(profile?.kioskPinHash),
          setupStatus,
          activeRecord: active
            ? {
                id: active.id,
                checkInAt: active.checkInAt,
                workMode: active.workMode,
                goal: active.goal,
                sessionTitle: active.sessionTitle,
              }
            : null,
        };
      });

    const sessions = att.sessions
      .filter((s) => !s.archived)
      .sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime))
      .slice(0, 20);

    sendJson(res, 200, {
      members,
      sessions,
      faceMatchThreshold: att.config.faceMatchThreshold,
    });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 6. POST /api/attendance/check-in (BYOD & Kiosk)
  // ---------------------------------------------------------------------------
  if (path === '/api/attendance/check-in' && method === 'POST') {
    const rl = checkRateLimit(`att_checkin:${ip}`, 40, 10 * 60 * 1000);
    if (!rl.allowed) {
      sendJson(res, 429, { error: 'Thao tác quá nhanh. Vui lòng thử lại sau giây lát.' });
      return true;
    }
    const body = await parseJsonOrReply(req, res);
    if (!body) return true;

    const verificationMode: 'byod' | 'kiosk' = body.verificationMode === 'kiosk' ? 'kiosk' : 'byod';
    const workMode = sanitizeWorkMode(body.workMode);
    const rawGoal = sanitizeString(body.goal, 400);
    const goal =
      rawGoal.length >= 3
        ? rawGoal
        : verificationMode === 'kiosk'
          ? 'Chấm công tự động tại Lab (Kiosk)'
          : rawGoal;
    const sessionId = sanitizeString(body.sessionId, 64) || undefined;
    const biometricToken = typeof body.biometricToken === 'string' ? body.biometricToken : undefined;
    const incomingDescriptor = body.faceDescriptor ? sanitizeDescriptor(body.faceDescriptor) : null;
    const livenessPassed = Boolean(body.livenessPassed);
    const personalPin = typeof body.personalPin === 'string' ? body.personalPin.trim() : '';

    if (goal.length < 3) {
      sendJson(res, 400, { error: 'Vui lòng nhập mục tiêu công việc buổi này (ít nhất 3 ký tự).' });
      return true;
    }

    const kioskTokenHeader = typeof req.headers['x-kiosk-token'] === 'string' ? req.headers['x-kiosk-token'] : '';
    const requestedUserId = sanitizeString(body.userId, 64);

    const outcome = await mutateDb<{
      record?: AttendanceRecord;
      status?: number;
      error?: string;
      code?: string;
      missing?: AttendanceSetupMissingItem[];
      setupStatus?: AttendanceSetupStatus;
    }>((db) => {
      const att = getAttendanceState(db);
      let user: DbUser | null = null;

      if (verificationMode === 'kiosk') {
        if (!verifyKioskToken(kioskTokenHeader, att.config.kioskPinHash) && !isCurrentAdmin(db)) {
          return { status: 401, error: 'Chế độ Kiosk chưa được mở khóa hoặc mã PIN Kiosk đã đổi.' };
        }
        user = db.users.find((u) => u.id === requestedUserId) || null;
        if (!user) return { status: 404, error: 'Không tìm thấy thành viên được chọn.' };
      } else {
        user = resolveCurrentUser(db);
        if (!user) return { status: 401, error: 'Vui lòng đăng nhập để chấm công.' };
      }

      if (!isUserAllowedForAttendance(user, att, helpers)) {
        return { status: 403, error: NOT_ALLOWED_ERROR };
      }

      const setupStatus = computeAttendanceSetupStatus(user, att);
      if (!setupStatus.isComplete) {
        return {
          status: 403,
          code: 'SETUP_REQUIRED',
          error: formatSetupMissingError(setupStatus),
          missing: setupStatus.missing,
          setupStatus,
        };
      }

      autoCloseStaleAttendanceRecords(db);
      const existingActive = att.records.find((r) => r.userId === user!.id && r.status === 'active');
      if (existingActive) {
        return {
          status: 409,
          error: 'Bạn đang trong một ca làm việc chưa Check-out. Hãy Check-out ca hiện tại trước.',
        };
      }

      const profile = att.profilesByUserId[user.id];
      const matchedAllowed = findAllowedMemberByEmail(att, user.email);
      const department: AttendanceDepartment =
        matchedAllowed?.department || sanitizeDepartment(body.department) || profile?.department || 'tech';
      const subteam = body.subteam
        ? sanitizeSubteam(department, body.subteam)
        : profile?.subteam || VALID_SUBTEAMS[department][0];

      const authMethods: AttendanceAuthMethod[] = [];
      let faceDistance: number | undefined;

      // Verify Passkey biometricToken if supplied
      if (biometricToken) {
        const bio = verifyBiometricToken(biometricToken);
        if (bio && bio.userId === user.id) {
          authMethods.push('passkey');
        }
      }

      // Verify Face descriptor 1:1 on server if supplied
      const enrolledDescriptor = att.profilesByUserId[user.id]?.faceDescriptor;
      const enrolledStatus = att.profilesByUserId[user.id]?.faceStatus || 'none';
      if (incomingDescriptor && enrolledDescriptor && enrolledDescriptor.length === 128) {
        if (!livenessPassed) {
          return {
            status: 400,
            error: 'Cần vượt qua kiểm tra người thật (chớp mắt / quay đầu nhẹ) khi xác thực khuôn mặt.',
          };
        }
        if (enrolledStatus === 'rejected') {
          return {
            status: 403,
            error: 'Mẫu khuôn mặt của bạn đã bị Admin từ chối. Vui lòng đăng ký lại mẫu khuôn mặt mới.',
          };
        }
        if (att.config.requireFaceApproval && enrolledStatus !== 'approved') {
          return {
            status: 403,
            error: 'Mẫu khuôn mặt của bạn đang chờ Admin duyệt. Vui lòng liên hệ Admin hoặc dùng phương thức dự phòng.',
          };
        }
        const dist = euclideanDistance(incomingDescriptor, enrolledDescriptor);
        faceDistance = Number(dist.toFixed(4));
        if (dist > att.config.faceMatchThreshold) {
          return {
            status: 401,
            error: `Khuôn mặt không khớp với hồ sơ (độ lệch ${faceDistance.toFixed(2)} > ngưỡng ${att.config.faceMatchThreshold}). Vui lòng thử lại ở nơi đủ sáng.`,
          };
        }
        authMethods.push(verificationMode === 'kiosk' ? 'kiosk-face' : 'face');
      }

      // Verify personal Kiosk PIN if supplied
      if (verificationMode === 'kiosk' && personalPin) {
        const expectedHash = att.profilesByUserId[user.id]?.kioskPinHash;
        if (!expectedHash) {
          return { status: 400, error: 'Tài khoản này chưa cài mã PIN cá nhân Kiosk.' };
        }
        if (hashAttendancePin(`${user.id}:${personalPin}`) !== expectedHash) {
          return { status: 401, error: 'Mã PIN cá nhân không chính xác.' };
        }
        authMethods.push('kiosk-pin');
      }

      // Kiosk mode MUST have at least one verification method (face, passkey, or personal PIN)
      if (verificationMode === 'kiosk' && authMethods.length === 0) {
        return {
          status: 401,
          error: 'Chế độ Kiosk yêu cầu xác thực khuôn mặt, Passkey hoặc mã PIN cá nhân.',
        };
      }

      if (authMethods.length === 0) {
        authMethods.push('account');
      }

      const linkedSession = sessionId
        ? att.sessions.find((s) => s.id === sessionId && !s.archived)
        : undefined;
      if (sessionId && !linkedSession) {
        return { status: 400, error: 'Buổi chuẩn được chọn không tồn tại hoặc đã bị lưu trữ.' };
      }
      if (linkedSession && linkedSession.departmentScope !== 'all' && linkedSession.departmentScope !== department) {
        return {
          status: 400,
          error: `Buổi chuẩn "${linkedSession.title}" chỉ áp dụng cho ban ${linkedSession.departmentScope === 'tech' ? 'Tech' : 'Non-Tech'}.`,
        };
      }
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const { punctuality, lateMinutes } = computePunctuality(nowMs, linkedSession);

      const resolvedDisplayName = matchedAllowed?.displayName || user.displayName;
      if (resolvedDisplayName && resolvedDisplayName !== user.displayName) {
        user.displayName = resolvedDisplayName;
        user.updatedAt = new Date().toISOString();
      }

      const record: AttendanceRecord = {
        id: `att_${nowMs}_${crypto.randomBytes(3).toString('hex')}`,
        userId: user.id,
        username: user.username,
        displayName: resolvedDisplayName,
        department,
        subteam,
        workMode,
        sessionId: linkedSession?.id,
        sessionTitle: linkedSession?.title,
        punctuality,
        lateMinutes,
        checkInAt: nowIso,
        goal,
        authMethods,
        verificationMode,
        faceDistance,
        livenessPassed: incomingDescriptor ? livenessPassed : undefined,
        status: 'active',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      att.records.unshift(record);
      if (att.records.length > 5000) att.records.length = 5000;

      helpers.pushActivity(
        db,
        user.id,
        'attendance',
        `@${user.username} Check-in (${workMode === 'lab' ? 'Lab' : 'Online'} · ${authMethods.join('+')})`,
        record.id
      );

      return { record };
    });

    if (outcome.error || !outcome.record) {
      sendJson(res, outcome.status || 400, {
        error: outcome.error || 'Không thể Check-in.',
        ...(outcome.code ? { code: outcome.code } : {}),
        ...(outcome.missing ? { missing: outcome.missing } : {}),
        ...(outcome.setupStatus ? { setupStatus: outcome.setupStatus } : {}),
      });
      return true;
    }

    sendJson(res, 201, { ok: true, record: outcome.record });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 7. POST /api/attendance/check-out (BYOD & Kiosk)
  // ---------------------------------------------------------------------------
  if (path === '/api/attendance/check-out' && method === 'POST') {
    const body = await parseJsonOrReply(req, res);
    if (!body) return true;

    const verificationMode: 'byod' | 'kiosk' = body.verificationMode === 'kiosk' ? 'kiosk' : 'byod';
    const rawWorklog = sanitizeString(body.worklog, 1000);
    const worklog =
      rawWorklog.length >= 3
        ? rawWorklog
        : verificationMode === 'kiosk'
          ? 'Hoàn tất ca làm việc tại Lab (Kiosk)'
          : rawWorklog;
    const biometricToken = typeof body.biometricToken === 'string' ? body.biometricToken : undefined;
    const incomingDescriptor = body.faceDescriptor ? sanitizeDescriptor(body.faceDescriptor) : null;
    const livenessPassed = Boolean(body.livenessPassed);
    const personalPin = typeof body.personalPin === 'string' ? body.personalPin.trim() : '';
    const requestedUserId = sanitizeString(body.userId, 64);
    const kioskTokenHeader = typeof req.headers['x-kiosk-token'] === 'string' ? req.headers['x-kiosk-token'] : '';

    if (worklog.length < 3) {
      sendJson(res, 400, { error: 'Vui lòng ghi nhanh kết quả công việc đã hoàn thành (ít nhất 3 ký tự).' });
      return true;
    }

    const outcome = await mutateDb<{ record?: AttendanceRecord; status?: number; error?: string }>((db) => {
      const att = getAttendanceState(db);
      let user: DbUser | null = null;

      if (verificationMode === 'kiosk') {
        if (!verifyKioskToken(kioskTokenHeader, att.config.kioskPinHash) && !isCurrentAdmin(db)) {
          return { status: 401, error: 'Chế độ Kiosk chưa được mở khóa hoặc mã PIN Kiosk đã đổi.' };
        }
        user = db.users.find((u) => u.id === requestedUserId) || null;
        if (!user) return { status: 404, error: 'Không tìm thấy thành viên.' };
        if (!isUserAllowedForAttendance(user, att, helpers)) {
          return { status: 403, error: NOT_ALLOWED_ERROR };
        }

        // Verify Kiosk identity
        let verified = false;
        if (biometricToken) {
          const bio = verifyBiometricToken(biometricToken);
          if (bio && bio.userId === user.id) verified = true;
        }
        const enrolledProfile = att.profilesByUserId[user.id];
        const enrolledDescriptor = enrolledProfile?.faceDescriptor;
        const enrolledStatus = enrolledProfile?.faceStatus || 'none';
        if (!verified && incomingDescriptor && enrolledDescriptor?.length === 128) {
          if (!livenessPassed) {
            return { status: 400, error: 'Cần vượt qua kiểm tra người thật (Liveness) khi Check-out bằng khuôn mặt.' };
          }
          if (enrolledStatus === 'rejected') {
            return { status: 403, error: 'Mẫu khuôn mặt của bạn đã bị Admin từ chối.' };
          }
          if (att.config.requireFaceApproval && enrolledStatus !== 'approved') {
            return { status: 403, error: 'Mẫu khuôn mặt đang chờ Admin duyệt.' };
          }
          if (euclideanDistance(incomingDescriptor, enrolledDescriptor) <= att.config.faceMatchThreshold) {
            verified = true;
          }
        }
        if (!verified && personalPin) {
          const expectedHash = att.profilesByUserId[user.id]?.kioskPinHash;
          if (expectedHash && hashAttendancePin(`${user.id}:${personalPin}`) === expectedHash) {
            verified = true;
          }
        }
        if (!verified) {
          return { status: 401, error: 'Cần xác thực khuôn mặt, Passkey hoặc PIN để Check-out tại Kiosk.' };
        }
      } else {
        user = resolveCurrentUser(db);
        if (!user) return { status: 401, error: 'Vui lòng đăng nhập để Check-out.' };
        if (!isUserAllowedForAttendance(user, att, helpers)) {
          return { status: 403, error: NOT_ALLOWED_ERROR };
        }
      }

      const active = att.records.find((r) => r.userId === user!.id && r.status === 'active');
      if (!active) {
        return { status: 404, error: 'Bạn hiện không có ca làm việc nào đang mở.' };
      }

      const nowMs = Date.now();
      const checkInMs = Date.parse(active.checkInAt);
      const maxEndMs = computeMaxShiftEndMs(active, att.sessions);
      const wasClamped = maxEndMs !== null && nowMs > maxEndMs;
      const effectiveOutMs = wasClamped && maxEndMs !== null ? maxEndMs : nowMs;
      const durationMinutes = Number.isFinite(checkInMs)
        ? Math.max(1, Math.min(MAX_SHIFT_DURATION_MINUTES, Math.round((effectiveOutMs - checkInMs) / 60000)))
        : 1;

      active.checkOutAt = new Date(effectiveOutMs).toISOString();
      active.durationMinutes = durationMinutes;
      active.worklog = worklog;
      active.status = wasClamped ? 'adjusted' : 'completed';
      if (wasClamped) {
        active.editHistory = [
          ...(active.editHistory || []),
          {
            editedBy: 'Hệ thống',
            editedAt: new Date(nowMs).toISOString(),
            note: `Giới hạn thời lượng ca tối đa (${durationMinutes} phút) do quá giờ Check-out.`,
          },
        ];
      }
      active.updatedAt = new Date(nowMs).toISOString();

      helpers.pushActivity(
        db,
        user.id,
        'attendance',
        `@${user.username} Check-out (${durationMinutes} phút)`,
        active.id
      );

      return { record: active };
    });

    if (outcome.error || !outcome.record) {
      sendJson(res, outcome.status || 400, { error: outcome.error || 'Không thể Check-out.' });
      return true;
    }
    sendJson(res, 200, { ok: true, record: outcome.record });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 7a. POST /api/attendance/makeup (Past/Today Makeup Shift — NEVER Future)
  // ---------------------------------------------------------------------------
  if (path === '/api/attendance/makeup' && method === 'POST') {
    const rl = checkRateLimit(`att_makeup:${ip}`, 30, 10 * 60 * 1000);
    if (!rl.allowed) {
      sendJson(res, 429, { error: 'Thao tác quá nhanh. Vui lòng thử lại sau giây lát.' });
      return true;
    }
    const body = await parseJsonOrReply(req, res);
    if (!body) return true;

    const workMode = sanitizeWorkMode(body.workMode);
    const goal = sanitizeString(body.goal, 400);
    const worklog = sanitizeString(body.worklog, 1000);
    const sessionId = sanitizeString(body.sessionId, 64) || undefined;
    const biometricToken = typeof body.biometricToken === 'string' ? body.biometricToken : undefined;
    const incomingDescriptor = body.faceDescriptor ? sanitizeDescriptor(body.faceDescriptor) : null;
    const livenessPassed = Boolean(body.livenessPassed);

    if (goal.length < 3) {
      sendJson(res, 400, { error: 'Vui lòng nhập mục tiêu công việc (ít nhất 3 ký tự).' });
      return true;
    }
    if (worklog.length < 3) {
      sendJson(res, 400, { error: 'Vui lòng nhập kết quả công việc (Worklog) đã hoàn thành (ít nhất 3 ký tự).' });
      return true;
    }

    const checkInMs = typeof body.checkInAt === 'string' ? Date.parse(body.checkInAt) : NaN;
    const checkOutMs = typeof body.checkOutAt === 'string' ? Date.parse(body.checkOutAt) : NaN;
    if (!Number.isFinite(checkInMs) || !Number.isFinite(checkOutMs)) {
      sendJson(res, 400, { error: 'Thời gian bắt đầu hoặc kết thúc chấm bù không hợp lệ.' });
      return true;
    }

    const nowMs = Date.now();
    const FUTURE_TOLERANCE_MS = 2 * 60 * 1000; // 2 minutes clock skew tolerance
    if (checkInMs > nowMs + FUTURE_TOLERANCE_MS || checkOutMs > nowMs + FUTURE_TOLERANCE_MS) {
      sendJson(res, 400, {
        error: 'Không thể chấm công trước ngày (tương lai). Chỉ hỗ trợ chấm bù cho hôm nay hoặc ngày đã qua.',
      });
      return true;
    }

    if (checkOutMs <= checkInMs) {
      sendJson(res, 400, { error: 'Giờ kết thúc phải lớn hơn giờ bắt đầu.' });
      return true;
    }

    const diffMs = checkOutMs - checkInMs;
    const MIN_DURATION_MS = 5 * 60 * 1000; // 5 minutes
    const MAX_DURATION_MS = 16 * 60 * 60 * 1000; // 16 hours
    if (diffMs < MIN_DURATION_MS || diffMs > MAX_DURATION_MS) {
      sendJson(res, 400, { error: 'Thời lượng chấm bù phải từ 5 phút đến 16 giờ.' });
      return true;
    }

    const MAX_MAKEUP_AGE_MS = 90 * 24 * 60 * 60 * 1000; // 90 days
    if (nowMs - checkInMs > MAX_MAKEUP_AGE_MS) {
      sendJson(res, 400, { error: 'Chỉ hỗ trợ chấm bù trong vòng 90 ngày gần nhất.' });
      return true;
    }

    const durationMinutes = Math.max(5, Math.round(diffMs / 60000));

    const outcome = await mutateDb<{
      record?: AttendanceRecord;
      status?: number;
      error?: string;
      code?: string;
      missing?: AttendanceSetupMissingItem[];
      setupStatus?: AttendanceSetupStatus;
    }>((db) => {
      const att = getAttendanceState(db);
      const user = resolveCurrentUser(db);
      if (!user) {
        return { status: 401, error: 'Vui lòng đăng nhập để chấm công bù.' };
      }

      if (!isUserAllowedForAttendance(user, att, helpers)) {
        return { status: 403, error: NOT_ALLOWED_ERROR };
      }

      const setupStatus = computeAttendanceSetupStatus(user, att);
      if (!setupStatus.isComplete) {
        return {
          status: 403,
          code: 'SETUP_REQUIRED',
          error: formatSetupMissingError(setupStatus),
          missing: setupStatus.missing,
          setupStatus,
        };
      }

      const profile = att.profilesByUserId[user.id];
      const matchedAllowed = findAllowedMemberByEmail(att, user.email);
      const department: AttendanceDepartment =
        matchedAllowed?.department || sanitizeDepartment(body.department) || profile?.department || 'tech';
      const subteam = body.subteam
        ? sanitizeSubteam(department, body.subteam)
        : profile?.subteam || VALID_SUBTEAMS[department][0];

      const authMethods: AttendanceAuthMethod[] = [];
      let faceDistance: number | undefined;

      // Verify Passkey biometricToken if supplied
      if (biometricToken) {
        const bio = verifyBiometricToken(biometricToken);
        if (bio && bio.userId === user.id) {
          authMethods.push('passkey');
        }
      }

      // Verify Face descriptor 1:1 + Liveness on server if supplied
      const enrolledDescriptor = profile?.faceDescriptor;
      const enrolledStatus = profile?.faceStatus || 'none';
      if (incomingDescriptor && enrolledDescriptor && enrolledDescriptor.length === 128) {
        if (!livenessPassed) {
          return {
            status: 400,
            error: 'Cần vượt qua kiểm tra người thật (chớp mắt / quay đầu nhẹ) khi xác thực khuôn mặt.',
          };
        }
        if (enrolledStatus === 'rejected') {
          return {
            status: 403,
            error: 'Mẫu khuôn mặt của bạn đã bị Admin từ chối. Vui lòng đăng ký lại mẫu khuôn mặt mới.',
          };
        }
        if (att.config.requireFaceApproval && enrolledStatus !== 'approved') {
          return {
            status: 403,
            error: 'Mẫu khuôn mặt của bạn đang chờ Admin duyệt. Vui lòng dùng Passkey hoặc liên hệ Admin.',
          };
        }
        const dist = euclideanDistance(incomingDescriptor, enrolledDescriptor);
        faceDistance = Number(dist.toFixed(4));
        if (dist > att.config.faceMatchThreshold) {
          return {
            status: 401,
            error: `Khuôn mặt không khớp với hồ sơ (độ lệch ${faceDistance.toFixed(2)} > ngưỡng ${att.config.faceMatchThreshold}). Vui lòng thử lại ở nơi đủ sáng.`,
          };
        }
        authMethods.push('face');
      }

      if (authMethods.length === 0) {
        return {
          status: 401,
          error: 'Chấm bù yêu cầu xác thực sinh trắc học (Vân tay / Passkey hoặc Khuôn mặt 1:1 + Liveness).',
        };
      }

      // Prevent duplicate / overlapping makeup shifts for the same member (back-to-back shifts remain allowed)
      const overlappingRecord = att.records.find((r) => {
        if (r.userId !== user.id) return false;
        const rStart = Date.parse(r.checkInAt);
        const rEnd = r.checkOutAt ? Date.parse(r.checkOutAt) : r.status === 'active' ? nowMs : NaN;
        if (!Number.isFinite(rStart) || !Number.isFinite(rEnd)) return false;
        return checkInMs < rEnd && checkOutMs > rStart;
      });
      if (overlappingRecord) {
        return {
          status: 409,
          error: 'Khoảng thời gian chấm bù bị trùng lặp với một ca làm việc đã ghi nhận trước đó.',
        };
      }

      const linkedSession = sessionId
        ? att.sessions.find((s) => s.id === sessionId && !s.archived)
        : undefined;
      if (sessionId && !linkedSession) {
        return { status: 400, error: 'Buổi chuẩn được chọn không tồn tại hoặc đã bị lưu trữ.' };
      }
      if (linkedSession && linkedSession.departmentScope !== 'all' && linkedSession.departmentScope !== department) {
        return {
          status: 400,
          error: `Buổi chuẩn "${linkedSession.title}" chỉ áp dụng cho ban ${linkedSession.departmentScope === 'tech' ? 'Tech' : 'Non-Tech'}.`,
        };
      }

      const { punctuality, lateMinutes } = computePunctuality(checkInMs, linkedSession);
      const nowIso = new Date().toISOString();
      const resolvedDisplayName = matchedAllowed?.displayName || user.displayName;
      if (resolvedDisplayName && resolvedDisplayName !== user.displayName) {
        user.displayName = resolvedDisplayName;
        user.updatedAt = nowIso;
      }

      const record: AttendanceRecord = {
        id: `att_mk_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        userId: user.id,
        username: user.username,
        displayName: resolvedDisplayName,
        department,
        subteam,
        workMode,
        sessionId: linkedSession?.id,
        sessionTitle: linkedSession?.title,
        punctuality,
        lateMinutes,
        checkInAt: new Date(checkInMs).toISOString(),
        checkOutAt: new Date(checkOutMs).toISOString(),
        durationMinutes,
        goal,
        worklog,
        authMethods,
        verificationMode: 'byod',
        faceDistance,
        livenessPassed: incomingDescriptor ? livenessPassed : undefined,
        status: 'completed',
        isMakeup: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      att.records.unshift(record);
      if (att.records.length > 5000) att.records.length = 5000;

      helpers.pushActivity(
        db,
        user.id,
        'attendance',
        `@${user.username} Chấm bù (${durationMinutes} phút · ${workMode === 'lab' ? 'Lab' : 'Online'} · ${authMethods.join('+')})`,
        record.id
      );

      return { record };
    });

    if (outcome.error || !outcome.record) {
      sendJson(res, outcome.status || 400, {
        error: outcome.error || 'Không thể chấm công bù.',
        ...(outcome.code ? { code: outcome.code } : {}),
        ...(outcome.missing ? { missing: outcome.missing } : {}),
        ...(outcome.setupStatus ? { setupStatus: outcome.setupStatus } : {}),
      });
      return true;
    }

    sendJson(res, 201, { ok: true, record: outcome.record });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 7b. POST /api/attendance/kiosk/record-note (Quick Worklog / Goal update from Kiosk)
  // ---------------------------------------------------------------------------
  if (path === '/api/attendance/kiosk/record-note' && method === 'POST') {
    const rl = checkRateLimit(`att_kiosk_note:${ip}`, 60, 10 * 60 * 1000);
    if (!rl.allowed) {
      sendJson(res, 429, { error: 'Thao tác quá nhanh. Vui lòng thử lại sau giây lát.' });
      return true;
    }
    const kioskTokenHeader = typeof req.headers['x-kiosk-token'] === 'string' ? req.headers['x-kiosk-token'] : '';
    const body = await parseJsonOrReply(req, res);
    if (!body) return true;

    const recordId = sanitizeString(body.recordId, 64);
    const userId = sanitizeString(body.userId, 64);
    const nextGoal = typeof body.goal === 'string' ? sanitizeString(body.goal, 400) : undefined;
    const nextWorklog = typeof body.worklog === 'string' ? sanitizeString(body.worklog, 1000) : undefined;

    if (!recordId || !userId) {
      sendJson(res, 400, { error: 'Thiếu thông tin bản ghi chấm công.' });
      return true;
    }
    if ((!nextGoal || nextGoal.length < 3) && (!nextWorklog || nextWorklog.length < 3)) {
      sendJson(res, 400, { error: 'Vui lòng nhập ghi chú công việc (ít nhất 3 ký tự).' });
      return true;
    }

    const KIOSK_NOTE_WINDOW_MS = 15 * 60 * 1000;
    const outcome = await mutateDb<{ record?: AttendanceRecord; status?: number; error?: string }>((db) => {
      const att = getAttendanceState(db);
      const isAdmin = isCurrentAdmin(db);
      if (!verifyKioskToken(kioskTokenHeader, att.config.kioskPinHash) && !isAdmin) {
        return { status: 401, error: 'Phiên Kiosk chưa được mở khóa hoặc đã hết hạn.' };
      }
      const rec = att.records.find((r) => r.id === recordId && r.userId === userId);
      if (!rec) {
        return { status: 404, error: 'Không tìm thấy bản ghi chấm công tương ứng.' };
      }
      if (!isAdmin) {
        if (rec.verificationMode !== 'kiosk') {
          return { status: 403, error: 'Chỉ hỗ trợ ghi nhanh cho bản ghi chấm công tại Kiosk.' };
        }
        const refTimeMs = Date.parse(rec.checkOutAt || rec.checkInAt);
        if (!Number.isFinite(refTimeMs) || Math.abs(Date.now() - refTimeMs) > KIOSK_NOTE_WINDOW_MS) {
          return { status: 403, error: 'Đã quá thời gian ghi nhanh Worklog trên Kiosk cho ca này.' };
        }
      }
      if (nextWorklog && nextWorklog.length >= 3 && rec.status !== 'completed' && rec.status !== 'adjusted') {
        return { status: 400, error: 'Chỉ có thể cập nhật Worklog cho ca đã kết thúc.' };
      }
      if (nextGoal && nextGoal.length >= 3) {
        rec.goal = nextGoal;
      }
      if (nextWorklog && nextWorklog.length >= 3) {
        rec.worklog = nextWorklog;
      }
      rec.updatedAt = new Date().toISOString();
      return { record: rec };
    });

    if (outcome.error || !outcome.record) {
      sendJson(res, outcome.status || 400, { error: outcome.error || 'Không thể lưu ghi chú.' });
      return true;
    }
    sendJson(res, 200, { ok: true, record: outcome.record });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 8. Admin / Owner Endpoints (/api/attendance/admin/*)
  // ---------------------------------------------------------------------------
  if (path.startsWith('/api/attendance/admin/')) {
    const dbCheck = await readDb();
    if (!isCurrentAdmin(dbCheck)) {
      sendJson(res, 403, { error: 'Chức năng này chỉ dành cho Admin / Owner F3DN.' });
      return true;
    }
    const adminUser = resolveCurrentUser(dbCheck)!;

    // 8a. GET /api/attendance/admin/overview
    if (path === '/api/attendance/admin/overview' && method === 'GET') {
      await persistAutoClosedStaleShifts();
      const freshDb = await readDb();
      const att = getAttendanceState(freshDb);
      const deptFilter = url.searchParams.get('department') || 'all';
      const fromParam = url.searchParams.get('from');
      const toParam = url.searchParams.get('to');
      const fromMs = fromParam ? Date.parse(fromParam) : NaN;
      const toMs = toParam ? Date.parse(toParam) : NaN;

      const filteredRecords = att.records
        .filter((r) => {
          if (deptFilter === 'tech' || deptFilter === 'non-tech') {
            if (r.department !== deptFilter) return false;
          }
          const t = Date.parse(r.checkInAt);
          if (Number.isFinite(fromMs) && t < fromMs) return false;
          if (Number.isFinite(toMs) && t > toMs) return false;
          return true;
        })
        .sort((a, b) => Date.parse(b.checkInAt) - Date.parse(a.checkInAt));

      const allowedUserIds = new Set(
        dbCheck.users.filter((u) => isUserAllowedForAttendance(u, att, helpers)).map((u) => u.id)
      );
      const activeNow = att.records.filter((r) => r.status === 'active' && allowedUserIds.has(r.userId));
      const completedRecords = filteredRecords.filter((r) => r.status !== 'active');
      const totalMinutes = completedRecords.reduce((acc, r) => acc + (r.durationMinutes || 0), 0);
      const techMinutes = completedRecords
        .filter((r) => r.department === 'tech')
        .reduce((acc, r) => acc + (r.durationMinutes || 0), 0);
      const nonTechMinutes = completedRecords
        .filter((r) => r.department === 'non-tech')
        .reduce((acc, r) => acc + (r.durationMinutes || 0), 0);

      const scheduledRecords = filteredRecords.filter((r) => r.punctuality !== 'free');
      const onTimeCount = scheduledRecords.filter((r) => r.punctuality === 'on-time').length;
      const lateCount = scheduledRecords.filter((r) => r.punctuality === 'late').length;

      const members = dbCheck.users
        .filter((u) => allowedUserIds.has(u.id))
        .map((u) => {
          const p = att.profilesByUserId[u.id];
          const matchedAllowed = findAllowedMemberByEmail(att, u.email, { includeDisabled: true });
          const userRecs = filteredRecords.filter((r) => r.userId === u.id);
          const userMins = userRecs.reduce((acc, r) => acc + (r.durationMinutes || 0), 0);
          const userPasskeys = serializePublicPasskeys(u);
          const setupStatus = computeAttendanceSetupStatus(u, att);
          return {
            userId: u.id,
            uid: u.uid,
            username: u.username,
            displayName: matchedAllowed?.displayName || u.displayName,
            email: u.email,
            avatarUrl: u.avatarUrl,
            role: u.role,
            passkeysCount: userPasskeys.length,
            passkeys: userPasskeys,
            setupStatus,
            profile: serializePublicProfile(p),
            totalShifts: userRecs.length,
            totalMinutes: userMins,
            isActiveNow: activeNow.some((a) => a.userId === u.id),
          };
        });

      const allUserMinutesById = new Map<string, number>();
      for (const r of filteredRecords) {
        allUserMinutesById.set(r.userId, (allUserMinutesById.get(r.userId) || 0) + (r.durationMinutes || 0));
      }

      // Match Admin-managed allowedMembers strictly by verified email (same rule as isUserAllowedForAttendance)
      const allowedList = getAllowedMembersList(att);
      const usedUserIds = new Set<string>();
      const matchedByAllowedId = new Map<string, DbUser>();

      for (const entry of allowedList) {
        const targetEmail = entry.email.trim().toLowerCase();
        const found = dbCheck.users.find(
          (u) => !usedUserIds.has(u.id) && (u.email || '').trim().toLowerCase() === targetEmail
        );
        if (found) {
          usedUserIds.add(found.id);
          matchedByAllowedId.set(entry.id, found);
        }
      }

      const allowedMembers = allowedList.map((entry) => {
        const matchedUser = matchedByAllowedId.get(entry.id);
        const matchedProfile = matchedUser ? att.profilesByUserId[matchedUser.id] : undefined;
        const matchedPasskeys = matchedUser ? serializePublicPasskeys(matchedUser) : [];
        const passkeysCount = matchedPasskeys.length;
        const hasFace = Boolean(matchedProfile?.faceDescriptor && matchedProfile.faceDescriptor.length === 128);
        const setupStatus = matchedUser ? computeAttendanceSetupStatus(matchedUser, att) : null;

        return {
          id: entry.id,
          email: entry.email,
          displayName: entry.displayName,
          fullName: entry.displayName,
          className: entry.className,
          studentCode: entry.studentCode,
          department: entry.department,
          enabled: entry.enabled,
          addedBy: entry.addedBy,
          createdAt: entry.createdAt,
          updatedAt: entry.updatedAt,
          linked: Boolean(matchedUser),
          linkedUserId: matchedUser?.id,
          linkedUsername: matchedUser?.username,
          linkedDisplayName: matchedUser?.displayName,
          subteam: matchedProfile?.subteam,
          hasFace,
          faceStatus: matchedProfile?.faceStatus || 'none',
          hasPasskey: passkeysCount > 0,
          passkeysCount,
          passkeys: matchedPasskeys,
          setupStatus,
          isActiveNow: Boolean(matchedUser && activeNow.some((a) => a.userId === matchedUser.id)),
          totalMinutes: matchedUser ? (allUserMinutesById.get(matchedUser.id) || 0) : 0,
        };
      });

      sendJson(res, 200, {
        stats: {
          activeCount: activeNow.length,
          totalRecords: filteredRecords.length,
          totalMinutes,
          techMinutes,
          nonTechMinutes,
          onTimeCount,
          lateCount,
          onTimeRate: scheduledRecords.length > 0 ? Math.round((onTimeCount / scheduledRecords.length) * 100) : 100,
        },
        activeNow,
        records: filteredRecords.slice(0, 500),
        sessions: att.sessions.sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime)),
        members,
        allowedMembers,
        officialRosterStatus: allowedMembers,
        config: {
          faceMatchThreshold: att.config.faceMatchThreshold,
          requireFaceApproval: att.config.requireFaceApproval,
          defaultGraceMinutes: att.config.defaultGraceMinutes,
          hasCustomKioskPin: Boolean(att.config.hasCustomKioskPin),
          kioskPinUpdatedAt: att.config.kioskPinUpdatedAt,
          deadlineSheetUrl: att.config.deadlineSheetUrl || DEFAULT_DEADLINE_SHEET_URL,
          sheetsFeedToken: att.config.sheetsFeedToken,
          sheetsExportUrl: att.config.sheetsExportUrl || '',
        },
      });
      return true;
    }

    // 8a-1b. POST /api/attendance/admin/members/sync-sheet
    // Sync non-PII operational fields (Name, Class, Email, Student Code, Role) from Members Form Sheet
    // into attendance.allowedMembers (Tech/Non-Tech) AND teamManagement.mentors (Mentor)
    if (path === '/api/attendance/admin/members/sync-sheet' && method === 'POST') {
      const body = (await parseJsonOrReply(req, res)) || {};
      const sheetUrl = typeof body.sheetUrl === 'string' && body.sheetUrl.trim() ? body.sheetUrl.trim() : undefined;
      const fetched = await fetchMembersFromFormSheet(sheetUrl);
      if (!fetched.ok) {
        sendJson(res, 400, { error: fetched.error || 'Không thể đồng bộ Form thành viên.' });
        return true;
      }

      const summary = await mutateDb((db) => {
        const att = getAttendanceState(db);
        const list = getAllowedMembersList(att);
        const now = new Date().toISOString();
        let membersAdded = 0;
        let membersUpdated = 0;

        for (const row of fetched.members) {
          const existing = list.find((m) => m.email.trim().toLowerCase() === row.email);
          if (existing) {
            let changed = false;
            if (existing.displayName !== row.displayName) {
              existing.displayName = row.displayName;
              changed = true;
            }
            if (row.className && existing.className !== row.className) {
              existing.className = row.className;
              changed = true;
            }
            if (row.studentCode && existing.studentCode !== row.studentCode) {
              existing.studentCode = row.studentCode;
              changed = true;
            }
            if (existing.department !== row.department) {
              existing.department = row.department;
              changed = true;
            }
            if (changed) {
              existing.updatedAt = now;
              membersUpdated += 1;
            }
          } else {
            list.push({
              id: `attm_${crypto.randomBytes(6).toString('hex')}`,
              email: row.email,
              displayName: row.displayName,
              className: row.className,
              studentCode: row.studentCode,
              department: row.department,
              enabled: true,
              addedBy: adminUser.displayName,
              createdAt: now,
              updatedAt: now,
            });
            membersAdded += 1;
          }
        }
        att.allowedMembers = list;

        if (!db.teamManagement) {
          db.teamManagement = createDefaultTeamManagementState();
        }
        const mentors = db.teamManagement.mentors;
        let mentorsAdded = 0;
        let mentorsUpdated = 0;
        for (const mRow of fetched.mentors) {
          const existingM = mentors.find((m) => m.email.trim().toLowerCase() === mRow.email);
          if (existingM) {
            let changed = false;
            if (existingM.displayName !== mRow.displayName) {
              existingM.displayName = mRow.displayName;
              changed = true;
            }
            if (mRow.specialty && existingM.specialty !== mRow.specialty) {
              existingM.specialty = mRow.specialty;
              changed = true;
            }
            if (changed) {
              existingM.updatedAt = now;
              mentorsUpdated += 1;
            }
          } else {
            mentors.push({
              id: `mentor_${crypto.randomBytes(6).toString('hex')}`,
              email: mRow.email,
              displayName: mRow.displayName,
              specialty: mRow.specialty,
              enabled: true,
              addedBy: adminUser.displayName,
              createdAt: now,
              updatedAt: now,
            });
            mentorsAdded += 1;
          }
        }

        helpers.pushActivity(
          db,
          adminUser.id,
          'attendance',
          `Đồng bộ Form thành viên: +${membersAdded} TV, cập nhật ${membersUpdated} TV, +${mentorsAdded} Mentor`
        );
        return {
          membersAdded,
          membersUpdated,
          mentorsAdded,
          mentorsUpdated,
          totalMembers: list.length,
          totalMentors: mentors.length,
        };
      });

      sendJson(res, 200, { ok: true, sheetUrl: fetched.sheetUrl, ...summary });
      return true;
    }

    // 8a-2. POST /api/attendance/admin/members (Add member to attendance whitelist)
    if (path === '/api/attendance/admin/members' && method === 'POST') {
      const body = await parseJsonOrReply(req, res);
      if (!body) return true;

      const email = sanitizeString(body.email, 120).toLowerCase();
      const displayName = sanitizeString(body.displayName ?? body.fullName, 80);
      const className = sanitizeString(body.className, 24);
      const studentCode = sanitizeStudentCode(body.studentCode);
      const department = sanitizeDepartment(body.department);

      if (!email || !isValidEmail(email)) {
        sendJson(res, 400, { error: 'Vui lòng nhập địa chỉ email hợp lệ.' });
        return true;
      }
      if (displayName.length < 2) {
        sendJson(res, 400, { error: 'Vui lòng nhập họ và tên thành viên (ít nhất 2 ký tự).' });
        return true;
      }
      if (!department) {
        sendJson(res, 400, { error: 'Vui lòng chọn ban hợp lệ (Tech hoặc Non-Tech).' });
        return true;
      }

      const outcome = await mutateDb<{
        member?: AttendanceAllowedMember;
        status?: number;
        error?: string;
      }>((db) => {
        const att = getAttendanceState(db);
        const list = getAllowedMembersList(att);
        if (list.some((m) => m.email.trim().toLowerCase() === email)) {
          return { status: 409, error: `Email "${email}" đã có trong danh sách chấm công.` };
        }
        if (studentCode && list.some((m) => m.studentCode && m.studentCode.toUpperCase() === studentCode)) {
          return { status: 409, error: `Mã học sinh "${studentCode}" đã tồn tại trong danh sách chấm công.` };
        }
        const nowIso = new Date().toISOString();
        const entry: AttendanceAllowedMember = {
          id: `am_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          email,
          displayName,
          className,
          studentCode,
          department,
          enabled: true,
          addedBy: adminUser.username,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        list.push(entry);
        helpers.pushActivity(
          db,
          adminUser.id,
          'attendance',
          `Admin thêm "${displayName}" (${email}) vào danh sách chấm công`,
          entry.id
        );
        return { member: entry };
      });

      if (outcome.error || !outcome.member) {
        sendJson(res, outcome.status || 400, { error: outcome.error || 'Không thể thêm thành viên.' });
        return true;
      }
      sendJson(res, 201, { ok: true, member: outcome.member });
      return true;
    }

    // 8a-3. PATCH & DELETE /api/attendance/admin/members/:id
    const adminMemberMatch = path.match(/^\/api\/attendance\/admin\/members\/([^/]+)$/);
    if (adminMemberMatch && method === 'PATCH') {
      const memberId = safeDecodeUriComponent(adminMemberMatch[1]);
      if (!memberId) {
        sendJson(res, 400, { error: 'ID thành viên không hợp lệ.' });
        return true;
      }
      const body = await parseJsonOrReply(req, res);
      if (!body) return true;

      const outcome = await mutateDb<{
        member?: AttendanceAllowedMember;
        status?: number;
        error?: string;
      }>((db) => {
        const att = getAttendanceState(db);
        const list = getAllowedMembersList(att);
        const entry = list.find((m) => m.id === memberId);
        if (!entry) return { status: 404, error: 'Không tìm thấy thành viên trong danh sách chấm công.' };

        if (typeof body.email === 'string') {
          const nextEmail = sanitizeString(body.email, 120).toLowerCase();
          if (!nextEmail || !isValidEmail(nextEmail)) {
            return { status: 400, error: 'Địa chỉ email không hợp lệ.' };
          }
          if (list.some((m) => m.id !== memberId && m.email.trim().toLowerCase() === nextEmail)) {
            return { status: 409, error: `Email "${nextEmail}" đã thuộc về thành viên khác.` };
          }
          entry.email = nextEmail;
        }
        if (typeof body.displayName === 'string' || typeof body.fullName === 'string') {
          const nextName = sanitizeString(body.displayName ?? body.fullName, 80);
          if (nextName.length < 2) {
            return { status: 400, error: 'Họ và tên phải có ít nhất 2 ký tự.' };
          }
          entry.displayName = nextName;
        }
        if (typeof body.className === 'string') {
          entry.className = sanitizeString(body.className, 24);
        }
        if (typeof body.studentCode === 'string') {
          const nextCode = sanitizeStudentCode(body.studentCode);
          if (nextCode && list.some((m) => m.id !== memberId && m.studentCode && m.studentCode.toUpperCase() === nextCode)) {
            return { status: 409, error: `Mã học sinh "${nextCode}" đã thuộc về thành viên khác.` };
          }
          entry.studentCode = nextCode;
        }
        if (body.department !== undefined) {
          const nextDept = sanitizeDepartment(body.department);
          if (!nextDept) return { status: 400, error: 'Ban không hợp lệ (tech hoặc non-tech).' };
          entry.department = nextDept;
        }
        if (typeof body.enabled === 'boolean') {
          entry.enabled = body.enabled;
        }

        const nowIso = new Date().toISOString();
        entry.updatedAt = nowIso;

        // Sync updated identity fields to linked user account, profile, and active shift
        const linkedUser = db.users.find(
          (u) => (u.email || '').trim().toLowerCase() === entry.email.trim().toLowerCase()
        );
        if (linkedUser) {
          if (entry.displayName && linkedUser.displayName !== entry.displayName) {
            linkedUser.displayName = entry.displayName;
            linkedUser.updatedAt = nowIso;
          }
          const linkedProfile = att.profilesByUserId[linkedUser.id];
          if (linkedProfile) {
            linkedProfile.department = entry.department;
            if (!VALID_SUBTEAMS[entry.department].includes(linkedProfile.subteam)) {
              linkedProfile.subteam = VALID_SUBTEAMS[entry.department][0];
            }
            linkedProfile.className = entry.className;
            linkedProfile.studentCode = entry.studentCode;
            linkedProfile.updatedAt = nowIso;
          }
          for (const rec of att.records) {
            if (rec.userId === linkedUser.id && rec.status === 'active') {
              rec.displayName = entry.displayName;
              rec.department = entry.department;
              if (!VALID_SUBTEAMS[entry.department].includes(rec.subteam)) {
                rec.subteam = VALID_SUBTEAMS[entry.department][0];
              }
              rec.updatedAt = nowIso;
            }
          }
        }

        helpers.pushActivity(
          db,
          adminUser.id,
          'attendance',
          `Admin cập nhật thành viên chấm công "${entry.displayName}" (${entry.enabled ? 'bật' : 'tắt'})`,
          entry.id
        );
        return { member: entry };
      });

      if (outcome.error || !outcome.member) {
        sendJson(res, outcome.status || 400, { error: outcome.error || 'Không thể cập nhật thành viên.' });
        return true;
      }
      sendJson(res, 200, { ok: true, member: outcome.member });
      return true;
    }

    if (adminMemberMatch && method === 'DELETE') {
      const memberId = safeDecodeUriComponent(adminMemberMatch[1]);
      if (!memberId) {
        sendJson(res, 400, { error: 'ID thành viên không hợp lệ.' });
        return true;
      }
      const removed = await mutateDb<boolean>((db) => {
        const att = getAttendanceState(db);
        const list = getAllowedMembersList(att);
        const idx = list.findIndex((m) => m.id === memberId);
        if (idx === -1) return false;
        const [entry] = list.splice(idx, 1);
        helpers.pushActivity(
          db,
          adminUser.id,
          'attendance',
          `Admin gỡ "${entry.displayName}" (${entry.email}) khỏi danh sách chấm công`,
          memberId
        );
        return true;
      });
      if (!removed) {
        sendJson(res, 404, { error: 'Không tìm thấy thành viên trong danh sách chấm công.' });
        return true;
      }
      sendJson(res, 200, { ok: true });
      return true;
    }

    // 8b. POST /api/attendance/admin/sessions
    if (path === '/api/attendance/admin/sessions' && method === 'POST') {
      const body = await parseJsonOrReply(req, res);
      if (!body) return true;

      const title = sanitizeString(body.title, 120);
      const description = sanitizeString(body.description, 300);
      const departmentScope =
        body.departmentScope === 'tech' || body.departmentScope === 'non-tech' ? body.departmentScope : 'all';
      const startTime = typeof body.startTime === 'string' ? body.startTime : '';
      const endTime = typeof body.endTime === 'string' ? body.endTime : '';
      const lateGraceMinutes =
        typeof body.lateGraceMinutes === 'number' && Number.isFinite(body.lateGraceMinutes)
          ? Math.max(0, Math.min(120, Math.round(body.lateGraceMinutes)))
          : 10;

      if (title.length < 2) {
        sendJson(res, 400, { error: 'Vui lòng nhập tên buổi chuẩn (ít nhất 2 ký tự).' });
        return true;
      }
      const startMs = Date.parse(startTime);
      const endMs = Date.parse(endTime);
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
        sendJson(res, 400, { error: 'Thời gian bắt đầu và kết thúc không hợp lệ (kết thúc phải sau bắt đầu).' });
        return true;
      }

      const created = await mutateDb<AttendanceSession>((db) => {
        const att = getAttendanceState(db);
        const nowIso = new Date().toISOString();
        const sess: AttendanceSession = {
          id: `sess_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
          title,
          description: description || undefined,
          departmentScope,
          startTime: new Date(startMs).toISOString(),
          endTime: new Date(endMs).toISOString(),
          lateGraceMinutes,
          createdBy: adminUser.username,
          createdAt: nowIso,
        };
        att.sessions.unshift(sess);
        helpers.pushActivity(db, adminUser.id, 'attendance', `Admin tạo buổi chuẩn "${title}"`, sess.id);
        return sess;
      });

      sendJson(res, 201, { ok: true, session: created });
      return true;
    }

    // 8c. DELETE /api/attendance/admin/sessions/:id
    const delSessionMatch = path.match(/^\/api\/attendance\/admin\/sessions\/([^/]+)$/);
    if (delSessionMatch && method === 'DELETE') {
      const sessId = safeDecodeUriComponent(delSessionMatch[1]);
      if (!sessId) {
        sendJson(res, 400, { error: 'ID buổi chuẩn không hợp lệ.' });
        return true;
      }
      const removed = await mutateDb<boolean>((db) => {
        const att = getAttendanceState(db);
        const idx = att.sessions.findIndex((s) => s.id === sessId);
        if (idx === -1) return false;
        const [s] = att.sessions.splice(idx, 1);
        helpers.pushActivity(db, adminUser.id, 'attendance', `Admin xóa buổi chuẩn "${s.title}"`, sessId);
        return true;
      });
      if (!removed) {
        sendJson(res, 404, { error: 'Không tìm thấy buổi chuẩn.' });
        return true;
      }
      sendJson(res, 200, { ok: true });
      return true;
    }

    // 8d. PATCH & DELETE /api/attendance/admin/records/:id
    const recordMatch = path.match(/^\/api\/attendance\/admin\/records\/([^/]+)$/);
    if (recordMatch && method === 'PATCH') {
      const recId = safeDecodeUriComponent(recordMatch[1]);
      if (!recId) {
        sendJson(res, 400, { error: 'ID bản ghi không hợp lệ.' });
        return true;
      }
      const body = await parseJsonOrReply(req, res);
      if (!body) return true;

      const updated = await mutateDb<{ record?: AttendanceRecord; status?: number; error?: string }>((db) => {
        const att = getAttendanceState(db);
        const rec = att.records.find((r) => r.id === recId);
        if (!rec) return { status: 404, error: 'Không tìm thấy bản ghi chấm công.' };

        const nowIso = new Date().toISOString();
        const changes: string[] = [];

        const nextCheckInAt =
          typeof body.checkInAt === 'string' && Number.isFinite(Date.parse(body.checkInAt))
            ? new Date(Date.parse(body.checkInAt)).toISOString()
            : rec.checkInAt;

        const isReopening = body.checkOutAt === null || body.checkOutAt === '';
        let nextCheckOutAt = rec.checkOutAt;
        if (isReopening) {
          const hasOtherActive = att.records.some(
            (r) => r.userId === rec.userId && r.id !== rec.id && r.status === 'active'
          );
          if (hasOtherActive) {
            return {
              status: 409,
              error: 'Thành viên này hiện đã có một ca làm việc khác đang mở. Không thể mở lại thêm ca thứ hai.',
            };
          }
          nextCheckOutAt = undefined;
        } else if (typeof body.checkOutAt === 'string' && Number.isFinite(Date.parse(body.checkOutAt))) {
          nextCheckOutAt = new Date(Date.parse(body.checkOutAt)).toISOString();
        }

        if (nextCheckOutAt) {
          const inMs = Date.parse(nextCheckInAt);
          const outMs = Date.parse(nextCheckOutAt);
          if (!Number.isFinite(inMs) || !Number.isFinite(outMs) || outMs <= inMs) {
            return { status: 400, error: 'Giờ Check-out phải sau giờ Check-in.' };
          }
        }

        if (nextCheckInAt !== rec.checkInAt) {
          rec.checkInAt = nextCheckInAt;
          changes.push('giờ vào');
        }
        if (isReopening) {
          delete rec.checkOutAt;
          delete rec.durationMinutes;
          rec.status = 'active';
          changes.push('mở lại ca');
        } else if (nextCheckOutAt && nextCheckOutAt !== rec.checkOutAt) {
          rec.checkOutAt = nextCheckOutAt;
          rec.status = 'adjusted';
          changes.push('giờ ra');
        }
        if (body.workMode === 'lab' || body.workMode === 'online') {
          rec.workMode = body.workMode;
          changes.push('chế độ làm việc');
        }
        if (body.punctuality === 'on-time' || body.punctuality === 'late' || body.punctuality === 'free') {
          rec.punctuality = body.punctuality;
          if (body.punctuality !== 'late') rec.lateMinutes = 0;
          changes.push('trạng thái đúng giờ');
        }
        if (typeof body.goal === 'string' && body.goal.trim()) {
          rec.goal = sanitizeString(body.goal, 400);
          changes.push('mục tiêu');
        }
        if (typeof body.worklog === 'string') {
          rec.worklog = sanitizeString(body.worklog, 1000);
          changes.push('worklog');
        }
        if (rec.checkOutAt) {
          const inMs = Date.parse(rec.checkInAt);
          const outMs = Date.parse(rec.checkOutAt);
          if (Number.isFinite(inMs) && Number.isFinite(outMs) && outMs > inMs) {
            rec.durationMinutes = Math.max(1, Math.round((outMs - inMs) / 60000));
          }
          rec.status = 'adjusted';
        }

        const note = sanitizeString(body.editNote, 200) || `Điều chỉnh: ${changes.join(', ') || 'cập nhật'}`;
        rec.editHistory = rec.editHistory || [];
        rec.editHistory.unshift({
          editedAt: nowIso,
          editedBy: adminUser.username,
          note,
        });
        rec.updatedAt = nowIso;

        helpers.pushActivity(
          db,
          adminUser.id,
          'attendance',
          `Admin chỉnh sửa ca công của @${rec.username}: ${note}`,
          rec.id
        );
        return { record: rec };
      });

      if (updated.error || !updated.record) {
        sendJson(res, updated.status || 400, { error: updated.error || 'Không thể chỉnh sửa ca công.' });
        return true;
      }
      sendJson(res, 200, { ok: true, record: updated.record });
      return true;
    }

    if (recordMatch && method === 'DELETE') {
      const recId = safeDecodeUriComponent(recordMatch[1]);
      if (!recId) {
        sendJson(res, 400, { error: 'ID bản ghi không hợp lệ.' });
        return true;
      }
      const removed = await mutateDb<boolean>((db) => {
        const att = getAttendanceState(db);
        const idx = att.records.findIndex((r) => r.id === recId);
        if (idx === -1) return false;
        const [r] = att.records.splice(idx, 1);
        helpers.pushActivity(db, adminUser.id, 'attendance', `Admin xóa bản ghi chấm công của @${r.username}`, recId);
        return true;
      });
      if (!removed) {
        sendJson(res, 404, { error: 'Không tìm thấy bản ghi.' });
        return true;
      }
      sendJson(res, 200, { ok: true });
      return true;
    }

    // 8e. POST /api/attendance/admin/face/:userId (approve | reject | reset)
    const faceActionMatch = path.match(/^\/api\/attendance\/admin\/face\/([^/]+)$/);
    if (faceActionMatch && method === 'POST') {
      const targetUserId = safeDecodeUriComponent(faceActionMatch[1]);
      if (!targetUserId) {
        sendJson(res, 400, { error: 'ID thành viên không hợp lệ.' });
        return true;
      }
      const body = await parseJsonOrReply(req, res);
      if (!body) return true;
      const action = body.action === 'approve' || body.action === 'reject' || body.action === 'reset' ? body.action : null;
      if (!action) {
        sendJson(res, 400, { error: 'Hành động không hợp lệ (approve / reject / reset).' });
        return true;
      }

      const outcome = await mutateDb<{ profile?: ReturnType<typeof serializePublicProfile>; error?: string }>((db) => {
        const att = getAttendanceState(db);
        const targetUser = db.users.find((u) => u.id === targetUserId);
        if (!targetUser) return { error: 'Không tìm thấy thành viên.' };
        const profile = att.profilesByUserId[targetUserId];
        if (!profile) return { error: 'Thành viên chưa có hồ sơ sinh trắc học.' };
        const nowIso = new Date().toISOString();

        if (action === 'reset') {
          delete profile.faceDescriptor;
          profile.faceStatus = 'none';
          delete profile.faceEnrolledAt;
          profile.faceReviewedAt = nowIso;
          profile.faceReviewedBy = adminUser.username;
        } else if (action === 'approve') {
          if (!profile.faceDescriptor || profile.faceDescriptor.length !== 128) {
            return { error: 'Thành viên chưa có dữ liệu mẫu khuôn mặt để duyệt.' };
          }
          profile.faceStatus = 'approved';
          profile.faceReviewedAt = nowIso;
          profile.faceReviewedBy = adminUser.username;
        } else if (action === 'reject') {
          profile.faceStatus = 'rejected';
          profile.faceReviewedAt = nowIso;
          profile.faceReviewedBy = adminUser.username;
        }
        profile.updatedAt = nowIso;

        helpers.pushActivity(
          db,
          adminUser.id,
          'attendance',
          `Admin ${action} mẫu khuôn mặt của @${targetUser.username}`,
          targetUserId
        );
        return { profile: serializePublicProfile(profile) };
      });

      if (outcome.error) {
        sendJson(res, 400, { error: outcome.error });
        return true;
      }
      sendJson(res, 200, { ok: true, profile: outcome.profile });
      return true;
    }

    // 8e-2. DELETE /api/attendance/admin/passkeys/:userId/:credentialId
    const adminPasskeyDelMatch = path.match(/^\/api\/attendance\/admin\/passkeys\/([^/]+)\/([^/]+)$/);
    if (adminPasskeyDelMatch && method === 'DELETE') {
      const targetUserId = safeDecodeUriComponent(adminPasskeyDelMatch[1]);
      const credentialId = safeDecodeUriComponent(adminPasskeyDelMatch[2]);
      if (!targetUserId || !credentialId) {
        sendJson(res, 400, { error: 'ID thành viên hoặc Passkey không hợp lệ.' });
        return true;
      }

      const outcome = await mutateDb<{
        passkeys?: ReturnType<typeof serializePublicPasskeys>;
        error?: string;
        status?: number;
      }>((db) => {
        const targetUser = db.users.find((u) => u.id === targetUserId);
        if (!targetUser) return { status: 404, error: 'Không tìm thấy thành viên.' };
        targetUser.passkeys = targetUser.passkeys || [];
        const idx = targetUser.passkeys.findIndex((pk) => pk.id === credentialId);
        if (idx === -1) return { status: 404, error: 'Không tìm thấy Passkey cần xóa.' };
        const [removed] = targetUser.passkeys.splice(idx, 1);
        targetUser.updatedAt = new Date().toISOString();
        helpers.pushActivity(
          db,
          adminUser.id,
          'attendance',
          `Admin xóa Passkey "${removed.deviceName || 'Passkey'}" của @${targetUser.username}`,
          credentialId
        );
        return { passkeys: serializePublicPasskeys(targetUser) };
      });

      if (outcome.error) {
        sendJson(res, outcome.status || 400, { error: outcome.error });
        return true;
      }
      sendJson(res, 200, { ok: true, passkeys: outcome.passkeys || [] });
      return true;
    }

    // 8e-3. POST /api/attendance/admin/deadlines/sync
    if (path === '/api/attendance/admin/deadlines/sync' && method === 'POST') {
      const body = (await parseJsonOrReply(req, res)) || {};
      let targetSheetUrl = getAttendanceState(dbCheck).config.deadlineSheetUrl || DEFAULT_DEADLINE_SHEET_URL;

      if (typeof body.sheetUrl === 'string' && body.sheetUrl.trim()) {
        const parsedSheet = parseGoogleSheetUrl(body.sheetUrl.trim());
        if (!parsedSheet.valid) {
          sendJson(res, 400, {
            error: 'Đường dẫn Google Sheet không hợp lệ. Vui lòng dùng link https://docs.google.com/spreadsheets/d/...',
          });
          return true;
        }
        targetSheetUrl = parsedSheet.canonicalUrl;
        await mutateDb((db) => {
          const att = getAttendanceState(db);
          att.config.deadlineSheetUrl = targetSheetUrl;
          helpers.pushActivity(db, adminUser.id, 'attendance', 'Admin cập nhật link Google Sheet Deadline');
        });
      }

      clearDeadlinesCache();
      const freshDb = await readDb();
      const freshAtt = getAttendanceState(freshDb);
      const syncResult = await fetchAttendanceDeadlines(
        targetSheetUrl,
        getAllowedMembersList(freshAtt),
        { force: true }
      );
      sendJson(res, 200, syncResult);
      return true;
    }

    // 8f. PATCH /api/attendance/admin/config
    if (path === '/api/attendance/admin/config' && method === 'PATCH') {
      const body = await parseJsonOrReply(req, res);
      if (!body) return true;

      const newKioskPin = typeof body.newKioskPin === 'string' ? body.newKioskPin.trim() : '';
      if (newKioskPin && !/^\d{4,8}$/.test(newKioskPin)) {
        sendJson(res, 400, { error: 'Mã PIN Kiosk mới phải gồm từ 4 đến 8 chữ số.' });
        return true;
      }

      let nextDeadlineSheetUrl: string | undefined;
      if (typeof body.deadlineSheetUrl === 'string') {
        const rawSheet = body.deadlineSheetUrl.trim();
        if (rawSheet === '') {
          nextDeadlineSheetUrl = DEFAULT_DEADLINE_SHEET_URL;
        } else {
          const parsedSheet = parseGoogleSheetUrl(rawSheet);
          if (!parsedSheet.valid) {
            sendJson(res, 400, {
              error: 'Link Google Sheet không hợp lệ. Vui lòng dùng đường dẫn https://docs.google.com/spreadsheets/d/...',
            });
            return true;
          }
          nextDeadlineSheetUrl = parsedSheet.canonicalUrl;
        }
      }

      let nextSheetsExportUrl: string | undefined;
      if (typeof body.sheetsExportUrl === 'string') {
        const rawExport = body.sheetsExportUrl.trim();
        if (rawExport === '') {
          nextSheetsExportUrl = '';
        } else {
          const parsedExport = parseGoogleSheetUrl(rawExport);
          if (!parsedExport.valid) {
            sendJson(res, 400, {
              error: 'Link Google Sheet xuất chấm công không hợp lệ. Vui lòng dùng link https://docs.google.com/spreadsheets/d/...',
            });
            return true;
          }
          nextSheetsExportUrl = parsedExport.canonicalUrl;
        }
      }

      const updatedCfg = await mutateDb((db) => {
        const att = getAttendanceState(db);
        const nowIso = new Date().toISOString();
        if (newKioskPin) {
          att.config.kioskPinHash = hashAttendancePin(newKioskPin);
          att.config.kioskPinUpdatedAt = nowIso;
          att.config.hasCustomKioskPin = true;
        }
        if (typeof body.requireFaceApproval === 'boolean') {
          att.config.requireFaceApproval = body.requireFaceApproval;
        }
        if (
          typeof body.faceMatchThreshold === 'number' &&
          Number.isFinite(body.faceMatchThreshold) &&
          body.faceMatchThreshold >= 0.3 &&
          body.faceMatchThreshold <= 0.75
        ) {
          att.config.faceMatchThreshold = Number(body.faceMatchThreshold.toFixed(2));
        }
        if (
          typeof body.defaultGraceMinutes === 'number' &&
          Number.isFinite(body.defaultGraceMinutes) &&
          body.defaultGraceMinutes >= 0 &&
          body.defaultGraceMinutes <= 120
        ) {
          att.config.defaultGraceMinutes = Math.round(body.defaultGraceMinutes);
        }
        if (nextDeadlineSheetUrl !== undefined) {
          att.config.deadlineSheetUrl = nextDeadlineSheetUrl;
          clearDeadlinesCache();
        }
        if (nextSheetsExportUrl !== undefined) {
          att.config.sheetsExportUrl = nextSheetsExportUrl;
        }
        if (body.rotateSheetsToken === true || !att.config.sheetsFeedToken) {
          att.config.sheetsFeedToken = crypto.randomBytes(16).toString('hex');
        }
        helpers.pushActivity(db, adminUser.id, 'attendance', 'Admin cập nhật cấu hình chấm công & Kiosk');
        return {
          faceMatchThreshold: att.config.faceMatchThreshold,
          requireFaceApproval: att.config.requireFaceApproval,
          defaultGraceMinutes: att.config.defaultGraceMinutes,
          hasCustomKioskPin: Boolean(att.config.hasCustomKioskPin),
          kioskPinUpdatedAt: att.config.kioskPinUpdatedAt,
          deadlineSheetUrl: att.config.deadlineSheetUrl || DEFAULT_DEADLINE_SHEET_URL,
          sheetsFeedToken: att.config.sheetsFeedToken,
          sheetsExportUrl: att.config.sheetsExportUrl || '',
        };
      });

      sendJson(res, 200, { ok: true, config: updatedCfg });
      return true;
    }

    sendJson(res, 404, { error: 'Attendance admin endpoint not found.' });
    return true;
  }

  sendJson(res, 404, { error: 'Attendance endpoint not found.' });
  return true;
}
