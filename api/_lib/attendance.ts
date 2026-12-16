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
  createDefaultAttendanceState,
  hashAttendancePin,
  mutateDb,
  readDb,
} from './store.js';
import type {
  AttendanceAuthMethod,
  AttendanceDepartment,
  AttendanceMemberProfile,
  AttendancePunctuality,
  AttendanceRecord,
  AttendanceSession,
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

interface OfficialFtcMemberRecord {
  studentCode: string;
  fullName: string;
  className: string;
  department: AttendanceDepartment;
  /** Backend-only email for auto-matching/auto-fill. NEVER expose in public API responses. */
  email: string;
}

const OFFICIAL_FTC_ROSTER: readonly OfficialFtcMemberRecord[] = [
  // Ban Non-Tech (5)
  {
    fullName: 'Nguyễn Trương Yến Oanh',
    className: '11A1',
    studentCode: 'FHH31814',
    email: 'oanhntyfhh31814@gmail.com',
    department: 'non-tech',
  },
  {
    fullName: 'Trần Ngọc Tấn Khởi',
    className: '10A1',
    studentCode: 'FHH33090',
    email: 'khoitntfhh33090@gmail.com',
    department: 'non-tech',
  },
  {
    fullName: 'Phạm Hà My',
    className: '11A1',
    studentCode: 'FHH31705',
    email: 'hamypham212@gmail.com',
    department: 'non-tech',
  },
  {
    fullName: 'Nguyễn Trần Bảo Ngọc',
    className: '10A12',
    studentCode: 'FHH32797',
    email: 'hellobaongoc123@gmail.com',
    department: 'non-tech',
  },
  {
    fullName: 'Nguyễn Hoàng Hải Nam',
    className: '10A2',
    studentCode: 'FHH32147',
    email: 'hoanghainam414@gmail.com',
    department: 'non-tech',
  },
  // Ban Tech (9)
  {
    fullName: 'Nguyễn Thành Long',
    className: '10A2',
    studentCode: 'FHH32513',
    email: 'langnv.ndh114@gmail.com',
    department: 'tech',
  },
  {
    fullName: 'Lê Bá Thiện Nhân',
    className: '11A2',
    studentCode: 'FHH31692',
    email: 'lebathiennhan2010@gmail.com',
    department: 'tech',
  },
  {
    fullName: 'Nguyễn Thành An',
    className: '10A2',
    studentCode: 'FHH32153',
    email: 'bolego0406@gmail.com',
    department: 'tech',
  },
  {
    fullName: 'Phan Đặng Nguyên Minh',
    className: '10A6',
    studentCode: 'FHH32934',
    email: 'minhpdnfhh32934@gmail.com',
    department: 'tech',
  },
  {
    fullName: 'Tạ Ngọc Lộc',
    className: '11A6',
    studentCode: 'FHH31735',
    email: 'ngoclocta6@gmail.com',
    department: 'tech',
  },
  {
    fullName: 'Lê Năng Phú',
    className: '10A6',
    studentCode: 'FHH32150',
    email: 'phulnfhh32150@gmail.com',
    department: 'tech',
  },
  {
    fullName: 'Trương Công Minh Quân',
    className: '12A1',
    studentCode: 'FHH31518',
    email: 'truongcongminhquan09@gmail.com',
    department: 'tech',
  },
  {
    fullName: 'Trần Nguyên Bách',
    className: '11A3',
    studentCode: 'FHH31704',
    email: 'bachnguyentran2010@gmail.com',
    department: 'tech',
  },
  {
    fullName: 'Nguyễn Thắng',
    className: '11A3',
    studentCode: 'FHH31714',
    email: 'thangnfhh31714@gmail.com',
    department: 'tech',
  },
];

function toPublicOfficialRoster() {
  return OFFICIAL_FTC_ROSTER.map((m) => ({
    studentCode: m.studentCode,
    fullName: m.fullName,
    className: m.className,
    department: m.department,
  }));
}

function findOfficialMemberByEmail(email?: string): OfficialFtcMemberRecord | undefined {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) return undefined;
  return OFFICIAL_FTC_ROSTER.find((m) => m.email.toLowerCase() === clean);
}

function findOfficialMemberByStudentCode(studentCode?: string): OfficialFtcMemberRecord | undefined {
  const clean = sanitizeStudentCode(studentCode);
  if (!clean) return undefined;
  return OFFICIAL_FTC_ROSTER.find((m) => m.studentCode.toUpperCase() === clean);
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
  // 1. GET /api/attendance/bootstrap
  // ---------------------------------------------------------------------------
  if (path === '/api/attendance/bootstrap' && method === 'GET') {
    const db = await readDb();
    const att = getAttendanceState(db);
    const currentUser = resolveCurrentUser(db);
    const isAdmin = currentUser
      ? currentUser.role === 'admin' || helpers.isAdminIdentity(currentUser.email, currentUser.username)
      : false;

    const myProfile = currentUser ? att.profilesByUserId[currentUser.id] : undefined;
    const myRecords = currentUser
      ? att.records
          .filter((r) => r.userId === currentUser.id)
          .sort((a, b) => Date.parse(b.checkInAt) - Date.parse(a.checkInAt))
          .slice(0, 60)
      : [];
    const activeRecord = currentUser
      ? att.records.find((r) => r.userId === currentUser.id && r.status === 'active') || null
      : null;

    const activeRecords = att.records
      .filter((r) => r.status === 'active')
      .sort((a, b) => Date.parse(b.checkInAt) - Date.parse(a.checkInAt));

    const activeNow = currentUser
      ? activeRecords.map((r) => ({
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
        }))
      : [];

    const sessions = att.sessions
      .filter((s) => !s.archived)
      .sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime))
      .slice(0, 40);

    const profilesList = Object.values(att.profilesByUserId);
    const techCount = profilesList.filter((p) => p.department === 'tech').length;
    const nonTechCount = profilesList.filter((p) => p.department === 'non-tech').length;
    const matchedOfficial = currentUser ? findOfficialMemberByEmail(currentUser.email) : undefined;

    sendJson(res, 200, {
      authenticated: Boolean(currentUser),
      isAdmin,
      me: currentUser
        ? {
            userId: currentUser.id,
            username: currentUser.username,
            displayName: currentUser.displayName,
            avatarUrl: currentUser.avatarUrl,
            passkeysCount: (currentUser.passkeys || []).length,
            profile: serializePublicProfile(myProfile),
            suggestedProfile: matchedOfficial
              ? {
                  displayName: matchedOfficial.fullName,
                  className: matchedOfficial.className,
                  studentCode: matchedOfficial.studentCode,
                  department: matchedOfficial.department,
                }
              : null,
            faceDescriptor: myProfile?.faceDescriptor || null,
          }
        : null,
      officialRoster: toPublicOfficialRoster(),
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
      },
      rosterSummary: {
        totalProfiles: profilesList.length,
        techCount,
        nonTechCount,
      },
    });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 2. PUT /api/attendance/profile (Member sets subteam, role, personal PIN; official FTC identity is locked)
  // ---------------------------------------------------------------------------
  if (path === '/api/attendance/profile' && method === 'PUT') {
    if (!session) {
      sendJson(res, 401, { error: 'Vui lòng đăng nhập để thiết lập hồ sơ chấm công.' });
      return true;
    }
    const body = await parseJsonOrReply(req, res);
    if (!body) return true;

    const requestedDepartment = sanitizeDepartment(body.department);
    const requestedStudentCode = typeof body.studentCode === 'string' ? sanitizeStudentCode(body.studentCode) : undefined;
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
      const prev = att.profilesByUserId[user.id];
      const now = new Date().toISOString();

      // Official FTC identity enforcement:
      // 1) If logged-in email matches an official FTC member, ALWAYS lock identity fields to OFFICIAL_FTC_ROSTER.
      // 2) Otherwise, if client picks a studentCode belonging to OFFICIAL_FTC_ROSTER, sync all identity fields from that record.
      // 3) Otherwise, preserve existing identity fields (cannot manually forge displayName/className/studentCode).
      const matchedByEmail = findOfficialMemberByEmail(user.email);
      const matchedByCode = !matchedByEmail
        ? findOfficialMemberByStudentCode(requestedStudentCode) ||
          findOfficialMemberByStudentCode(prev?.studentCode)
        : undefined;
      const officialRecord = matchedByEmail || matchedByCode;

      const effectiveDepartment = officialRecord?.department || requestedDepartment || prev?.department || null;
      if (!effectiveDepartment) {
        return { error: 'Vui lòng chọn thành viên FTC hoặc ban hợp lệ (Tech / Non-Tech).', status: 400 };
      }
      const effectiveSubteam = sanitizeSubteam(effectiveDepartment, body.subteam);
      const effectiveDisplayName = officialRecord ? officialRecord.fullName : user.displayName;
      const effectiveClassName = officialRecord ? officialRecord.className : prev?.className;
      const effectiveStudentCode = officialRecord ? officialRecord.studentCode : prev?.studentCode;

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

    const result = await mutateDb<{ profile?: ReturnType<typeof serializePublicProfile>; error?: string }>((db) => {
      const user = resolveCurrentUser(db);
      if (!user) return { error: 'Không tìm thấy tài khoản.' };
      const att = getAttendanceState(db);
      const prev = att.profilesByUserId[user.id];
      const matchedOfficial = !prev ? findOfficialMemberByEmail(user.email) : undefined;
      const now = new Date().toISOString();
      const nextStatus = att.config.requireFaceApproval ? 'pending' : 'approved';
      const fallbackDept = prev?.department || matchedOfficial?.department || 'tech';
      const next: AttendanceMemberProfile = {
        userId: user.id,
        department: fallbackDept,
        subteam: prev?.subteam || VALID_SUBTEAMS[fallbackDept][0],
        className: prev?.className || matchedOfficial?.className,
        studentCode: prev?.studentCode || matchedOfficial?.studentCode,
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
      sendJson(res, 404, { error: result.error });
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
    const result = await mutateDb<{ profile?: ReturnType<typeof serializePublicProfile>; error?: string }>((db) => {
      const user = resolveCurrentUser(db);
      if (!user) return { error: 'Không tìm thấy tài khoản.' };
      const att = getAttendanceState(db);
      const prev = att.profilesByUserId[user.id];
      if (prev) {
        delete prev.faceDescriptor;
        prev.faceStatus = 'none';
        delete prev.faceEnrolledAt;
        delete prev.faceReviewedAt;
        delete prev.faceReviewedBy;
        prev.updatedAt = new Date().toISOString();
      }
      return { profile: serializePublicProfile(prev) };
    });
    if (result.error) {
      sendJson(res, 404, { error: result.error });
      return true;
    }
    sendJson(res, 200, { ok: true, profile: result.profile });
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
      const profile = att.profilesByUserId[user.id];
      const matchedOfficial = findOfficialMemberByEmail(user.email);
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
            displayName: user.displayName,
            avatarUrl: user.avatarUrl,
            department: profile?.department || matchedOfficial?.department || 'tech',
            subteam: profile?.subteam || VALID_SUBTEAMS[profile?.department || matchedOfficial?.department || 'tech'][0],
            className: profile?.className || matchedOfficial?.className || '',
            studentCode: profile?.studentCode || matchedOfficial?.studentCode || '',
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

    const members = db.users.map((u) => {
      const profile = att.profilesByUserId[u.id];
      const matchedOfficial = findOfficialMemberByEmail(u.email);
      const active = activeByUser.get(u.id) || null;
      const canUseFace =
        Boolean(profile?.faceDescriptor?.length === 128) &&
        profile?.faceStatus !== 'rejected' &&
        (profile?.faceStatus === 'approved' || !att.config.requireFaceApproval);
      const resolvedDept = profile?.department || matchedOfficial?.department || 'tech';
      return {
        userId: u.id,
        username: u.username,
        displayName: u.displayName,
        avatarUrl: u.avatarUrl,
        department: resolvedDept,
        subteam: profile?.subteam || VALID_SUBTEAMS[resolvedDept][0],
        className: profile?.className || matchedOfficial?.className || '',
        studentCode: profile?.studentCode || matchedOfficial?.studentCode || '',
        memberRole: profile?.memberRole || '',
        faceStatus: profile?.faceStatus || 'none',
        faceDescriptor: canUseFace ? profile?.faceDescriptor : null,
        hasPasskey: (u.passkeys || []).length > 0,
        hasPersonalPin: Boolean(profile?.kioskPinHash),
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
    const goal = sanitizeString(body.goal, 400);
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

    const outcome = await mutateDb<{ record?: AttendanceRecord; status?: number; error?: string }>((db) => {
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

      const existingActive = att.records.find((r) => r.userId === user!.id && r.status === 'active');
      if (existingActive) {
        return {
          status: 409,
          error: 'Bạn đang trong một ca làm việc chưa Check-out. Hãy Check-out ca hiện tại trước.',
        };
      }

      const profile = att.profilesByUserId[user.id];
      const department: AttendanceDepartment =
        sanitizeDepartment(body.department) || profile?.department || 'tech';
      const subteam = body.subteam
        ? sanitizeSubteam(department, body.subteam)
        : profile?.subteam || VALID_SUBTEAMS[department][0];

      // Auto-create profile if missing
      if (!profile) {
        const matchedOfficial = findOfficialMemberByEmail(user.email);
        att.profilesByUserId[user.id] = {
          userId: user.id,
          department,
          subteam,
          className: matchedOfficial?.className,
          studentCode: matchedOfficial?.studentCode,
          faceStatus: 'none',
          updatedAt: new Date().toISOString(),
        };
      }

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

      const record: AttendanceRecord = {
        id: `att_${nowMs}_${crypto.randomBytes(3).toString('hex')}`,
        userId: user.id,
        username: user.username,
        displayName: user.displayName,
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
      sendJson(res, outcome.status || 400, { error: outcome.error || 'Không thể Check-in.' });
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
    const worklog = sanitizeString(body.worklog, 1000);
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
      }

      const active = att.records.find((r) => r.userId === user!.id && r.status === 'active');
      if (!active) {
        return { status: 404, error: 'Bạn hiện không có ca làm việc nào đang mở.' };
      }

      const nowMs = Date.now();
      const checkInMs = Date.parse(active.checkInAt);
      const durationMinutes = Number.isFinite(checkInMs)
        ? Math.max(1, Math.round((nowMs - checkInMs) / 60000))
        : 1;

      active.checkOutAt = new Date(nowMs).toISOString();
      active.durationMinutes = durationMinutes;
      active.worklog = worklog;
      active.status = 'completed';
      active.updatedAt = active.checkOutAt;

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
      const att = getAttendanceState(dbCheck);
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

      const activeNow = att.records.filter((r) => r.status === 'active');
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

      const members = dbCheck.users.map((u) => {
        const p = att.profilesByUserId[u.id];
        const userRecs = filteredRecords.filter((r) => r.userId === u.id);
        const userMins = userRecs.reduce((acc, r) => acc + (r.durationMinutes || 0), 0);
        return {
          userId: u.id,
          uid: u.uid,
          username: u.username,
          displayName: u.displayName,
          email: u.email,
          avatarUrl: u.avatarUrl,
          role: u.role,
          passkeysCount: (u.passkeys || []).length,
          profile: serializePublicProfile(p),
          totalShifts: userRecs.length,
          totalMinutes: userMins,
          isActiveNow: activeNow.some((a) => a.userId === u.id),
        };
      });

      // 3-pass matching so verified official emails always claim their own roster slot first,
      // preventing spoofing or cross-stealing via manually typed studentCode / displayName.
      const usedUserIds = new Set<string>();
      const matchedByCode = new Map<string, DbUser>();

      // Pass 1: Verified official email match (highest trust)
      for (const official of OFFICIAL_FTC_ROSTER) {
        const targetEmail = official.email.toLowerCase();
        const found = dbCheck.users.find(
          (u) => !usedUserIds.has(u.id) && (u.email || '').trim().toLowerCase() === targetEmail
        );
        if (found) {
          usedUserIds.add(found.id);
          matchedByCode.set(official.studentCode, found);
        }
      }

      // Pass 2: Profile studentCode match for remaining unmatched official members
      for (const official of OFFICIAL_FTC_ROSTER) {
        if (matchedByCode.has(official.studentCode)) continue;
        const targetCode = official.studentCode.toUpperCase();
        const found = dbCheck.users.find((u) => {
          if (usedUserIds.has(u.id)) return false;
          const p = att.profilesByUserId[u.id];
          return Boolean(p?.studentCode && p.studentCode.trim().toUpperCase() === targetCode);
        });
        if (found) {
          usedUserIds.add(found.id);
          matchedByCode.set(official.studentCode, found);
        }
      }

      // Pass 3: Exact displayName match for remaining unmatched official members
      for (const official of OFFICIAL_FTC_ROSTER) {
        if (matchedByCode.has(official.studentCode)) continue;
        const targetName = official.fullName.trim().toLowerCase();
        const found = dbCheck.users.find(
          (u) => !usedUserIds.has(u.id) && (u.displayName || '').trim().toLowerCase() === targetName
        );
        if (found) {
          usedUserIds.add(found.id);
          matchedByCode.set(official.studentCode, found);
        }
      }

      const officialRosterStatus = OFFICIAL_FTC_ROSTER.map((official) => {
        const matchedUser = matchedByCode.get(official.studentCode);
        const matchedProfile = matchedUser ? att.profilesByUserId[matchedUser.id] : undefined;
        const matchedMemberRow = matchedUser ? members.find((m) => m.userId === matchedUser.id) : undefined;
        const passkeysCount = matchedUser ? (matchedUser.passkeys || []).length : 0;
        const hasFace = Boolean(matchedProfile?.faceDescriptor && matchedProfile.faceDescriptor.length === 128);

        return {
          studentCode: official.studentCode,
          fullName: official.fullName,
          className: official.className,
          department: official.department,
          linked: Boolean(matchedUser),
          linkedUserId: matchedUser?.id,
          linkedUsername: matchedUser?.username,
          linkedDisplayName: matchedUser?.displayName,
          subteam: matchedProfile?.subteam,
          hasFace,
          faceStatus: matchedProfile?.faceStatus || 'none',
          hasPasskey: passkeysCount > 0,
          passkeysCount,
          isActiveNow: Boolean(matchedMemberRow?.isActiveNow),
          totalMinutes: matchedMemberRow?.totalMinutes ?? 0,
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
        officialRosterStatus,
        config: {
          faceMatchThreshold: att.config.faceMatchThreshold,
          requireFaceApproval: att.config.requireFaceApproval,
          defaultGraceMinutes: att.config.defaultGraceMinutes,
          hasCustomKioskPin: Boolean(att.config.hasCustomKioskPin),
          kioskPinUpdatedAt: att.config.kioskPinUpdatedAt,
        },
      });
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
      const sessId = decodeURIComponent(delSessionMatch[1]);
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
      const recId = decodeURIComponent(recordMatch[1]);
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
      const recId = decodeURIComponent(recordMatch[1]);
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
      const targetUserId = decodeURIComponent(faceActionMatch[1]);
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

    // 8f. PATCH /api/attendance/admin/config
    if (path === '/api/attendance/admin/config' && method === 'PATCH') {
      const body = await parseJsonOrReply(req, res);
      if (!body) return true;

      const newKioskPin = typeof body.newKioskPin === 'string' ? body.newKioskPin.trim() : '';
      if (newKioskPin && !/^\d{4,8}$/.test(newKioskPin)) {
        sendJson(res, 400, { error: 'Mã PIN Kiosk mới phải gồm từ 4 đến 8 chữ số.' });
        return true;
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
        helpers.pushActivity(db, adminUser.id, 'attendance', 'Admin cập nhật cấu hình chấm công & Kiosk');
        return {
          faceMatchThreshold: att.config.faceMatchThreshold,
          requireFaceApproval: att.config.requireFaceApproval,
          defaultGraceMinutes: att.config.defaultGraceMinutes,
          hasCustomKioskPin: Boolean(att.config.hasCustomKioskPin),
          kioskPinUpdatedAt: att.config.kioskPinUpdatedAt,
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
