import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ALWAYS_CHECKS,
  COMMANDS,
  EMPTY_TREE,
  GENERATED_ARTIFACTS,
  GUARDRAIL_LINE,
  PATH_CHECKS,
  changedPaths,
  computePlan,
  parseChangedPaths,
  resolveBase,
} from './verify.mjs'

test('computePlan: 无改动也跑永远检查项', () => {
  assert.deepEqual(computePlan([]), ALWAYS_CHECKS)
})

test('computePlan: src/ 触发 typecheck / lint / format / test / build', () => {
  const plan = computePlan(['src/components/Toolbar.vue'])
  for (const name of ['typecheck', 'lint', 'format', 'test', 'build']) {
    assert.ok(plan.includes(name), `缺少 ${name}`)
  }
  assert.ok(!plan.includes('tla'), '普通 src 文件不应触发模型检查')
})

test('computePlan: 并发模型涉及的 src 文件触发 tla', () => {
  for (const p of [
    'src/history/persistence.ts',
    'src/plugins/utils/indexedDB.ts',
    'src/plugins/registry.ts',
    'src/plugins/pluginLoader.ts',
  ]) {
    assert.ok(computePlan([p]).includes('tla'), `${p} 改动必须重跑 TLA+ 模型`)
  }
})

test('computePlan: tla/ 触发模型检查', () => {
  assert.ok(computePlan(['tla/history_persistence.tla']).includes('tla'))
})

test('computePlan: e2e 用例与 Playwright 配置触发端到端测试', () => {
  for (const p of ['e2e/smoke.spec.ts', 'playwright.config.ts']) {
    assert.ok(computePlan([p]).includes('test'), `${p} 改动必须跑 e2e`)
  }
  assert.ok(!computePlan(['src/components/Toolbar.vue']).includes('tla'))
})

test('computePlan: 未映射的路径不额外触发', () => {
  assert.deepEqual(computePlan(['README.md']), ALWAYS_CHECKS)
})

test('computePlan: --all 跑全部且顺序稳定', () => {
  const expected = Object.keys(COMMANDS)
  assert.deepEqual(computePlan([], { all: true }), expected)
  assert.deepEqual(computePlan(['src/a.ts'], { all: true }), expected)
})

test('computePlan: --skip-audit 移除网络项', () => {
  assert.ok(!computePlan([], { all: true, skipAudit: true }).includes('audit'))
  assert.ok(computePlan([], { all: true, skipAudit: true }).includes('tla'))
})

test('COMMANDS: tla 排在 audit 之前（网络失败不会跳过模型检查）', () => {
  const keys = Object.keys(COMMANDS)
  assert.ok(keys.indexOf('tla') < keys.indexOf('audit'))
})

test('computePlan: 多路径命中取并集且去重', () => {
  const plan = computePlan(['src/a.ts', 'src/b.ts', 'tla/x.tla'])
  assert.equal(new Set(plan).size, plan.length)
  assert.ok(plan.includes('tla') && plan.includes('build'))
})

test('parseChangedPaths: 非 ASCII 路径不被吞掉', () => {
  const stdout = 'src/a.ts\ndocs/插件开发指南.md\ntla/反例.cfg\n'
  assert.deepEqual(parseChangedPaths(stdout), ['src/a.ts', 'docs/插件开发指南.md', 'tla/反例.cfg'])
})

test('parseChangedPaths: 生成的工件不算改动', () => {
  const stdout = `dist/index.html\ncoverage/lcov.info\ntla/.cache/tla2tools.jar\nsrc/a.ts\n`
  assert.deepEqual(parseChangedPaths(stdout), ['src/a.ts'])
  for (const prefix of GENERATED_ARTIFACTS) assert.ok(prefix.endsWith('/'))
})

test('parseChangedPaths: .artideck/ 不再被静默丢弃', () => {
  assert.deepEqual(parseChangedPaths('.artideck/sdd/x/progress.md\nsrc/a.ts\n'), [
    '.artideck/sdd/x/progress.md',
    'src/a.ts',
  ])
})

test('parseChangedPaths: 去重与空白行', () => {
  assert.deepEqual(parseChangedPaths('src/a.ts\n\nsrc/a.ts\n  src/b.ts  \n'), [
    'src/a.ts',
    'src/b.ts',
  ])
})

test('changedPaths: 两次 git 调用都带 core.quotePath=false', () => {
  const calls = []
  const git = (args) => {
    calls.push(args)
    return args[2] === 'diff' ? 'src/a.ts\ndocs/插件开发指南.md\n' : 'tla/反例.cfg\n'
  }
  const paths = changedPaths('/fake-checkout', { git, base: 'fakebase' })
  assert.equal(calls.length, 2)
  for (const args of calls) {
    assert.deepEqual(args.slice(0, 2), ['-c', 'core.quotePath=false'])
  }
  assert.deepEqual(paths, ['src/a.ts', 'docs/插件开发指南.md', 'tla/反例.cfg'])
})

test('changedPaths: 工作树改动 + 未跟踪文件都算改动', () => {
  const git = (args) => (args[2] === 'diff' ? 'src/a.ts\n' : 'tools/agent-rules/new.mjs\n')
  assert.deepEqual(changedPaths('/fake-checkout', { git, base: 'fakebase' }), [
    'src/a.ts',
    'tools/agent-rules/new.mjs',
  ])
})

test('changedPaths: 提交后仍校验（diff 基于 base 而非 HEAD）', () => {
  const calls = []
  const git = (args) => {
    calls.push(args)
    if (args[2] === 'merge-base' && args[4] === '@{upstream}') return 'base1\n'
    if (args[2] === 'diff') return 'src/committed.ts\nsrc/worktree.ts\n'
    return ''
  }
  const paths = changedPaths('/fake-checkout', { git })
  const diffArgs = calls.find((a) => a[2] === 'diff')
  assert.ok(diffArgs.includes('base1'), 'diff 必须针对 merge-base')
  assert.ok(!diffArgs.includes('HEAD'), '提交后的改动不能被 git diff HEAD 漏掉')
  assert.deepEqual(paths, ['src/committed.ts', 'src/worktree.ts'])
})

test('resolveBase: 无上游时退回 HEAD~1，浅仓库退回空树', () => {
  // resolveBase 收到的是「已剥掉 -c 前缀」的 run，参数从 [0] 开始。
  const withParent = (args) => {
    if (args[0] === 'merge-base') throw new Error('no upstream')
    if (args[0] === 'rev-parse') return 'parent1\n'
    return ''
  }
  assert.equal(resolveBase(withParent), 'parent1')
  const rootsOnly = () => {
    throw new Error('no ref')
  }
  assert.equal(resolveBase(rootsOnly), EMPTY_TREE)
})

test('PATH_CHECKS: 每个映射的检查名都在 COMMANDS 里', () => {
  for (const [, checks] of PATH_CHECKS) {
    for (const name of checks) assert.ok(name in COMMANDS, `未知检查 ${name}`)
  }
  for (const name of ALWAYS_CHECKS) assert.ok(name in COMMANDS)
})

test('护栏只有一句话且指回 AGENTS.md', () => {
  assert.match(GUARDRAIL_LINE, /AGENTS\.md/)
  assert.equal(GUARDRAIL_LINE.split('。').filter(Boolean).length, 1)
})
