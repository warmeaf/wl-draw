<div align="center">

<img src="./public/logo.webp" alt="wl-draw Logo" width="200" height="auto">

# wl-draw

**数字白板绘图应用，基于 Vue 3 和 Leafer UI 构建，提供流畅的绘图和编辑体验。**

[![Vue 3](https://img.shields.io/badge/Vue-3.5+-4FC08D?logo=vue.js&logoColor=white)](https://vuejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0+-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.4+-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)

</div>

## 项目简介

wl-draw 是一个数字白板应用，支持多种绘图工具、文本编辑、画布操作与撤销/重做。核心系统保持小而稳定，绘图工具以懒加载插件形式扩展；导出、撤销、缩放等操作以命令形式注册，UI 通过统一命令入口调用。

### 核心功能

- **绘图工具**：选择、平移、矩形、圆形、直线、箭头、画笔、文本、图片
- **画布操作**：缩放（滚轮/按钮）、空格键拖拽平移、无限画布
- **对象管理**：添加、删除、选择、移动、缩放、对齐吸附
- **历史记录**：撤销/重做，最多 50 步，快照持久化到 IndexedDB
- **导出**：PNG、JPG、JSON
- **快捷键**：工具切换、导出、撤销/重做、缩放

## 快速开始

### 环境要求

- **Node.js**：`>= 24.15.0`（`.nvmrc` 固定为 `24.22.3`，CI 同）
- **pnpm**：`>= 8.0.0`（仓库用 `preinstall` 强制 pnpm）

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm build      # vue-tsc -b && vite build
pnpm preview
```

## 校验入口（重要）

**涉及代码更改时必须执行**：

```bash
node tools/agent-rules/verify.mjs          # 按改动路径选择检查
node tools/agent-rules/verify.mjs --all    # 全量（CI 使用）
node tools/agent-rules/verify.mjs --dry-run  # 只看计划执行哪些检查
```

入口按「与上游/base 比较」取改动路径，因此提交之后运行仍会检查已提交的改动。检查项包括：零依赖规则检查器及其自测、`typecheck`、`lint:check`（`--error-on-warnings`，零容忍）、`format:check`、端到端测试、`build`、TLA+ 模型检查、`audit`。改动 `src/history/` 或 `src/plugins/`（整目录）会额外触发模型检查，因为这些是 `tla/FINDINGS.md` 刻画的并发窗口。`audit` 需要访问 registry；离线可用 `--skip-audit`，环境失败会明确标注且不跳过排在它之前的 `tla`。

规则以数据表形式定义在 `tools/agent-rules/check.mjs`；既有违规的棘轮基线在 `tools/agent-rules/baseline.json`（当前无豁免）；`tools/agent-rules/inventory.json` 是审计台账。校验完成后会打印一句护栏，提醒自行判断改动是否遵循 `AGENTS.md` 的原则。

### 代码检查与格式化

```bash
pnpm lint:check     # biome lint --error-on-warnings .
pnpm format:check   # biome format .
pnpm check          # biome check --write .
```

`biome.json` 对 `**/*.vue` 关闭 `noUnusedImports`：Biome 2.6.9 不解析 `<template>`，模板里使用的 script 绑定会被误报为未使用导入。

## 测试

**端到端测试是唯一的测试机制**（`AGENTS.md`）：

```bash
pnpm test                 # playwright test（本机用 channel: 'chrome'）
pnpm exec playwright test e2e/history.spec.ts
```

- 用例在 `e2e/` 下，用真实浏览器 + 真实 IndexedDB 验证行为。
- `playwright.config.ts` 自动启动 `pnpm dev`；CI 上没有 Chrome，`verify` job 会先 `playwright install --with-deps chromium`。
- `tools/agent-rules/*.test.mjs` 是校验工具链自身的零依赖 `node:test` 自测，不属于应用测试。

## 使用指南

1. 点击工具栏或用快捷键选择工具
2. 在画布上拖拽绘制
3. 用选择工具选中对象后移动、缩放、删除
4. 滚轮缩放；按住空格键拖拽平移

### 快捷键

| 功能 | 快捷键 |
| --- | --- |
| 选择工具 | `V` |
| 矩形工具 | `R` |
| 圆形工具 | `C` |
| 直线工具 | `L` |
| 箭头工具 | `A` |
| 画笔工具 | `P` |
| 文本工具 | `T` |
| 导出图片 | `Shift+E` |
| 导出 JSON | `Shift+J` |
| 撤销 | `Ctrl+Z` |
| 重做 | `Ctrl+Shift+Z` |
| 放大 | `Ctrl+=` |
| 缩小 | `Ctrl+-` |
| 临时平移 | 按住 `Space` |

## 项目结构

```
wl-draw/
├── public/                 # 静态资源
├── src/
│   ├── components/         # Vue 组件（CanvasBoard、Toolbar、ToolSelector…）
│   ├── composables/        # 组合式函数（events/ state/ tool/）
│   ├── commands/           # 命令注册表与内置命令（导出、撤销、缩放…）
│   ├── config/             # 画布、主题、导出、元素默认值配置
│   ├── constants/          # 常量与阈值
│   ├── canvas/             # Leafer 运行时会话与元素注册表
│   ├── history/            # 文档格式、快照迁移、持久化安装
│   ├── plugins/            # 插件注册表、事件、钩子、快捷键、内置工具插件
│   ├── stores/             # Pinia 状态（画布、历史）
│   ├── types/              # TypeScript 类型
│   ├── utils/              # 工具函数与错误处理
│   ├── App.vue
│   └── main.ts
├── e2e/                    # Playwright 端到端测试
├── tools/agent-rules/      # 校验入口、规则检查器、棘轮基线、审计台账
├── tla/                    # TLA+ 并发模型、配置与复现说明
├── .github/workflows/      # CI（push + PR）与 Pages 部署
├── package.json
└── README.md
```

## 技术栈

- **框架**：Vue 3、TypeScript、Vite 8
- **绘图引擎**：Leafer UI 2.3、`@leafer-in/editor`、`@leafer-in/viewport`、`@leafer-in/view`、`@leafer-in/arrow`、`@leafer-in/text-editor`、`@leafer-in/export`、`leafer-x-easy-snap`
- **状态**：Pinia
- **UI**：Naive UI、Tailwind CSS、VueUse、`@lucide/vue`
- **工具链**：Biome、Husky、lint-staged、commitlint、unplugin-auto-import、unplugin-vue-components、unplugin-icons、Playwright

## 架构

### 层次

```
UI 层（Vue 组件）
  → 命令/工具入口（commands/ + plugins/ 注册表）
  → 画布运行时（canvas/session + Leafer）
  → 状态与持久化（Pinia stores + history/ + IndexedDB）
```

### 插件系统

- `PluginRegistry` 是插件注册、查询、生命周期与懒加载的唯一入口
- 绘图工具插件在 `src/plugins/builtin/`，其元数据集中在一份定义表里（避免加载前后定义不一致）
- `select`、`pan` 为立即注册的核心插件；7 个绘图插件按需懒加载
- 导出/撤销/重做/缩放等「动作」由 `commands/` 注册，UI 通过 `useCommandRunner` 调用
- 事件总线、生命周期钩子、快捷键冲突检测、依赖顺序校验集中在 `src/plugins/`
- 插件依赖在注册期做环检测与在途去重，避免并发加载重复注册或死锁

### 历史与并发

- 快照以位置索引为键写入 IndexedDB；`meta.revision` 在同一个事务内由 `storedRevision + 1` 派生，每次提交恰好推进一次
- 「读现有 key → 计算写计划 → 写」全部落在**同一个 readwrite 事务**里，IndexedDB 串行化跨连接的重叠事务，TOCTOU 窗口结构性消失；多标签并发时最后提交者整体胜出，不会静默丢弃某次写
- `tla/` 里的两个模型（历史快照乱序覆盖、懒加载重复注册）用「关掉保护出反例 / 加上保护穷举无错」证明保护有效；`tla/REPRO.md` 给出浏览器复现步骤

## 开发规范

- Biome 代码检查与格式化；`lint:check` 以 `--error-on-warnings` 零容忍运行
- Husky + lint-staged 在提交前检查暂存文件
- commitlint 遵循 [Conventional Commits](https://www.conventionalcommits.org/)：`feat` / `fix` / `docs` / `style` / `refactor` / `perf` / `test` / `chore`

## 许可证

本仓库未附带 `LICENSE` 文件；如需复用代码，请先与维护者确认授权。
