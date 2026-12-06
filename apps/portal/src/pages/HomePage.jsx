import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  X,
  Wifi,
  Laptop,
  Mail,
  Printer,
  Ticket,
  Check,
} from 'lucide-react';
import { apiFetch, formatDateTime } from '../api';

const STATUS_META = {
  new: { label: '待受理', dot: 'bg-sky-500', step: 0 },
  assigned: { label: '已分派', dot: 'bg-zinc-600', step: 1 },
  in_progress: { label: '处理中', dot: 'bg-blue-600', step: 2 },
  pending: { label: '待反馈', dot: 'bg-amber-500', step: 2 },
  resolved: { label: '已解决', dot: 'bg-emerald-500', step: 3 },
  closed: { label: '已关闭', dot: 'bg-zinc-400', step: 3 },
};

const MINI_STEPS = ['待受理', '已分派', '处理中', '已解决'];

const QUICK_SCENARIOS = [
  {
    id: 'vpn',
    title: 'VPN 与办公网络异常',
    desc: '远程拨号认证失败、内网抖动或 Wi-Fi 无法访问业务系统',
    preset: '远程 VPN 连接失败 / 办公网络异常',
    sla: '15-30 分钟响应',
    icon: Wifi,
  },
  {
    id: 'device',
    title: '电脑硬件与系统故障',
    desc: '办公本蓝屏死机、系统卡顿、外设识别异常或屏幕故障',
    preset: '办公电脑运行异常 / 硬件故障报修',
    sla: '30 分钟响应',
    icon: Laptop,
  },
  {
    id: 'account',
    title: '账号、邮箱与办公软件',
    desc: '域账号锁定、企业邮箱收发异常、ERP 或协同工具报错',
    preset: '企业邮箱 / 域账号登录异常',
    sla: '30 分钟响应',
    icon: Mail,
  },
  {
    id: 'printer',
    title: '打印机与会议室设备',
    desc: '楼层共用打印机队列卡死、缺纸报错、投屏或音视频故障',
    preset: '办公区打印机 / 会议室设备异常',
    sla: '1 小时响应',
    icon: Printer,
  },
];

const HOT_CHIPS = ['VPN 连接失败', '域账号锁定', '打印机队列卡死'];

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return '早上好';
  if (h < 18) return '下午好';
  return '晚上好';
}

function cleanOverdueTitle(title = '') {
  const isOverdue = /[（(]已超期[）)]/.test(title);
  return {
    clean: title.replace(/\s*[（(]已超期[）)]\s*/g, '').trim(),
    isOverdue,
  };
}

export default function HomePage({ user, extensions, widgets, onNavigate }) {
  const [data, setData] = useState(null);
  const [query, setQuery] = useState('');
  const [annIdx, setAnnIdx] = useState(0);
  const [showAnnDrawer, setShowAnnDrawer] = useState(false);
  const searchInputRef = useRef(null);

  async function loadAll() {
    const dash = await apiFetch('/api/dashboard/portal');
    setData(dash);
  }

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setShowAnnDrawer(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function quickConfirmIncident(incId, e) {
    e.stopPropagation();
    await apiFetch(`/api/incidents/${incId}/csat`, { method: 'POST', body: { score: 5, comment: '门户快捷确认已解决' } });
    loadAll();
  }

  const layout = extensions?.portalLayout || {};
  const announcements = layout.showAnnouncements !== false ? (layout.announcements || []) : [];
  const currentAnn = announcements[annIdx % Math.max(1, announcements.length)];
  const summary = data?.summary || {};
  const ExtraWidget = widgets?.PortalHomeExtraSection;

  const recentIncidents = (data?.myRecentTickets || []).filter((t) => t.ticket_type === 'incident');
  const activeIncidentCount = recentIncidents.filter((t) => !['closed', 'cancelled', 'resolved'].includes(t.status)).length;
  const firstActiveIdx = recentIncidents.findIndex((t) => !['closed', 'cancelled'].includes(t.status));

  function handleSearch(e) {
    e.preventDefault();
    onNavigate('report-issue', { initialTitle: query.trim() });
  }

  return (
    <div className="space-y-8 pb-6 page-enter">
      {/* Stripe / Linear Minimalist Hero with Inline Broadcast Pill & Command Bar */}
      <section className="stripe-hero-wash -mx-4 sm:-mx-6 -mt-5 sm:-mt-6 px-4 sm:px-6 pt-9 sm:pt-12 pb-9 border-b border-zinc-200/75">
        <div className="max-w-2xl mx-auto text-center space-y-5">
          {/* Single-Line Broadcast Pill */}
          <div className="flex justify-center">
            {currentAnn ? (
              <div className="relative inline-flex items-center">
                <button
                  type="button"
                  onClick={() => setShowAnnDrawer((v) => !v)}
                  className="inline-flex items-center gap-2 pl-2.5 pr-3 py-1 rounded-full bg-white border border-zinc-200/90 hover:border-zinc-300 text-xs text-zinc-600 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition max-w-full"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                  <span className="font-medium text-zinc-900 truncate max-w-[240px] sm:max-w-[380px]">
                    {currentAnn.title}
                  </span>
                  {announcements.length > 1 && (
                    <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                      {annIdx + 1}/{announcements.length}
                    </span>
                  )}
                  <ChevronRight className="w-3 h-3 text-zinc-400 shrink-0" />
                </button>

                {showAnnDrawer && (
                  <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 w-[340px] sm:w-[440px] bg-white rounded-2xl shadow-2xl border border-zinc-200 p-4 z-50 text-left space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-900">系统广播通知 ({announcements.length})</span>
                      <button onClick={() => setShowAnnDrawer(false)} className="text-zinc-400 hover:text-zinc-700">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="divide-y divide-zinc-100">
                      {announcements.map((a, idx) => (
                        <div
                          key={a.id}
                          onClick={() => { setAnnIdx(idx); setShowAnnDrawer(false); }}
                          className="py-2.5 first:pt-0 last:pb-0 cursor-pointer hover:bg-zinc-50 -mx-2 px-2 rounded-lg transition"
                        >
                          <div className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                            <span className={`w-1.5 h-1.5 rounded-full ${a.level === 'warning' ? 'bg-amber-500' : a.level === 'success' ? 'bg-emerald-500' : 'bg-blue-600'}`} />
                            {a.title}
                          </div>
                          <div className="text-xs text-zinc-500 mt-1 leading-relaxed">{a.content}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <span className="text-xs text-zinc-500">{getGreeting()}，{user?.full_name}</span>
            )}
          </div>

          <div className="space-y-2">
            <h1 className="text-3xl sm:text-[36px] font-semibold text-zinc-950 tracking-tight leading-[1.15]">
              {layout.heroTitle || '遇到 IT 问题，我们随时支持'}
            </h1>
            <p className="text-sm text-zinc-500">
              {getGreeting()}，{user?.full_name} · 描述故障快速报修，或实时追踪工单处理进展
            </p>
          </div>

          {/* Command Bar -> Quick Report */}
          <div className="relative pt-1 max-w-xl mx-auto">
            <form onSubmit={handleSearch} className="relative group">
              <Search className="w-[18px] h-[18px] text-zinc-400 group-focus-within:text-zinc-700 absolute left-4 top-1/2 -translate-y-1/2 transition" />
              <input
                ref={searchInputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="输入遇到的故障现象，回车直达报修（如：VPN 无法连接）..."
                className="w-full pl-11 pr-24 py-3.5 rounded-2xl text-sm text-zinc-950 bg-white border border-zinc-200/90 shadow-[0_2px_8px_rgba(9,9,11,0.04),0_12px_28px_-8px_rgba(9,9,11,0.08)] focus:outline-none focus:border-zinc-400 focus:ring-4 focus:ring-blue-500/10 transition truncate placeholder:text-zinc-400"
              />
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md border border-zinc-200 bg-zinc-50 text-[10px] font-mono text-zinc-400">
                  ⌘K
                </kbd>
                <button
                  type="submit"
                  aria-label="快速报修"
                  className="w-8 h-8 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white flex items-center justify-center transition"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>

          {/* Concise Single-Line Quick Chips */}
          <div className="flex items-center justify-center gap-2 flex-nowrap overflow-hidden text-xs">
            <span className="text-zinc-400 shrink-0">常见故障</span>
            {HOT_CHIPS.map((label) => (
              <button
                key={label}
                onClick={() => onNavigate('report-issue', { initialTitle: label })}
                className="px-3 py-1 rounded-full bg-white border border-zinc-200/80 hover:border-zinc-400 text-zinc-600 hover:text-zinc-950 transition whitespace-nowrap"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {typeof ExtraWidget === 'function' && <ExtraWidget user={user} summary={summary} />}

      {/* Main 2-Zone Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-8">
          {/* Asymmetric 2:1 Bento Row: Obsidian Quick Report + Light My Tickets */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <button
              onClick={() => onNavigate('report-issue')}
              className="sm:col-span-2 bento-spotlight rounded-2xl p-6 text-left text-white border border-zinc-800 hover:border-zinc-600 transition group relative overflow-hidden flex flex-col justify-between min-h-[152px]"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[11px] font-medium text-blue-200">
                  <AlertCircle className="w-3 h-3" /> 故障极速报修
                </span>
                <ArrowUpRight className="w-4 h-4 text-zinc-400 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
              </div>
              <div className="mt-5 space-y-1">
                <div className="text-lg font-semibold tracking-tight">
                  一键提交 IT 故障，自动路由工程师
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed max-w-md">
                  支持 Ctrl+V 直接粘贴报错截图、自动关联名下办公设备，并实时同步至运维台处理
                </p>
              </div>
            </button>

            <button
              onClick={() => onNavigate('my-tickets')}
              className="sm:col-span-1 rounded-2xl p-6 text-left bg-white border border-zinc-200/90 hover:border-zinc-400 transition group flex flex-col justify-between min-h-[152px] shadow-[0_1px_3px_rgba(0,0,0,0.03)]"
            >
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-lg bg-zinc-100 border border-zinc-200/80 text-zinc-800 flex items-center justify-center">
                  <Ticket className="w-4 h-4" strokeWidth={1.8} />
                </div>
                <ArrowUpRight className="w-4 h-4 text-zinc-300 group-hover:text-zinc-950 transition" />
              </div>
              <div className="mt-5 space-y-1">
                <div className="text-base font-semibold text-zinc-950 tracking-tight">
                  我的工单进度
                </div>
                <p className="text-xs text-zinc-500 leading-relaxed">
                  当前处理中 <span className="font-mono font-semibold text-zinc-900">{activeIncidentCount}</span> 条 · 查看回复与评价
                </p>
              </div>
            </button>
          </div>

          {/* 1px Hairline Border Grid for Common Incident Scenarios */}
          <section className="space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-sm font-semibold text-zinc-900 tracking-tight">常见故障快捷入口</h2>
              <span className="text-[11px] text-zinc-400">服务目录与审批中心将于下阶段接入</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-zinc-200/80 border border-zinc-200/80 rounded-2xl overflow-hidden">
              {QUICK_SCENARIOS.map((sc) => {
                const Icon = sc.icon;
                return (
                  <button
                    key={sc.id}
                    onClick={() => onNavigate('report-issue', { initialTitle: sc.preset })}
                    className="bg-white hover:bg-zinc-50/90 p-5 text-left flex items-start gap-3.5 transition group"
                  >
                    <div className="w-9 h-9 rounded-lg bg-zinc-50 border border-zinc-200/90 text-zinc-700 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" strokeWidth={1.7} />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-zinc-900 truncate">{sc.title}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-zinc-300 group-hover:text-zinc-900 shrink-0 transition" />
                      </div>
                      <p className="text-xs text-zinc-500 line-clamp-2 leading-relaxed">{sc.desc}</p>
                      <div className="pt-1 text-[11px] text-zinc-400">{sc.sla}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right 4 Cols: Quiet Monochrome My Incident Activity */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-zinc-200/85 rounded-2xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-zinc-100 flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-900">我的报修动态</span>
              <button onClick={() => onNavigate('my-tickets')} className="text-[11px] font-medium text-zinc-500 hover:text-zinc-950 transition">
                共 {recentIncidents.length} 条 →
              </button>
            </div>
            <div className="divide-y divide-zinc-100">
              {recentIncidents.length === 0 ? (
                <div className="p-10 text-center text-xs text-zinc-400">近期暂无故障报修记录</div>
              ) : (
                recentIncidents.map((t, idx) => {
                  const sm = STATUS_META[t.status] || { label: t.status, dot: 'bg-zinc-400', step: 1 };
                  const { clean, isOverdue } = cleanOverdueTitle(t.title);
                  const showMicroStepper = idx === firstActiveIdx;
                  const canQuickResolve = t.status === 'resolved' || t.status === 'pending';

                  return (
                    <div
                      key={t.id}
                      onClick={() => onNavigate('my-tickets', { selectId: t.id })}
                      className="group w-full px-4 py-3 text-left hover:bg-zinc-50/90 transition space-y-1.5 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-medium text-zinc-500">{t.ticket_no}</span>
                        <div className="flex items-center gap-1.5">
                          {isOverdue && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-600 text-[10px] font-medium">
                              已超期
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-zinc-100/90 text-[11px] font-medium text-zinc-700">
                            <span className={`w-1.5 h-1.5 rounded-full ${sm.dot}`} />
                            {sm.label}
                          </span>
                        </div>
                      </div>
                      <div className="text-[13px] font-medium text-zinc-900 truncate">{clean}</div>

                      {showMicroStepper ? (
                        <div className="pt-1 flex items-center gap-1">
                          {MINI_STEPS.map((stLabel, sIdx) => {
                            const reached = sIdx <= sm.step;
                            return (
                              <React.Fragment key={stLabel}>
                                <span className={`text-[10px] ${sIdx === sm.step ? 'text-zinc-900 font-semibold' : reached ? 'text-zinc-500' : 'text-zinc-300'}`}>
                                  {stLabel}
                                </span>
                                {sIdx < MINI_STEPS.length - 1 && (
                                  <span className={`flex-1 h-[1.5px] ${sIdx < sm.step ? 'bg-zinc-800' : 'bg-zinc-200'}`} />
                                )}
                              </React.Fragment>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="flex items-center justify-between pt-0.5">
                          <span className="text-[10px] text-zinc-400">{formatDateTime(t.created_at)}</span>
                          {canQuickResolve && (
                            <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition">
                              <button
                                onClick={(e) => quickConfirmIncident(t.id, e)}
                                className="px-2 py-0.5 rounded bg-zinc-900 text-white text-[10px] font-medium inline-flex items-center gap-0.5 hover:bg-zinc-700"
                              >
                                <Check className="w-2.5 h-2.5" /> 确认已解决
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
