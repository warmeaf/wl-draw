import test from 'node:test'
import assert from 'node:assert/strict'
import { applyRatchet, runRules, buildContext, countLines, LIMITS } from './check.mjs'

const SCRIPTS = {
  build: '',
  typecheck: '',
  'lint:check': '',
  'format:check': '',
  test: '',
}

const BASE_FILES = {
  'AGENTS.md': '# AGENTS.md\n\n见 [tla/FINDINGS.md](tla/FINDINGS.md)。\n',
  'package.json': '{}',
  'README.md': '# README\n',
  'tla/FINDINGS.md': 'x',
  'tla/run.sh': '#!/bin/sh\n',
  'tools/agent-rules/check.mjs': '',
  'tools/agent-rules/check.test.mjs': '',
  'tools/agent-rules/verify.mjs': '',
  'tools/agent-rules/verify.test.mjs': '',
  'tools/agent-rules/baseline.json': '{}',
  'tools/agent-rules/inventory.json': '{}',
  'public/logo.webp': 'x',
  'src/a.ts': 'export const a = 1\n',
}

function check(overrides = {}) {
  const files = { ...BASE_FILES, ...overrides.files }
  for (const f of overrides.remove ?? []) delete files[f]
  const tracked = overrides.tracked ?? Object.keys(files)
  return runRules(
    '/fake-checkout',
    buildContext({
      files,
      tracked,
      scripts: overrides.scripts ?? SCRIPTS,
      baseline: overrides.baseline ?? {},
    })
  )
}

function of(violations, rule) {
  return violations.filter((v) => v.rule === rule)
}

test('基础合规检出：零违规', () => {
  assert.deepEqual(check(), [], '全合规的假检出不应产生任何违规')
})

test('countLines: 空 / 尾换行 / 多行', () => {
  assert.equal(countLines(''), 0)
  assert.equal(countLines('a\n'), 1)
  assert.equal(countLines('a\nb'), 2)
  assert.equal(countLines('a\nb\n'), 2)
})

test('agents-md-size: 超出行数上限被抓到', () => {
  const violations = check({ files: { 'AGENTS.md': `${Array(53).fill('x').join('\n')}\n` } })
  const hits = of(violations, 'agents-md-size').filter((v) => v.key === 'AGENTS.md#lines')
  assert.equal(hits.length, 1)
  assert.match(hits[0].message, /53 > 上限 52/)
})

test('agents-md-size: 正好等于行数上限不误报', () => {
  const violations = check({ files: { 'AGENTS.md': `${Array(52).fill('x').join('\n')}\n` } })
  assert.equal(of(violations, 'agents-md-size').length, 0)
})

test('agents-md-size: 超出字节上限被抓到', () => {
  const violations = check({ files: { 'AGENTS.md': 'x'.repeat(3001) } })
  const hits = of(violations, 'agents-md-size').filter((v) => v.key === 'AGENTS.md#bytes')
  assert.equal(hits.length, 1)
  assert.match(hits[0].message, /3001 > 上限 3000/)
})

test('agents-md-size: 正好等于字节上限不误报', () => {
  const violations = check({ files: { 'AGENTS.md': 'x'.repeat(3000) } })
  assert.equal(of(violations, 'agents-md-size').length, 0)
})

test('agents-md-links: 失效链接被抓到', () => {
  const violations = check({ files: { 'AGENTS.md': '[x](missing.md)\n' } })
  assert.deepEqual(
    of(violations, 'agents-md-links').map((v) => v.key),
    ['AGENTS.md -> missing.md']
  )
})

test('agents-md-links: 有效链接 / 外链 / 锚点均不误报', () => {
  const violations = check({
    files: {
      'AGENTS.md': '[a](tla/FINDINGS.md) [b](https://example.com) [c](#top) [d](mailto:a@b.c)\n',
    },
  })
  assert.equal(of(violations, 'agents-md-links').length, 0)
})

test('readme-links: 失效链接被抓到', () => {
  const violations = check({ files: { 'README.md': '[x](./docs/插件开发指南.md)\n' } })
  assert.deepEqual(
    of(violations, 'readme-links').map((v) => v.key),
    ['README.md -> docs/插件开发指南.md']
  )
})

test('readme-links: 棘轮基线豁免生效', () => {
  const violations = check({
    files: { 'README.md': '[x](./docs/插件开发指南.md)\n' },
    baseline: {
      'readme-links': {
        waivers: { 'README.md -> docs/插件开发指南.md': { recorded: 1, reason: '审计时既有' } },
      },
    },
  })
  assert.equal(of(violations, 'readme-links').length, 0)
})

test('readme-links: 登记项超过登记值一律失败', () => {
  const violations = check({
    files: { 'README.md': '[x](./docs/插件开发指南.md)\n' },
    baseline: {
      'readme-links': {
        waivers: { 'README.md -> docs/插件开发指南.md': { recorded: 0, reason: '低于当前值' } },
      },
    },
  })
  const hits = of(violations, 'readme-links')
  assert.equal(hits.length, 1)
  assert.match(hits[0].message, /棘轮/)
})

test('readme-links: 新增违规（无豁免）仍被拦下', () => {
  const violations = check({
    files: { 'README.md': '[x](./docs/插件开发指南.md) [y](./docs/other.md)\n' },
    baseline: {
      'readme-links': {
        waivers: { 'README.md -> docs/插件开发指南.md': { recorded: 1, reason: '审计时既有' } },
      },
    },
  })
  assert.deepEqual(
    of(violations, 'readme-links').map((v) => v.key),
    ['README.md -> docs/other.md']
  )
})

test('required-scripts: 缺必需脚本被抓到', () => {
  const scripts = { ...SCRIPTS }
  delete scripts.test
  const violations = check({ scripts })
  assert.deepEqual(
    of(violations, 'required-scripts').map((v) => v.key),
    ['package.json#test']
  )
})

test('dist-not-tracked: 构建产物入库被抓到', () => {
  const violations = check({ tracked: ['AGENTS.md', 'dist/index.html'] })
  assert.equal(of(violations, 'dist-not-tracked').length, 1)
})

test('source-line-cap: 851 行被抓到', () => {
  const violations = check({ files: { 'src/b.ts': `${Array(851).fill('x').join('\n')}\n` } })
  const hits = of(violations, 'source-line-cap')
  assert.equal(hits.length, 1)
  assert.match(hits[0].message, /851 > 上限 850/)
})

test('source-line-cap: 正好 850 行不误报', () => {
  const violations = check({ files: { 'src/b.ts': `${Array(850).fill('x').join('\n')}\n` } })
  assert.equal(of(violations, 'source-line-cap').length, 0)
})

test('public-assets: 禁止格式被抓到', () => {
  const violations = check({ files: { 'public/a.gif': 'x' } })
  assert.deepEqual(
    of(violations, 'public-assets').map((v) => v.key),
    ['public/a.gif']
  )
})

test('toolchain-files: 缺入口被抓到', () => {
  const violations = check({ remove: ['tla/run.sh'] })
  assert.deepEqual(
    of(violations, 'toolchain-files').map((v) => v.key),
    ['tla/run.sh']
  )
})

test('LIMITS 与仓库实测一致（41 行 / 2409 字节 / 最坏 810 行）', () => {
  assert.equal(LIMITS.AGENTS_MD_MAX_LINES, 52)
  assert.equal(LIMITS.AGENTS_MD_MAX_BYTES, 3000)
  assert.equal(LIMITS.SOURCE_MAX_LINES, 850)
})

// ---- H2/D8 回归：规则链自身不得再被绕过 ----

test('readme-links: 嵌套图片徽章里的链接也被抓到', () => {
  const violations = check({
    files: {
      'README.md': '[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)\n',
    },
  })
  assert.deepEqual(
    of(violations, 'readme-links').map((v) => v.key),
    ['README.md -> LICENSE']
  )
})

test('applyRatchet: 空对象 waiver 不能成为永久豁免', () => {
  const violations = applyRatchet(
    [{ rule: 'r', file: 'f', key: 'k', message: 'm', value: 5 }],
    { r: { waivers: { k: {} } } }
  )
  assert.equal(violations.length, 1, 'recorded 缺失的 waiver 必须让违规继续上报')
})

test('applyRatchet: 无 value 的违规不会被豁免静默丢弃', () => {
  const violations = applyRatchet([{ rule: 'r', file: 'f', key: 'k', message: 'm' }], {
    r: { waivers: { k: { recorded: 1, reason: 'x' } } },
  })
  assert.equal(violations.length, 1, '无法比较的违规不能被棘轮放行')
})

test('baseline-integrity: 缺 recorded/reason 的 waiver 被抓到', () => {
  const violations = check({
    baseline: { 'readme-links': { waivers: { 'README.md -> x.md': {} } } },
  })
  assert.ok(
    of(violations, 'baseline-integrity').some((v) => v.key.includes('README.md -> x.md')),
    '畸形 waiver 必须被检查器本身拦下'
  )
})

test('baseline-integrity: 陈旧豁免（已无对应违规）被抓到', () => {
  const violations = check({
    baseline: {
      'readme-links': {
        waivers: { 'README.md -> gone.md': { recorded: 1, reason: '已删除的链接' } },
      },
    },
  })
  assert.ok(
    of(violations, 'baseline-integrity').some((v) => v.key.includes('gone.md')),
    '不再对应任何真实违规的豁免必须删除'
  )
})

test('baseline-integrity: 合法且正在使用的豁免不误报', () => {
  const violations = check({
    files: { 'README.md': '[x](./docs/old.md)\n' },
    baseline: {
      'readme-links': {
        waivers: { 'README.md -> docs/old.md': { recorded: 1, reason: '审计时既有' } },
      },
    },
  })
  assert.equal(of(violations, 'baseline-integrity').length, 0)
  assert.equal(of(violations, 'readme-links').length, 0)
})
