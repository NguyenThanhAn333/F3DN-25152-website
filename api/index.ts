import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const SESSION_COOKIE = 'f3dn_session';
const SECRET = process.env.SESSION_SECRET || 'f3dn-25152-dev-hmac-secret-change-in-prod';

let visitors = 1;

function signPayload(payloadB64: string): string {
  return crypto.createHmac('sha256', SECRET).update(payloadB64).digest('base64url');
}

function createSessionToken(user: { id: string; username: string; displayName: string; role: string }): string {
  const payload = Buffer.from(JSON.stringify({ ...user, iat: Date.now() })).toString('base64url');
  return `${payload}.${signPayload(payload)}`;
}

function verifySessionToken(token: string | undefined) {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = signPayload(payload);
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function sendJson(res: ServerResponse, status: number, data: unknown, extraHeaders?: Record<string, string>): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(JSON.stringify(data));
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url || '/', 'http://localhost');
  const path = url.pathname;
  const method = (req.method || 'GET').toUpperCase();

  if (path === '/api/health') {
    return sendJson(res, 200, { ok: true, service: 'f3dn-25152-api', visitors });
  }

  if (path === '/api/metrics/visit' && method === 'POST') {
    visitors += 1;
    return sendJson(res, 200, { visitors });
  }

  if (path === '/api/metrics' && method === 'GET') {
    return sendJson(res, 200, { visitors });
  }

  if (path === '/api/auth/me' && method === 'GET') {
    const cookies = parseCookies(req.headers.cookie);
    const user = verifySessionToken(cookies[SESSION_COOKIE]);
    return sendJson(res, 200, { user });
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const body = await readJsonBody(req);
    const rawUser = String(body.username || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    if (!rawUser) {
      return sendJson(res, 400, { error: 'Username is required' });
    }
    const displayName = String(body.displayName || rawUser).trim().slice(0, 48);
    const user = { id: `u_${rawUser}`, username: rawUser, displayName, role: 'member' };
    const token = createSessionToken(user);
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    return sendJson(
      res,
      200,
      { user },
      {
        'Set-Cookie': `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secure}`,
      }
    );
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    return sendJson(
      res,
      200,
      { ok: true },
      { 'Set-Cookie': `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` }
    );
  }

  if (path === '/api/pollinations' && method === 'POST') {
    const body = await readJsonBody(req);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 22000);
    try {
      const upstream = await fetch('https://text.pollinations.ai/openai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://f3dn-25152-website.vercel.app',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const text = await upstream.text();
      res.writeHead(upstream.status, {
        'Content-Type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(text);
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upstream proxy error';
      return sendJson(res, 502, { error: { message: msg } });
    } finally {
      clearTimeout(timer);
    }
  }

  return sendJson(res, 404, { error: 'Not found' });
}
