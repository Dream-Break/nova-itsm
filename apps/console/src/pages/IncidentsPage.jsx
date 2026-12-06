import React, { useEffect, useState } from 'react';
import { Plus, Search, Sparkles, X, RefreshCw, UserPlus } from 'lucide-react';
import { apiFetch } from '../api';
import {
  StatusBadge,
  PriorityBadge,
  PRIORITY_META,
  SlaBadge,
  AvatarChip,
  DynamicFieldsForm,
  NiceSelect,
  formatDateTime,
} from '../components/UiBits';
import { showToast } from '../components/AppDialog';

const VIEWS = [
  { id: 'all', label: '全部活跃', status: 'active' },
  { id: 'unassigned', label: '未认领队列', status: 'active' },
  { id: 'mine', label: '指派给我', status: 'active' },
  { id: 'sla_breached', label: 'SLA 违约', status: 'active', danger: true },
  { id: 'closed_all', label: '全部历史', status: 'all' },
];

export default function IncidentsPage({
  user,
  extensions,
  lookups,
  openCreateSignal = 0,
  onNavigate,
  onOpenAiForPage,
}) {
  const [view, setView] = useState('all');
  const [search, setSearch] = useState('');
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(Boolean(openCreateSignal));

  useEffect(() => {
    if (openCreateSignal > 0) setShowCreate(true);
  }, [openCreateSignal]);

  const [form, setForm] = useState({
    title: '',
    description: '',
    impact: 'medium',
    urgency: 'medium',
    category_id: '',
    support_group_id: '',
    assignee_id: '',
    requester_id: '',
    custom_fields: {},
  });
  const [createErr, setCreateErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const vObj = VIEWS.find((v) => v.id === view) || VIEWS[0];
      const qs = new URLSearchParams();
      qs.set('view', view === 'closed_all' ? 'all' : view);
      qs.set('status', vObj.status);
      if (search.trim()) qs.set('search', search.trim());
      const data = await apiFetch(`/api/incidents?${qs.toString()}`);
      setIncidents(data.incidents || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [view]);

  const matrix = extensions?.workflowRules?.priorityMatrix || {
    high: { high: 'P1', medium: 'P2', low: 'P3' },
    medium: { high: 'P2', medium: 'P3', low: 'P3' },
    low: { high: 'P3', medium: 'P4', low: 'P4' },
  };
  const computedPriority = matrix?.[form.impact]?.[form.urgency] || 'P3';

  const incidentSchema = extensions?.incidentSchema || {};
  const DEFAULT_COLUMNS = [
    { key: 'ticket_no', label: '事件单号' },
    { key: 'title', label: '摘要' },
    { key: 'priority', label: '优先级' },
    { key: 'status', label: '状态' },
    { key: 'category_name', label: '分类' },
    { key: 'support_group_name', label: '支持组' },
    { key: 'assignee_name', label: '处理人' },
    { key: 'sla_resolution_due', label: '解决 SLA' },
    { key: 'created_at', label: '创建时间' },
  ];
  const configuredColumns = (incidentSchema.listColumns || []).filter((c) => c.visible !== false);
  const listColumns = configuredColumns.length > 0 ? configuredColumns : DEFAULT_COLUMNS;
  const createCustomFields = (incidentSchema.customFields || []).filter((f) => f.section !== 'resolution');

  async function handleCreate(e) {
    e.preventDefault();
    setCreateErr('');
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/incidents', {
        method: 'POST',
        body: {
          ...form,
          category_id: form.category_id || undefined,
          support_group_id: form.support_group_id || undefined,
          assignee_id: form.assignee_id || undefined,
          requester_id: form.requester_id || undefined,
        },
      });
      setShowCreate(false);
      setForm({
        title: '', description: '', impact: 'medium', urgency: 'medium',
        category_id: '', support_group_id: '', assignee_id: '', requester_id: '', custom_fields: {},
      });
      onNavigate('incident-detail', { id: res.incident.id, ticketNo: res.incident.ticket_no });
    } catch (err) {
      setCreateErr(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function quickClaimRow(incId, e) {
    e.stopPropagation();
    await apiFetch(`/api/incidents/${incId}`, { method: 'PATCH', body: { assignee_id: user.id } });
    showToast('已认领该事件并指派给您', 'success');
    load();
  }

  function renderCell(inc, col) {
    if (col.key.startsWith('custom_fields.')) {
      const k = col.key.slice('custom_fields.'.length);
      return <span className="text-xs text-slate-600">{inc.custom_fields?.[k] || '-'}</span>;
    }
    switch (col.key) {
      case 'ticket_no':
        return <span className="font-mono text-xs font-semibold text-brand">{inc.ticket_no}</span>;
      case 'title':
        return <span className="text-[13px] font-medium text-slate-800 truncate block max-w-sm">{inc.title}</span>;
      case 'priority':
        return <PriorityBadge priority={inc.priority} />;
      case 'status':
        return <StatusBadge status={inc.status} />;
      case 'assignee_name':
        return inc.assignee_name ? (
          <AvatarChip name={inc.assignee_name} />
        ) : (
          <div className="inline-flex items-center gap-2">
            <span className="text-xs text-slate-400">未指派</span>
            <button
              type="button"
              onClick={(e) => quickClaimRow(inc.id, e)}
              className="opacity-0 group-hover:opacity-100 px-2 py-0.5 rounded border border-brand/40 bg-blue-50 text-brand text-[11px] font-medium inline-flex items-center gap-1 hover:bg-brand hover:text-white transition"
            >
              <UserPlus className="w-3 h-3" /> 认领
            </button>
          </div>
        );
      case 'sla_resolution_due':
        return <SlaBadge sla={inc.resolutionSla} showBar />;
      case 'created_at':
        return <span className="text-[11px] text-slate-500 tabular-nums">{formatDateTime(inc.created_at)}</span>;
      default:
        return <span className="text-xs text-slate-600">{inc[col.key] || '-'}</span>;
    }
  }

  return (
    <div className="h-full flex flex-col min-h-0 bg-white">
      {/* Clean Single-Row Filter Bar */}
      <div className="px-4 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          {VIEWS.map((v) => {
            const active = view === v.id;
            return (
              <button
                key={v.id}
                onClick={() => setView(v.id)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                  active
                    ? 'bg-slate-900 text-white'
                    : v.danger
                      ? 'bg-rose-50/70 text-rose-700 hover:bg-rose-100'
                      : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {v.label}
              </button>
            );
          })}
          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 tabular-nums ml-1">
            {incidents.length} 条
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="relative w-48">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
              placeholder="搜索单号、摘要..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-slate-50 focus:bg-white focus:outline-none focus:border-brand"
            />
          </div>
          <button onClick={load} className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50" title="刷新列表">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          {user?.role_code === 'admin' && (
            <button
              onClick={() => onOpenAiForPage('incidents')}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:border-brand hover:text-brand flex items-center gap-1"
              title="在 AI 配置沙盒中自定义字段或列表列"
            >
              <Sparkles className="w-3.5 h-3.5" /> AI 定制列
            </button>
          )}
          <button
            onClick={() => setShowCreate(true)}
            className="px-3 py-1.5 text-xs font-medium rounded-md btn-brand flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> 新建事件
          </button>
        </div>
      </div>

      {/* Full-Width Dense Data Grid */}
      <div className="flex-1 overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur border-b border-slate-200">
            <tr className="text-[11px] font-semibold text-slate-500">
              {listColumns.map((col, idx) => (
                <th key={col.key} className={`py-2 px-3 whitespace-nowrap ${idx === 0 ? 'pl-4' : ''}`}>{col.label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={listColumns.length} className="p-10 text-center text-xs text-slate-400">正在加载工单数据...</td></tr>
            ) : incidents.length === 0 ? (
              <tr><td colSpan={listColumns.length} className="p-12 text-center text-xs text-slate-400">当前筛选条件下暂无事件记录</td></tr>
            ) : (
              incidents.map((inc) => {
                const prioMeta = PRIORITY_META[inc.priority] || PRIORITY_META.P3;
                return (
                  <tr
                    key={inc.id}
                    onClick={() => onNavigate('incident-detail', { id: inc.id, ticketNo: inc.ticket_no })}
                    className="hover:bg-slate-50/90 transition group cursor-pointer"
                  >
                    {listColumns.map((col, idx) => (
                      <td
                        key={col.key}
                        className={`py-2.5 px-3 whitespace-nowrap relative ${idx === 0 ? 'pl-4' : ''}`}
                      >
                        {idx === 0 && <span className={`absolute left-0 top-0.5 bottom-0.5 w-[3px] ${prioMeta.bar}`} />}
                        {renderCell(inc, col)}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Create Incident Modal */}
      {showCreate && (
        <div className="absolute inset-0 z-20 bg-slate-900/35 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">新建事件单 (Incident)</h3>
                <p className="text-[11px] text-slate-500">按影响度×紧急度自动计算优先级并匹配默认支持组</p>
              </div>
              <button onClick={() => setShowCreate(false)} className="p-1 rounded hover:bg-slate-100">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-5 overflow-y-auto space-y-4">
              {createErr && <div className="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-700">{createErr}</div>}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">事件摘要 <span className="text-rose-500">*</span></label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="简要说明故障现象，如：生产 ERP 订单接口 504 超时"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-brand"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">故障详细描述</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="报错信息、发生时间、影响范围..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-brand"
                />
              </div>

              <div className="grid grid-cols-3 gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">影响度 (Impact)</label>
                  <NiceSelect
                    value={form.impact}
                    onChange={(v) => setForm({ ...form, impact: v })}
                    placeholder=""
                    options={[
                      { value: 'high', label: '高（全公司/核心业务）' },
                      { value: 'medium', label: '中（部门/团队）' },
                      { value: 'low', label: '低（个人/局部）' },
                    ]}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">紧急度 (Urgency)</label>
                  <NiceSelect
                    value={form.urgency}
                    onChange={(v) => setForm({ ...form, urgency: v })}
                    placeholder=""
                    options={[
                      { value: 'high', label: '高（业务中断无替代）' },
                      { value: 'medium', label: '中（性能下降/有规避）' },
                      { value: 'low', label: '低（日常咨询/轻微）' },
                    ]}
                  />
                </div>
                <div className="flex flex-col justify-center items-center bg-white rounded-md border border-slate-200 p-2">
                  <span className="text-[10px] text-slate-400 mb-1">计算优先级</span>
                  <PriorityBadge priority={computedPriority} showFull />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">事件分类</label>
                  <NiceSelect
                    value={form.category_id}
                    onChange={(v) => setForm({ ...form, category_id: v })}
                    placeholder="请选择分类"
                    options={(lookups?.categories || []).filter((c) => c.type === 'incident').map((c) => ({ value: String(c.id), label: c.parent_id ? `└ ${c.name}` : c.name }))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">报障人</label>
                  <NiceSelect
                    value={form.requester_id}
                    onChange={(v) => setForm({ ...form, requester_id: v })}
                    placeholder={`默认当前人 (${user?.full_name})`}
                    options={(lookups?.allUsers || []).map((u) => ({ value: String(u.id), label: `${u.full_name} (${u.department_name || u.username})` }))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">支持组（留空自动路由）</label>
                  <NiceSelect
                    value={form.support_group_id}
                    onChange={(v) => setForm({ ...form, support_group_id: v })}
                    placeholder="自动路由"
                    options={(lookups?.supportGroups || []).map((g) => ({ value: String(g.id), label: g.name }))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">处理人</label>
                  <NiceSelect
                    value={form.assignee_id}
                    onChange={(v) => setForm({ ...form, assignee_id: v })}
                    placeholder="进入未认领队列"
                    options={(lookups?.agents || []).map((a) => ({ value: String(a.id), label: a.full_name }))}
                  />
                </div>
              </div>

              {createCustomFields.length > 0 && (
                <div className="pt-3 border-t border-slate-200">
                  <div className="text-xs font-semibold text-slate-700 mb-2">扩展业务信息</div>
                  <DynamicFieldsForm fields={createCustomFields} values={form.custom_fields} onChange={(cf) => setForm({ ...form, custom_fields: cf })} />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setShowCreate(false)} className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md">取消</button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 text-xs font-medium rounded-md btn-brand">
                  {submitting ? '正在创建...' : '创建事件单'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
