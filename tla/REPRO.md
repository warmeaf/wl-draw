# 在线复现

`FINDINGS.md` 的反例来自穷举模型；这里给出在真实运行环境（浏览器 + IndexedDB + Pinia）里复现它们的方法。**断言的是修复后的正确行为** —— 修复前断言应失败，修复后反转通过。

## 环境

```bash
pnpm install
pnpm dev        # http://localhost:5173
```

浏览器 DevTools → Application → IndexedDB → `wl-draw-history` / `snapshots`。

## 复现 1 — 历史快照乱序覆盖

1. 打开两个标签页 A / B（触发跨标签交错更容易）。
2. 在 A 的 Console 里连续触发两次画布变更（画两个矩形），B 同时触发一次。
3. 每次变更都会经 `src/history/persistence.ts:60-76` 的 `$subscribe` 调用 `saveSnapshots`。
4. 观察 `snapshot:*` 记录的 `metadata.exportedAt` 与 `snapshots` 内容。

```js
// Console 里读取当前持久化内容
const req = indexedDB.open('wl-draw-history', 1)
req.onsuccess = () => {
  const db = req.result
  const tx = db.transaction('snapshots', 'readonly')
  tx.objectStore('snapshots').getAll().onsuccess = (e) => {
    console.log(e.target.result.map((r) => r.key))
  }
}
```

- **修复前断言（应失败）**：并发变更后，最终落库的版本号可能小于此前已落库的最大版本号。
- **修复后断言（应通过）**：最终落库版本单调不减；刷新页面后画布与最后一次操作一致。

若浏览器支持 `navigator.locks`，可在 Console 里临时屏蔽它以放大窗口：

```js
Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true })
```

## 复现 2 — 懒加载插件重复注册

1. 在 `src/plugins/builtin/index.ts` 的懒加载插件里选一个 id（如 `rect`）。
2. 在应用启动早期（插件尚未加载）并发发起两次解析：

```js
import { pluginRegistry } from '@/plugins/registry'
const [a, b] = await Promise.all([
  pluginRegistry.getByType('rect'),
  pluginRegistry.getByType('rect'),
])
console.log(pluginRegistry.getAllMetadata().filter((m) => m.id === 'rect').length)
```

- **修复前断言（应失败）**：`getAllMetadata()` 中出现两条同 id，或 `metadataCache` 里出现重复注册状态。
- **修复后断言（应通过）**：恰好一条；`getState(id)` 只有一个状态；卸载后 `getAllMetadata()` 不再返回该 id。

## 与模型的对应

| 模型动作 | 真实代码窗口 |
| --- | --- |
| `Begin(v)` / `Complete(v)` | `saveSnapshotsNow` 的 `readAllKeys` → `transaction` → `waitForTransaction` |
| `FailWrite(v)` | IndexedDB 事务 abort 后 `catch` 重抛 |
| `StartLoad` / `CompleteLoad` | `loadPlugin` 的 `plugins.get(id)` → `await lazyPluginLoader()` → `validatePlugin` |
| `FailLoad` | loader 抛错 / id 不一致分支 |

复现后重跑 `bash tla/run.sh`；全部 4 个配置符合预期才算修复完成。
