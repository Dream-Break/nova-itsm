import React, { useEffect, useState } from 'react';
import {
  Cpu,
  Trash2,
  Users,
  Shield,
  Clock,
  Layers,
  Bell,
  FileSearch,
  CheckCircle2,
} from 'lucide-react';
import { apiFetch } from '../api';
import { showToast } from '../components/AppDialog';

const PHASE2_GOVERNANCE_MODULES = [
  {
    icon: Users,
    title: '组织架构、支持组与 RBAC 权限',
    desc: '部门树、角色功能矩阵、多租户数据可见范围（PoC 阶段使用内置测试账号）',
  },
  {
    icon: Shield,
    title: '自动分派引擎与值班轮询',
    desc: '按分类/优先级路由、负载均衡、轮询与值班排班策略',
  },
  {
    icon: Clock,
    title: 'SLA 策略与法定节假日工作日历',
    desc: '5×8 / 7×24 工作时段、国家节假日与调休补班规则配置',
  },
  {
    icon: Layers,
    title: '服务目录编排与多级审批流',
    desc: '动态服务表单、主管/支持组/CAB 会签审批与串并行履行任务',
  },
  {
    icon: Bell,
    title: '邮件 / 飞书 / 企微通知集成',
    desc: '多通道告警推送与免登录外部审批卡片回调',
  },
  {
    icon: FileSearch,
    title: '定时 SLA 巡检与全局审计日志',
    desc: '后台定时任务调度、自动升级提醒与合规审计追踪',
  },
];

export default function AdminPage() {
  const [llmModels, setLlmModels] = useState([]);
  const [newModel, setNewModel] = useState({
    name: '',
    base_url: 'https://api.deepseek.com/v1',
    api_key: '',
    model_id: 'deepseek-chat',
    is_default: true,
  });

  async function loadModels() {
    try {
      const res = await apiFetch('/api/admin/llm-models');
      setLlmModels(res.models || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  useEffect(() => {
    loadModels();
  }, []);

  async function createLlmModel(e) {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/llm-models', { method: 'POST', body: newModel });
      setNewModel({ name: '', base_url: 'https://api.deepseek.com/v1', api_key: '', model_id: 'deepseek-chat', is_default: true });
      showToast('已保存 AI 模型配置（API Key 已加密存储）', 'success');
      loadModels();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function testLlmModel(id) {
    try {
      const r = await apiFetch(`/api/admin/llm-models/${id}/test`, { method: 'POST' });
      showToast(`模型连通性测试通过：${r.reply}`, 'success');
    } catch (err) {
      showToast(`连通性测试失败：${err.message}`, 'error');
    }
    loadModels();
  }

  return (
    <div className="w-full space-y-5">
      <div>
        <h1 className="text-base font-semibold text-slate-900">AI 模型配置与平台规划（PoC）</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          配置 OpenAI 兼容大模型驱动 AI 配置沙盒；其余企业级系统治理模块已列入 Phase 2 正式建设排期
        </p>
      </div>

      {/* Section 1: Active LLM Config */}
      <div className="space-y-3">
        <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
          <Cpu className="w-4 h-4 text-brand" /> 大模型连接配置（驱动 AI 配置沙盒）
        </div>

        <form onSubmit={createLlmModel} className="panel p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">显示名称 *</label>
            <input
              required
              placeholder="如 DeepSeek V3"
              value={newModel.name}
              onChange={(e) => setNewModel({ ...newModel, name: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Base URL *</label>
            <input
              required
              value={newModel.base_url}
              onChange={(e) => setNewModel({ ...newModel, base_url: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Model ID *</label>
            <input
              required
              value={newModel.model_id}
              onChange={(e) => setNewModel({ ...newModel, model_id: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">API Key（加密存储）</label>
            <input
              type="password"
              placeholder="sk-..."
              value={newModel.api_key}
              onChange={(e) => setNewModel({ ...newModel, api_key: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
            />
          </div>
          <button type="submit" className="py-1.5 text-xs font-medium rounded-md btn-brand">+ 添加并设为默认</button>
        </form>

        <div className="space-y-2.5">
          {llmModels.length === 0 ? (
            <div className="panel p-6 text-center text-xs text-slate-400">暂未配置外部模型，AI 沙盒将使用内置演示规则</div>
          ) : (
            llmModels.map((m) => (
              <div key={m.id} className="panel p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{m.name}</span>
                    {m.is_default === 1 && <span className="text-[10px] px-2 py-0.5 rounded bg-blue-50 text-brand font-semibold">默认</span>}
                    <span className={`text-[10px] px-2 py-0.5 rounded ${m.hasApiKey ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                      {m.hasApiKey ? `已配 Key (${m.apiKeyMasked})` : '未配置 API Key'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 font-mono mt-1">{m.base_url} · {m.model_id}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => testLlmModel(m.id)} className="px-3 py-1.5 text-xs rounded-md border border-slate-200 hover:bg-slate-50">
                    测试连通性
                  </button>
                  <button
                    onClick={async () => {
                      await apiFetch(`/api/admin/llm-models/${m.id}`, { method: 'DELETE' });
                      loadModels();
                    }}
                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Section 2: Clean Architecture Boundary / Phase 2 Governance Roadmap */}
      <div className="space-y-3 pt-2">
        <div className="flex items-center justify-between">
          <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-slate-500" /> 平台治理模块规划（Phase 2 正式建设范围）
          </div>
          <span className="text-[11px] text-slate-400">当前 PoC 聚焦核心架构验证，以下后台能力暂未纳入</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {PHASE2_GOVERNANCE_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <div key={mod.title} className="panel p-4 flex items-start gap-3 bg-slate-50/60">
                <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-500 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-800">{mod.title}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-500 shrink-0">待建设</span>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">{mod.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
