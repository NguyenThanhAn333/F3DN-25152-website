import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { parseCookies } from './http.js';
import type { DbUser, PublicUser } from './types.js';

export const SESSION_COOKIE = 'f3dn_session';
export const WEBAUTHN_CHALLENGE_COOKIE = 'f3dn_webauthn_ch';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const SECRET = process.env.SESSION_SECRET || 'f3dn-25152-dev-hmac-secret-change-in-prod';

interface SessionPayload {
  id: string;
  username: string;
  displayName: string;
  role: 'member' | 'guest' | 'admin';
  iat: number;
  exp: number;
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  if (!password || !hash || !salt) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  const a = Buffer.from(derived, 'hex');
  const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function signPayload(payloadB64: string): string {
  return crypto.createHmac('sha256', SECRET).update(payloadB64).digest('base64url');
}

export function createSessionToken(user: PublicUser): string {
  const now = Date.now();
  const payloadObj: SessionPayload = {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  return `${payload}.${signPayload(payload)}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const dotIdx = token.indexOf('.');
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payload || !sig) return null;
  const expected = signPayload(payload);
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.username !== 'string') return null;
    if (typeof parsed.exp === 'number' && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getSessionFromRequest(req: IncomingMessage): SessionPayload | null {
  const cookies = parseCookies(req.headers.cookie);
  return verifySessionToken(cookies[SESSION_COOKIE]);
}

export function buildSessionCookieHeader(token: string): string {
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secure}`;
}

export function buildClearSessionCookieHeader(): string {
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1' ? '; Secure' : '';
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export function buildWebAuthnChallengeCookie(challenge: string, userId?: string): string {
  const payload = Buffer.from(
    JSON.stringify({ challenge, userId: userId || '', exp: Date.now() + CHALLENGE_TTL_MS })
  ).toString('base64url');
  const token = `${payload}.${signPayload(payload)}`;
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1' ? '; Secure' : '';
  return `${WEBAUTHN_CHALLENGE_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=300${secure}`;
}

export function buildClearWebAuthnChallengeCookie(): string {
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1' ? '; Secure' : '';
  return `${WEBAUTHN_CHALLENGE_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export function readWebAuthnChallenge(req: IncomingMessage): { challenge: string; userId?: string } | null {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[WEBAUTHN_CHALLENGE_COOKIE];
  if (!token || !token.includes('.')) return null;
  const dotIdx = token.indexOf('.');
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expected = signPayload(payload);
  if (!payload || !sig || sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      challenge?: string;
      userId?: string;
      exp?: number;
    };
    if (!parsed.challenge || (typeof parsed.exp === 'number' && Date.now() > parsed.exp)) return null;
    return { challenge: parsed.challenge, userId: parsed.userId || undefined };
  } catch {
    return null;
  }
}

const OWNER_EMAIL_SET = new Set([
  'vunguyen4490@gmail.com',
  'lebathiennhan2010@gmail.com',
]);

export function toPublicUser(user: DbUser): PublicUser {
  const cleanEmail = (user.email || '').trim().toLowerCase();
  const isOwner = OWNER_EMAIL_SET.has(cleanEmail);
  const isCommunityRootAdmin =
    cleanEmail === 'f3dn43.25152@gmail.com' || user.uid === 'F3DN43#25152';
  return {
    id: user.id,
    uid: user.uid,
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    role: isOwner || isCommunityRootAdmin ? 'admin' : user.role,
    isOwner,
    passkeysCount: (user.passkeys || []).length,
    bio: user.bio,
    usernameChangedAt: user.usernameChangedAt,
    displayNameChangedAt: user.displayNameChangedAt,
    interests: user.interests,
    websiteUrl: user.websiteUrl,
    showRecentViews: user.showRecentViews,
    isPrivateProfile: user.isPrivateProfile,
    totpEnabled: Boolean(user.totpEnabled && user.totpSecret),
    totpEnabledAt: user.totpEnabledAt,
    totpBackupCodesLeft: Array.isArray(user.totpBackupCodeHashes) ? user.totpBackupCodeHashes.length : 0,
  };
}

export function createPending2faToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, purpose: '2fa_login', exp: Date.now() + 5 * 60 * 1000 })
  ).toString('base64url');
  return `${payload}.${signPayload(payload)}`;
}

export function verifyPending2faToken(token: string | undefined): string | null {
  if (!token || !token.includes('.')) return null;
  const dotIdx = token.indexOf('.');
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payload || !sig) return null;
  const expected = signPayload(payload);
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      purpose?: string;
      exp?: number;
    };
    if (parsed.purpose !== '2fa_login' || !parsed.uid || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed.uid;
  } catch {
    return null;
  }
}
