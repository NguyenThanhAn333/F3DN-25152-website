import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Zalo, ThreadType, LoginQRCallbackEventType } from 'zca-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CHAT_HTML_PATH = path.join(__dirname, 'chat.html');
const PORT = Number(process.env.ZALO_BRIDGE_PORT || process.env.PORT || 3456);
const HOST =
  process.env.HOST ||
  (process.env.RENDER || process.env.RAILWAY_ENVIRONMENT || process.env.KOYEB_APP_NAME ? '0.0.0.0' : '127.0.0.1');
const WEBHOOK_SECRET = (process.env.ZALO_WEBHOOK_SECRET || process.env.WEBHOOK_SECRET || 'f3dn-25152-secret').trim();
const SESSION_PATH = path.resolve(process.env.ZALO_SESSION_PATH || './session.json');
const QR_PATH = path.resolve('./qr.png');
const FORCE_RELOGIN = process.argv.includes('--relogin');
const DEVICE_COOKIE_NAME = 'f3dn_zalo_dev';

const app = express();
app.use(express.json({ limit: '1mb' }));

let zaloApi = null;
let readyAt = null;
let botDisplayName = null;
let latestQrImageDataUrl = null;
let latestCredentials = null;
let qrStatus = 'idle'; // idle | waiting_qr | scanned | ready | error
let lastError = null;
let loginInFlight = false;
let directoryCache = null; // { expiresAt: number, data: { friends, groups } }
let lockedDeviceHash = null; // Single-device lock for Web Chat
const messagesByThread = new Map(); // rawThreadId -> Array<{ id, ts, text, isSelf, senderId, senderName, isGroup }>
const recentThreadMeta = new Map(); // rawThreadId -> { threadId, name, isGroup, lastText, lastTs }

function parseCookies(req) {
  const out = {};
  const raw = String(req.headers.cookie || '');
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function hashDeviceToken(token) {
  return crypto.createHash('sha256').update(`f3dn:zalo:dev:${token}`).digest('hex');
}

function ensureSingleDevice(req, res, { autoBind = false } = {}) {
  const cookies = parseCookies(req);
  const existingToken = cookies[DEVICE_COOKIE_NAME];
  const existingHash = existingToken ? hashDeviceToken(existingToken) : null;

  if (!lockedDeviceHash) {
    if (!autoBind) {
      return false;
    }
    const newToken = crypto.randomBytes(32).toString('hex');
    lockedDeviceHash = hashDeviceToken(newToken);
    const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.setHeader(
      'Set-Cookie',
      `${DEVICE_COOKIE_NAME}=${newToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${isSecure ? '; Secure' : ''}`
    );
    return true;
  }

  return Boolean(existingHash && existingHash === lockedDeviceHash);
}

function recordChatMessage(threadId, entry) {
  const key = String(threadId || '').trim();
  if (!key) return;
  const list = messagesByThread.get(key) || [];
  if (entry.id && list.some((m) => m.id === entry.id)) return;
  list.push(entry);
  if (list.length > 200) list.splice(0, list.length - 200);
  messagesByThread.set(key, list);

  const prevMeta = recentThreadMeta.get(key);
  let resolvedName = entry.threadName || prevMeta?.name || '';
  if (!resolvedName && directoryCache?.data) {
    if (entry.isGroup) {
      const g = directoryCache.data.groups.find((x) => x.groupId === `group:${key}`);
      if (g) resolvedName = g.name;
    } else {
      const f = directoryCache.data.friends.find((x) => x.userId === key);
      if (f) resolvedName = f.name;
    }
  }
  recentThreadMeta.set(key, {
    threadId: key,
    name: resolvedName || key,
    isGroup: Boolean(entry.isGroup),
    lastText: entry.text.slice(0, 120),
    lastTs: entry.ts || Date.now(),
  });
}

function attachZaloListener(api) {
  if (!api?.listener) return;
  try {
    api.listener.on('message', (msg) => {
      try {
        const isGroup = msg.type === ThreadType.Group;
        const threadId = String(msg.threadId || '');
        const rawContent = msg.data?.content;
        const text =
          typeof rawContent === 'string'
            ? rawContent
            : rawContent && typeof rawContent === 'object'
              ? String(rawContent.title || rawContent.description || '[Đính kèm]')
              : '[Tin nhắn]';
        recordChatMessage(threadId, {
          id: String(msg.data?.msgId || `${Date.now()}_${Math.random()}`),
          ts: Number(msg.data?.ts) || Date.now(),
          text,
          isSelf: Boolean(msg.isSelf),
          senderId: String(msg.data?.uidFrom || ''),
          senderName: String(msg.data?.dName || ''),
          isGroup,
        });
      } catch {
        // ignore malformed message event
      }
    });
    api.listener.on('error', (err) => {
      console.warn('Zalo listener warning:', err?.message || err);
    });
    api.listener.start();
    console.log('👂 Zalo realtime message listener started.');
  } catch (err) {
    console.warn('Không thể bật Zalo listener:', err?.message || err);
  }
}

function isAuthorized(req) {
  if (!WEBHOOK_SECRET) return true;
  const fromHeader = String(req.headers['x-webhook-secret'] || '').trim();
  const fromQuery = typeof req.query?.secret === 'string' ? req.query.secret.trim() : '';
  return fromHeader === WEBHOOK_SECRET || fromQuery === WEBHOOK_SECRET;
}

async function saveSession(credentials) {
  latestCredentials = credentials;
  try {
    await fs.writeFile(SESSION_PATH, JSON.stringify(credentials, null, 2), { encoding: 'utf8', mode: 0o600 });
    await fs.chmod(SESSION_PATH, 0o600);
  } catch {
    // ignore on read-only / Windows filesystems
  }
}

function parseSessionString(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  try {
    const jsonText = trimmed.startsWith('{') ? trimmed : Buffer.from(trimmed, 'base64').toString('utf8');
    const parsed = JSON.parse(jsonText);
    if (parsed && parsed.cookie && parsed.imei && parsed.userAgent) {
      return parsed;
    }
  } catch {
    // invalid JSON / base64
  }
  return null;
}

async function loadSession() {
  // 1. Prefer ZALO_SESSION_JSON env var (for Render / Railway / Koyeb stateless cloud deploys)
  const fromEnv = parseSessionString(process.env.ZALO_SESSION_JSON);
  if (fromEnv) {
    latestCredentials = fromEnv;
    return { credentials: fromEnv, source: 'env:ZALO_SESSION_JSON' };
  }
  // 2. Fallback to local session.json file (VPS / local machine)
  try {
    const raw = await fs.readFile(SESSION_PATH, 'utf8');
    const fromFile = parseSessionString(raw);
    if (fromFile) {
      latestCredentials = fromFile;
      return { credentials: fromFile, source: SESSION_PATH };
    }
  } catch {
    // no saved session yet
  }
  return null;
}

async function printRosterSummary(api) {
  try {
    const friends = await api.getAllFriends();
    console.log(`\n=== BẠN BÈ ZALO (${(friends || []).length}) ===`);
    for (const f of friends || []) {
      console.log(`- ${f.displayName || f.zaloName || 'Unknown'}  -->  ${f.userId}`);
    }
  } catch (err) {
    console.warn('Không lấy được danh sách bạn bè:', err?.message || err);
  }

  try {
    const groupsRes = await api.getAllGroups();
    const groupIds = Object.keys(groupsRes?.gridVerMap || {});
    if (groupIds.length > 0) {
      console.log(`\n=== NHÓM ZALO (${groupIds.length}) ===`);
      for (const gid of groupIds) {
        try {
          const info = await api.getGroupInfo(gid);
          const name = info?.gridInfoMap?.[gid]?.name || gid;
          console.log(`- ${name}  -->  group:${gid}`);
        } catch {
          console.log(`- Group  -->  group:${gid}`);
        }
      }
    }
    console.log('');
  } catch {
    // ignore
  }
}

async function startQrLogin() {
  if (loginInFlight) return;
  loginInFlight = true;
  qrStatus = 'waiting_qr';
  lastError = null;
  latestQrImageDataUrl = null;
  zaloApi = null;

  try {
    const zalo = new Zalo({ selfListen: true });
    console.log(`\n📱 Đang tạo mã QR đăng nhập Zalo Bot...`);
    console.log(`   - File QR cục bộ: ${QR_PATH}`);
    console.log(`   - Hoặc mở trình duyệt: /zalo-hook/qr?secret=<ZALO_WEBHOOK_SECRET>\n`);

    const api = await zalo.loginQR({ qrPath: QR_PATH }, async (ev) => {
      if (ev.type === LoginQRCallbackEventType.QRCodeGenerated) {
        qrStatus = 'waiting_qr';
        const img = ev.data?.image || '';
        latestQrImageDataUrl = img.startsWith('data:') ? img : img ? `data:image/png;base64,${img}` : null;
        try {
          await ev.actions.saveToFile(QR_PATH);
        } catch {
          // ignore
        }
      } else if (ev.type === LoginQRCallbackEventType.QRCodeScanned) {
        qrStatus = 'scanned';
        botDisplayName = ev.data?.display_name || null;
        console.log(`📲 Đã quét QR bởi: ${botDisplayName || 'Zalo account'} — hãy bấm Xác nhận trên điện thoại!`);
      } else if (ev.type === LoginQRCallbackEventType.QRCodeExpired) {
        console.log('⏳ Mã QR hết hạn, đang tự tạo mã QR mới...');
        ev.actions.retry();
      } else if (ev.type === LoginQRCallbackEventType.QRCodeDeclined) {
        qrStatus = 'error';
        lastError = 'Đăng nhập QR bị từ chối trên điện thoại.';
        console.warn('⚠️ Đăng nhập QR bị từ chối.');
      } else if (ev.type === LoginQRCallbackEventType.GotLoginInfo && ev.data) {
        await saveSession({
          cookie: ev.data.cookie,
          imei: ev.data.imei,
          userAgent: ev.data.userAgent,
        });
        console.log(`💾 Đã lưu session đăng nhập tại ${SESSION_PATH} (khởi động lại không cần quét QR!).`);
      }
    });

    zaloApi = api;
    readyAt = new Date().toISOString();
    qrStatus = 'ready';
    latestQrImageDataUrl = null;
    console.log(`✅ F3DN Zalo Bot đã sẵn sàng! (${botDisplayName || 'Logged in'})`);
    attachZaloListener(api);
    await printRosterSummary(api);
  } catch (err) {
    qrStatus = 'error';
    lastError = String(err?.message || err);
    console.error('❌ Lỗi đăng nhập QR Zalo:', lastError);
  } finally {
    loginInFlight = false;
  }
}

async function initZalo() {
  if (!FORCE_RELOGIN) {
    const saved = await loadSession();
    if (saved) {
      try {
        console.log(`🔐 Tìm thấy session từ ${saved.source}, đang tự động đăng nhập lại...`);
        const zalo = new Zalo({ selfListen: true });
        zaloApi = await zalo.login(saved.credentials);
        readyAt = new Date().toISOString();
        qrStatus = 'ready';
        console.log('✅ Tự động đăng nhập Zalo Bot từ session thành công!');
        attachZaloListener(zaloApi);
        return;
      } catch (err) {
        console.warn('⚠️ Session cũ đã hết hạn hoặc không hợp lệ, chuyển sang quét QR mới:', err?.message || err);
      }
    }
  }
  await startQrLogin();
}

// Health check (safe public status, no secrets)
app.get(['/health', '/zalo-hook/health'], (_req, res) => {
  res.json({
    ok: true,
    zaloReady: Boolean(zaloApi),
    qrStatus,
    botDisplayName,
    readyAt,
    lastError,
  });
});

// Remote QR viewer for headless VPS setup (protected by ZALO_WEBHOOK_SECRET)
app.get(['/qr', '/zalo-hook/qr'], (req, res) => {
  if (!isAuthorized(req)) {
    return res.status(401).send('Unauthorized: thêm ?secret=<ZALO_WEBHOOK_SECRET> vào URL.');
  }
  if (!zaloApi && !loginInFlight) {
    void startQrLogin();
  }
  if (zaloApi) {
    return res.send(
      `<!doctype html><meta charset="utf-8"><title>F3DN Zalo Bot</title>` +
        `<body style="font-family:system-ui;background:#02122f;color:#f0ecdd;display:grid;place-items:center;min-height:100vh;margin:0">` +
        `<div style="text-align:center;padding:32px;border:1px solid rgba(255,255,255,.15);border-radius:20px;background:#0d203e">` +
        `<h2 style="color:#7dd3b0">✅ Zalo Bot đã đăng nhập thành công!</h2>` +
        `<p>Tài khoản: <b>${botDisplayName || 'F3DN Bot'}</b> · Ready at: ${readyAt}</p>` +
        `<p><a href="/zalo-hook/ids?secret=${encodeURIComponent(WEBHOOK_SECRET)}" style="color:#8ba3c5">1. Xem danh sách Friends & Group IDs (JSON) →</a></p>` +
        `<p><a href="/zalo-hook/session-env?secret=${encodeURIComponent(WEBHOOK_SECRET)}" style="color:#7dd3b0">2. Copy chuỗi ZALO_SESSION_JSON để dán vào Render/Railway →</a></p>` +
        `<p><a href="/zalo-hook/chat?secret=${encodeURIComponent(WEBHOOK_SECRET)}" style="color:#60a5fa;font-weight:700">3. Mở Web Chat Zalo (khóa đúng 1 thiết bị) →</a></p>` +
        `</div></body>`
    );
  }
  return res.send(
    `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="4"><title>Quét QR Zalo Bot</title>` +
      `<body style="font-family:system-ui;background:#02122f;color:#f0ecdd;display:grid;place-items:center;min-height:100vh;margin:0">` +
      `<div style="text-align:center;padding:32px;border:1px solid rgba(255,255,255,.15);border-radius:20px;background:#0d203e;max-width:380px">` +
      `<h2>Quét QR bằng nick Zalo Bot F3DN</h2>` +
      (latestQrImageDataUrl
        ? `<img src="${latestQrImageDataUrl}" alt="Zalo QR" style="width:260px;height:260px;border-radius:16px;background:#fff;padding:10px" />`
        : `<p>Đang tạo mã QR... (trang tự làm mới sau 4 giây)</p>`) +
      `<p style="font-size:13px;opacity:.75">Trạng thái: <b>${qrStatus}</b>${lastError ? ` · ${lastError}` : ''}</p>` +
      `</div></body>`
  );
});

// Export base64-encoded ZALO_SESSION_JSON for Render / Railway env var persistence (protected by secret)
app.get(['/session-env', '/zalo-hook/session-env'], (req, res) => {
  if (!isAuthorized(req)) {
    return res.status(401).send('Unauthorized: thêm ?secret=<ZALO_WEBHOOK_SECRET> vào URL.');
  }
  if (!latestCredentials) {
    return res.status(404).send('Chưa có session đăng nhập. Hãy quét QR tại /zalo-hook/qr trước.');
  }
  const encoded = Buffer.from(JSON.stringify(latestCredentials), 'utf8').toString('base64');
  return res.send(
    `<!doctype html><meta charset="utf-8"><title>ZALO_SESSION_JSON</title>` +
      `<body style="font-family:system-ui;background:#02122f;color:#f0ecdd;padding:32px;max-width:720px;margin:0 auto">` +
      `<h2 style="color:#7dd3b0">🔑 Chuỗi ZALO_SESSION_JSON cho Render / Railway</h2>` +
      `<p style="opacity:.8">Copy toàn bộ chuỗi bên dưới và dán vào Environment Variable tên <b>ZALO_SESSION_JSON</b> trên Render/Railway để bot tự đăng nhập lại mãi mãi sau mỗi lần restart (tuyệt đối không chia sẻ chuỗi này cho người ngoài!):</p>` +
      `<textarea id="s" readonly style="width:100%;height:180px;border-radius:12px;padding:12px;background:#0d203e;color:#f0ecdd;border:1px solid rgba(255,255,255,.2);font-family:monospace;font-size:12px">${encoded}</textarea>` +
      `<p><button onclick="navigator.clipboard.writeText(document.getElementById('s').value);this.textContent='✓ Đã copy!'" style="padding:10px 18px;border-radius:10px;border:0;background:#7dd3b0;color:#02122f;font-weight:700;cursor:pointer">Copy ZALO_SESSION_JSON</button></p>` +
      `</body>`
  );
});

// List friends & groups JSON (protected by ZALO_WEBHOOK_SECRET, parallel batched + 3-min cache)
app.get(['/ids', '/zalo-hook/ids'], async (req, res) => {
  if (!isAuthorized(req)) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }
  if (!zaloApi) {
    return res.status(503).json({ ok: false, error: 'Zalo Bot chưa đăng nhập.' });
  }
  const forceRefresh = req.query?.force === '1' || req.query?.force === 'true';
  if (!forceRefresh && directoryCache && directoryCache.expiresAt > Date.now()) {
    return res.json({ ok: true, cached: true, ...directoryCache.data });
  }
  try {
    const [friendsRaw, groupsRes] = await Promise.all([
      zaloApi.getAllFriends().catch(() => []),
      zaloApi.getAllGroups().catch(() => ({ gridVerMap: {} })),
    ]);
    const friends = Array.isArray(friendsRaw) ? friendsRaw : [];
    const groupIds = Object.keys(groupsRes?.gridVerMap || {});

    // Fetch group info in parallel chunks of 10 (instead of sequential loop)
    const groupNameMap = new Map();
    const CHUNK_SIZE = 10;
    for (let i = 0; i < groupIds.length; i += CHUNK_SIZE) {
      const chunk = groupIds.slice(i, i + CHUNK_SIZE);
      try {
        const batchInfo = await zaloApi.getGroupInfo(chunk);
        const infoMap = batchInfo?.gridInfoMap || {};
        for (const gid of chunk) {
          if (infoMap[gid]?.name) {
            groupNameMap.set(gid, infoMap[gid].name);
          }
        }
      } catch {
        // Fallback: parallel per-group within this chunk
        await Promise.allSettled(
          chunk.map(async (gid) => {
            try {
              const info = await zaloApi.getGroupInfo(gid);
              const name = info?.gridInfoMap?.[gid]?.name;
              if (name) groupNameMap.set(gid, name);
            } catch {
              // ignore individual group error
            }
          })
        );
      }
    }

    const groups = groupIds.map((gid) => ({
      name: groupNameMap.get(gid) || gid,
      groupId: `group:${gid}`,
    }));

    const data = {
      friends: friends.map((f) => ({
        name: f.displayName || f.zaloName || 'Unknown',
        userId: String(f.userId),
      })),
      groups,
    };
    directoryCache = { expiresAt: Date.now() + 3 * 60 * 1000, data };
    return res.json({ ok: true, cached: false, ...data });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
});

// 1-Device-Locked Mini Zalo Web Chat UI
app.get(['/chat', '/zalo-hook/chat'], async (req, res) => {
  if (!isAuthorized(req)) {
    return res.status(401).send('Unauthorized: thêm ?secret=<ZALO_WEBHOOK_SECRET> vào URL.');
  }
  const ok = ensureSingleDevice(req, res, { autoBind: true });
  if (!ok) {
    return res
      .status(403)
      .send(
        `<!doctype html><meta charset="utf-8"><title>Đã khóa 1 thiết bị</title>` +
          `<body style="font-family:system-ui;background:#02122f;color:#f0ecdd;display:grid;place-items:center;min-height:100vh;margin:0">` +
          `<div style="text-align:center;padding:32px;border:1px solid rgba(248,113,113,.35);border-radius:20px;background:#0b1c38;max-width:420px">` +
          `<h2 style="color:#f87171">🔒 Web Chat đang khóa cho 1 thiết bị duy nhất</h2>` +
          `<p style="opacity:.8;line-height:1.6">Thiết bị này không phải thiết bị đã đăng ký. Hãy bấm nút <b>"Đổi thiết bị"</b> trên máy cũ (hoặc restart service trên Render) để chuyển sang máy này.</p>` +
          `</div></body>`
      );
  }
  try {
    const html = await fs.readFile(CHAT_HTML_PATH, 'utf8');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(html);
  } catch (err) {
    return res.status(500).send('Không đọc được chat.html: ' + String(err?.message || err));
  }
});

app.get(['/chat/api/messages', '/zalo-hook/chat/api/messages'], (req, res) => {
  if (!isAuthorized(req)) return res.status(401).json({ ok: false, error: 'Unauthorized' });
  if (!ensureSingleDevice(req, res, { autoBind: false })) {
    return res.status(403).json({ ok: false, error: 'Thiết bị không khớp khóa 1 thiết bị.' });
  }
  const threadId = typeof req.query?.threadId === 'string' ? req.query.threadId.trim() : '';
  const recent = Array.from(recentThreadMeta.values()).sort((a, b) => b.lastTs - a.lastTs);
  return res.json({
    ok: true,
    recent,
    messages: threadId ? messagesByThread.get(threadId) || [] : [],
  });
});

app.post(['/chat/api/send', '/zalo-hook/chat/api/send'], async (req, res) => {
  if (!isAuthorized(req)) return res.status(401).json({ ok: false, error: 'Unauthorized' });
  if (!ensureSingleDevice(req, res, { autoBind: false })) {
    return res.status(403).json({ ok: false, error: 'Thiết bị không khớp khóa 1 thiết bị.' });
  }
  if (!zaloApi) return res.status(503).json({ ok: false, error: 'Zalo Bot chưa đăng nhập.' });
  const { targetId, targetName, messageText } = req.body || {};
  const cleanTarget = String(targetId || '').trim();
  const cleanText = String(messageText || '').trim();
  if (!cleanTarget || !cleanText) {
    return res.status(400).json({ ok: false, error: 'Thiếu targetId hoặc messageText' });
  }
  const isGroup = cleanTarget.toLowerCase().startsWith('group:');
  const rawId = isGroup ? cleanTarget.slice(6).trim() : cleanTarget;
  try {
    await zaloApi.sendMessage(cleanText, rawId, isGroup ? ThreadType.Group : ThreadType.User);
    recordChatMessage(rawId, {
      id: `out_${Date.now()}_${Math.random()}`,
      ts: Date.now(),
      text: cleanText,
      isSelf: true,
      senderId: 'self',
      senderName: botDisplayName || 'Bạn (Bot)',
      threadName: targetName ? String(targetName) : undefined,
      isGroup,
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
});

app.post(['/chat/api/unlock-device', '/zalo-hook/chat/api/unlock-device'], (req, res) => {
  if (!isAuthorized(req)) return res.status(401).json({ ok: false, error: 'Unauthorized' });
  if (!ensureSingleDevice(req, res, { autoBind: false })) {
    return res.status(403).json({ ok: false, error: 'Chỉ thiết bị đang giữ khóa mới được mở khóa.' });
  }
  lockedDeviceHash = null;
  res.setHeader('Set-Cookie', `${DEVICE_COOKIE_NAME}=; Path=/; HttpOnly; Max-Age=0`);
  return res.json({ ok: true });
});

// Main Webhook endpoint called by 25152.vn
app.post('/zalo-hook', async (req, res) => {
  try {
    if (!isAuthorized(req)) {
      return res.status(401).json({ ok: false, error: 'Sai X-Webhook-Secret' });
    }
    if (!zaloApi) {
      return res.status(503).json({
        ok: false,
        error: 'Zalo Bot chưa đăng nhập (mở /zalo-hook/qr?secret=... để quét QR).',
      });
    }

    const { member, messageText, mentions } = req.body || {};
    const targetId = String(member?.zaloUserId || '').trim();
    if (!targetId || !messageText) {
      return res.status(400).json({ ok: false, error: 'Thiếu member.zaloUserId hoặc messageText' });
    }

    const isGroup = targetId.toLowerCase().startsWith('group:');
    const threadId = isGroup ? targetId.slice(6).trim() : targetId;
    const threadType = isGroup ? ThreadType.Group : ThreadType.User;

    const validMentions =
      isGroup && Array.isArray(mentions)
        ? mentions
            .filter(
              (m) =>
                m &&
                typeof m.uid === 'string' &&
                m.uid.trim() &&
                !m.uid.trim().toLowerCase().startsWith('group:') &&
                typeof m.pos === 'number' &&
                typeof m.len === 'number' &&
                m.pos >= 0 &&
                m.len > 0 &&
                m.pos + m.len <= messageText.length
            )
            .map((m) => ({
              uid: m.uid.trim(),
              pos: Math.floor(m.pos),
              len: Math.floor(m.len),
            }))
        : [];

    const payload = validMentions.length > 0 ? { msg: messageText, mentions: validMentions } : messageText;
    await zaloApi.sendMessage(payload, threadId, threadType);

    console.log(
      `📨 [${new Date().toLocaleTimeString('vi-VN')}] Sent to ${member?.displayName || targetId} (${targetId})${
        validMentions.length > 0 ? ` [@${validMentions.length} mentions]` : ''
      }`
    );
    return res.json({ ok: true, mentionedCount: validMentions.length });
  } catch (err) {
    console.error('❌ Lỗi gửi Zalo:', err);
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
});

app.listen(PORT, HOST, () => {
  console.log(`🚀 F3DN Zalo Bridge listening on http://${HOST}:${PORT}/zalo-hook`);
  void initZalo();
});
