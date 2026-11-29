# wl-draw 架构审查

- 日期：2026-11-29
- 基线：`main @ da2f290`
- 范围：`src/`、`tests/`、构建与 CI 配置、插件开发文档
- 方式：只读审查；未修改业务代码
- 当前验证状态：`pnpm build` 通过，192 个测试通过，Biome 通过，`pnpm audit --prod` 无已知漏洞

## 1. 结论

项目规模不大（`src` 约 7,677 行、118 个受版本控制文件），代码整洁，工具实现基本一文件一职责，插件注册/懒加载/回滚/快捷键解析有较完整的单测。真正的问题不在“代码写得乱”，而在**架构承诺与实际执行路径不一致**：

1. **插件系统不是唯一执行路径。** 导出、撤销/重做、缩放、删除都同时存在“插件实现”和“组件直接调用”两套路径；`ToolPlugin` 同时承载交互工具、一次性命令和后台服务三种语义，导致快捷键、工具栏、菜单里出现硬编码特判。
2. **状态所有权分散。** `store.objects` 与 `app.tree` 是两套对象清单，`canvas id` 与 `element.innerId` 是两套身份；历史、导出、选择、删除各自做查找和同步。任何一条新路径漏掉同步，就会丢对象或导出不完整。
3. **核心契约只实现了一半。** 13 个插件事件中 7 个从未 emit；`pluginEventBus.off` 实际无法取消订阅；注册表 `unregister` 无法卸载懒加载插件；文档承诺的依赖自动排序没有接入初始化流程。
4. **正确性缺口没有测试保护。** 现有 192 个测试全部集中在 `tests/plugins/`，`useToolSwitch`、`stores`、`useCanvasEvents`、工具实现和组件都没有测试；CI 只跑 build，不跑 test/lint/audit。工具切换被 hook 拒绝后状态损坏这类问题，正是测试空白区。

**建议的治理顺序**：先补安全网（测试 + CI），再修 P0 状态/契约问题，然后收敛“双状态源/双身份”，最后拆分插件贡献类型并统一命令入口。不建议大爆炸重写。

## 2. 架构现状

### 2.1 实际依赖方向

```text
UI components
  ├─→ Pinia stores ─→ Leafer App/tree
  ├─→ core composables ─→ pluginRegistry / pluginEventBus
  └─→ plugin composables (useHistory / useExportTool)

core composables
  ├─→ pluginRegistry / pluginEventBus
  ├─→ plugins/composables/useHistory
  └─→ stores

builtin plugins
  ├─→ stores
  ├─→ plugins/composables/*
  └─→ constants / types

utils/errorHandler ← 被几乎所有层直接引用
```

问题不在“有依赖”，而在**方向**：`src/composables`（核心交互）反向依赖 `src/plugins`（扩展层）；`src/plugins/composables` 又托管了历史、导出这类核心能力。`plugins` 目录实际同时是扩展层、领域服务层和工具实现层。

### 2.2 规模热点

| 文件 | 行数 | 实际职责 |
|---|---:|---|
| `src/plugins/registry.ts` | 766 | 校验、注册、回滚、hook、懒加载、状态、metadata、快捷键冲突 |
| `src/composables/events/useCanvasEvents.ts` | 437 | 绘制事件、选择弹窗、历史快照、对象拖拽、文本编辑器生命周期 |
| `src/stores/canvas.ts` | 290 | 工具状态、Leafer App 引用、对象清单、样式、快照、反序列化 |
| `src/composables/tool/useToolSwitch.ts` | 227 | 工具切换编排 + 插件状态 + 事件 + 错误处理 |
| `src/plugins/events.ts` | 354 | 13 个事件声明 + 13 个 VueUse bus + 订阅管理 |

### 2.3 值得保留的部分

- 工具实现按文件拆分，新增一个绘图工具的改动面较小。
- `PluginRegistry` 的 eager/lazy 注册都有校验、回滚、并发加载去重，测试覆盖较好。
- `config/`、`constants/`、`types/` 有初步分层，主题、阈值、时序没有散落在组件里。
- 当前构建、测试、Lint、依赖安全都是绿的，具备做渐进重构的基线。

## 3. 问题清单

### P0：正确性与状态完整性

#### P0-1 工具切换不是原子操作，hook 拒绝后状态半切换

证据：`src/composables/tool/useToolSwitch.ts:190-215`

```ts
if (oldTool) {
  await deactivatePreviousTool(oldTool, previousToolInstance)
}
if (oldTool && newTool) {
  const canSwitch = await checkToolSwitchPermission(oldTool, newTool)
  if (!canSwitch) return
}
```

`store.currentTool` 在进入 watcher 前已经是新工具；旧工具的 `onDeactivate` 已执行，`beforeToolSwitch` 返回 `false` 时却直接 return，没有回滚 `currentTool`，也没有恢复旧工具实例。结果是 UI 显示新工具、画布模式和实例仍是旧/空状态。

同一段 `:205-215` 在 `getNewToolInstance()` 返回 `null`（`createTool` 抛错）后，仍会调用 `activateNewToolPlugin()` 把插件状态置为 `activated`。

影响：插件 veto 或工具创建失败后，后续切换会重复 deactivate、重复 emit，画布模式与 UI 不一致。

建议：把“切换工具”建模成一个命令：先校验目标插件/实例，再提交 `currentTool`，失败时回到旧值并保留旧实例；状态更新只在一个地方发生。

#### P0-2 双状态源 + 双身份

证据：

- `src/stores/canvas.ts:29-31`：store 同时保存 `appInstance` 和 `objects`。
- `src/stores/canvas.ts:67-90`：添加/删除/选择分别操作 `objects` 与 `app.tree`/`editor`。
- `src/plugins/composables/useRectTool.ts:115-123`：用 `rect-${Date.now()}` 生成业务 id，再 `tree.add` 后 `addObject`。
- `src/composables/events/useCanvasEvents.ts:68-71`、`src/composables/features/useDeleteTool.ts:27-35`：又用 `element.innerId` 反查对象。

同一个对象有两套身份（业务 id、Leafer innerId）和两份清单（store 数组、Leafer tree）。当前靠每个工具手写 `tree.add + store.addObject` 维持一致；任何绕过 store 的树操作（未来的复制/粘贴、分组、层级调整、插件直接操作 tree）都会让快照/导出丢对象。`Date.now()` 也不是可靠的唯一 id。

建议：引入 `ElementRegistry`（或 `CanvasSession`）作为唯一对象权威：

- 稳定 id 只生成一次（`crypto.randomUUID()` 或直接复用 `innerId`）；
- 维护 `id ↔ element ↔ type` 映射；
- 所有 add/remove/select 都经过它；
- store 只保存可序列化的领域状态，不保存 Leafer `App`；
- 历史、导出、删除、弹窗都从 registry 读取。

#### P0-3 历史记录：首次操作不可撤销，且容量模型不可扩展

证据：

- `src/stores/history.ts:17-19`：`canUndo = currentIndex > 0`。
- `src/composables/events/useCanvasEvents.ts:217-220`：只有在 drag end 后才 `addSnapshot()`。
- 新用户第一次画图后 `snapshots.length === 1`、`currentIndex === 0`，`canUndo` 为 `false`，第一次绘制无法撤销。
- `src/stores/canvas.ts:128-164`：每个快照包含所有对象的完整 `toJSON()`。
- `src/plugins/composables/useImageTool.ts:25-49`：图片以 data URL 存入元素。
- `src/stores/history.ts:32-38` 再做一次 `JSON.parse(JSON.stringify(snapshot))`。
- `src/plugins/utils/indexedDB.ts:54-88`：每次快照都把整个 snapshots 数组重新序列化写入 IndexedDB。

影响：首次操作不可撤销；50 个全量快照（含 base64 图片）会造成内存、序列化和 IndexedDB 写入压力；并发保存时后写覆盖先写，可能持久化旧状态。

建议：应用启动时先写入空白初始快照；历史改为“文档 + 操作增量/补丁”，图片只存 asset id + Blob；持久化按 entry 追加，不重写整个数组；文档带 schema version 和迁移函数。

#### P0-4 历史持久化通过 monkey-patch Pinia action 实现

证据：`src/plugins/builtin/historyCache.ts:48-61`

```ts
originalAddSnapshot = historyStore.addSnapshot.bind(historyStore)
historyStore.addSnapshot = (snapshot) => {
  originalAddSnapshot?.call(historyStore, snapshot)
  saveSnapshots(historyStore.snapshots).catch(...)
}
```

这带来三个问题：

1. 运行时替换 store action，类型系统和调用方都看不到副作用；
2. 为了在 `onInstall` 里拿到 Pinia，`main.ts:11-20` 被迫拆成“Pinia 前/后”两阶段初始化；
3. `historyCache` 不是工具，却必须实现 `createTool: () => ({})` 才能注册。

建议：历史 store 暴露一个显式的 `persistence` 端口或 `onSnapshot` 回调；启动顺序改为 `createPinia → app.use(pinia) → initializePlugins()`，删除 `initializePluginsAfterPinia` 和重复的动态 import。

#### P0-5 事件总线契约不完整，`off` 实际失效

证据：`src/plugins/events.ts:248-269`

```ts
on(event, handler) {
  const wrappedHandler = (payload) => { ... handler(payload) ... }
  return bus.on(wrappedHandler as any)
}
off(event, handler) {
  bus.off(handler as any) // 注销的是原始 handler，不是 wrapper
}
```

`on()` 每次都会包一层 wrapper，`off()` 用原始 handler 去匹配，永远无法取消。插件文档 `docs/插件开发指南.md:636` 又明确建议使用 `pluginEventBus.off(...)`。

同时，`src/plugins/events.ts:12-210` 声明了 13 个事件，实际只有 6 个被 emit：

- 已 emit：`plugin:activated`、`plugin:deactivated`、`tool:switched`、`canvas:zoom`、`drawing:start`、`drawing:update`
- 从未 emit：`object:created`、`object:deleted`、`object:selected`、`object:modified`、`canvas:pan`、`drawing:finish`、`shortcut:triggered`

影响：插件作者按文档订阅对象生命周期事件，永远收不到；按文档调用 `off`，订阅无法清理。

建议：`off` 保存 `handler → wrapper` 映射，或直接只保留 `on` 返回的 unsubscribe；补发对象/绘制完成事件，或从类型和文档中删除未实现事件。加契约测试：每个声明的事件至少有一个核心 emit 点。

#### P0-6 `unregister` 无法卸载懒加载插件，且残留 metadata

证据：`src/plugins/registry.ts:413-443`

`unregister()` 只查 `this.plugins`；懒加载插件在 `this.lazyPlugins` 中，`deleted` 为 `false`，函数返回 `false`，`lazyPlugins` 和 `metadataCache` 原样保留。

已加载插件被卸载后，只删除 `plugins`、hooks、state，没有删除 `metadataCache`。因此 `getAllMetadata()`/`getPluginMetadata()` 仍会返回已卸载插件（`:367-399`），工具栏/快捷键映射可能看到“幽灵插件”。

建议：卸载时同时清理四个容器（plugins/lazyPlugins/metadataCache/loadingPromises），并补一条 lazy unregister 测试。

### P1：架构与可维护性

#### P1-1 `ToolPlugin` 混淆了工具、命令、后台服务

证据：

- `src/plugins/types.ts:85-98`：`ToolPlugin` 必填 `createTool`。
- `src/plugins/builtin/historyCache.ts:13-73`：后台服务用 `createTool: () => ({})` 伪装成工具。
- `src/plugins/builtin/export.ts:25-33`、`undo.ts:25-33`、`zoomIn.ts:25-33`：一次性命令把动作放在 `onActivate`。
- `src/composables/events/useKeyboardShortcuts.ts:22-24,51-57,97-143`：对 `export/exportJson/undo/redo/zoomIn/zoomOut` 做类型特判。
- `src/components/ToolSelector.vue:15-21`：用硬编码排除列表决定哪些插件进工具栏。
- `src/components/MenuDropdown.vue:19-22,124-134`、`UndoRedoButtons.vue:10`、`ZoomControls.vue:18`：组件绕过插件直接调用 core composable。

这就是“同一语义两套实现”的集中体现：插件只是元数据来源，真正的执行路径在组件里。新增一个 utility 插件时，必须同时改快捷键、工具栏、菜单和组件。

建议：把贡献拆成可判别联合：

```ts
type PluginContribution =
  | { kind: 'tool'; createTool(...): ToolInstance; capabilities: ... }
  | { kind: 'command'; id: string; run(ctx): void | Promise<void>; shortcut?: string }
  | { kind: 'service'; install(ctx): void; dispose?(): void }
```

工具栏只渲染 `kind === 'tool' && ui.showInToolbar`；所有命令（导出、撤销、重做、缩放、删除）走同一个 `CommandBus`；快捷键和菜单只调用 command id。这样 `useKeyboardShortcuts` 里的特判、`ToolSelector` 的排除列表、`historyCache` 的假 tool 都可以删除。

#### P1-2 UI 与领域类型方向倒置

`ArrowType` 定义在 `src/components/common/ArrowPicker.vue:4-17`，但被领域/状态层引用：

- `src/composables/state/useElementPopover.ts:7`
- `src/composables/state/elementPropertyUpdaters.ts:7`
- `src/composables/state/elementPropertySetters.ts:5`
- `src/composables/events/elementPropsUtils.ts:6`

同时箭头列表在 `ArrowPicker.vue:32-46`、`src/utils/typeGuards.ts:59-73`、`src/components/common/SvgIcon.vue:50-149` 各写了一遍。UI 组件成为领域枚举的权威来源，新增箭头类型要改 3-4 处。

建议：移到 `src/types/arrow.ts`，导出 `ARROW_TYPES`、`ArrowType`、`isArrowType()`；UI 只消费。

#### P1-3 元素默认值四套实现

同一组默认值出现在：

- `src/composables/state/useElementPopover.ts:20-26`
- `src/composables/state/elementPropertySetters.ts:33-39`
- `src/composables/events/elementPropsUtils.ts:11-14`
- `src/plugins/composables/useRectTool.ts:12-14` / `useCircleTool.ts:12-14`
- store 里还有一套不同的默认值：`src/stores/canvas.ts:32-37`（`strokeWidth: 2`）
- `UI_CONSTANTS.DEFAULT_END_ARROW` 只覆盖了其中两处

影响：矩形/圆形的描边宽度写死为 0，直线/箭头用 store 的 2，弹窗缺省值又是 0；改默认样式需要改 4 个地方，且容易出现“新画的对象”和“选中后弹窗”显示不一致。

建议：`src/config/elementDefaults.ts` 作为唯一来源；工具、弹窗、store 初始值都从它派生。

#### P1-4 `PluginRegistry` 是 766 行的多职责对象

它同时负责：校验、快捷键冲突、注册/回滚、hook 注册与执行、懒加载、metadata 投影、插件状态。eager 注册（`:250-323`）和 lazy 加载（`:668-725`）各自复制了一套“校验 → 冲突检查 → 注册 → 回滚”流程。

另外：

- `CORE_VERSION = '1.0.0'`（`registry.ts:20`）与 `package.json` 的 `1.1.0` 不一致，插件 `minCoreVersion` 检查会误判。
- `getDependencyOrder()`（`:620-639`）没有被初始化流程调用；`initializeBuiltinPlugins()`（`builtin/index.ts:227-263`）按数组顺序注册。文档第 57-64 行却声称“自动按依赖排序”。

建议：至少抽出 `PluginValidator`、`HookRegistry`、`LazyPluginLoader` 三个内部模块，Registry 只做 facade；core version 从构建注入；初始化显式调用依赖排序，或者删除文档承诺。

#### P1-5 `useCanvasEvents` 承担了 5 类职责，拖拽热路径还在 await

`src/composables/events/useCanvasEvents.ts` 同时处理：

- 绘制 drag start/update/end（`:107-165`、`:323-384`）
- 选择弹窗定位（`:50-90`、`:223-234`）
- 历史快照比较/创建（`:167-221`、`:400-414`）
- 对象拖拽与位置恢复（`:188-198`、`:276-321`）
- 文本 inner editor 生命周期（`:392-414`）

`handleDrag` 在每次 drag 事件里 `await pluginRegistry.getByType()` + `await getToolInstance()`（`:111-122`）。虽然不是每次都创建实例，但仍然把 60fps 热路径变成异步微任务链。

建议：拆成 `useDrawingEvents`、`useSelectionPopover`、`useSnapshotOnChange`；当前 active plugin/tool instance 在切换时缓存，drag 热路径只做同步调用。

#### P1-6 `Canvas.vue` 同时是视图和组合根

`src/components/Canvas.vue:2-20` 直接 import Leafer 及 7 个 `@leafer-in/*` 插件；`:83-127` 创建 `App`、Snap、store 绑定、工具编排、历史恢复；`:145-173` 又渲染弹窗。

建议：抽出 `src/canvas/bootstrap.ts`（或 `useLeaferApp`），负责 App 创建/销毁、插件安装、Snap、store 注入；Canvas 只保留容器、弹窗和生命周期调用。这样 Canvas 可以单测/替换渲染器。

#### P1-7 字符串 provide/inject + 静默 fallback

证据：

- `src/App.vue:20-21`：`provide('elementPopover', ...)`
- `src/components/Canvas.vue:26-29`：`inject('elementPopover', useElementPopover())`
- `src/components/ZoomControls.vue:12-15` 同样 fallback
- `src/plugins/composables/useHistory.ts:13-16` 又注入同一字符串

字符串 key 没有类型检查；fallback 会静默创建第二个 `useElementPopover()` 实例，两个实例的弹窗状态互不相关。`useHistory` 在 App setup 早期注入时，`provide` 还没执行，拿到的是 `undefined`，只是恰好不影响当前路径。

建议：`export const ElementPopoverKey: InjectionKey<ElementPopoverApi>`；组件里 required inject，缺失时直接抛错；`useElementPopover` 只允许在 App 组合根调用一次。

#### P1-8 工具实例生命周期没有收尾

`src/composables/tool/useToolInstance.ts:129-151` 定义了 `destroyAllToolInstances()`，但全仓没有调用方（grep 结果只有定义和 return）。`useCanvasTools.ts:39-42` 只清理 DOM/事件监听，没有销毁工具实例。`onDestroy` 永远不会执行。

建议：Canvas 卸载时调用 `destroyAllToolInstances()`；工具实例缓存以 plugin id 为唯一 key，统一 `getToolInstance` 和 `createToolInstanceForPlugin`。

#### P1-9 初始工具没有走激活流程

`useToolSwitch.ts:186-226` 的 `watch` 没有 `{ immediate: true }`；store 初始 `currentTool = 'select'`（`stores/canvas.ts:24`），因此：

- select 插件的 `onActivate` 不会执行；
- `plugin:activated` 不会 emit；
- `useCanvasMode` 不会对初始工具设置 mode/drag；
- 插件状态停留在 `registered`，不是 `activated`。

当前 Leafer 默认值恰好能工作，所以问题被掩盖。建议初始化完成后显式执行一次激活，或 `watch(..., { immediate: true })`。

#### P1-10 注册表不是响应式的，但 UI 用 computed 消费

`ToolSelector.vue:14-36`、`ZoomControls.vue:22-34`、`MenuDropdown.vue:17-18` 都用 `computed(() => pluginRegistry.get...())`。`pluginRegistry` 是普通单例，没有 reactive 依赖，这些 computed 只会求值一次。

内置插件在 bootstrap 时已经注册，所以首屏正常；但运行时注册/卸载插件不会更新工具栏/菜单。建议 Registry 暴露 `shallowReactive` 的 metadata 快照或版本 ref，UI 订阅它。

#### P1-11 文档与实现漂移

- `docs/插件开发指南.md:57-64` 声称注册时自动按依赖排序；实际没有。
- 事件列表（`:581-590`）包含 7 个未实现事件；只有 `drawing:finish` 有一条“可能尚未发送”的提示。
- `:636` 推荐 `pluginEventBus.off(...)`，但该 API 失效。
- `README.md:13-16` 的版本徽章仍是 TS 5.9 / Vite 7.2 / Leafer 1.10，实际已是 TS 6.0 / Vite 8.4 / Leafer 2.3。

建议：把文档中的承诺变成契约测试；不能实现的先删掉，别让插件作者按错误契约开发。

#### P1-12 CI 只 build，不跑测试/Lint/审计

`.github/workflows/node.js.yml:38-42` 只有：

```yaml
run: pnpm install
run: pnpm build
```

`pnpm exec vitest run`、`pnpm check:ci`、`pnpm audit --prod` 都不在 CI。当前 192 个测试和 Biome 只能靠本地自觉执行。最近的 ColorPicker 样式回归也说明：build 通过不代表 UI 正确。

建议 CI 至少四步：install → `check:ci` → `vitest run` → `build`；再加 `audit --prod`。如果要控制时长，可把 audit 放到 scheduled workflow。

#### P1-13 测试只覆盖插件层，核心编排零覆盖

`tests/` 下 11 个测试文件全部在 `tests/plugins/`，加 3 个 mock helper：

- 没有 `useToolSwitch` 测试 → P0-1 不会被发现。
- 没有 `stores/history` 测试 → P0-3 首次撤销不会被发现。
- 没有 `pluginRegistry.unregister(lazy)` 测试 → P0-6 不会被发现。
- 没有 `useCanvasEvents`/工具/组件测试 → 拖拽、快照、删除、弹窗路径无保护。
- 覆盖率报告只统计被加载的模块（本次只出现 `src/plugins`、`src/utils`、`tests/utils`），不代表全仓覆盖率。

建议：先补 4 条高价值测试（工具切换拒绝、首次撤销、lazy unregister、事件 off），再逐步覆盖 history/store/tool。覆盖率配置加 `include: ['src/**/*.{ts,vue}']` 和核心目录阈值，避免“高覆盖率”假象。

#### P1-14 UI 依赖 Naive UI 内部类名，插件图标是固定白名单

- `src/components/common/ColorPicker.vue:51-73` 直接覆盖 `.n-color-picker__fill/__value`。naive-ui 2.45 已改过一次类名，导致色块与文字重叠；未来 minor 升级仍可能再破。
- `src/components/IconRenderer.vue:53-75` 是手写 `iconName → component` 映射；插件 metadata 里的 `iconComponent` 是任意字符串，未注册的图标会静默渲染为空。
- 映射里还有 `FileJson2`、`FileJson` 等非 `i-lucide-*` 的裸 key，属于历史遗留。

建议：ColorPicker 尽量使用 Naive UI 支持的 slot/render 能力，或加视觉回归测试锁住 18×18 圆形/方形形态；IconRenderer 在注册插件时校验 icon name，或改为动态解析 `i-lucide-*`。

### P2：清理与收敛

| 问题 | 证据 | 建议 |
|---|---|---|
| 直线/箭头角度吸附完全复制 | `useLineTool.ts:40-68` vs `useArrowTool.ts:41-69` | 抽 `calculateSnappedEndpoint` 到 `utils/geometry.ts` |
| 矩形/圆形工具 80% 相同 | `useRectTool.ts:42-124` vs `useCircleTool.ts:42-126` | 抽共享 drag-shape 流程，参数化元素构造/最小尺寸；注意 Deletion Test，别为抽象而抽象 |
| 完成绘制模板重复 6 次 | 每个 tool 的 `finishDrawing`：生成 id → addObject → setTool(select) → selectObject | 抽 `commitElement(type, element)`，id 由 registry 生成 |
| 工具实例双缓存键 | `useToolInstance.ts:42-107` 按 `toolType`，`:76-107` 按 `pluginId` | 统一按 pluginId；`getToolInstance` 从 plugin 取 id |
| `ToolType` 定义三遍 | `constants/toolTypes.ts` + `types/toolTypes.ts:7-28` + 字面量数组 | `type ToolType = (typeof TOOL_TYPES)[keyof typeof TOOL_TYPES]` |
| `ElementType` 定义四遍 | `types/elementTypes.ts:7-17`、`ElementStyleConfig.vue:5`、`useElementPopover.ts:18`、`elementPropertyUpdaters.ts:10` | 只保留 const map 派生类型 |
| 快照/导出 DTO 重复 | `types/history.ts:5-29`、`stores/canvas.ts:128-163`、`useExportTool.ts:9-27` | 定义唯一 `CanvasDocument` + codec；版本号一处 |
| 核心服务放在 plugins 下 | `plugins/composables/useHistory.ts`、`useExportTool.ts` | 移到 `src/history/`、`src/export/`；plugins 只依赖 core |
| 错误只打 console | `utils/errorHandler.ts:146-169`，多处 catch 后继续 | 明确策略：用户操作失败要有 UI 反馈；编程错误 fail fast；不要所有层都吞 |
| 单 chunk 722 kB | build 输出 `index-*.js 722.54 kB` | 评估 Leafer/Naive UI 手动分 chunk；不是当前优先级 |

## 4. 目标架构建议

不做大爆炸重写，目标是把现有能力收敛到三个核心模块 + 一个插件贡献层：

```text
src/
  canvas/
    session.ts          # 创建/销毁 Leafer App，绑定渲染器
    elementRegistry.ts  # 唯一对象清单：id ↔ element ↔ type
    selection.ts        # 选择/弹窗锚点
  history/
    document.ts         # CanvasDocument（可序列化，无 Leafer 实例）
    codec.ts            # version + 迁移 + JSON 编解码
    historyService.ts   # 快照/增量、undo/redo、初始快照
    persistence.ts      # IndexedDB port，批量/增量写入
  commands/
    commandBus.ts       # export/undo/redo/zoom/delete 的统一入口
  plugins/
    contributions.ts    # tool | command | service 判别联合
    registry.ts         # 只做注册/查询/生命周期，不做业务
  ui/                   # 只做派生和交互，不直接操作 tree/store 内部
```

关键约束：

1. **单一对象权威**：任何代码不再同时操作 `store.objects` 和 `app.tree`；只通过 ElementRegistry。
2. **单一命令入口**：菜单、快捷键、工具栏、插件都调用同一个 CommandBus；删除 `useKeyboardShortcuts` 里的 utility 特判。
3. **单一文档契约**：历史、导出、导入、持久化共用 `CanvasDocument`；版本和迁移只在一个 codec 里。
4. **插件只依赖 core**：core 不 import `@/plugins/composables/*`；`useHistory`/`useExportTool` 迁出 plugins。
5. **贡献类型可判别**：只有 `kind: 'tool'` 需要 `createTool`；service 不再伪装成工具。

## 5. 建议的落地批次

### Batch 0：安全网（不改行为）

- 补测试：工具切换被 hook 拒绝、首次绘制撤销、lazy unregister、事件 `off`。
- CI 加 `check:ci` + `vitest run`；coverage include `src/**`。
- 给事件总线加契约测试：每个声明事件必须有 emit 点（或标记为未实现）。

验收：新增测试在修复前失败、修复后通过；CI 能阻止回归。

### Batch 1：P0 正确性

- 重写工具切换为原子命令（P0-1）。
- 修 `pluginEventBus.off`，补齐或删除未实现事件（P0-5）。
- 修 `unregister` 的 lazy/metadata 清理（P0-6）。
- 启动时写入初始空白快照（P0-3 的第一步）。

验收：4 条回归测试通过；手动切换工具、撤销/重做、插件卸载正常。

### Batch 2：收敛对象身份与状态

- 引入 ElementRegistry；迁移 add/remove/select/删除/弹窗/导出/快照。
- store 移除 `appInstance` 和 Leafer 元素，只保留可序列化状态。
- 删除 `CanvasObject` 与 `tree` 的双写路径。

验收：所有对象操作只经过 registry；导出/快照/选择在新增/删除/拖拽后一致；现有 192 测试 + 新测试通过。

### Batch 3：插件贡献类型与统一命令

- 引入 `tool | command | service` 判别联合。
- export/undo/redo/zoom/delete 全部迁到 CommandBus。
- 工具栏/菜单/快捷键只消费 metadata/command id，删除硬编码特判。
- historyCache 改成 service，移除两阶段初始化。

验收：新增一个 utility 命令不需要改 UI 组件；快捷键冲突/权限行为有测试。

### Batch 4：历史与持久化

- `CanvasDocument` + codec + version。
- 快照改增量或命令日志；图片 asset 化。
- IndexedDB 增量写入，处理并发写。

验收：50 步历史 + 多张图片下内存/写入可接受；刷新后恢复正确；首次操作可撤销。

### Batch 5：清理与文档

- 抽共享 geometry/commit 逻辑，删除重复 defaults/type 定义。
- ArrowType 移到 types；provide/inject 改 InjectionKey。
- README/插件指南与实现对齐；删除未实现承诺。

验收：Biome 0 error；重复定义清单归零；文档示例可运行。

## 6. 质量门禁建议

| 门禁 | 现在 | 建议 |
|---|---|---|
| 类型检查 | build 内执行 | 保持 |
| 单测 | 本地手动 | CI 必跑；核心目录覆盖率阈值 |
| Lint/格式 | 本地手动 | CI 必跑 `biome ci` |
| 依赖安全 | 本地手动 | CI/scheduled `pnpm audit --prod` |
| 事件/hook 契约 | 无 | 契约测试：声明的事件有 emit，hook 有调用点 |
| 架构边界 | 无 | dependency-cruiser 或 Biome import 限制：core 不得 import plugins；plugins 不得 import components |
| UI 回归 | 手动 | ColorPicker/弹窗加截图回归（至少圆/方两种形态） |

## 7. 不建议做的事

- **不要直接重写整个插件系统。** 现有 registry 的校验、回滚、懒加载、并发去重是有价值的，问题在职责边界和调用路径，不在实现质量。
- **不要为每个工具抽新接口。** 工具实现重复的部分（矩形/圆形、直线/箭头）适合抽共享函数，但不适合为“未来可能的工具”造抽象。
- **不要保留两套命令路径做兼容。** 迁移完 export/undo/zoom 后，删除组件里的直接调用，否则新旧路径会继续分叉。
- **不要用目录搬迁代替解耦。** 把 `useHistory` 从 plugins 移到 history 目录只是第一步，关键是 core 不再依赖插件层、对象只经过 registry。

## 8. 审查限制

- 本次是静态审查，未对每个 P0 写复现脚本；P0-1/P0-3/P0-6 的结论来自调用顺序和状态读写，建议 Batch 0 用失败测试确认。
- 未做真实大图/50 步历史的性能基准；“容量不可扩展”是基于数据结构的判断，不是实测数字。
- 未评估 Leafer 2.3.4 的运行时行为差异；依赖升级后的冒烟测试只覆盖加载、矩形绘制、菜单和颜色面板。
