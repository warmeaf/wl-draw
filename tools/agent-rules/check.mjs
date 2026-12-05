import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

// 阈值全部从本仓库实测推导：
//   AGENTS.md 重建稿 41 行 / 2409 字节 → 上限取 ×1.25（52 行 / 3000 字节）
//   消融裁决后实际 36 行 / 2166 字节，仍远低于上限。
//   src/ 最坏文件 registry.ts 810 行 → 上限取 850 行
// 收紧由 baseline.json 的棘轮负责：既有违规登记豁免，新增或超过登记值一律失败。
export const LIMITS = {
  AGENTS_MD_MAX_LINES: 52,
  AGENTS_MD_MAX_BYTES: 3000,
  SOURCE_MAX_LINES: 850,
}

export const REQUIRED_SCRIPTS = ['build', 'typecheck', 'lint:check', 'format:check', 'test']

export const TOOLCHAIN_FILES = [
  'tools/agent-rules/check.mjs',
  'tools/agent-rules/check.test.mjs',
  'tools/agent-rules/verify.mjs',
  'tools/agent-rules/verify.test.mjs',
  'tools/agent-rules/baseline.json',
  'tools/agent-rules/inventory.json',
  'tla/run.sh',
]

export const ALLOWED_PUBLIC_EXT = new Set(['.webp', '.png', '.svg', '.ico', '.jpg', '.jpeg'])

export function countLines(content) {
  if (content === '') return 0
  return content.replace(/\n$/, '').split('\n').length
}

// 可注入的上下文：测试用假检出，绝不依赖真实仓库状态。
export function buildContext(fixture) {
  const files = fixture.files ?? {}
  const tracked = fixture.tracked ?? Object.keys(files)
  const baseline = fixture.baseline ?? {}
  const scripts = fixture.scripts ?? {}
  const read = (f) => {
    if (!(f in files)) throw new Error(`ENOENT: ${f}`)
    return files[f]
  }
  const listUnder = (dir, exts) =>
    Object.keys(files).filter(
      (f) => f.startsWith(dir) && (exts === undefined || exts.some((ext) => f.endsWith(ext)))
    )
  return {
    read,
    exists: (f) => f in files,
    bytes: (f) => Buffer.byteLength(files[f] ?? '', 'utf8'),
    lines: (f) => countLines(files[f] ?? ''),
    tracked: () => tracked,
    listUnder,
    scripts: () => scripts,
    baseline: () => baseline,
  }
}

export function makeContext(root) {
  const abs = (f) => path.join(root, f)
  const read = (f) => readFileSync(abs(f), 'utf8')
  const exists = (f) => existsSync(abs(f))
  const bytes = (f) => (exists(f) ? statSync(abs(f)).size : 0)
  const lines = (f) => (exists(f) ? countLines(read(f)) : 0)
  const tracked = () =>
    execFileSync('git', ['-c', 'core.quotePath=false', 'ls-files'], {
      cwd: root,
      encoding: 'utf8',
    })
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
  const listUnder = (dir, exts) => {
    const out = []
    const walk = (rel) => {
      for (const entry of readdirSync(abs(rel), { withFileTypes: true })) {
        const child = path.posix.join(rel, entry.name)
        if (entry.isDirectory()) walk(child)
        else if (exts === undefined || exts.some((ext) => child.endsWith(ext))) out.push(child)
      }
    }
    if (exists(dir)) walk(dir)
    return out.sort()
  }
  const scripts = () => {
    if (!exists('package.json')) return {}
    return JSON.parse(read('package.json')).scripts ?? {}
  }
  const baseline = () => {
    if (!exists('tools/agent-rules/baseline.json')) return {}
    return JSON.parse(read('tools/agent-rules/baseline.json'))
  }
  return { read, exists, bytes, lines, tracked, listUnder, scripts, baseline }
}

function violation(rule, file, key, message, value) {
  return { rule, file, key, message, ...(value === undefined ? {} : { value }) }
}

// 链接文字里可能嵌套一层方括号（如 `[![License](badge.svg)](LICENSE)` 徽章），
// 用 `[^\]]*` 会在内层 `]` 处截断，导致外层真实链接被漏检。
const MARKDOWN_LINK = /\[((?:[^[\]]|\[[^\]]*\])*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g

function checkLinks(rule, file, ctx) {
  if (!ctx.exists(file)) return []
  const content = ctx.read(file)
  const dir = path.posix.dirname(file)
  const out = []
  for (const match of content.matchAll(MARKDOWN_LINK)) {
    const raw = match[2]
    if (/^(https?:\/\/|mailto:|#)/.test(raw)) continue
    const target = raw.split('#')[0].replace(/^\.\//, '')
    if (target === '') continue
    const resolved = path.posix.normalize(path.posix.join(dir, target))
    if (ctx.exists(resolved)) continue
    out.push(
      violation(
        rule,
        file,
        `${file} -> ${target}`,
        `链接 ${target} 指向不存在的文件（解析为 ${resolved}）`,
        1
      )
    )
  }
  return out
}

// 规则是数据表：每条一个纯函数，输入注入的上下文，输出违规数组。
export const RULES = [
  {
    name: 'agents-md-size',
    run(ctx) {
      const file = 'AGENTS.md'
      if (!ctx.exists(file)) {
        return [violation('agents-md-size', file, file, '缺少根指令文件 AGENTS.md', 1)]
      }
      const out = []
      const lines = ctx.lines(file)
      const bytes = ctx.bytes(file)
      if (lines > LIMITS.AGENTS_MD_MAX_LINES) {
        out.push(
          violation(
            'agents-md-size',
            file,
            'AGENTS.md#lines',
            `行数 ${lines} > 上限 ${LIMITS.AGENTS_MD_MAX_LINES}`,
            lines
          )
        )
      }
      if (bytes > LIMITS.AGENTS_MD_MAX_BYTES) {
        out.push(
          violation(
            'agents-md-size',
            file,
            'AGENTS.md#bytes',
            `字节 ${bytes} > 上限 ${LIMITS.AGENTS_MD_MAX_BYTES}`,
            bytes
          )
        )
      }
      return out
    },
  },
  { name: 'agents-md-links', run: (ctx) => checkLinks('agents-md-links', 'AGENTS.md', ctx) },
  { name: 'readme-links', run: (ctx) => checkLinks('readme-links', 'README.md', ctx) },
  {
    name: 'required-scripts',
    run(ctx) {
      const scripts = ctx.scripts()
      return REQUIRED_SCRIPTS.filter((name) => !(name in scripts)).map((name) =>
        violation(
          'required-scripts',
          'package.json',
          `package.json#${name}`,
          `package.json 缺少必需脚本 "${name}"`,
          1
        )
      )
    },
  },
  {
    name: 'dist-not-tracked',
    run(ctx) {
      const hits = ctx.tracked().filter((p) => p === 'dist' || p.startsWith('dist/'))
      if (hits.length === 0) return []
      return [
        violation(
          'dist-not-tracked',
          'dist/',
          'dist/',
          `${hits.length} 个构建产物被 git 跟踪（如 ${hits[0]}）`,
          hits.length
        ),
      ]
    },
  },
  {
    name: 'source-line-cap',
    run(ctx) {
      return ctx
        .listUnder('src/', ['.ts', '.vue'])
        .map((f) => ({ f, n: ctx.lines(f) }))
        .filter(({ n }) => n > LIMITS.SOURCE_MAX_LINES)
        .map(({ f, n }) =>
          violation('source-line-cap', f, f, `源码行数 ${n} > 上限 ${LIMITS.SOURCE_MAX_LINES}`, n)
        )
    },
  },
  {
    name: 'public-assets',
    run(ctx) {
      return ctx
        .listUnder('public/')
        .filter((f) => !ALLOWED_PUBLIC_EXT.has(path.posix.extname(f)))
        .map((f) =>
          violation('public-assets', f, f, `静态素材格式 ${path.posix.extname(f)} 不在允许列表`, 1)
        )
    },
  },
  {
    name: 'toolchain-files',
    run(ctx) {
      return TOOLCHAIN_FILES.filter((f) => !ctx.exists(f)).map((f) =>
        violation('toolchain-files', f, f, `缺少工具链入口文件 ${f}`, 1)
      )
    },
  },
]

// 棘轮：waivers 里的登记项放行，但当前值超过 recorded 仍失败；无豁免的新增违规一律失败。
// 任何「无法确认」的情形（畸形 waiver、违规没有可比较的 value）都按未豁免处理，
// 绝不静默丢弃 —— 否则一个 `{}` 就能当永久豁免。
export function applyRatchet(violations, baseline) {
  const out = []
  for (const v of violations) {
    const waiver = baseline?.[v.rule]?.waivers?.[v.key]
    if (waiver === undefined) {
      out.push(v)
      continue
    }
    const recorded =
      typeof waiver === 'object' && waiver !== null ? Number(waiver.recorded) : Number(waiver)
    if (!Number.isFinite(recorded) || v.value === undefined) {
      out.push(v)
      continue
    }
    if (v.value > recorded) {
      out.push({ ...v, message: `${v.message}；棘轮：当前值 ${v.value} 超过登记值 ${recorded}` })
    }
  }
  return out
}

// 基线自身也要受检：否则往 baseline.json 里手工塞一条 waiver 就能放行任意新违规，
// 「新增违规一律失败」只是人工闸门。陈旧豁免（已无对应违规）也必须删除，不留死账。
export function checkBaselineIntegrity(rawViolations, baseline) {
  const seen = new Map()
  for (const v of rawViolations) {
    if (!seen.has(v.rule)) seen.set(v.rule, new Set())
    seen.get(v.rule).add(v.key)
  }

  const out = []
  for (const [rule, entry] of Object.entries(baseline ?? {})) {
    if (rule.startsWith('_')) continue
    for (const [key, waiver] of Object.entries(entry?.waivers ?? {})) {
      const base = 'tools/agent-rules/baseline.json'
      const shapeOk =
        typeof waiver === 'object' &&
        waiver !== null &&
        Number.isFinite(Number(waiver.recorded)) &&
        typeof waiver.reason === 'string' &&
        waiver.reason.trim() !== ''
      if (!shapeOk) {
        out.push(
          violation(
            'baseline-integrity',
            base,
            `${rule}#${key}`,
            `豁免 ${key} 缺少有效的 recorded/reason`,
            1
          )
        )
      }
      if (!seen.get(rule)?.has(key)) {
        out.push(
          violation(
            'baseline-integrity',
            base,
            `${rule}#${key}#stale`,
            `陈旧豁免 ${key} 已无对应违规，应删除`,
            1
          )
        )
      }
    }
  }
  return out
}

export function runRules(root, ctx = makeContext(root)) {
  const all = []
  for (const rule of RULES) all.push(...rule.run(ctx))
  const baseline = ctx.baseline()
  // 基线完整性违规永远不可被豁免，否则它自己就能把自己放行。
  return [...applyRatchet(all, baseline), ...checkBaselineIntegrity(all, baseline)]
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const violations = runRules(process.cwd())
  if (violations.length > 0) {
    console.error(`检查器发现 ${violations.length} 条违规：`)
    for (const v of violations) console.error(`  [${v.rule}] ${v.key}: ${v.message}`)
    process.exit(1)
  }
  console.log('检查器：全部规则通过。')
}
