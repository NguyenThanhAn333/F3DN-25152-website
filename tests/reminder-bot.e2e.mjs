import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const SERVER_ENTRY = path.join(ROOT_DIR, 'dist-api', 'server.mjs');

function getTodayIsoVn(offsetDays = 0) {
  const vnMs = Date.now() + 7 * 60 * 60 * 1000 + offsetDays * 86_400_000;
  return new Date(vnMs).toISOString().slice(0, 10);
}

async function waitForServer(baseUrl, timeoutMs = 10_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`API server at ${baseUrl} did not become ready within ${timeoutMs}ms`);
}

async function startIsolatedApiServer({ port, cwd, envOverrides = {} }) {
  const child = spawn(process.execPath, [SERVER_ENTRY], {
    cwd,
    env: {
      ...process.env,
      API_PORT: String(port),
      API_HOST: '127.0.0.1',
      F3DN_DISABLE_SCHEDULER: '1',
      // Ensure no real email or KV is touched during E2E tests
      RESEND_API_KEY: '',
      BREVO_API_KEY: '',
      SMTP_USER: '',
      SMTP_PASS: '',
      UPSTASH_REDIS_REST_URL: '',
      UPSTASH_REDIS_REST_TOKEN: '',
      KV_REST_API_URL: '',
      KV_REST_API_TOKEN: '',
      ...envOverrides,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let logs = '';
  child.stdout.on('data', (d) => {
    logs += d.toString();
  });
  child.stderr.on('data', (d) => {
    logs += d.toString();
  });

  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await waitForServer(baseUrl);
  } catch (err) {
    child.kill();
    throw new Error(`${err.message}\nServer logs:\n${logs}`);
  }

  return {
    baseUrl,
    stop: () =>
      new Promise((resolve) => {
        child.once('exit', () => resolve());
        child.kill();
        setTimeout(() => resolve(), 2000);
      }),
  };
}

function extractSessionCookie(res) {
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')].filter(Boolean);
  for (const c of setCookies) {
    const first = c.split(';')[0];
    if (first && first.includes('=')) return first;
  }
  return '';
}

async function registerAndGetCookie(baseUrl, { username, email, displayName, password }) {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, email, displayName, password }),
  });
  const data = await res.json();
  assert.equal(res.status, 201, `Register ${email} failed (${res.status}): ${JSON.stringify(data)}`);
  const cookie = extractSessionCookie(res);
  assert.ok(cookie, `Missing session cookie for ${email}`);
  return { cookie, user: data.user };
}

async function apiReq(baseUrl, endpoint, { method = 'GET', cookie = '', headers = {}, body } = {}) {
  const res = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

async function startMockWebhookServer() {
  const received = [];
  const directoryHits = [];
  let redirectHits = 0;
  let directoryStatus = 200;
  let directoryForceOkFalse = false;
  let postStatus = 200;
  let postForceOkFalse = false;
  const server = http.createServer((req, res) => {
    if (req.url === '/redirect-trap' || req.url === '/redirect-trap/ids') {
      res.writeHead(307, { Location: '/secret-internal-target' });
      res.end();
      return;
    }
    if (req.url === '/secret-internal-target') {
      redirectHits += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ leaked: true }));
      return;
    }
    if (req.method === 'GET' && req.url === '/zalo-hook/ids') {
      directoryHits.push({
        secret: req.headers['x-webhook-secret'] || '',
      });
      if (directoryStatus !== 200) {
        res.writeHead(directoryStatus, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Zalo QR not logged in' }));
        return;
      }
      if (directoryForceOkFalse) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Upstream bridge session expired' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          friends: [
            { name: 'Nguyễn Thành An', userId: '100001' },
            { name: 'Bạn Ngoài FTC', userId: '200002' },
          ],
          groups: [
            // Matches real zalo-bridge/server.mjs which already returns group:<gid>
            { name: 'FTC #25152 Official', groupId: 'group:6977267660335643243' },
            // Duplicate bare ID must deduplicate against group:6977267660335643243
            { name: 'FTC #25152 Dup', groupId: '6977267660335643243' },
            // Bare numeric ID from alternative bridges must normalize to group:<gid>
            { name: 'Robotics Mentors', groupId: '111222333' },
          ],
        })
      );
      return;
    }
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk.toString('utf8');
    });
    req.on('end', () => {
      let body = null;
      try {
        body = JSON.parse(raw);
      } catch {
        body = raw;
      }
      received.push({
        method: req.method,
        url: req.url,
        secret: req.headers['x-webhook-secret'] || '',
        body,
      });
      if (postStatus !== 200) {
        res.writeHead(postStatus, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: `Mock HTTP ${postStatus}` }));
        return;
      }
      if (postForceOkFalse) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Zalo API rejected recipient' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  return {
    url: `http://127.0.0.1:${addr.port}/zalo-hook`,
    redirectTrapUrl: `http://127.0.0.1:${addr.port}/redirect-trap`,
    getRedirectHits: () => redirectHits,
    setDirectoryStatus: (status) => {
      directoryStatus = status;
    },
    setDirectoryForceOkFalse: (val) => {
      directoryForceOkFalse = Boolean(val);
    },
    setPostStatus: (status) => {
      postStatus = status;
    },
    setPostForceOkFalse: (val) => {
      postForceOkFalse = Boolean(val);
    },
    directoryHits,
    received,
    stop: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function runTests() {
  const tmpDir1 = await fs.mkdtemp(path.join(os.tmpdir(), 'f3dn-bot-test-ssrf-'));
  const tmpDir2 = await fs.mkdtemp(path.join(os.tmpdir(), 'f3dn-bot-test-e2e-'));
  const webhook = await startMockWebhookServer();

  let srv1 = null;
  let srv2 = null;

  try {
    console.log('1) Booting isolated API server (strict SSRF mode, no loopback bypass)...');
    srv1 = await startIsolatedApiServer({
      port: 3391,
      cwd: tmpDir1,
      envOverrides: { CRON_SECRET: 'cron-secret-25152' },
    });

    // Unauthenticated checks
    const unauthCfg = await apiReq(srv1.baseUrl, '/api/team/reminders/config');
    assert.equal(unauthCfg.status, 401, 'Unauthenticated config GET must return 401');

    const unauthDir = await apiReq(srv1.baseUrl, '/api/team/reminders/zalo-directory');
    assert.equal(unauthDir.status, 401, 'Unauthenticated zalo-directory GET must return 401');

    const unauthDirect = await apiReq(srv1.baseUrl, '/api/team/reminders/zalo-direct', {
      method: 'POST',
      body: { targetId: '100001', messageText: 'Hi' },
    });
    assert.equal(unauthDirect.status, 401, 'Unauthenticated zalo-direct POST must return 401');

    const unauthCron = await apiReq(srv1.baseUrl, '/api/team/reminders/cron');
    assert.equal(unauthCron.status, 401, 'Unauthenticated cron GET must return 401');

    const badCron = await apiReq(srv1.baseUrl, '/api/team/reminders/cron', {
      headers: { Authorization: 'Bearer wrong-secret' },
    });
    assert.equal(badCron.status, 401, 'Wrong CRON_SECRET must return 401');

    // Register normal team member (Nguyễn Thành An) and verify 403 RBAC
    const memberAuth = await registerAndGetCookie(srv1.baseUrl, {
      username: 'thanhan_test',
      email: 'bolego0406@gmail.com',
      displayName: 'Nguyễn Thành An',
      password: 'TestPassword123!',
    });

    const memberCfg = await apiReq(srv1.baseUrl, '/api/team/reminders/config', {
      cookie: memberAuth.cookie,
    });
    assert.equal(memberCfg.status, 403, 'Regular member must get 403 on reminder config');

    const memberCron = await apiReq(srv1.baseUrl, '/api/team/reminders/cron', {
      cookie: memberAuth.cookie,
    });
    assert.equal(memberCron.status, 403, 'Regular member must get 403 on cron endpoint');

    const memberDir = await apiReq(srv1.baseUrl, '/api/team/reminders/zalo-directory', {
      cookie: memberAuth.cookie,
    });
    assert.equal(memberDir.status, 403, 'Regular member must get 403 on zalo-directory');

    const memberDirect = await apiReq(srv1.baseUrl, '/api/team/reminders/zalo-direct', {
      method: 'POST',
      cookie: memberAuth.cookie,
      body: { targetId: '100001', messageText: 'Hi' },
    });
    assert.equal(memberDirect.status, 403, 'Regular member must get 403 on zalo-direct');

    // Register Owner (Lê Bá Thiện Nhân)
    const ownerAuth = await registerAndGetCookie(srv1.baseUrl, {
      username: 'thiennhan_owner',
      email: 'lebathiennhan2010@gmail.com',
      displayName: 'Lê Bá Thiện Nhân',
      password: 'OwnerPassword123!',
    });

    // SSRF rejection tests (including IPv4-mapped IPv6 hex normalization & multicast)
    for (const badUrl of [
      'http://127.0.0.1:8080/hook',
      'https://127.0.0.1/hook',
      'https://[::1]/hook',
      'https://[::ffff:127.0.0.1]/hook',
      'https://[::ffff:169.254.169.254]/hook',
      'https://[::ffff:10.0.0.1]/hook',
      'https://[ff02::1]/hook',
      'https://localhost/hook',
      'https://169.254.169.254/latest/meta-data/',
      'https://192.168.1.10/hook',
      'https://10.0.0.5/hook',
      'http://example.com/non-https',
    ]) {
      const ssrfRes = await apiReq(srv1.baseUrl, '/api/team/reminders/config', {
        method: 'PUT',
        cookie: ownerAuth.cookie,
        body: { zaloWebhookUrl: badUrl },
      });
      assert.equal(
        ssrfRes.status,
        400,
        `SSRF/invalid URL ${badUrl} must be rejected with 400, got ${ssrfRes.status}`
      );
    }

    // Secret masking test
    const saveSecrets = await apiReq(srv1.baseUrl, '/api/team/reminders/config', {
      method: 'PUT',
      cookie: ownerAuth.cookie,
      body: {
        zaloWebhookUrl: 'https://hooks.example.com/f3dn-zalo',
        zaloWebhookSecret: 'my-ultra-secret-xyz9',
        zaloOaAccessToken: 'zalo-oa-live-token-7788',
      },
    });
    assert.equal(saveSecrets.status, 200);
    assert.equal(saveSecrets.json.config.hasZaloWebhookSecret, true);
    assert.equal(saveSecrets.json.config.zaloWebhookSecretPreview, '••••xyz9');
    assert.equal(saveSecrets.json.config.hasZaloOaToken, true);
    assert.equal(saveSecrets.json.config.zaloOaTokenPreview, '••••7788');
    assert.equal(saveSecrets.json.config.zaloWebhookSecret, undefined, 'Raw webhook secret MUST NOT leak');
    assert.equal(saveSecrets.json.config.zaloOaAccessToken, undefined, 'Raw OA token MUST NOT leak');

    const getCfg = await apiReq(srv1.baseUrl, '/api/team/reminders/config', {
      cookie: ownerAuth.cookie,
    });
    assert.equal(getCfg.status, 200);
    assert.equal(getCfg.json.config.zaloWebhookSecret, undefined);
    assert.equal(getCfg.json.config.zaloOaAccessToken, undefined);

    await srv1.stop();
    srv1 = null;
    console.log('   ✓ Auth, RBAC, SSRF protection, and secret masking passed.');

    // -------------------------------------------------------------------------
    console.log('2) Booting E2E API server with local mock Zalo webhook...');
    srv2 = await startIsolatedApiServer({
      port: 3392,
      cwd: tmpDir2,
      envOverrides: {
        CRON_SECRET: 'cron-secret-25152',
        F3DN_TEST_ALLOW_LOOPBACK_WEBHOOK: '1',
      },
    });

    const owner2 = await registerAndGetCookie(srv2.baseUrl, {
      username: 'owner_e2e',
      email: 'lebathiennhan2010@gmail.com',
      displayName: 'Lê Bá Thiện Nhân',
      password: 'OwnerPassword123!',
    });

    // Fetch members list so we have real memberIds
    const initCfg = await apiReq(srv2.baseUrl, '/api/team/reminders/config', {
      cookie: owner2.cookie,
    });
    assert.equal(initCfg.status, 200);
    assert.equal(initCfg.json.config.zaloDmEnabled, true, 'Default zaloDmEnabled must be true');
    assert.equal(initCfg.json.config.zaloGroupEnabled, false, 'Default zaloGroupEnabled must be false');
    assert.equal(initCfg.json.config.zaloGroupId, '', 'Default zaloGroupId must be empty');
    const memberAn = initCfg.json.members.find((m) => m.email === 'bolego0406@gmail.com');
    const memberNhan = initCfg.json.members.find((m) => m.email === 'lebathiennhan2010@gmail.com');
    assert.ok(memberAn && memberNhan, 'Seeded members An and Nhan must exist');

    // Configure bot: disable sheet deadlines so test is 100% deterministic offline, enable Team Tasks + Zalo webhook
    const cfgUpdate = await apiReq(srv2.baseUrl, '/api/team/reminders/config', {
      method: 'PUT',
      cookie: owner2.cookie,
      body: {
        enabled: false,
        gmailEnabled: false,
        zaloEnabled: true,
        zaloMode: 'webhook',
        zaloWebhookUrl: webhook.url,
        zaloWebhookSecret: 'hook-secret-25152',
        daysBefore: 3,
        includeTeamTasks: true,
        includeSheetDeadlines: false,
        zaloUserIdByMemberId: {
          [memberAn.id]: 'zalo_uid_an_001',
          [memberNhan.id]: 'zalo_uid_nhan_002',
        },
      },
    });
    assert.equal(cfgUpdate.status, 200);

    // Create tasks for An (overdue, today, +2 days upcoming, +10 days far future) and Nhan (today)
    const createTask = async (payload) => {
      const r = await apiReq(srv2.baseUrl, '/api/team/tasks', {
        method: 'POST',
        cookie: owner2.cookie,
        body: payload,
      });
      assert.equal(r.status, 201, `Create task failed: ${JSON.stringify(r.json)}`);
      return r.json.task;
    };

    await createTask({
      title: 'Hàn dây cảm biến màu',
      description: 'Kiểm tra nối dây I2C',
      department: 'tech',
      assigneeKeys: [memberAn.id],
      dueDate: getTodayIsoVn(-2),
      priority: 'urgent',
    });
    await createTask({
      title: 'Test intake mới',
      description: 'Chạy thử trên sân',
      department: 'tech',
      assigneeKeys: [memberAn.id],
      dueDate: getTodayIsoVn(0),
      priority: 'high',
    });
    await createTask({
      title: 'Cập nhật CAD cánh tay',
      description: 'Export STEP',
      department: 'tech',
      assigneeKeys: [memberAn.id],
      dueDate: getTodayIsoVn(2),
      priority: 'medium',
    });
    await createTask({
      title: 'Nhiệm vụ xa (không nhắc)',
      description: 'Còn 10 ngày nữa',
      department: 'tech',
      assigneeKeys: [memberAn.id],
      dueDate: getTodayIsoVn(10),
      priority: 'low',
    });
    await createTask({
      title: 'Review code Autonomous',
      description: 'Kiểm tra PID heading',
      department: 'tech',
      assigneeKeys: [memberNhan.id],
      dueDate: getTodayIsoVn(0),
      priority: 'high',
    });

    // Verify Live Preview
    const prev = await apiReq(srv2.baseUrl, '/api/team/reminders/preview', {
      cookie: owner2.cookie,
    });
    assert.equal(prev.status, 200);
    assert.equal(prev.json.summary.membersWithDeadlines, 2);
    assert.equal(prev.json.summary.totalItems, 4); // 3 for An (excluding +10d), 1 for Nhan

    const anDigest = prev.json.digests.find((d) => d.member.id === memberAn.id);
    const nhanDigest = prev.json.digests.find((d) => d.member.id === memberNhan.id);
    assert.ok(anDigest && nhanDigest);
    assert.deepEqual(anDigest.summary, { total: 3, overdue: 1, today: 1, upcoming: 1 });
    assert.deepEqual(nhanDigest.summary, { total: 1, overdue: 0, today: 1, upcoming: 0 });
    assert.ok(anDigest.messageText.includes('🔴 QUÁ HẠN:'));
    assert.ok(anDigest.messageText.includes('🟠 HẠN HÔM NAY:'));
    assert.ok(anDigest.messageText.includes('🔵 SẮP ĐẾN HẠN:'));
    assert.ok(!anDigest.messageText.includes('Review code Autonomous'), 'An must not see Nhan tasks');
    assert.ok(!nhanDigest.messageText.includes('Hàn dây cảm biến màu'), 'Nhan must not see An tasks');

    // Verify groupPreview & exact UTF-16 @mention indices in /api/team/reminders/preview
    assert.ok(prev.json.groupPreview, 'Preview response must include groupPreview');
    assert.equal(prev.json.groupPreview.memberCount, 2);
    assert.deepEqual(prev.json.groupPreview.summary, prev.json.summary);
    assert.equal(prev.json.groupPreview.mentions.length, 2, 'Both An and Nhan have personal Zalo IDs');
    for (const m of prev.json.groupPreview.mentions) {
      assert.equal(
        prev.json.groupPreview.messageText.slice(m.pos, m.pos + m.len),
        `@${m.displayName}`,
        `Mention slice at pos=${m.pos} len=${m.len} must exactly match @${m.displayName}`
      );
      assert.equal(m.len, `@${m.displayName}`.length);
    }
    const anMentionPrev = prev.json.groupPreview.mentions.find((m) => m.uid === 'zalo_uid_an_001');
    const nhanMentionPrev = prev.json.groupPreview.mentions.find((m) => m.uid === 'zalo_uid_nhan_002');
    assert.ok(anMentionPrev && anMentionPrev.displayName === 'Nguyễn Thành An');
    assert.ok(nhanMentionPrev && nhanMentionPrev.displayName === 'Lê Bá Thiện Nhân');
    console.log('   ✓ Per-member digest aggregation, threshold filtering, isolation, and groupPreview @mentions passed.');

    // Verify invalid/empty channels array is rejected with 400 (must not silently fall back)
    const emptyChannels = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { channels: [] },
    });
    assert.equal(emptyChannels.status, 400, 'Empty channels array must return 400');

    const invalidChannels = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { channels: ['sms'] },
    });
    assert.equal(invalidChannels.status, 400, 'Unknown channel must return 400');

    // Verify Gmail graceful failure when SMTP/Resend not configured
    const gmailSend = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { channels: ['gmail'], memberId: memberAn.id, force: false },
    });
    assert.equal(gmailSend.status, 200);
    assert.ok(gmailSend.json.lastRunAt, 'Send response must include lastRunAt');
    assert.equal(gmailSend.json.summary.sent, 0);
    assert.equal(gmailSend.json.summary.failed, 1);
    assert.ok(gmailSend.json.results[0].error.includes('chưa cấu hình'));
    console.log('   ✓ Channel validation & Gmail unconfigured error handling passed.');

    // Verify concurrent Zalo Webhook delivery is serialized so dedup prevents duplicate sends
    const [zaloSend1, zaloConcurrent] = await Promise.all([
      apiReq(srv2.baseUrl, '/api/team/reminders/send', {
        method: 'POST',
        cookie: owner2.cookie,
        body: { channels: ['zalo'], force: false },
      }),
      apiReq(srv2.baseUrl, '/api/team/reminders/send', {
        method: 'POST',
        cookie: owner2.cookie,
        body: { channels: ['zalo'], force: false },
      }),
    ]);
    assert.equal(zaloSend1.status, 200);
    assert.equal(zaloConcurrent.status, 200);
    assert.equal(
      zaloSend1.json.summary.sent + zaloConcurrent.json.summary.sent,
      2,
      'Concurrent non-force sends must deliver exactly once per member'
    );
    assert.equal(
      zaloSend1.json.summary.skipped + zaloConcurrent.json.summary.skipped,
      2,
      'Second concurrent run must skip both members via dedup'
    );
    assert.equal(webhook.received.length, 2);
    assert.equal(webhook.received[0].secret, 'hook-secret-25152');
    assert.equal(webhook.received[0].body.event, 'deadline_reminder');
    assert.ok(webhook.received.some((r) => r.body.member.zaloUserId === 'zalo_uid_an_001'));
    assert.ok(webhook.received.some((r) => r.body.member.zaloUserId === 'zalo_uid_nhan_002'));
    console.log('   ✓ Zalo webhook delivery + X-Webhook-Secret + concurrent dedup passed.');

    // Verify Same-day Deduplication
    const zaloSend2 = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { channels: ['zalo'], force: false },
    });
    assert.equal(zaloSend2.status, 200);
    assert.equal(zaloSend2.json.summary.sent, 0);
    assert.equal(zaloSend2.json.summary.skipped, 2);
    assert.equal(webhook.received.length, 2, 'Dedup must prevent duplicate webhook calls');
    console.log('   ✓ Same-day deduplication passed.');

    // Verify Force Resend
    const zaloForce = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { channels: ['zalo'], memberId: memberAn.id, force: true },
    });
    assert.equal(zaloForce.status, 200);
    assert.equal(zaloForce.json.summary.sent, 1);
    assert.equal(webhook.received.length, 3);
    console.log('   ✓ Force resend for single member passed.');

    // Verify Cron Endpoint when bot disabled vs enabled
    const cronDisabled = await apiReq(srv2.baseUrl, '/api/team/reminders/cron', {
      headers: { Authorization: 'Bearer cron-secret-25152' },
    });
    assert.equal(cronDisabled.status, 200);
    assert.equal(cronDisabled.json.skipped, true);
    assert.equal(cronDisabled.json.reason, 'BOT_DISABLED');

    await apiReq(srv2.baseUrl, '/api/team/reminders/config', {
      method: 'PUT',
      cookie: owner2.cookie,
      body: { enabled: true },
    });

    const cronEnabled = await apiReq(srv2.baseUrl, '/api/team/reminders/cron', {
      headers: { 'x-cron-secret': 'cron-secret-25152' },
    });
    assert.equal(cronEnabled.status, 200);
    assert.equal(cronEnabled.json.ok, true);
    assert.equal(cronEnabled.json.summary.sent, 0);
    assert.equal(cronEnabled.json.summary.skipped, 2, 'Cron must honor same-day dedup');
    console.log('   ✓ Cron auth (Bearer + x-cron-secret), BOT_DISABLED guard, and dedup passed.');

    // Verify webhook 3xx redirect is blocked (SSRF redirect protection)
    await apiReq(srv2.baseUrl, '/api/team/reminders/config', {
      method: 'PUT',
      cookie: owner2.cookie,
      body: { zaloMode: 'webhook', zaloWebhookUrl: webhook.redirectTrapUrl },
    });
    const redirectRes = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { channels: ['zalo'], memberId: memberAn.id, force: true },
    });
    assert.equal(redirectRes.status, 200);
    assert.equal(redirectRes.json.summary.failed, 1);
    assert.ok(redirectRes.json.results[0].error.includes('307'), '307 redirect must be refused');
    assert.equal(webhook.getRedirectHits(), 0, 'Bot MUST NOT follow 3xx redirects');
    console.log('   ✓ Webhook 3xx redirect SSRF refusal passed.');

    // Verify Zalo OA error handling when token missing
    await apiReq(srv2.baseUrl, '/api/team/reminders/config', {
      method: 'PUT',
      cookie: owner2.cookie,
      body: { zaloMode: 'oa', clearZaloOaToken: true },
    });
    const oaFail = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { channels: ['zalo'], memberId: memberAn.id, force: true },
    });
    assert.equal(oaFail.status, 200);
    assert.equal(oaFail.json.summary.failed, 1);
    assert.ok(oaFail.json.results[0].error.includes('Zalo OA Access Token'));
    console.log('   ✓ Zalo OA missing token error handling passed.');

    // -------------------------------------------------------------------------
    // Zalo Group & DM toggle E2E tests
    const beforeGroupWebhookCount = webhook.received.length;

    // Enable Group only (disable DM), set raw numeric Group ID without prefix
    const groupCfgRes = await apiReq(srv2.baseUrl, '/api/team/reminders/config', {
      method: 'PUT',
      cookie: owner2.cookie,
      body: {
        zaloMode: 'webhook',
        zaloWebhookUrl: webhook.url,
        zaloDmEnabled: false,
        zaloGroupEnabled: true,
        zaloGroupId: '6977267660335643243',
      },
    });
    assert.equal(groupCfgRes.status, 200);
    assert.equal(groupCfgRes.json.config.zaloDmEnabled, false);
    assert.equal(groupCfgRes.json.config.zaloGroupEnabled, true);
    assert.equal(groupCfgRes.json.config.zaloGroupId, '6977267660335643243');

    // Bulk send with DM off & Group on -> sends ONLY 1 group summary POST, 0 DMs
    const groupOnlyBulk = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { channels: ['zalo'], force: false },
    });
    assert.equal(groupOnlyBulk.status, 200);
    assert.equal(groupOnlyBulk.json.summary.sent, 1, 'Only 1 group message must be sent when DM is off');
    assert.equal(groupOnlyBulk.json.summary.failed, 0);
    assert.equal(groupOnlyBulk.json.summary.skipped, 0);
    assert.equal(webhook.received.length, beforeGroupWebhookCount + 1);

    const groupHook = webhook.received[webhook.received.length - 1];
    assert.equal(groupHook.body.event, 'deadline_reminder_group');
    assert.equal(groupHook.body.member.id, 'group');
    assert.equal(groupHook.body.member.displayName, 'Nhóm Zalo F3DN');
    assert.equal(groupHook.body.member.department, 'all');
    assert.equal(
      groupHook.body.member.zaloUserId,
      'group:6977267660335643243',
      'Group ID must be normalized with group: prefix'
    );
    assert.equal(groupHook.body.membersCount, 2);
    assert.equal(groupHook.body.summary.totalItems, 4);
    assert.equal(groupHook.body.items.length, 4);
    assert.ok(groupHook.body.messageText.includes('@Nguyễn Thành An'));
    assert.ok(groupHook.body.messageText.includes('@Lê Bá Thiện Nhân'));
    assert.ok(Array.isArray(groupHook.body.mentions), 'Group webhook payload must include mentions array');
    assert.equal(groupHook.body.mentions.length, 2, 'Both members with personal Zalo IDs must be mentioned');
    for (const m of groupHook.body.mentions) {
      assert.deepEqual(
        Object.keys(m).sort(),
        ['len', 'pos', 'uid'],
        'Webhook mention objects must match zca-js { pos, uid, len } format'
      );
      const expectedName = m.uid === 'zalo_uid_an_001' ? 'Nguyễn Thành An' : 'Lê Bá Thiện Nhân';
      assert.equal(
        groupHook.body.messageText.slice(m.pos, m.pos + m.len),
        `@${expectedName}`,
        `Webhook mention slice must exactly match @${expectedName}`
      );
    }

    // Same-day dedup for Zalo Group
    const groupDedup = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { channels: ['zalo'], force: false },
    });
    assert.equal(groupDedup.status, 200);
    assert.equal(groupDedup.json.summary.sent, 0);
    assert.equal(groupDedup.json.summary.skipped, 1, 'Group reminder must dedup on same day');
    assert.equal(webhook.received.length, beforeGroupWebhookCount + 1);

    // Explicit group send via memberId: '__group__' with already-prefixed Group ID (no double prefix)
    await apiReq(srv2.baseUrl, '/api/team/reminders/config', {
      method: 'PUT',
      cookie: owner2.cookie,
      body: { zaloGroupId: 'GROUP:6977267660335643243' },
    });
    const groupManual1 = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { channels: ['zalo'], memberId: '__group__', force: true },
    });
    assert.equal(groupManual1.status, 200);
    assert.equal(groupManual1.json.summary.sent, 1);
    assert.equal(
      webhook.received[webhook.received.length - 1].body.member.zaloUserId,
      'group:6977267660335643243',
      'Prefixed GROUP: ID must normalize cleanly without double prefix'
    );

    // Explicit group send via target: 'group'
    const groupManual2 = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { target: 'group', force: true },
    });
    assert.equal(groupManual2.status, 200);
    assert.equal(groupManual2.json.summary.sent, 1);

    // Both DM + Group enabled: single member send must NOT trigger group; bulk force triggers 2 DMs + 1 Group
    await apiReq(srv2.baseUrl, '/api/team/reminders/config', {
      method: 'PUT',
      cookie: owner2.cookie,
      body: { zaloDmEnabled: true, zaloGroupEnabled: true, zaloGroupId: '6977267660335643243' },
    });
    const countBeforeSingle = webhook.received.length;
    const singleWhileGroupOn = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { channels: ['zalo'], memberId: memberAn.id, force: true },
    });
    assert.equal(singleWhileGroupOn.status, 200);
    assert.equal(singleWhileGroupOn.json.summary.sent, 1);
    assert.equal(webhook.received.length, countBeforeSingle + 1);
    assert.equal(webhook.received[webhook.received.length - 1].body.event, 'deadline_reminder');

    const countBeforeBoth = webhook.received.length;
    const bulkBoth = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { channels: ['zalo'], force: true },
    });
    assert.equal(bulkBoth.status, 200);
    assert.equal(bulkBoth.json.summary.sent, 3, '2 DMs + 1 Group = 3 sends');
    assert.equal(webhook.received.length, countBeforeBoth + 3);

    // Group disabled guard & empty prefix guard
    await apiReq(srv2.baseUrl, '/api/team/reminders/config', {
      method: 'PUT',
      cookie: owner2.cookie,
      body: { zaloGroupEnabled: false },
    });
    const groupDisabledSend = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { channels: ['zalo'], memberId: '__group__', force: true },
    });
    assert.equal(groupDisabledSend.status, 200);
    assert.equal(groupDisabledSend.json.summary.failed, 1);
    assert.equal(webhook.received.length, countBeforeBoth + 3);

    await apiReq(srv2.baseUrl, '/api/team/reminders/config', {
      method: 'PUT',
      cookie: owner2.cookie,
      body: { zaloGroupEnabled: true, zaloGroupId: 'group:' },
    });
    const emptyPrefixSend = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { target: 'group', force: true },
    });
    assert.equal(emptyPrefixSend.status, 200);
    assert.equal(emptyPrefixSend.json.summary.failed, 1);
    assert.equal(webhook.received.length, countBeforeBoth + 3);

    // Double-prefixed group:group:<id> normalizes cleanly to single group:<id>
    await apiReq(srv2.baseUrl, '/api/team/reminders/config', {
      method: 'PUT',
      cookie: owner2.cookie,
      body: { zaloDmEnabled: false, zaloGroupEnabled: true, zaloGroupId: 'group:GROUP:6977267660335643243' },
    });
    const doublePrefixSend = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { target: 'group', force: true },
    });
    assert.equal(doublePrefixSend.status, 200);
    assert.equal(doublePrefixSend.json.summary.sent, 1);
    assert.equal(
      webhook.received[webhook.received.length - 1].body.member.zaloUserId,
      'group:6977267660335643243',
      'Repeated group: prefixes must collapse to a single group:<id>'
    );

    // Single-member Zalo send when zaloDmEnabled=false returns explicit failed error (not empty results)
    const dmOffSingle = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { channels: ['zalo'], memberId: memberAn.id, force: true },
    });
    assert.equal(dmOffSingle.status, 200);
    assert.equal(dmOffSingle.json.summary.failed, 1);
    assert.equal(dmOffSingle.json.results.length, 1);
    assert.ok(dmOffSingle.json.results[0].error.includes('Inbox riêng'));

    // target: 'group' with channels: ['gmail'] returns explicit Zalo-only error
    const groupGmailOnly = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { target: 'group', channels: ['gmail'], force: true },
    });
    assert.equal(groupGmailOnly.status, 200);
    assert.equal(groupGmailOnly.json.summary.failed, 1);
    assert.ok(groupGmailOnly.json.results[0].error.includes('Zalo'));

    // Zalo OA mode rejects group send with clear message
    await apiReq(srv2.baseUrl, '/api/team/reminders/config', {
      method: 'PUT',
      cookie: owner2.cookie,
      body: { zaloMode: 'oa' },
    });
    const groupOaFail = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { target: 'group', force: true },
    });
    assert.equal(groupOaFail.status, 200);
    assert.equal(groupOaFail.json.summary.failed, 1);
    assert.ok(groupOaFail.json.results[0].error.includes('Zalo OA'));

    // Verify group:-prefixed (case-insensitive) or empty zaloUserId is excluded from mentions,
    // and verify exact UTF-16 pos/len offsets across surrogate-pair emojis (🚀) and untagged members
    const memberThird = initCfg.json.members.find(
      (m) => m.id !== memberAn.id && m.id !== memberNhan.id
    );
    const memberFourth = initCfg.json.members.find(
      (m) => m.id !== memberAn.id && m.id !== memberNhan.id && m.id !== memberThird?.id
    );
    assert.ok(memberThird && memberFourth, 'Third and fourth seeded members must exist for mention exclusion test');
    await createTask({
      title: '🚀 Test phóng cơ cấu Intake',
      description: 'Task có surrogate-pair emoji để kiểm tra UTF-16 offset',
      department: 'tech',
      assigneeKeys: [memberAn.id],
      dueDate: getTodayIsoVn(-1),
      priority: 'high',
    });
    await createTask({
      title: 'Chuẩn bị tài liệu Outreach',
      description: 'Soạn slide giới thiệu đội',
      department: 'non-tech',
      assigneeKeys: [memberThird.id],
      dueDate: getTodayIsoVn(1),
      priority: 'medium',
    });
    await createTask({
      title: 'Chụp ảnh workshop cuối tuần',
      description: 'Task cho thành viên chưa có Zalo ID',
      department: 'non-tech',
      assigneeKeys: [memberFourth.id],
      dueDate: getTodayIsoVn(2),
      priority: 'low',
    });
    await apiReq(srv2.baseUrl, '/api/team/reminders/config', {
      method: 'PUT',
      cookie: owner2.cookie,
      body: {
        zaloMode: 'webhook',
        zaloWebhookUrl: webhook.url,
        zaloGroupEnabled: true,
        zaloGroupId: '6977267660335643243',
        zaloUserIdByMemberId: {
          [memberAn.id]: 'zalo_uid_an_001',
          [memberNhan.id]: '  GROUP:999888777  ',
          [memberThird.id]: 'zalo_uid_third_003',
        },
      },
    });
    const prevFiltered = await apiReq(srv2.baseUrl, '/api/team/reminders/preview', {
      cookie: owner2.cookie,
    });
    assert.equal(prevFiltered.status, 200);
    assert.equal(prevFiltered.json.groupPreview.memberCount, 4);
    assert.equal(
      prevFiltered.json.groupPreview.mentions.length,
      2,
      'Only members with valid personal Zalo IDs (non-empty, non-group:) may be in mentions'
    );
    for (const m of prevFiltered.json.groupPreview.mentions) {
      assert.notEqual(m.uid, 'GROUP:999888777');
      assert.equal(
        prevFiltered.json.groupPreview.messageText.slice(m.pos, m.pos + m.len),
        `@${m.displayName}`,
        `UTF-16 mention slice across emoji must exactly match @${m.displayName}`
      );
      assert.equal(m.len, `@${m.displayName}`.length);
    }
    assert.ok(
      prevFiltered.json.groupPreview.mentions.some((m) => m.uid === 'zalo_uid_third_003'),
      'Third member appearing after emoji + untagged member must have exact mention'
    );
    assert.ok(
      prevFiltered.json.groupPreview.messageText.includes(`@${memberNhan.displayName}`),
      'Member with group: ID must still appear as @Name in text'
    );
    assert.ok(
      prevFiltered.json.groupPreview.messageText.includes(`@${memberFourth.displayName}`),
      'Member without Zalo ID must still appear as @Name in text'
    );

    const filteredGroupSend = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { target: 'group', force: true },
    });
    assert.equal(filteredGroupSend.status, 200);
    assert.equal(filteredGroupSend.json.summary.sent, 1);
    const filteredHook = webhook.received[webhook.received.length - 1];
    assert.equal(filteredHook.body.mentions.length, 2);
    for (const m of filteredHook.body.mentions) {
      const expectedName = m.uid === 'zalo_uid_an_001' ? memberAn.displayName : memberThird.displayName;
      assert.equal(
        filteredHook.body.messageText.slice(m.pos, m.pos + m.len),
        `@${expectedName}`,
        `Webhook UTF-16 mention slice must exactly match @${expectedName}`
      );
    }

    console.log('   ✓ Zalo Group ID normalization, DM/Group toggles, @mentions filtering, dedup, and guards passed.');

    // -------------------------------------------------------------------------
    // Custom edited messageText + live @mentions recomputation E2E tests
    const badCustomRes = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { target: 'group', customMessageText: 12345, force: true },
    });
    assert.equal(badCustomRes.status, 400, 'Non-string customMessageText must return 400');

    // Note: At this point memberAn has zalo_uid_an_001, memberNhan has GROUP:999888777,
    // memberThird has zalo_uid_third_003, memberFourth has no Zalo ID.
    // Also include boundary collision traps: "@<An>h" and "contact@<An>.vn" must NOT match!
    const customGroupBody = `  🚀🔥 Thông báo nhanh từ Mentor:\n• Nhắc @${memberAn.displayName} hoàn thành mạch (không tag @${memberAn.displayName}h hay contact@${memberAn.displayName}.vn).\n• Nhắc @${memberNhan.displayName} (group ID — không tag) và @${memberFourth.displayName} (chưa có ID).\n• Nhắc @${memberThird.displayName} chuẩn bị slide, và ping lại @${memberAn.displayName} lần 2!  `;
    const customGroupSend = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: {
        channels: ['zalo'],
        memberId: '__group__',
        force: true,
        customMessageText: customGroupBody,
      },
    });
    assert.equal(customGroupSend.status, 200);
    assert.equal(customGroupSend.json.summary.sent, 1);
    const customGroupHook = webhook.received[webhook.received.length - 1];
    assert.equal(customGroupHook.body.event, 'deadline_reminder_group');
    assert.equal(
      customGroupHook.body.messageText,
      customGroupBody.trim(),
      'Group webhook must receive trimmed customMessageText'
    );
    // 2 occurrences of memberAn + 1 occurrence of memberThird = 3 mentions (sorted by pos)
    assert.equal(
      customGroupHook.body.mentions.length,
      3,
      'Custom group text must recompute all valid personal @mentions and exclude group:/empty IDs'
    );
    for (let i = 0; i < customGroupHook.body.mentions.length; i += 1) {
      const m = customGroupHook.body.mentions[i];
      if (i > 0) {
        assert.ok(
          m.pos >= customGroupHook.body.mentions[i - 1].pos + customGroupHook.body.mentions[i - 1].len,
          'Recomputed mentions must be sorted ascending and non-overlapping'
        );
      }
      const expectedName =
        m.uid === 'zalo_uid_an_001' ? memberAn.displayName : memberThird.displayName;
      assert.equal(
        customGroupHook.body.messageText.slice(m.pos, m.pos + m.len),
        `@${expectedName}`,
        `Recomputed mention slice at pos=${m.pos} len=${m.len} must exactly match @${expectedName}`
      );
    }

    // Verify customMessageText > 4000 chars is truncated safely without splitting a UTF-16 surrogate pair
    const oversizedCustom = `${'A'.repeat(3999)}🚀`;
    const oversizedRes = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { target: 'group', force: true, customMessageText: oversizedCustom },
    });
    assert.equal(oversizedRes.status, 200);
    assert.equal(oversizedRes.json.summary.sent, 1);
    const truncatedMsg = webhook.received[webhook.received.length - 1].body.messageText;
    assert.equal(
      truncatedMsg.length,
      3999,
      'customMessageText truncation at 4000 must drop a split high surrogate instead of emitting invalid UTF-16'
    );
    const lastUnit = truncatedMsg.charCodeAt(truncatedMsg.length - 1);
    assert.ok(
      lastUnit < 0xd800 || lastUnit > 0xdbff,
      'Truncated customMessageText must never end with a lone high surrogate'
    );

    // Individual member customMessageText (Zalo DM) + force:false custom dedup isolation
    await apiReq(srv2.baseUrl, '/api/team/reminders/config', {
      method: 'PUT',
      cookie: owner2.cookie,
      body: { zaloDmEnabled: true },
    });
    const customDmText = 'Chào An, nhớ kiểm tra lại cảm biến trước 18h hôm nay nhé!';
    const customDmSend = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: {
        channels: ['zalo'],
        memberId: memberAn.id,
        force: false,
        customMessageText: `  ${customDmText}  `,
      },
    });
    assert.equal(customDmSend.status, 200);
    assert.equal(
      customDmSend.json.summary.sent,
      1,
      'Distinct custom DM with force:false must NOT be skipped by earlier default DM log'
    );
    const customDmHook = webhook.received[webhook.received.length - 1];
    assert.equal(customDmHook.body.event, 'deadline_reminder');
    assert.equal(customDmHook.body.member.id, memberAn.id);
    assert.equal(
      customDmHook.body.messageText,
      customDmText,
      'Individual Zalo DM webhook must receive trimmed customMessageText'
    );
    const customDmDedup = await apiReq(srv2.baseUrl, '/api/team/reminders/send', {
      method: 'POST',
      cookie: owner2.cookie,
      body: {
        channels: ['zalo'],
        memberId: memberAn.id,
        force: false,
        customMessageText: customDmText,
      },
    });
    assert.equal(customDmDedup.status, 200);
    assert.equal(
      customDmDedup.json.summary.skipped,
      1,
      'Identical custom DM sent twice on same day with force:false must dedup'
    );
    console.log('   ✓ Custom edited messageText (Group + boundary-safe @mentions, UTF-16-safe 4000 cap, Individual DM dedup) passed.');

    // -------------------------------------------------------------------------
    // Auto Google Form Feedback web link E2E test
    const FEEDBACK_FORM_URL =
      'https://docs.google.com/forms/d/1ZIQxk-XdUgD0RLunAlmb5Kc6YPWnbGu_UFJ1hgSHu_E/viewform';
    await createTask({
      title: 'Feedback web đội tuyển F3DN',
      description: 'Mỗi thành viên điền form góp ý giao diện website',
      department: 'all',
      assigneeKeys: [memberAn.id, memberNhan.id],
      dueDate: getTodayIsoVn(0),
      priority: 'medium',
    });

    const prevFeedback = await apiReq(srv2.baseUrl, '/api/team/reminders/preview', {
      cookie: owner2.cookie,
    });
    assert.equal(prevFeedback.status, 200);
    const anFbDigest = prevFeedback.json.digests.find((d) => d.member.id === memberAn.id);
    const fbTaskItem = anFbDigest?.items.find((i) => i.title.includes('Feedback web'));
    assert.ok(fbTaskItem, 'Feedback web task must be present in member digest');
    assert.equal(
      fbTaskItem.docUrl,
      FEEDBACK_FORM_URL,
      'Feedback web task must automatically get the public Google Form docUrl'
    );
    const expectedFooterLine = `📝 Form Feedback web: ${FEEDBACK_FORM_URL}`;
    assert.ok(
      anFbDigest.messageText.includes(expectedFooterLine),
      'Member reminder messageText must include Feedback web form link in footer'
    );
    const groupFbText = prevFeedback.json.groupPreview.messageText;
    const occurrences = groupFbText.split(FEEDBACK_FORM_URL).length - 1;
    assert.equal(
      occurrences,
      1,
      'Group reminder messageText must include Feedback web form link exactly ONCE in footer'
    );
    assert.ok(
      groupFbText.includes(expectedFooterLine),
      'Group reminder footer must contain formatted Feedback web form line'
    );
    console.log('   ✓ Auto Feedback web Google Form docUrl & deduplicated footer link passed.');

    // -------------------------------------------------------------------------
    // Zalo Directory (GET /api/team/reminders/zalo-directory) & Direct Message (POST /api/team/reminders/zalo-direct)
    await apiReq(srv2.baseUrl, '/api/team/reminders/config', {
      method: 'PUT',
      cookie: owner2.cookie,
      body: { zaloMode: 'oa' },
    });
    const dirOaErr = await apiReq(srv2.baseUrl, '/api/team/reminders/zalo-directory', {
      cookie: owner2.cookie,
    });
    assert.equal(dirOaErr.status, 400, 'zalo-directory in OA mode must return 400');

    const directOaErr = await apiReq(srv2.baseUrl, '/api/team/reminders/zalo-direct', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { targetId: '100001', messageText: 'Hello' },
    });
    assert.equal(directOaErr.status, 400, 'zalo-direct in OA mode must return 400');

    // Switch back to webhook mode and test 503 QR-not-logged-in handling
    await apiReq(srv2.baseUrl, '/api/team/reminders/config', {
      method: 'PUT',
      cookie: owner2.cookie,
      body: {
        zaloMode: 'webhook',
        zaloWebhookUrl: webhook.url,
        zaloWebhookSecret: 'hook-secret-25152',
      },
    });
    webhook.setDirectoryStatus(503);
    const dir503 = await apiReq(srv2.baseUrl, '/api/team/reminders/zalo-directory', {
      cookie: owner2.cookie,
    });
    assert.equal(dir503.status, 503, 'Bridge 503 must propagate as 503 with QR guidance');
    assert.ok(dir503.json.error.includes('503'));

    // Test HTTP 200 with { ok: false } from bridge must NOT be treated as success
    webhook.setDirectoryStatus(200);
    webhook.setDirectoryForceOkFalse(true);
    const dirSoftErr = await apiReq(srv2.baseUrl, '/api/team/reminders/zalo-directory', {
      cookie: owner2.cookie,
    });
    assert.equal(dirSoftErr.status, 502, 'Bridge 200 { ok: false } must return 502');
    assert.equal(dirSoftErr.json.code, 'BRIDGE_REPORTED_ERROR');
    webhook.setDirectoryForceOkFalse(false);

    // Test happy path directory fetch + canonical group:<id> normalization + deduplication + X-Webhook-Secret
    const dirOk = await apiReq(srv2.baseUrl, '/api/team/reminders/zalo-directory', {
      cookie: owner2.cookie,
    });
    assert.equal(dirOk.status, 200);
    assert.equal(dirOk.json.ok, true);
    assert.equal(dirOk.json.friends.length, 2);
    assert.equal(dirOk.json.groups.length, 2, 'Duplicate bare vs prefixed groupId must be deduplicated');
    assert.equal(
      dirOk.json.groups[0].groupId,
      'group:6977267660335643243',
      'Prefixed groupId from zalo-bridge must stay single-prefixed group:<id>'
    );
    assert.equal(
      dirOk.json.groups[1].groupId,
      'group:111222333',
      'Bare numeric groupId must be normalized to group:<id>'
    );
    assert.equal(
      webhook.directoryHits[webhook.directoryHits.length - 1].secret,
      'hook-secret-25152',
      'zalo-directory must forward X-Webhook-Secret'
    );

    // Test validation errors on zalo-direct
    for (const badTarget of ['', '   ', 'abc123', 'group:', 'group:not-a-number']) {
      const badTargetRes = await apiReq(srv2.baseUrl, '/api/team/reminders/zalo-direct', {
        method: 'POST',
        cookie: owner2.cookie,
        body: { targetId: badTarget, messageText: 'Hi' },
      });
      assert.equal(
        badTargetRes.status,
        400,
        `Invalid targetId "${badTarget}" must return 400, got ${badTargetRes.status}`
      );
    }
    const emptyDirectMsg = await apiReq(srv2.baseUrl, '/api/team/reminders/zalo-direct', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { targetId: '100001', messageText: '   ' },
    });
    assert.equal(emptyDirectMsg.status, 400, 'Empty messageText must return 400');

    const badExtraMentions = await apiReq(srv2.baseUrl, '/api/team/reminders/zalo-direct', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { targetId: 'group:6977267660335643243', messageText: 'Hi', extraMentions: 'bad' },
    });
    assert.equal(badExtraMentions.status, 400, 'Non-array extraMentions must return 400');

    // Direct DM to numeric userId
    const directDmRes = await apiReq(srv2.baseUrl, '/api/team/reminders/zalo-direct', {
      method: 'POST',
      cookie: owner2.cookie,
      body: {
        targetId: '100001',
        targetName: 'Nguyễn Thành An',
        messageText: 'Nhắn trực tiếp kiểm tra robot trước giờ tập nhé!',
      },
    });
    assert.equal(directDmRes.status, 200);
    assert.equal(directDmRes.json.ok, true);
    assert.equal(directDmRes.json.sent, true);
    assert.equal(directDmRes.json.isGroup, false);
    assert.equal(directDmRes.json.mentionsCount, 0);
    assert.ok(Array.isArray(directDmRes.json.logs) && directDmRes.json.logs.length > 0);
    assert.equal(directDmRes.json.logs[0].status, 'sent');
    assert.equal(directDmRes.json.logs[0].channel, 'zalo');
    assert.equal(directDmRes.json.logs[0].memberName, 'Nguyễn Thành An');
    const dmHook = webhook.received[webhook.received.length - 1];
    assert.equal(dmHook.body.event, 'direct_message');
    assert.equal(dmHook.body.member.id, 'direct');
    assert.equal(dmHook.body.member.zaloUserId, '100001');
    assert.deepEqual(dmHook.body.mentions, []);

    // Direct Group send combining FTC allowedMembers + extraMentions from Zalo directory + emoji
    const directGroupMsg = `🚀 Nhắc @${memberAn.displayName} và @Bạn Ngoài FTC họp lúc 19h nhé!`;
    const directGroupRes = await apiReq(srv2.baseUrl, '/api/team/reminders/zalo-direct', {
      method: 'POST',
      cookie: owner2.cookie,
      body: {
        targetId: 'GROUP:6977267660335643243',
        targetName: 'FTC #25152 Official',
        messageText: directGroupMsg,
        extraMentions: [{ uid: '200002', displayName: 'Bạn Ngoài FTC' }],
      },
    });
    assert.equal(directGroupRes.status, 200);
    assert.equal(directGroupRes.json.sent, true);
    assert.equal(directGroupRes.json.isGroup, true);
    assert.equal(directGroupRes.json.targetId, 'group:6977267660335643243');
    assert.equal(directGroupRes.json.mentionsCount, 2, 'Must tag both FTC member and extraMentions friend');
    const directGroupHook = webhook.received[webhook.received.length - 1];
    assert.equal(directGroupHook.body.event, 'direct_message');
    assert.equal(directGroupHook.body.member.zaloUserId, 'group:6977267660335643243');
    assert.equal(directGroupHook.body.mentions.length, 2);
    for (const m of directGroupHook.body.mentions) {
      const expectedName = m.uid === 'zalo_uid_an_001' ? memberAn.displayName : 'Bạn Ngoài FTC';
      assert.equal(
        directGroupHook.body.messageText.slice(m.pos, m.pos + m.len),
        `@${expectedName}`,
        `Direct group mention slice must match @${expectedName}`
      );
    }

    // Direct message HTTP 200 { ok: false } and 401 auth failure must fail & log as failed
    webhook.setPostForceOkFalse(true);
    const directSoftFail = await apiReq(srv2.baseUrl, '/api/team/reminders/zalo-direct', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { targetId: '100001', targetName: 'Soft Fail Test', messageText: 'Hi' },
    });
    assert.equal(directSoftFail.status, 502);
    assert.equal(directSoftFail.json.sent, false);
    assert.equal(directSoftFail.json.code, 'BRIDGE_REPORTED_ERROR');
    assert.equal(directSoftFail.json.logs[0].status, 'failed');
    webhook.setPostForceOkFalse(false);

    webhook.setPostStatus(401);
    const directAuthFail = await apiReq(srv2.baseUrl, '/api/team/reminders/zalo-direct', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { targetId: '100001', targetName: 'Auth Fail Test', messageText: 'Hi' },
    });
    assert.equal(directAuthFail.status, 502);
    assert.equal(directAuthFail.json.code, 'BRIDGE_AUTH_FAILED');
    assert.equal(directAuthFail.json.logs[0].status, 'failed');
    webhook.setPostStatus(200);

    // Direct message UTF-16 safe truncation at 4000 chars
    const directOversized = await apiReq(srv2.baseUrl, '/api/team/reminders/zalo-direct', {
      method: 'POST',
      cookie: owner2.cookie,
      body: {
        targetId: '100001',
        messageText: `${'B'.repeat(3999)}🚀`,
      },
    });
    assert.equal(directOversized.status, 200);
    const directTruncated = webhook.received[webhook.received.length - 1].body.messageText;
    assert.equal(directTruncated.length, 3999);

    // SSRF redirect refusal on both zalo-directory and zalo-direct (+ failed log recorded)
    await apiReq(srv2.baseUrl, '/api/team/reminders/config', {
      method: 'PUT',
      cookie: owner2.cookie,
      body: { zaloMode: 'webhook', zaloWebhookUrl: webhook.redirectTrapUrl },
    });
    const dirRedirect = await apiReq(srv2.baseUrl, '/api/team/reminders/zalo-directory', {
      cookie: owner2.cookie,
    });
    assert.equal(dirRedirect.status, 502, 'zalo-directory must refuse 3xx redirects');

    const directRedirect = await apiReq(srv2.baseUrl, '/api/team/reminders/zalo-direct', {
      method: 'POST',
      cookie: owner2.cookie,
      body: { targetId: '100001', targetName: 'Redirect Test', messageText: 'Should fail' },
    });
    assert.equal(directRedirect.status, 502, 'zalo-direct must refuse 3xx redirects');
    assert.equal(directRedirect.json.sent, false);
    assert.equal(directRedirect.json.logs[0].status, 'failed', 'Failed direct send must be logged');
    assert.equal(directRedirect.json.logs[0].memberName, 'Redirect Test');
    assert.equal(webhook.getRedirectHits(), 0, 'Neither directory nor direct send may follow 3xx redirects');

    console.log('   ✓ Zalo Directory (/zalo-directory) & Direct Messenger (/zalo-direct + extraMentions + logging + SSRF) passed.');

    console.log('\nALL REMINDER BOT E2E TESTS PASSED (0 ERRORS)!');
  } finally {
    if (srv1) await srv1.stop();
    if (srv2) await srv2.stop();
    await webhook.stop();
    await fs.rm(tmpDir1, { recursive: true, force: true }).catch(() => {});
    await fs.rm(tmpDir2, { recursive: true, force: true }).catch(() => {});
  }
}

runTests().catch((err) => {
  console.error('\nE2E TEST FAILED:', err);
  process.exit(1);
});
