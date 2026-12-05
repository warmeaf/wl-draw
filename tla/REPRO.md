# 在线复现（修复后）

`tla/FINDINGS.md` 的反例来自穷举模型；这里给出在真实运行环境（浏览器 + IndexedDB + Pinia）里验证**修复后正确行为**的方法。反例配置（`*_no_queue.cfg` / `*_no_dedup.cfg`）仍由 `bash tla/run.sh` 穷举产生，说明「为什么需要这项保护」。

## 环境

```bash
pnpm install
pnpm exec playwright test            # 全部 e2e（本机 Chrome）
pnpm exec playwright test e2e/history.spec.ts
pnpm exec playwright test e2e/plugins.spec.ts
```

`playwright.config.ts` 自动启动 `pnpm dev`；CI 上没有 Chrome，由 workflow 先 `playwright install --with-deps chromium`。浏览器 DevTools → Application → IndexedDB → `wl-draw-history` / `snapshots` 可直接看落库记录。

## 复现 1 — 历史快照乱序覆盖（已修复）

`e2e/history.spec.ts` 在真实浏览器里直接驱动 `src/plugins/utils/indexedDB.ts`：

- **同毫秒双快照**：两个 `exportedAt` 完全相同的快照写入后应读回 2 条。修复前按时间戳当 key 会撞键只剩 1 条。
- **顺序与覆盖**：写 3 条读回 3 条且顺序不变；再写 1 条读回 1 条、无陈旧残留。
- **屏蔽 `navigator.locks`**：`addInitScript` 把 `navigator.locks` 置为 `undefined`，写入仍正确。修复前跨标签保护完全依赖这个可选 API。

修复后的结构：键是 `snapshot:<index>`，`meta` 记录单调 `revision`，所有 put/delete 与读现有 key 都在**同一个 readwrite 事务**里完成。IndexedDB 串行化跨连接的重叠事务，旧写即使后完成也因 `revision` 较低被拒绝。

手工放大窗口（DevTools Console）：

```js
Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true })
```

打开两个标签页 A / B 并发触发多次画布变更，刷新后画布与最后一次操作一致；`snapshot:*` 记录的 `meta.revision` 单调不减。

## 复现 2 — 懒加载插件重复注册 / 循环依赖挂死（已修复）

`e2e/plugins.spec.ts` 在页面里动态 `import('/src/plugins/registry.ts')` 拿到应用同一个实例：

- **并发加载**：`Promise.all([getByType('rect'), getByType('rect')])` 后 `getAllPluginMetadata()` 里 `rect` 恰好一条（`loadingPromises` 单一在途权威）。
- **循环依赖**：注册 `cyc-a → cyc-b → cyc-a` 两个懒插件后 `getByType('cyc-a')` 必须被显式 `rejected`，不能永久挂起。修复前两个 load promise 互相等待，任何超时都没有。
- **快捷键冲突**：注册与懒插件 `KeyR` 冲突的插件必须抛错；修复前只遍历已加载插件、且只 warn。

## 与模型的对应

| 模型动作 | 修复后的真实代码 |
| --- | --- |
| `Begin(v)` / `Complete(v)` | `saveSnapshotsNow` 的单个 readwrite 事务：`getAll` → 计划 → put/delete → `waitForTransaction` |
| `NoRegression` | `meta.revision` 单调比较，旧写直接跳过 |
| `FailWrite(v)` | 事务 abort 后 catch 重抛，错误转成可见提示，不自动重试 |
| `StartLoad` / `CompleteLoad` | `loadPlugin` 的 `visiting` 环检测 + `loadingPromises` 去重 |
| `FailLoad` | loader 抛错 / id 不一致分支显式拒绝 |

改动 `src/history/`、`src/plugins/utils/indexedDB.ts`、`src/plugins/registry.ts` 后，`node tools/agent-rules/verify.mjs` 会自动触发 `bash tla/run.sh`；全部 4 个配置符合预期才算完成。
