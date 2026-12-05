#!/usr/bin/env bash
# tla/ 统一入口：逐个配置跑 TLC，并核对「退出码 + 违反的是不是声明的那条不变式」。
# 只看退出码会让「报了别的不变式」蒙混过关，所以每个配置声明预期结果与预期不变式。
set -u

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
JAR="${TLA2TOOLS_JAR:-$ROOT/tla/.cache/tla2tools.jar}"
JAVA_BIN="${JAVA:-java}"

if ! command -v "$JAVA_BIN" >/dev/null 2>&1; then
  echo "错误：找不到 java（可用 JAVA=/path/to/java 覆盖）。" >&2
  exit 2
fi
if [ ! -f "$JAR" ]; then
  echo "错误：找不到 tla2tools.jar（$JAR）。" >&2
  echo "获取：mkdir -p tla/.cache && curl -L -o tla/.cache/tla2tools.jar \\" >&2
  echo "      https://github.com/tlaplus/tlaplus/releases/download/v1.8.0/tla2tools.jar" >&2
  echo "或用 TLA2TOOLS_JAR=/path/to/tla2tools.jar 覆盖。" >&2
  exit 2
fi

# 名称 | 规格 | 配置 | 预期(pass|violation) | 预期被违反的不变式
CONFIGS=(
  "history_persistence_pass|history_persistence|history_persistence_pass.cfg|pass|"
  "history_persistence_no_queue|history_persistence|history_persistence_no_queue.cfg|violation|NoRegression"
  "lazy_plugin_load_pass|lazy_plugin_load|lazy_plugin_load_pass.cfg|pass|"
  "lazy_plugin_load_no_dedup|lazy_plugin_load|lazy_plugin_load_no_dedup.cfg|violation|NoDuplicateRegistration"
)

LOG_DIR="$(mktemp -d)"
# TLC 会把 _TTrace_* 与 states/ 写在规格所在目录，退出时清掉，不留在工作树里。
trap 'rm -rf "$LOG_DIR"; rm -f "$ROOT"/tla/*_TTrace_*; rm -rf "$ROOT/tla/states"' EXIT

fail=0
for row in "${CONFIGS[@]}"; do
  IFS='|' read -r name spec cfg expected invariant <<< "$row"
  log="$LOG_DIR/$name.log"
  # workers=1：单 worker BFS 让反例最短且可复现；多线程谁先撞上反例不保证最短。
  # 在临时目录里跑，TLC 生成的 _TTrace_* 与 states/ 不污染 tla/。
  (cd "$LOG_DIR" && "$JAVA_BIN" -cp "$JAR" tlc2.TLC -workers 1 \
    -config "$ROOT/tla/$cfg" "$ROOT/tla/$spec.tla") >"$log" 2>&1
  code=$?

  if [ "$expected" = "pass" ]; then
    if [ "$code" -ne 0 ] || ! grep -q "No error has been found" "$log"; then
      echo "✗ ${name}：期望穷举无错（退出码 0 且日志出现 No error has been found），实际退出码 ${code}" >&2
      tail -25 "$log" >&2
      fail=1
      continue
    fi
    echo "✓ ${name}：穷举无错（保护有效）"
  else
    if [ "$code" -ne 12 ] || ! grep -q "Invariant $invariant is violated" "$log"; then
      echo "✗ ${name}：期望反例（退出码 12 且日志出现 Invariant ${invariant} is violated），实际退出码 ${code}" >&2
      tail -25 "$log" >&2
      fail=1
      continue
    fi
    echo "✓ ${name}：反例命中声明的不变式 ${invariant}"
  fi
done

if [ "$fail" -ne 0 ]; then
  echo "模型检查失败：有配置不符合预期。" >&2
  exit 1
fi
echo "全部 ${#CONFIGS[@]} 个配置均符合预期"
