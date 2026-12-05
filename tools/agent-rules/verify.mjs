import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const COMMANDS = {
  rules: { cwd: '.', argv: ['node', 'tools/agent-rules/check.mjs'], note: '零依赖，无外部依赖' },
  rulesTests: {
    cwd: '.',
    argv: ['node', '--test', 'tools/agent-rules/check.test.mjs', 'tools/agent-rules/verify.test.mjs'],
    note: '零依赖，无外部依赖',
  },
  typecheck: { cwd: '.', argv: ['pnpm', 'typecheck'], note: '需先 pnpm install' },
  lint: { cwd: '.', argv: ['pnpm', 'lint:check'], note: '需先 pnpm install' },
  format: { cwd: '.', argv: ['pnpm', 'format:check'], note: '需先 pnpm install' },
  test: { cwd: '.', argv: ['pnpm', 'exec', 'vitest', 'run'], note: '需先 pnpm install；happy-dom 环境' },
  build: { cwd: '.', argv: ['pnpm', 'build'], note: '需先 pnpm install；写入 dist/' },
  audit: { cwd: '.', argv: ['pnpm', 'audit', '--prod'], note: '需网络访问 registry' },
  tla: { cwd: '.', argv: ['bash', 'tla/run.sh'], note: '需 JDK 与 tla2tools.jar（TLA2TOOLS_JAR 可覆盖）' },
}

export const ALWAYS_CHECKS = ['rules', 'rulesTests']

export const PATH_CHECKS = [
  ['src/', ['typecheck', 'lint', 'format', 'test', 'build']],
  ['tests/', ['typecheck', 'lint', 'format', 'test']],
  ['tools/agent-rules/', ['rules', 'rulesTests']],
  ['tla/', ['tla']],
  ['package.json', ['typecheck', 'lint', 'format', 'test', 'build']],
  ['pnpm-lock.yaml', ['typecheck', 'build', 'audit']],
  ['vite.config.ts', ['typecheck', 'build']],
  ['vitest.config.ts', ['typecheck', 'test']],
  ['tsconfig', ['typecheck']],
  ['biome.json', ['lint', 'format']],
  ['.github/workflows/', ['rules', 'rulesTests']],
]

export const GENERATED_ARTIFACTS = ['dist/', 'coverage/', 'tla/.cache/', '.artideck/']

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
  // 固定顺序输出，便于 --dry-run 与 CI 对比
  return Object.keys(COMMANDS).filter((name) => selected.has(name))
}

export function parseChangedPaths(stdout) {
  const seen = new Set()
  const out = []
  for (const raw of stdout.split('\n')) {
    const p = raw.trim()
    if (!p || seen.has(p)) continue
    // 测试/构建自己生成的工件不算改动，否则每次跑入口都会误触发同一批检查
    if (GENERATED_ARTIFACTS.some((g) => p === g || p.startsWith(g))) continue
    seen.add(p)
    out.push(p)
  }
  return out
}

export function changedPaths(root, opts = {}) {
  // git 默认会对非 ASCII 路径加引号并转义八进制，路径前缀匹配会静默漏掉该目录。
  // 两次调用都显式关掉 quotePath，并写进 verify.test.mjs 的回归测试。
  const invoke =
    opts.git ??
    ((fullArgs) => execFileSync('git', fullArgs, { cwd: root, encoding: 'utf8' }))
  const run = (args) => invoke(['-c', 'core.quotePath=false', ...args])
  const diff = run(['diff', 'HEAD', '--name-only'])
  const others = run(['ls-files', '--others', '--exclude-standard'])
  return parseChangedPaths(`${diff}\n${others}`)
}

function main() {
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')
  const all = args.includes('--all')
  const root = process.cwd()
  const paths = changedPaths(root)
  const plan = computePlan(paths, { all })

  if (dryRun) {
    console.log(`改动路径（${paths.length}）：`)
    for (const p of paths) console.log(`  ${p}`)
    console.log(`计划执行（${plan.length}）：${plan.join(', ') || '（无）'}`)
    return
  }

  for (const name of plan) {
    const cmd = COMMANDS[name]
    console.log(`\n▶ ${name}: ${cmd.argv.join(' ')}  [${cmd.note}]`)
    try {
      execFileSync(cmd.argv[0], cmd.argv.slice(1), {
        cwd: path.join(root, cmd.cwd),
        stdio: 'inherit',
      })
    } catch (error) {
      console.error(`\n✗ ${name} 失败（退出码 ${error.status ?? 1}），停止。`)
      process.exitCode = error.status || 1
      return
    }
  }
  console.log(`\n${GUARDRAIL_LINE}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main()
}
