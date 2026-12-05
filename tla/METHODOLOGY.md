# tla/ 建模方法

本目录把项目里两处**隐式并发状态机**变成可穷举的模型。判据只有一个：

> **两次 `await` 之间，另一个请求能不能插进来改同一份状态？** 能，就是一个待建模的交错。

## 目录与职责

| 文件 | 作用 |
| --- | --- |
| `history_persistence.tla` | 历史快照写入 IndexedDB 的乱序完成问题 |
| `lazy_plugin_load.tla` | 懒加载插件并发加载时的重复注册问题 |
| `*_pass.cfg` | 打开保护，期望穷举无错 |
| `*_no_queue.cfg` / `*_no_dedup.cfg` | 关掉同一项保护，期望露出反例 |
| `run.sh` | 统一入口：逐个配置跑 TLC 并核对预期 |
| `FINDINGS.md` | 反例轨迹 + 真实代码位置 + 根因 + 修复建议 |
| `REPRO.md` | 如何在真实环境里在线复现 |

## 建模写法（长期约定）

- **不变式写「系统自己的承诺」**，不写平凡式：`NoRegression`（持久化版本从不倒退）、`NoDuplicateRegistration`（同一 id 最多注册一次）。
- **对照配置必须可被反证**：声称「某保护有效」的 `pass` 配置，一定配一个**关掉该保护**的 `violation` 配置。只跑 pass 说明不了任何事。
- **集合有界**：`MaxVersion = 3`、`MaxConcurrent = 2`，计数器取有限区间 —— 这是 TLC 能穷举的前提，反例仍对应真实交错。
- **错误是显式动作**：`FailWrite`（IndexedDB 事务失败后重试）、`FailLoad`（loader 抛错）建成独立动作，不藏在分支里。
- **反例都发生在两次 `await` 之间**：`Complete(v)` 与 `CompleteLoad` 分别对应真实代码里另一个请求能插入的窗口。

## run.sh 的编排契约

每个配置声明四件事：`名称 | 规格 | 配置 | 预期(pass|violation) | 预期被违反的不变式`。

- `pass`：TLC 退出码 0，且日志出现 `No error has been found`。
- `violation`：TLC 退出码 12，且日志明确出现 `Invariant <声明的那条> is violated`。
- 任一不符即失败、非 0 退出；失败时打印该配置日志尾部。
- `workers=1`：单 worker BFS 让反例最短且可复现，`FINDINGS.md` 的轨迹以此为准。
- 末尾打印 `全部 N 个配置均符合预期`，让 `tools/agent-rules/verify.mjs` 与 CI 能直接判定。
- 依赖用 `JAVA` / `TLA2TOOLS_JAR` 覆盖；找不到时明确报错退出，不静默跳过。

## 依赖

```bash
mkdir -p tla/.cache
curl -L -o tla/.cache/tla2tools.jar \
  https://github.com/tlaplus/tlaplus/releases/download/v1.8.0/tla2tools.jar
```

`tla/.cache/` 已在 `.gitignore` 中忽略，jar 不入库。

## 什么时候加新模型

改了共享状态、新增 `await`、或发现「两次操作交错后结果不对」时，先问上面那个判据；能插入就新建一个 `.tla` + 至少一对 `pass` / `violation` 配置，把反例轨迹和真实代码位置写进 `FINDINGS.md`。**改了 `tla/` 之后必须跑 `run.sh`**，全部配置符合预期才算完成 —— 这一条挂在 `verify.mjs` 的 `tla/` 路径触发和 CI 里。

## 修复的判据

让整类竞态在设计上不可能发生，而不是在发现的那条路径上加分支补丁。改完回头看模型：关掉保护仍能出反例，加上保护后 `pass` 配置穷举无错。
