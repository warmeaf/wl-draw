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

真实代码位置：

- `src/plugins/utils/indexedDB.ts:159-170` — `saveSnapshots()` 的 `writeQueue` 与 `navigator.locks.request('wl-draw-history', ...)`
- `src/plugins/utils/indexedDB.ts:118-157` — `saveSnapshotsNow()` 的 `readAllKeys → transaction → waitForTransaction`
- `src/history/persistence.ts:60-76` — `$subscribe` 每次 mutation 都触发一次 `saveSnapshots`

根因：$subscribe 的每次回调各自发起一次异步写入；`readAllKeys` 与事务提交之间的 `await` 窗口允许另一次保存插入。若去掉 `writeQueue`（或浏览器不支持 `navigator.locks` 且并发跨标签），两个写入的完成顺序不再受控，旧快照后写覆盖新快照。

级别：**高**。刷新页面后会退到更早的画布，用户刚画的对象丢失。

修复建议（让整类竞态在设计上不可能发生）：把决定权收敛成单一写入状态机 —— 保持单一 `writeQueue` + 跨标签 `navigator.locks`，并把「读现有 key → 计算写计划 → 写」改成带单调版本号的追加式写入；这样即使旧写后完成，也会因版本较低被拒绝，而不是靠完成顺序碰运气。本仓库当前已有 `writeQueue` 与 `navigator.locks` 两道保护，`pass` 配置已穷举验证其有效性。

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

真实代码位置：

- `src/plugins/registry.ts:680-...` — `loadPlugin(id)`：`this.plugins.get(id)` 检查 → `this.loadingPromises.get(id)` 检查 → `await lazyPluginLoader()` → `validatePlugin` → 注册
- `src/plugins/builtin/index.ts` — 懒加载插件的注册表入口

根因：`plugins.get(id)` 返回空与「登记在途 promise」之间隔着 `await`；若无 `loadingPromises` 去重，两个并发 `getByType` / `loadPlugin` 都看到「未注册」，各自执行 loader 且各自通过校验注册，`metadataCache`、快捷键冲突检查、插件状态都会出现重复项。

级别：**中**。产生幽灵插件、快捷键冲突误报、卸载时残留 metadata。

修复建议：保留 `loadingPromises` 作为唯一在途加载权威；把「检查 → 登记 promise → await loader → 注册」做成不可重入的单一状态机，并在注册前再次确认 `plugins` 仍为空。这样重复注册在设计上不可能发生，而不是在发现的那条调用路径上加分支。

## 结论

两个反例都发生在**两次 await 之间**，且都是通过「关掉一项保护就露出反例、加上保护就穷举无错」证明保护有效。当前代码已包含这两项保护（`writeQueue` + `navigator.locks`、`loadingPromises`），本目录的作用是把它们变成可穷举、可回归的证据；改动 `src/history/`、`src/plugins/utils/indexedDB.ts`、`src/plugins/registry.ts` 时必须重跑 `bash tla/run.sh`。
