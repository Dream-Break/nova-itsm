const express = require('express');
const { queryAll, queryOne, execute, nowIso } = require('../db');
const { requireAuth, requirePermission } = require('../middleware/auth');
const { recordAudit } = require('../middleware/audit');
const { encryptText, decryptText, maskSecret } = require('../utils/crypto');

const router = express.Router();

// Lightweight Incident KPI summary for Console Dashboard SLA Donut
router.get('/reports/overview', requireAuth, requirePermission('report:read'), (req, res) => {
  const tenantId = req.user.tenant_id || 'default';
  const incidents = queryAll('SELECT * FROM incidents WHERE tenant_id = ?', tenantId);
  const totalInc = incidents.length;
  const resolvedInc = incidents.filter((i) => ['resolved', 'closed'].includes(i.status));
  const breachedInc = incidents.filter((i) => i.sla_resolution_breached === 1);
  const slaComplianceRate = totalInc > 0 ? Math.round(((totalInc - breachedInc.length) / totalInc) * 100) : 100;

  let avgResolutionHours = 0;
  const durations = resolvedInc
    .filter((i) => i.resolved_at && i.created_at)
    .map((i) => (new Date(i.resolved_at).getTime() - new Date(i.created_at).getTime()) / 3600000);
  if (durations.length > 0) {
    avgResolutionHours = Number((durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(1));
  }

  res.json({
    kpi: {
      totalIncidents: totalInc,
      resolvedIncidents: resolvedInc.length,
      slaComplianceRate,
      avgResolutionHours,
    },
  });
});

// LLM Model Management (for AI Config Sandbox)
router.use(requireAuth, requirePermission('admin:manage'));

router.get('/llm-models', (req, res) => {
  const rows = queryAll('SELECT * FROM llm_models ORDER BY is_default DESC, id ASC');
  res.json({
    models: rows.map((m) => ({
      ...m,
      api_key_enc: undefined,
      hasApiKey: Boolean(m.api_key_enc),
      apiKeyMasked: m.api_key_enc ? maskSecret(decryptText(m.api_key_enc)) : '',
    })),
  });
});

router.post('/llm-models', (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.base_url || !b.model_id) {
    return res.status(400).json({ error: '请填写模型名称、Base URL 与 Model ID' });
  }
  const ts = nowIso();
  if (b.is_default) {
    execute('UPDATE llm_models SET is_default = 0 WHERE tenant_id = ?', req.user.tenant_id || 'default');
  }
  const r = execute(
    `INSERT INTO llm_models (tenant_id, name, provider, base_url, api_key_enc, model_id, reasoning_effort, max_tokens, is_default, enabled, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    req.user.tenant_id || 'default',
    String(b.name).trim(),
    String(b.provider || 'openai_compatible'),
    String(b.base_url).trim().replace(/\/+$/, ''),
    b.api_key ? encryptText(String(b.api_key).trim()) : '',
    String(b.model_id).trim(),
    String(b.reasoning_effort || ''),
    Number(b.max_tokens || 16384),
    b.is_default ? 1 : 0,
    ts,
    ts
  );
  recordAudit({ req, action: 'admin.llm_create', entityType: 'llm_model', entityId: Number(r.lastInsertRowid), summary: `新增 AI 模型配置：${b.name}` });
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

router.patch('/llm-models/:id', (req, res) => {
  const id = Number(req.params.id);
  const m = queryOne('SELECT * FROM llm_models WHERE id = ?', id);
  if (!m) return res.status(404).json({ error: '模型配置不存在' });
  const b = req.body || {};
  if (b.is_default) {
    execute('UPDATE llm_models SET is_default = 0 WHERE tenant_id = ?', m.tenant_id);
  }
  const apiKeyEnc = b.api_key && !String(b.api_key).includes('****')
    ? encryptText(String(b.api_key).trim())
    : m.api_key_enc;
  execute(
    `UPDATE llm_models SET name = ?, base_url = ?, api_key_enc = ?, model_id = ?, reasoning_effort = ?, max_tokens = ?, is_default = ?, enabled = ?, updated_at = ? WHERE id = ?`,
    b.name ?? m.name,
    b.base_url ? String(b.base_url).trim().replace(/\/+$/, '') : m.base_url,
    apiKeyEnc,
    b.model_id ?? m.model_id,
    b.reasoning_effort ?? m.reasoning_effort,
    Number(b.max_tokens ?? m.max_tokens),
    b.is_default !== undefined ? (b.is_default ? 1 : 0) : m.is_default,
    b.enabled !== undefined ? (b.enabled ? 1 : 0) : m.enabled,
    nowIso(),
    id
  );
  res.json({ ok: true });
});

router.delete('/llm-models/:id', (req, res) => {
  execute('DELETE FROM llm_models WHERE id = ?', Number(req.params.id));
  res.json({ ok: true });
});

router.post('/llm-models/:id/test', async (req, res) => {
  const id = Number(req.params.id);
  const m = queryOne('SELECT * FROM llm_models WHERE id = ?', id);
  if (!m) return res.status(404).json({ error: '模型不存在' });
  const apiKey = decryptText(m.api_key_enc);
  if (!apiKey) {
    return res.status(400).json({ ok: false, error: '尚未填写 API Key，请先配置后测试' });
  }
  const url = `${m.base_url.replace(/\/+$/, '')}/chat/completions`;
  const ts = nowIso();
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: m.model_id,
        messages: [{ role: 'user', content: 'Reply OK only.' }],
        max_tokens: 16,
      }),
    });
    if (!resp.ok) {
      const txt = await resp.text();
      execute(`UPDATE llm_models SET last_test_status = 'failed', last_test_at = ? WHERE id = ?`, ts, id);
      return res.status(502).json({ ok: false, error: `HTTP ${resp.status}: ${txt.slice(0, 200)}` });
    }
    const data = await resp.json();
    const reply = data?.choices?.[0]?.message?.content || 'OK';
    execute(`UPDATE llm_models SET last_test_status = 'ok', last_test_at = ? WHERE id = ?`, ts, id);
    return res.json({ ok: true, reply });
  } catch (err) {
    execute(`UPDATE llm_models SET last_test_status = 'failed', last_test_at = ? WHERE id = ?`, ts, id);
    return res.status(502).json({ ok: false, error: err.message });
  }
});

module.exports = router;
