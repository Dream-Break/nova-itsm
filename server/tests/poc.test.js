const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const TEST_PORT = 3399;
const BASE = `http://127.0.0.1:${TEST_PORT}`;
const TMP_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-itsm-poc-test-'));

let serverProc;
let adminToken;
let empToken;

async function api(urlPath, { method = 'GET', token, body, headers = {} } = {}) {
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test.before(async () => {
  serverProc = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'index.js')], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      DATA_DIR: path.join(TMP_ROOT, 'data'),
      UPLOADS_DIR: path.join(TMP_ROOT, 'uploads'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let logs = '';
  serverProc.stdout.on('data', (d) => { logs += d.toString(); });
  serverProc.stderr.on('data', (d) => { logs += d.toString(); });

  for (let i = 0; i < 160; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Test server failed to start:\n${logs}`);
});

test.after(async () => {
  if (serverProc && !serverProc.killed) serverProc.kill();
  await new Promise((r) => setTimeout(r, 400));
  try { fs.rmSync(TMP_ROOT, { recursive: true, force: true }); } catch {}
});

test('1. Auth login & decoupled Console / Portal dashboards', async () => {
  const r1 = await api('/api/auth/login', { method: 'POST', body: { username: 'admin', password: '123456' } });
  assert.equal(r1.status, 200);
  adminToken = r1.data.token;

  const r2 = await api('/api/auth/login', { method: 'POST', body: { username: 'emp1', password: '123456' } });
  assert.equal(r2.status, 200);
  empToken = r2.data.token;

  const consoleDash = await api('/api/dashboard/console', { token: adminToken });
  assert.equal(consoleDash.status, 200);
  assert.ok(consoleDash.data.stats.activeIncidents >= 1);

  const portalDash = await api('/api/dashboard/portal', { token: empToken });
  assert.equal(portalDash.status, 200);
  assert.ok(Array.isArray(portalDash.data.myRecentTickets));
});

test('2. End-to-end Incident lifecycle (Portal submit -> Console process -> Pending SLA pause -> Resolve -> CSAT)', async () => {
  const created = await api('/api/incidents', {
    method: 'POST',
    token: empToken,
    body: { title: 'PoC VPN 认证失败', description: '提示 MFA 校验超时', impact: 'medium', urgency: 'high', source: 'portal' },
  });
  assert.equal(created.status, 201);
  const incId = created.data.incident.id;
  assert.equal(created.data.incident.priority, 'P2');

  const start = await api(`/api/incidents/${incId}/transition`, {
    method: 'POST',
    token: adminToken,
    body: { toStatus: 'in_progress' },
  });
  assert.equal(start.status, 200);

  const hold = await api(`/api/incidents/${incId}/transition`, {
    method: 'POST',
    token: adminToken,
    body: { toStatus: 'pending', pending_reason: 'awaiting_customer' },
  });
  assert.equal(hold.status, 200);
  assert.ok(hold.data.incident.sla_paused_at);

  const resolved = await api(`/api/incidents/${incId}/transition`, {
    method: 'POST',
    token: adminToken,
    body: {
      toStatus: 'resolved',
      resolution_code: 'fixed_permanently',
      resolution_notes: '已同步 MFA 时间源',
      custom_fields: { root_cause_category: '网络/链路抖动' },
    },
  });
  assert.equal(resolved.status, 200);

  const csat = await api(`/api/incidents/${incId}/csat`, {
    method: 'POST',
    token: empToken,
    body: { score: 5, comment: '处理迅速' },
  });
  assert.equal(csat.status, 200);
});

test('3. AI Git Sandbox: create worktree, apply AI config, isolated preview proxy, hot merge & rollback', async () => {
  const sbx = await api('/api/ai-sandbox/sessions', {
    method: 'POST',
    token: adminToken,
    body: { title: 'PoC 主题与扩展字段演练' },
  });
  assert.equal(sbx.status, 201);
  const sid = sbx.data.session.id;

  const chat = await api(`/api/ai-sandbox/sessions/${sid}/chat`, {
    method: 'POST',
    token: adminToken,
    body: { instruction: '把主题主色改成翡翠绿，并给事件表单加一个「应急联系人」必填字段并在列表页展示', forceDemo: true },
  });
  assert.equal(chat.status, 200);
  assert.ok(chat.data.diff.files.some((f) => f.path === 'config/theme.json'));
  assert.ok(chat.data.diff.files.some((f) => f.path === 'config/incident.schema.json'));

  // Isolated sandbox returns new theme while production remains unchanged
  const sbxBundle = await api('/api/extensions/bundle', { headers: { 'X-Sandbox-Session': sid } });
  const prodBefore = await api('/api/extensions/bundle');
  assert.equal(sbxBundle.data.theme.primaryColor, '#059669');
  assert.notEqual(prodBefore.data.theme.primaryColor, '#059669');

  // Merge -> production hot-reloads immediately without restart
  const merged = await api(`/api/ai-sandbox/sessions/${sid}/merge`, {
    method: 'POST',
    token: adminToken,
    body: { title: '发布翡翠绿主题与应急联系人字段' },
  });
  assert.equal(merged.status, 200);

  const prodAfter = await api('/api/extensions/bundle');
  assert.equal(prodAfter.data.theme.primaryColor, '#059669');

  // Rollback to initial baseline commit
  const hist = await api('/api/ai-sandbox/history', { token: adminToken });
  const baseCommit = hist.data.commits[hist.data.commits.length - 1].hash;
  const rb = await api('/api/ai-sandbox/rollback', {
    method: 'POST',
    token: adminToken,
    body: { commitHash: baseCommit },
  });
  assert.equal(rb.status, 200);

  const prodRolledBack = await api('/api/extensions/bundle');
  assert.notEqual(prodRolledBack.data.theme.primaryColor, '#059669');
});
