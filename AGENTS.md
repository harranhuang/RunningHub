# 项目上下文

## 项目简介

RunningHub 工作流性能测试工具 - 用于测试和对比 RunningHub ComfyUI 工作流的执行性能。单用户应用，无登录注册体系。

### 版本技术栈

- **Framework**: Next.js 16 (App Router)
- **Core**: React 19
- **Language**: TypeScript 5
- **UI 组件**: shadcn/ui (基于 Radix UI)
- **Styling**: Tailwind CSS 4

## 目录结构

```
├── characters/             # 角色图目录（预上传，约100张）
├── scenes/                 # 场景图目录（预上传，约100张）
├── data/                   # 服务端持久化数据
│   ├── workflows.json      # 工作流配置存储
│   └── apikey.json         # API Key 存储
├── public/                 # 静态资源
├── scripts/                # 构建与启动脚本
├── src/
│   ├── app/
│   │   ├── page.tsx            # 首页 - 性能测试
│   │   ├── settings/page.tsx   # 设置页 - 工作流配置
│   │   ├── layout.tsx          # 全局布局
│   │   └── api/                # API 路由
│   │       ├── workflows/      # 工作流 CRUD
│   │       ├── images/         # 图片列表查询
│   │       ├── apikey/         # API Key 状态查询
│   │       └── test/           # 测试执行/状态/取消
│   ├── components/ui/      # Shadcn UI 组件库
│   ├── hooks/              # 自定义 Hooks
│   ├── lib/
│   │   ├── utils.ts            # 通用工具函数 (cn)
│   │   ├── runninghub.ts       # RunningHub API 客户端封装（含响应状态检查）
│   │   ├── apikey-store.ts     # API Key 服务端文件存储
│   │   ├── workflow-parser.ts  # 工作流节点解析器
│   │   ├── workflow-store.ts   # 工作流配置持久化
│   │   └── test-manager.ts    # 测试执行管理器
│   └── server.ts
├── next.config.ts
├── package.json
└── tsconfig.json
```

## 核心业务逻辑

### 工作流配置流程
1. 用户在设置页输入 Workflow ID + API Key
2. 后端调用 `getJsonApiFormat` API 获取工作流 API 格式 JSON
3. `workflow-parser.ts` 解析 JSON，自动识别 LoadImage / CLIPTextEncode 节点
4. 通过分析 KSampler 的 positive/negative 连接关系判断正向/负向提示词节点
5. 用户为 LoadImage 节点分配"角色图"或"场景图"角色
6. 配置保存到 `data/workflows.json`（服务端持久化）

### 性能测试流程
1. 用户选择工作流 + 输入并行数(1-100)
2. 后端并行提交 N 个任务：
   - 每个任务从 characters/ 或 scenes/ 随机选图上传到 RunningHub
   - 上传返回的 fileName 填入 nodeInfoList 对应字段
   - 正向提示词填入统一提示词，负向留空
   - 调用 `createTask` API 提交
3. 后端每 3 秒轮询 RunningHub 查询任务状态 (V2 query)
4. SUCCESS 任务额外查询 V1 outputs 获取 taskCostTime
5. 所有任务完成后计算性能统计：去最高最低取平均

### API Key 管理
- 存储在服务端文件 `data/apikey.json` 中（通过 `apikey-store.ts` 管理）
- 前端通过 `/api/apikey` 端点读写，不再依赖浏览器 Cookie
- 解析工作流时，若前端未传 API Key，后端自动回退读取服务端已存储的 Key

## 包管理规范

**仅允许使用 pnpm** 作为包管理器。

## 开发规范

### 编码规范
- TypeScript strict 模式
- 禁止隐式 any
- 禁止 require() 导入（使用 ES Module import）

### Hydration 问题防范
- 严禁在 JSX 渲染逻辑中直接使用 typeof window、Date.now()、Math.random()
- 必须使用 'use client' + useEffect + useState 处理客户端动态内容

### next.config 配置规范
- 路径不写死绝对路径，使用 path.resolve / import.meta.dirname / process.cwd() 动态拼接

## UI 设计与组件规范
- 使用 shadcn/ui 组件、风格和规范
- 颜色使用语义化变量（bg-background, text-foreground 等）
- 禁止硬编码 Hex/RGB 颜色或 Tailwind 原生色盘
