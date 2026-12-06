import React, { useEffect, useState } from 'react';
import {
  RefreshCw,
  ArrowRight,
  AlertTriangle,
  UserPlus,
  Sparkles,
  Layers,
  GitBranch,
} from 'lucide-react';
import { apiFetch } from '../api';
import {
  StatusBadge,
  PriorityBadge,
  PRIORITY_META,
  SlaBadge,
  AvatarChip,
  SvgDonut,
  WidgetSlot,
} from '../components/UiBits';

export default function DashboardPage({ user, widgets, onNavigate }) {
  const [data, setData] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeQueue, setActiveQueue] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const [dash, rep] = await Promise.all([
        apiFetch('/api/dashboard/console'),
        apiFetch('/api/admin/reports/overview').catch(() => null),
      ]);
      setData(dash);
      setReport(rep);
      setActiveQueue((cur) => {
        if (cur) return cur;
        const q = dash?.queues || {};
        if ((q.slaAlerts || []).length > 0) return 'slaAlerts';
        if ((q.groupUnassigned || []).length > 0) return 'groupUnassigned';
        return 'myIncidents';
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function quickClaimIncident(incId, e) {
    e.stopPropagation();
    await apiFetch(`/api/incidents/${incId}`, { method: 'PATCH', body: { assignee_id: user.id } });
    load();
  }

  if (loading && !data) {
    return <div className="p-6 text-xs text-slate-500">正在加载事件工作台...</div>;
  }

  const stats = data?.stats || {};
  const queues = data?.queues || {};
  const slaRate = report?.kpi?.slaComplianceRate ?? 100;

  const queueTabs = [
    { id: 'slaAlerts', label: '组内超期/预警', count: (queues.slaAlerts || []).length, danger: true },
    { id: 'groupUnassigned', label: '本组未认领', count: (queues.groupUnassigned || []).length },
    { id: 'myIncidents', label: '指派给我', count: (queues.myIncidents || []).length },
  ];

  const currentQueueKey = activeQueue || 'slaAlerts';
  const currentList = queues[currentQueueKey] || [];

  return (
    <div className="w-full space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold text-slate-900">事件服务台概览（架构 PoC）</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {user?.full_name} · {user?.department_name || 'IT 运维部'} · 聚焦事件处置单链路与 AI 热扩展验证
          </p>
        </div>
        <button
          onClick={load}
          className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" /> 刷新数据
        </button>
      </div>

      <WidgetSlot widgets={widgets} name="ConsoleDashboardBanner" props={{ stats, user }} />

      {/* 4-Column Incident Metric Band */}
      <div className="panel grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {[
          {
            label: '活跃事件总量',
            value: stats.activeIncidents ?? 0,
            meta: `其中 P1/P2 高优 ${stats.p1p2Active ?? 0} 条`,
            onClick: () => onNavigate('incidents'),
          },
          {
            label: 'SLA 超期 / 预警',
            value: `${stats.slaBreachedCount ?? 0} / ${stats.slaAtRiskCount ?? 0}`,
            meta: (stats.slaBreachedCount || 0) > 0 ? '存在违约需优先调度' : '当前时效健康',
            danger: (stats.slaBreachedCount || 0) > 0,
            onClick: () => onNavigate('incidents'),
          },
          {
            label: '本组未认领',
            value: stats.groupUnassignedCount ?? 0,
            meta: `指派给我 ${stats.myIncidentsCount ?? 0} 条`,
            onClick: () => setActiveQueue('groupUnassigned'),
          },
          {
            label: '累计解决 / 满意度',
            value: `${report?.kpi?.resolvedIncidents ?? 0} 单`,
            meta: `CSAT ${stats.csatAvg ?? '5.0'} / 5.0（${stats.csatCount ?? 0} 评）`,
            onClick: () => onNavigate('incidents'),
          },
        ].map((m) => (
          <button
            key={m.label}
            onClick={m.onClick}
            className="p-4 text-left hover:bg-slate-50/80 transition flex flex-col justify-between"
          >
            <span className="text-[11px] font-medium text-slate-500">{m.label}</span>
            <div className={`text-2xl font-bold tabular-nums mt-1.5 ${m.danger ? 'text-rose-600' : 'text-slate-900'}`}>
              {m.value}
            </div>
            <span className="text-[11px] text-slate-400 mt-1">{m.meta}</span>
          </button>
        ))}
      </div>

      {/* Main Split: Left Incident Queue + Right SLA & PoC Architecture Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div className="panel overflow-hidden">
            <div className="px-4 pt-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {queueTabs.map((t) => {
                  const active = currentQueueKey === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setActiveQueue(t.id)}
                      className={`px-3 py-2 text-xs font-medium border-b-2 transition flex items-center gap-1.5 whitespace-nowrap ${
                        active ? 'border-brand text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {t.label}
                      <span className={`text-[10px] px-1.5 py-0.5 rounded tabular-nums ${t.danger && t.count > 0 ? 'bg-rose-100 text-rose-700 font-semibold' : active ? 'bg-blue-50 text-brand font-semibold' : 'bg-slate-100 text-slate-500'}`}>
                        {t.count}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                onClick={() => onNavigate('incidents')}
                className="text-[11px] font-medium text-slate-500 hover:text-brand flex items-center gap-0.5 pb-1"
              >
                全部事件 <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {currentList.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-400">当前队列已清空，暂无待办事件</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-medium text-slate-500">
                      <th className="py-2 pl-4 pr-2 w-36 whitespace-nowrap">单号</th>
                      <th className="py-2 px-2">摘要</th>
                      <th className="py-2 px-2 w-24">状态</th>
                      <th className="py-2 px-2 w-28">处理人 / 支持组</th>
                      <th className="py-2 pl-2 pr-4 w-32 text-right">时效 / 操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {currentList.map((item) => {
                      const prioMeta = PRIORITY_META[item.priority] || PRIORITY_META.P3;
                      return (
                        <tr
                          key={item.id}
                          onClick={() => onNavigate('incident-detail', { id: item.id, ticketNo: item.ticket_no })}
                          className="hover:bg-slate-50 cursor-pointer group"
                        >
                          <td className="py-2.5 pl-4 pr-2 relative whitespace-nowrap">
                            <span className={`absolute left-0 top-1 bottom-1 w-[3px] rounded-r ${prioMeta.bar}`} />
                            <div className="flex items-center gap-1.5 whitespace-nowrap">
                              <span className="font-mono font-semibold text-brand whitespace-nowrap">{item.ticket_no}</span>
                              <PriorityBadge priority={item.priority} />
                            </div>
                          </td>
                          <td className="py-2.5 px-2">
                            <div className="font-medium text-slate-800 truncate max-w-sm">{item.title}</div>
                            <div className="text-[11px] text-slate-400">{item.category_name || '未分类'} · {item.requester_name}</div>
                          </td>
                          <td className="py-2.5 px-2"><StatusBadge status={item.status} /></td>
                          <td className="py-2.5 px-2">
                            {item.assignee_name ? (
                              <AvatarChip name={item.assignee_name} />
                            ) : (
                              <span className="text-[11px] text-slate-500">{item.support_group_name || '未分派'}</span>
                            )}
                          </td>
                          <td className="py-2.5 pl-2 pr-4 text-right">
                            {!item.assignee_id ? (
                              <button
                                onClick={(e) => quickClaimIncident(item.id, e)}
                                className="px-2 py-1 text-[11px] font-medium rounded border border-slate-200 bg-white hover:border-brand hover:text-brand inline-flex items-center gap-1"
                              >
                                <UserPlus className="w-3 h-3" /> 认领
                              </button>
                            ) : (
                              <SlaBadge sla={item.slaState} showBar />
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="panel p-4 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-3">未关闭事件状态分布</div>
              <div className="space-y-2.5">
                {(data?.statusDist || []).map((item) => {
                  const total = Math.max(1, (data?.statusDist || []).reduce((a, b) => a + b.count, 0));
                  const pct = Math.round((item.count / total) * 100);
                  return (
                    <div key={item.status} className="flex items-center gap-3 text-xs">
                      <div className="w-20 shrink-0"><StatusBadge status={item.status} /></div>
                      <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-slate-700 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="w-8 text-right font-mono text-[11px] font-semibold text-slate-700 tabular-nums">{item.count}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-700 mb-3">活跃事件优先级结构</div>
              <div className="space-y-2.5">
                {(data?.priorityDist || []).map((item) => {
                  const total = Math.max(1, (data?.priorityDist || []).reduce((a, b) => a + b.count, 0));
                  const pct = Math.round((item.count / total) * 100);
                  const meta = PRIORITY_META[item.priority] || PRIORITY_META.P3;
                  return (
                    <div key={item.priority} className="flex items-center gap-3 text-xs">
                      <div className="w-16 shrink-0"><PriorityBadge priority={item.priority} showFull /></div>
                      <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${meta.bar}`} style={{ width: `${pct}%` }} />
                      </div>
                      <div className="w-14 text-right font-mono text-[11px] text-slate-600 tabular-nums">
                        {item.count} ({pct}%)
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right 4 Cols: SLA Donut + Risk Watchlist + PoC Architecture Card */}
        <div className="lg:col-span-4 space-y-4">
          <div className="panel p-4 flex items-center gap-5">
            <SvgDonut
              percent={slaRate}
              color={slaRate >= 90 ? '#10b981' : slaRate >= 75 ? '#f59e0b' : '#e11d48'}
              label="SLA 达成率"
            />
            <div className="space-y-1.5 text-xs flex-1">
              <div className="font-semibold text-slate-800">事件服务级别健康度</div>
              <div className="flex justify-between text-slate-500">
                <span>已超期事件</span>
                <span className="font-mono font-semibold text-rose-600 tabular-nums">{stats.slaBreachedCount ?? 0}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>预警窗口内</span>
                <span className="font-mono font-semibold text-amber-600 tabular-nums">{stats.slaAtRiskCount ?? 0}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>累计解决事件</span>
                <span className="font-mono font-semibold text-slate-800 tabular-nums">{report?.kpi?.resolvedIncidents ?? 0}</span>
              </div>
            </div>
          </div>

          <div className="panel overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" /> SLA 风险监控
              </span>
              <span className="text-[11px] font-mono text-slate-400">{(queues.slaAlerts || []).length} 条</span>
            </div>
            <div className="divide-y divide-slate-100">
              {(queues.slaAlerts || []).length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">当前无 SLA 预警或违约工单</div>
              ) : (
                queues.slaAlerts.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => onNavigate('incident-detail', { id: item.id, ticketNo: item.ticket_no })}
                    className="w-full px-4 py-2.5 text-left hover:bg-slate-50 transition space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-brand">{item.ticket_no}</span>
                      <SlaBadge sla={item.slaState} />
                    </div>
                    <div className="text-xs font-medium text-slate-800 truncate">{item.title}</div>
                    <div className="text-[11px] text-slate-400">{item.support_group_name} · {item.assignee_name || '未认领'}</div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* PoC Validation Scope Card */}
          <div className="panel p-4 space-y-3 bg-slate-900 text-slate-100 border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" /> 架构 PoC 核心验证点
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-slate-300">Phase 1</span>
            </div>
            <div className="space-y-2 text-[11px] text-slate-300 leading-relaxed">
              <div className="flex items-start gap-2">
                <Layers className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                <span><strong className="text-white">前后台解耦架构</strong>：DWP 员工门户与运维台独立部署，以事件单打通最小垂直闭环。</span>
              </div>
              <div className="flex items-start gap-2">
                <GitBranch className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span><strong className="text-white">AI + Git 配置沙盒</strong>：自然语言调整字段、主题与钩子，独立沙盒实时预览并免重启热合并。</span>
              </div>
            </div>
            {user?.role_code === 'admin' && (
              <button
                onClick={() => onNavigate('ai-studio')}
                className="w-full py-1.5 text-xs font-medium rounded-md bg-indigo-500 hover:bg-indigo-400 text-white transition flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" /> 进入 AI 配置沙盒体验
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
