# NovaITSM (Architecture PoC)

轻量级内部 IT 服务管理（ITSM）架构验证原型，核心验证两个工程方向：

1. **前后台彻底解耦**：员工自助门户（DWP Portal）与运维工作台（Agent Console）为两套独立前端工程，可分别构建与部署，以**事件管理（Incident）**打通端到端最小业务闭环。
2. **AI + Git Worktree 配置沙盒与零重启热发布**：将主题、动态表单/列表字段、流转规则、门户公告、业务 Hook 与前端扩展插槽纳入独立 Git 扩展仓管理；支持自然语言在隔离沙盒分支中修改、实时预览、校验编译并免重启热合并上线与一键回滚。

---

## 目录结构

```text
├── apps/
│   ├── console/          # 运维工作台 (React 18 + Vite + Tailwind, :5173)
│   └── portal/           # DWP 员工自助门户 (React 18 + Vite + Tailwind, :5174)
├── server/               # 核心 API 与沙盒调度服务 (Node 22 + Express + node:sqlite, :3100)
├── extensions-seed/      # 扩展层初始基线（运行时自动初始化为独立 Git 仓）
├── scripts/dev.js        # 一键并行启动前后端开发环境
└── docker-compose.yml    # 独立三容器部署编排
```

---

## 快速启动

环境要求：**Node.js >= 22.5**（使用内置 `node:sqlite`）与 **Git**。

```bash
# 1. 安装依赖（server + console + portal）
npm run install:all

# 2. 启动完整开发环境
npm run dev
```

启动完成后访问：
- **运维工作台 (Console)**：http://localhost:5173
- **DWP 员工自助门户 (Portal)**：http://localhost:5174
- **后端健康检查**：http://localhost:3100/api/health

### 内置演示账号（密码均为 `123456`）
- `admin`（张明）：平台管理员（可体验 AI 配置沙盒与模型配置）
- `lead`（李敏）：服务台组长
- `agent1`（王磊）：一线工程师
- `emp1`（林小雨）：普通员工（建议在 DWP 门户体验）

### AI 配置沙盒体验
- **免 Key 体验**：开箱内置演示配置引擎，可在「AI 配置沙盒」直接新建分支体验自然语言改主题/加事件字段/加公告、隔离预览、热合并与回滚。
- **接入真实大模型**：在运维台右上角扳手图标「模型与设置」中添加任意 OpenAI 兼容接口（如 DeepSeek / Qwen / OpenAI），即可切换为完整 Tool-Calling AI 配置 Agent（API Key 使用 AES-256-GCM 加密存储）。

---

## 测试与构建

```bash
# 运行 PoC 端到端集成测试
npm test

# 构建前端生产产物
npm run build
```

---

## Phase 2 规划范围（当前 PoC 暂未纳入）

- 服务目录编排、服务请求（Service Request）与多级动态审批流
- 跨组任务队列协同、运营报表分析与自定义视图
- 组织权限（RBAC）治理后台、SLA 节假日引擎、多通道通知集成与定时巡检
- CMDB 配置项拓扑、变更管理（Change）、问题管理（Problem）与知识库（Knowledge）
