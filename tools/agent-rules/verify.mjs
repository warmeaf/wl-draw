import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const COMMANDS = {
  rules: { cwd: '.', argv: ['node', 'tools/agent-rules/check.mjs'], note: '零依赖，无外部依赖' },
  rulesTests: {
    cwd: '.',
    argv: [
      'node',
      '--test',
      'tools/agent-rules/check.test.mjs',
      'tools/agent-rules/verify.test.mjs',
    ],
    note: '零依赖，无外部依赖',
  },
  typecheck: { cwd: '.', argv: ['pnpm', 'typecheck'], note: '需先 pnpm install' },
  lint: { cwd: '.', argv: ['pnpm', 'lint:check'], note: '需先 pnpm install' },
  format: { cwd: '.', argv: ['pnpm', 'format:check'], note: '需先 pnpm install' },
  test: {
    cwd: '.',
    argv: ['pnpm', 'exec', 'playwright', 'test'],
    note: '需先 pnpm install；真实浏览器 e2e（本机 Chrome，CI 用 Chromium）',
  },
  build: { cwd: '.', argv: ['pnpm', 'build'], note: '需先 pnpm install；写入 dist/' },
  // tla 必须排在 audit 之前：离线时 registry 检查失败不能把模型检查一起跳过。
  tla: {
    cwd: '.',
    argv: ['bash', 'tla/run.sh'],
    note: '需 JDK 与 tla2tools.jar（TLA2TOOLS_JAR 可覆盖）',
  },
  audit: { cwd: '.', argv: ['pnpm', 'audit', '--prod'], note: '需网络访问 registry' },
}

// 需要访问外部 registry 的检查：失败时要明确区分「环境失败」与「代码失败」。
export const ENVIRONMENT_DEPENDENT_CHECKS = new Set(['audit'])

// audit 失败时探测 registry 是否可达：可达却失败 = 真实依赖风险（必须停下），
// 不可达 = 环境失败（警告但放行，避免离线开发者/CI 抖动被误判成代码失败）。
export function registryReachable() {
  const probe =
    "fetch('https://registry.npmjs.org/-/ping',{signal:AbortSignal.timeout(5000)})" +
    '.then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))'
  try {
    execFileSync('node', ['-e', probe], { stdio: 'ignore', timeout: 10_000 })
    return true
  } catch {
    return false
  }
}

export const ALWAYS_CHECKS = ['rules', 'rulesTests']

export const PATH_CHECKS = [
  ['src/', ['typecheck', 'lint', 'format', 'test', 'build']],
  // 这三处正是 TLA+ 模型刻画的真实代码窗口（见 tla/FINDINGS.md:68），
  // 改动它们必须重跑模型，不能只靠人工记得。
  ['src/history/', ['tla']],
  // 插件注册表拆分后，并发状态机可能落在任意 src/plugins/ 文件里；整目录触发，
  // 下面的具体路径保留作意图说明（命中取并集，不会重复执行）。
  ['src/plugins/', ['tla']],
  ['src/plugins/utils/indexedDB.ts', ['tla']],
  ['src/plugins/registry.ts', ['tla']],
  ['e2e/', ['typecheck', 'lint', 'format', 'test']],
  ['tools/agent-rules/', ['rules', 'rulesTests']],
  ['tla/', ['tla']],
  ['package.json', ['typecheck', 'lint', 'format', 'test', 'build']],
  ['pnpm-lock.yaml', ['typecheck', 'build', 'audit']],
  ['vite.config.ts', ['typecheck', 'build']],
  ['playwright.config.ts', ['typecheck', 'test']],
  ['tsconfig', ['typecheck']],
  ['biome.json', ['lint', 'format']],
  ['.github/workflows/', ['rules', 'rulesTests']],
]

// 只列真正由测试/构建生成的工件。`.artideck/` 是 SDD 工作区，由 .gitignore 排除，
// 不该在这里被无条件吞掉 —— 否则该目录下任何真实改动都会被静默放行。
export const GENERATED_ARTIFACTS = ['dist/', 'coverage/', 'tla/.cache/']

// 空树对象：浅仓库（无 HEAD~1）时用它作为 diff 基线，让首次提交的全部文件都算改动。
export const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904'

export const GUARDRAIL_LINE = '自行判断本次代码改动是否遵循 AGENTS.md 的原则。'

export function computePlan(paths, opts = {}) {
  const selected = new Set(ALWAYS_CHECKS)
  if (opts.all) {
    for (const name of Object.keys(COMMANDS)) selected.add(name)
  } else {
    for (const p of paths) {
      for (const [prefix, checks] of PATH_CHECKS) {
        if (p.startsWith(prefix)) for (const name of checks) selected.add(name)
      }
    }
  }
  if (opts.skipAudit) selected.delete('audit')
  // 固定顺序输出，便于 --dry-run 与 CI 对比
  return Object.keys(COMMANDS).filter((name) => selected.has(name))
}

export function parseChangedPaths(stdout) {
  const seen = new Set()
  const out = []
  for (const raw of stdout.split('\n')) {
    const p = raw.trim()
    if (!p || seen.has(p)) continue
    // 测试/构建自己生成的工件不算改动，否则每次跑入口都会误触发同一批检查。
    // g 带尾斜杠，比较时要去掉；`p === g` 永远为假，是个死分支。
    if (GENERATED_ARTIFACTS.some((g) => p === g.slice(0, -1) || p.startsWith(g))) continue
    seen.add(p)
    out.push(p)
  }
  return out
}

// 基线决定「已提交的改动算不算改动」。只比较 HEAD 时，一旦代码提交，
// `git diff HEAD` 为空，入口就悄悄降级成只跑 rules/rulesTests —— AGENTS.md 的
// 「涉及代码更改必须校验」被绕过。用 merge-base 与上游比较可覆盖整个提交区间；
// 本地无上游时退回父提交，浅仓库退回空树。
export function resolveBase(run) {
  for (const ref of ['@{upstream}', 'origin/HEAD', 'origin/main']) {
    try {
      const out = run(['merge-base', 'HEAD', ref]).trim()
      if (out) return out
    } catch {
      // 该 ref 不存在，试下一个
    }
  }
  try {
    const parent = run(['rev-parse', 'HEAD~1']).trim()
    if (parent) return parent
  } catch {
    // 根提交
  }
  return EMPTY_TREE
}

export function changedPaths(root, opts = {}) {
  // git 默认会对非 ASCII 路径加引号并转义八进制，路径前缀匹配会静默漏掉该目录。
  // 每次调用都显式关掉 quotePath，并写进 verify.test.mjs 的回归测试。
  const invoke =
    opts.git ?? ((fullArgs) => execFileSync('git', fullArgs, { cwd: root, encoding: 'utf8' }))
  const run = (args) => invoke(['-c', 'core.quotePath=false', ...args])
  const base = opts.base ?? resolveBase(run)
  const diff = run(['diff', base, '--name-only'])
  const others = run(['ls-files', '--others', '--exclude-standard'])
  return parseChangedPaths(`${diff}\n${others}`)
}

function main() {
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')
  const all = args.includes('--all')
  const skipAudit = args.includes('--skip-audit')
  const root = process.cwd()
  const paths = changedPaths(root)
  const plan = computePlan(paths, { all, skipAudit })

  if (dryRun) {
    console.log(`改动路径（${paths.length}）：`)
    for (const p of paths) console.log(`  ${p}`)
    console.log(`计划执行（${plan.length}）：${plan.join(', ') || '（无）'}`)
    return
  }

  const environmentFailures = []
  for (const name of plan) {
    const cmd = COMMANDS[name]
    console.log(`\n▶ ${name}: ${cmd.argv.join(' ')}  [${cmd.note}]`)
    try {
      execFileSync(cmd.argv[0], cmd.argv.slice(1), {
        cwd: path.join(root, cmd.cwd),
        stdio: 'inherit',
      })
    } catch (error) {
      const status = error.status ?? 1
      if (ENVIRONMENT_DEPENDENT_CHECKS.has(name) && !registryReachable()) {
        // 环境失败：明确标注，不中止、不记失败退出码；离线可用 --skip-audit 直接跳过。
        console.warn(
          `\n⚠ ${name} 失败（退出码 ${status}）：registry 不可达，判定为环境失败。` +
            `其余检查已跑完（tla 在 audit 之前，不会被跳过）。离线可用 --skip-audit；联网后请重跑 ${name}。`
        )
        environmentFailures.push(name)
        continue
      }
      if (ENVIRONMENT_DEPENDENT_CHECKS.has(name)) {
        console.error(
          `\n✗ ${name} 失败（退出码 ${status}）且 registry 可达：这是真实的依赖风险（漏洞），停止。`
        )
        process.exitCode = status
        return
      }
      console.error(`\n✗ ${name} 失败（退出码 ${status}），停止。`)
      process.exitCode = status
      return
    }
  }
  if (environmentFailures.length > 0) {
    console.warn(`\n⚠ 环境相关检查未完成：${environmentFailures.join(', ')}（详见上方说明）。`)
  }
  console.log(`\n${GUARDRAIL_LINE}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main()
}
