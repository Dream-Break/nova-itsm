const express = require('express');
const { queryAll, queryOne } = require('../db');
const { requireAuth, hasPermission } = require('../middleware/auth');
const { evaluateSlaStatus } = require('../services/slaEngine');
const { loadExtensions } = require('../services/extensionLoader');

const router = express.Router();

router.get('/console', requireAuth, (req, res) => {
  if (!hasPermission(req.user, 'console:access')) {
    return res.status(403).json({ error: '无权访问运维工作台首页' });
  }
  const tenantId = req.user.tenant_id || 'default';
  const ext = loadExtensions();
  const warnPct = Number(ext.workflowRules?.slaWarningThresholdPercent || 80);

  const openIncidents = queryAll(
    `SELECT i.*, u.full_name AS requester_name, a.full_name AS assignee_name,
            sg.name AS support_group_name, c.name AS category_name
     FROM incidents i
     LEFT JOIN users u ON u.id = i.requester_id
     LEFT JOIN users a ON a.id = i.assignee_id
     LEFT JOIN support_groups sg ON sg.id = i.support_group_id
     LEFT JOIN categories c ON c.id = i.category_id
     WHERE i.tenant_id = ? AND i.status NOT IN ('closed', 'cancelled')
     ORDER BY CASE i.priority WHEN 'P1' THEN 1 WHEN 'P2' THEN 2 WHEN 'P3' THEN 3 ELSE 4 END, i.created_at DESC`,
    tenantId
  );

  let slaBreachedCount = 0;
  let slaAtRiskCount = 0;
  const slaAlerts = [];

  for (const inc of openIncidents) {
    if (inc.status === 'resolved') continue;
    const resSla = evaluateSlaStatus(inc.sla_resolution_due, inc.created_at, {
      pausedAt: inc.sla_paused_at,
      warningPct: warnPct,
    });
    inc.slaState = resSla;
    if (resSla.state === 'breached' || inc.sla_resolution_breached) {
      slaBreachedCount += 1;
      slaAlerts.push({ ...inc, slaState: { ...resSla, state: 'breached' } });
    } else if (resSla.state === 'warning') {
      slaAtRiskCount += 1;
      slaAlerts.push(inc);
    }
  }

  const activeIncidents = openIncidents.filter((i) => i.status !== 'resolved');
  const myIncidents = activeIncidents.filter((i) => Number(i.assignee_id) === Number(req.user.id));
  const myGroupIds = new Set(req.user.supportGroupIds || []);
  const groupUnassigned = activeIncidents.filter(
    (i) => !i.assignee_id && (!i.support_group_id || myGroupIds.size === 0 || myGroupIds.has(Number(i.support_group_id)))
  );

  const priorityDist = ['P1', 'P2', 'P3', 'P4'].map((p) => ({
    priority: p,
    count: activeIncidents.filter((i) => i.priority === p).length,
  }));

  const statusDist = ['new', 'assigned', 'in_progress', 'pending', 'resolved'].map((st) => ({
    status: st,
    count: openIncidents.filter((i) => i.status === st).length,
  }));

  const csatRow = queryOne(
    `SELECT AVG(csat_score) AS avg_score, COUNT(csat_score) AS cnt
     FROM incidents WHERE tenant_id = ? AND csat_score IS NOT NULL`,
    tenantId
  );

  res.json({
    stats: {
      activeIncidents: activeIncidents.length,
      p1p2Active: activeIncidents.filter((i) => i.priority === 'P1' || i.priority === 'P2').length,
      myIncidentsCount: myIncidents.length,
      groupUnassignedCount: groupUnassigned.length,
      slaBreachedCount,
      slaAtRiskCount,
      csatAvg: csatRow?.avg_score ? Number(csatRow.avg_score).toFixed(1) : '5.0',
      csatCount: Number(csatRow?.cnt || 0),
    },
    priorityDist,
    statusDist,
    queues: {
      myIncidents: myIncidents.slice(0, 8),
      groupUnassigned: groupUnassigned.slice(0, 8),
      slaAlerts: slaAlerts.slice(0, 8),
    },
  });
});

router.get('/portal', requireAuth, (req, res) => {
  const tenantId = req.user.tenant_id || 'default';
  const myIncidents = queryAll(
    `SELECT id, ticket_no, title, status, priority, created_at, updated_at, 'incident' AS ticket_type
     FROM incidents WHERE tenant_id = ? AND requester_id = ?
     ORDER BY updated_at DESC LIMIT 8`,
    tenantId,
    req.user.id
  );

  const activeTicketsCount = myIncidents.filter((i) => !['closed', 'cancelled'].includes(i.status)).length;

  res.json({
    summary: {
      activeTicketsCount,
      myIncidentsCount: myIncidents.length,
    },
    myRecentTickets: myIncidents,
  });
});

module.exports = router;
