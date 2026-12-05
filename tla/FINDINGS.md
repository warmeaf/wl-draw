# tla/ 反例与发现

轨迹来自 `bash tla/run.sh` 的 `workers=1` BFS（最短、可复现），TLC 2026.12.03。

## 发现 1 — 历史快照写入乱序覆盖（`NoRegression`）

- 配置：`history_persistence_no_queue.cfg`（`MaxVersion = 3`，`Serialize = FALSE`）
- 对照：`history_persistence_pass.cfg`（`Serialize = TRUE`）穷举无错，**保护确实有效**
- 结果：退出码 12，`Invariant NoRegression is violated`；7 步到达反例，77 个状态生成 / 31 个不同状态

最短轨迹（`pending` 待写、`writing` 在途、`persisted` 已落库、`maxPersisted` 历史最高）：

| 步 | 动作 | pending | writing | persisted | maxPersisted |
| --- | --- | --- | --- | --- | --- |
| 1 | Init | {} | {} | 0 | 0 |
| 2 | `Produce` | {1} | {} | 0 | 0 |
| 3 | `Produce` | {1,2} | {} | 0 | 0 |
| 4 | `Begin(1)` | {2} | {1} | 0 | 0 |
| 5 | `Begin(2)` | {} | {1,2} | 0 | 0 |
| 6 | `Complete(2)` | {} | {1} | 2 | 2 |
| 7 | `Complete(1)` | {} | {} | **1** | **2** |

第 7 步 `persisted = 1 < maxPersisted = 2`：**后完成的旧版本覆盖了已写入的新版本**。

真实代码位置（**修复前**，保留作反例定位）：

- `src/plugins/utils/indexedDB.ts` — `saveSnapshots()` 的 `writeQueue` 与 `navigator.locks.request('wl-draw-history', ...)`
- `src/plugins/utils/indexedDB.ts` — `saveSnapshotsNow()` 的 `readAllKeys → transaction → waitForTransaction`（两个独立事务）
- `src/history/persistence.ts` — `$subscribe` 每次 mutation 都触发一次 `saveSnapshots`

修复前根因：$subscribe 的每次回调各自发起一次异步写入；`readAllKeys` 与事务提交之间的 `await` 窗口允许另一次保存插入。若去掉 `writeQueue`（或浏览器不支持 `navigator.locks` 且并发跨标签），两个写入的完成顺序不再受控，旧快照后写覆盖新快照。

级别：**高**。刷新页面后会退到更早的画布，用户刚画的对象丢失。

修复方向（让整类竞态在设计上不可能发生）：把「读现有 key → 计算写计划 → 写」收进同一个事务，并让 `meta.revision` 在事务内由 `storedRevision + 1` 派生，使每次提交都完整推进版本，而不是靠完成顺序碰运气。**已落地，见文末「修复状态」。**

## 发现 2 — 懒加载插件重复注册（`NoDuplicateRegistration`）

- 配置：`lazy_plugin_load_no_dedup.cfg`（`MaxConcurrent = 2`，`Dedup = FALSE`）
- 对照：`lazy_plugin_load_pass.cfg`（`Dedup = TRUE`）穷举无错
- 结果：退出码 12，`Invariant NoDuplicateRegistration is violated`；5 步到达反例，9 个状态生成 / 6 个不同状态

最短轨迹：

| 步 | 动作 | inFlight | committed |
| --- | --- | --- | --- |
| 1 | Init | 0 | 0 |
| 2 | `StartLoad` | 1 | 0 |
| 3 | `StartLoad` | 2 | 0 |
| 4 | `CompleteLoad` | 1 | 1 |
| 5 | `CompleteLoad` | 0 | **2** |

第 3 步两个并发请求都通过了「尚未注册」检查；第 5 步同一 id 被注册两次。

真实代码位置（**修复前**，保留作反例定位）：

- `src/plugins/registry.ts` — `loadPlugin(id)`：`plugins.get(id)` 检查 → `loadingPromises.get(id)` 检查 → `await lazyPluginLoader()` → `validatePlugin` → 注册
- `src/plugins/builtin/index.ts` — 懒加载插件的注册表入口

修复前根因：`plugins.get(id)` 返回空与「登记在途 promise」之间隔着 `await`；若无 `loadingPromises` 去重，两个并发 `getByType` / `loadPlugin` 都看到「未注册」，各自执行 loader 且各自通过校验注册，`metadataCache`、快捷键冲突检查、插件状态都会出现重复项。此外依赖递归无环检测，循环依赖会让两个 load promise 互相等待挂死。

级别：**中**。产生幽灵插件、快捷键冲突误报、卸载时残留 metadata；循环依赖时永久挂起。

修复方向：保留 `loadingPromises` 作为唯一在途加载权威；把「检查 → 登记 promise → await loader → 注册」做成不可重入的单一状态机，并在注册前用 visiting 集合检测依赖环。这样重复注册与互等挂死在设计上都不可能发生。**已落地，见文末「修复状态」。**

## 结论

两个反例都发生在**两次 await 之间**，且都是通过「关掉一项保护就露出反例、加上保护就穷举无错」证明保护有效。模型本身长期保留：即使代码已修复，关掉保护仍能出反例，说明「为什么需要这项保护」。

## 修复状态（2026-12-05）

按《软件设计哲学》「定义错误不存在」落地，不再依赖可选的浏览器 API：

- **发现 1**：`src/plugins/utils/indexedDB.ts` 把「读现有 key → 计算写计划 → 写」收进**同一个 readwrite 事务**（IndexedDB 会串行化跨连接的重叠事务），TOCTOU 窗口结构性消失；快照身份改成**数组位置索引**，`exportedAt` 毫秒时间戳不再当 key，同毫秒两次快照不再互相覆盖；`meta.revision` 由事务内 `storedRevision + 1` 派生，每次提交恰好推进一次，多标签并发不会静默丢弃某次写。旧格式（无 index 的 `snapshot:<exportedAt>` 记录、单条 `snapshots` 记录）可读回。代码里已无 `navigator.locks`。`src/history/persistence.ts` 的 `$subscribe` 只按 `revision` 变化触发、合并并发写、失败不自动重试；「重试」补写当前内存状态而非重新加载（避免旧库内容覆盖较新的编辑）。
- **发现 2**：`src/plugins/pluginLoader.ts` 的 `load()` 先跑 `resolveLoadOrder`（`src/plugins/utils.ts` 的 visiting-set DFS）检测依赖环并显式拒绝，配合 `loadingPromises` 单一在途权威与 3s 超时/取消，杜绝重复注册与 promise 互等挂死；`src/plugins/registry.ts` 已拆成小 facade。
- **模型与门禁**：`tools/agent-rules/verify.mjs` 的 `PATH_CHECKS` 已把 `src/history/`、`src/plugins/`（整目录，含 `indexedDB.ts`/`registry.ts` 等具体项）映射到 `tla`，改动这些文件会自动重跑 `bash tla/run.sh`；`verify.test.mjs` 有对应回归断言。
- **浏览器实测**：`e2e/history.spec.ts`（同毫秒双快照、顺序读回、旧格式升级、单调 revision、两标签并发、屏蔽 `navigator.locks`）与 `e2e/plugins.spec.ts`（循环依赖被拒、并发加载只注册一条、快捷键冲突、拦截器否决）在真实 Chrome + 真实 IndexedDB 上验证修复后的行为，见 `REPRO.md` 与 `evidence/browser-repro.md`。
