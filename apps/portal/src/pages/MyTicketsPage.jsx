import React, { useEffect, useState } from 'react';
import { Send, Star, CheckCircle2, RotateCcw } from 'lucide-react';
import { apiFetch, formatDateTime } from '../api';

const STATUS_META = {
  new: { label: '待受理', dot: 'bg-sky-500' },
  assigned: { label: '已分派', dot: 'bg-zinc-600' },
  in_progress: { label: '处理中', dot: 'bg-blue-600' },
  pending: { label: '等待确认', dot: 'bg-amber-500' },
  resolved: { label: '已解决', dot: 'bg-emerald-500' },
  closed: { label: '已关闭', dot: 'bg-zinc-400' },
  cancelled: { label: '已取消', dot: 'bg-zinc-400' },
};

export default function MyTicketsPage({ initialId = null }) {
  const [tickets, setTickets] = useState([]);
  const [selectedId, setSelectedId] = useState(initialId ? Number(initialId) : null);
  const [detail, setDetail] = useState(null);
  const [reply, setReply] = useState('');
  const [rating, setRating] = useState(5);
  const [csatComment, setCsatComment] = useState('');
  const [notice, setNotice] = useState('');

  function flash(msg) {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3200);
  }

  async function loadList() {
    const incRes = await apiFetch('/api/incidents?view=my_submitted');
    const list = (incRes.incidents || []).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    setTickets(list);
    if (!selectedId && list.length > 0) {
      setSelectedId(list[0].id);
    }
  }

  async function loadDetail(id = selectedId) {
    if (!id) return;
    const res = await apiFetch(`/api/incidents/${id}`);
    setDetail(res);
  }

  useEffect(() => {
    loadList();
  }, []);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId]);

  async function sendReply(e) {
    e.preventDefault();
    if (!reply.trim() || !selectedId) return;
    await apiFetch(`/api/incidents/${selectedId}/logs`, { method: 'POST', body: { content: reply.trim(), is_public: true } });
    setReply('');
    loadDetail();
  }

  async function submitCsat() {
    await apiFetch(`/api/incidents/${selectedId}/csat`, { method: 'POST', body: { score: rating, comment: csatComment } });
    setCsatComment('');
    flash('感谢您的评价，工单已确认关闭');
    await loadList();
    await loadDetail();
  }

  async function reopenIncident() {
    await apiFetch(`/api/incidents/${selectedId}/transition`, { method: 'POST', body: { toStatus: 'in_progress' } });
    flash('已重新打开工单，工程师将继续跟进');
    await loadList();
    await loadDetail();
  }

  const current = detail?.incident || null;

  return (
    <div className="space-y-5 page-enter">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-zinc-950 tracking-tight">我的报修工单</h1>
          <p className="text-xs text-zinc-500 mt-0.5">实时追踪故障处理进度、工程师回复与满意度确认</p>
        </div>
        <span className="px-3 py-1.5 rounded-full bg-zinc-900 text-white text-xs font-medium">
          全部故障 ({tickets.length})
        </span>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white border border-zinc-200/90 rounded-2xl divide-y divide-zinc-100 max-h-[72vh] overflow-y-auto thin-scroll">
          {tickets.length === 0 ? (
            <div className="p-10 text-center text-xs text-zinc-400">暂无报修记录</div>
          ) : (
            tickets.map((t) => {
              const active = Number(selectedId) === Number(t.id);
              const sm = STATUS_META[t.status] || { label: t.status, dot: 'bg-zinc-400' };
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full p-4 text-left transition relative ${active ? 'bg-zinc-50' : 'hover:bg-zinc-50/70'}`}
                >
                  {active && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-zinc-950" />}
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-zinc-500">{t.ticket_no}</span>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-zinc-100 text-[11px] font-medium text-zinc-700">
                      <span className={`w-1.5 h-1.5 rounded-full ${sm.dot}`} />
                      {sm.label}
                    </span>
                  </div>
                  <div className="text-[13px] font-semibold text-zinc-900 truncate mt-1.5">{t.title}</div>
                  <div className="text-[11px] text-zinc-400 mt-1 tabular-nums">提交于 {formatDateTime(t.created_at)}</div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-8">
          {!current ? (
            <div className="bg-white border border-zinc-200/90 rounded-2xl p-14 text-center text-xs text-zinc-400">选择左侧工单查看处理详情</div>
          ) : (
            <div className="bg-white border border-zinc-200/90 rounded-2xl p-5 sm:p-6 space-y-5 page-enter" key={current.id}>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-zinc-100">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-zinc-900">{current.ticket_no}</span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-zinc-100 text-xs font-medium text-zinc-700">
                      <span className={`w-1.5 h-1.5 rounded-full ${(STATUS_META[current.status] || { dot: 'bg-zinc-400' }).dot}`} />
                      {(STATUS_META[current.status] || { label: current.status }).label}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-zinc-950 mt-1.5">{current.title}</h2>
                  <div className="text-xs text-zinc-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="tabular-nums">提交于 {formatDateTime(current.created_at)}</span>
                    <span>·</span>
                    <span>处理组：{current.support_group_name || '分派中'}</span>
                    <span>·</span>
                    <span>负责人：{current.assignee_name || '待认领'}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {['resolved', 'pending'].includes(current.status) && (
                    <>
                      <button
                        onClick={submitCsat}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg btn-brand inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> 确认已解决
                      </button>
                      {current.status === 'resolved' && (
                        <button
                          onClick={reopenIncident}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-200 hover:bg-zinc-50 text-zinc-700 inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> 未解决重开
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {current.description && (
                <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/70 text-xs text-zinc-700 leading-relaxed whitespace-pre-wrap">
                  <div className="text-[11px] font-semibold text-zinc-400 mb-1">故障描述</div>
                  {current.description}
                </div>
              )}

              {current.resolution_notes && (
                <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950">
                  <div className="font-semibold mb-1">工程师解决方案</div>
                  <div>{current.resolution_notes}</div>
                </div>
              )}

              {current.status === 'resolved' && !current.csat_score && (
                <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
                  <div className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" /> 故障已解决，请对本次处理体验进行评分
                  </div>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" onClick={() => setRating(n)} className="p-0.5">
                        <Star className={`w-5 h-5 ${n <= rating ? 'fill-amber-400 text-amber-400' : 'text-zinc-300'}`} />
                      </button>
                    ))}
                    <span className="text-xs text-zinc-500 ml-2">{rating} / 5 星</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={csatComment}
                      onChange={(e) => setCsatComment(e.target.value)}
                      placeholder="写一句评价或建议（选填）..."
                      className="flex-1 px-3 py-2 text-xs border border-zinc-200 rounded-xl bg-white"
                    />
                    <button onClick={submitCsat} className="px-4 py-2 text-xs font-semibold rounded-xl btn-brand">
                      提交评价并关闭
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-3 pt-2 border-t border-zinc-100">
                <div className="text-xs font-semibold text-zinc-800">处理动态与沟通</div>
                <div className="space-y-2">
                  {(detail.workLogs || []).map((lg) => (
                    <div key={lg.id} className="p-3 rounded-xl bg-zinc-50 border border-zinc-100 text-xs">
                      <div className="flex justify-between mb-1">
                        <span className="font-semibold text-zinc-800">{lg.author_name}</span>
                        <span className="text-zinc-400 tabular-nums">{formatDateTime(lg.created_at)}</span>
                      </div>
                      <div className="text-[13px] text-zinc-700 whitespace-pre-wrap leading-relaxed">{lg.content}</div>
                    </div>
                  ))}
                </div>
                {!['closed', 'cancelled'].includes(current.status) && (
                  <form onSubmit={sendReply} className="flex gap-2">
                    <input
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      placeholder="补充说明或给处理工程师留言..."
                      className="flex-1 px-3.5 py-2 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-500"
                    />
                    <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-xl btn-brand flex items-center gap-1">
                      <Send className="w-3.5 h-3.5" /> 发送
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
