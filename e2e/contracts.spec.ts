import { expect, test } from '@playwright/test'

// 这些用例在真实浏览器里 import 应用的真实模块（无 mock、无 happy-dom），
// 覆盖原先由单测保护、但用户流程用例不易精确断言的边界与契约。

test('快捷键规范化/解析/匹配的边界与 Ctrl/Meta 一致性', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const specifier = '/src/plugins/shortcut.ts'
    const s = await import(/* @vite-ignore */ specifier)
    const normalized = [
      s.normalizeShortcut(''),
      s.normalizeShortcut('ctrl+keyz'),
      s.normalizeShortcut('Meta+KeyZ'),
      s.normalizeShortcut('shift+ctrl+keye'),
      s.normalizeShortcut('alt+keya'),
      s.normalizeShortcut('Ctrl'),
    ]
    const parsed = s.parseShortcut('ctrl+shift+keyz')
    const ctrlZ = s.parseShortcut('Ctrl+KeyZ')
    const conflict = s.checkShortcutConflict('Meta+KeyZ', [
      { pluginId: 'x', shortcut: 'Ctrl+KeyZ' },
    ])
    return {
      normalized,
      parsed,
      conflictCount: conflict.length,
      matchCtrl: ctrlZ
        ? s.matchShortcut(new KeyboardEvent('keydown', { code: 'KeyZ', ctrlKey: true }), ctrlZ)
        : null,
      matchCmd: ctrlZ
        ? s.matchShortcut(new KeyboardEvent('keydown', { code: 'KeyZ', metaKey: true }), ctrlZ)
        : null,
      mismatch: ctrlZ
        ? s.matchShortcut(new KeyboardEvent('keydown', { code: 'KeyZ' }), ctrlZ)
        : null,
      wrongKey: ctrlZ
        ? s.matchShortcut(new KeyboardEvent('keydown', { code: 'KeyX', ctrlKey: true }), ctrlZ)
        : null,
    }
  })
  expect(result.normalized).toEqual([
    '',
    'Ctrl+keyz',
    'Ctrl+KeyZ',
    'Ctrl+Shift+keye',
    'Alt+keya',
    '',
  ])
  expect(result.parsed).toEqual({ key: 'keyz', ctrl: true, shift: true, alt: false, meta: false })
  expect(result.conflictCount).toBe(1)
  expect(result.matchCtrl).toBe(true)
  expect(result.matchCmd).toBe(true)
  expect(result.mismatch).toBe(false)
  expect(result.wrongKey).toBe(false)
})

test('CommandRegistry 注册、查重、非法 id 与运行', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const specifier = '/src/commands/registry.ts'
    const { CommandRegistry, toCommandId } = await import(/* @vite-ignore */ specifier)
    const registry = new CommandRegistry()
    let calls = 0
    registry.register({ id: toCommandId('alpha'), label: 'Alpha', run: () => void calls++ })
    let duplicate = false
    try {
      registry.register({ id: toCommandId('alpha'), label: 'Again', run: () => {} })
    } catch {
      duplicate = true
    }
    let invalid = false
    try {
      toCommandId('has space')
    } catch {
      invalid = true
    }
    const executed = await registry.run('alpha', {} as never)
    const missing = await registry.run('nope', {} as never)
    return {
      size: registry.getAll().length,
      label: registry.get('alpha')?.label,
      duplicate,
      invalid,
      calls,
      executed,
      missing,
    }
  })
  expect(result.size).toBe(1)
  expect(result.label).toBe('Alpha')
  expect(result.duplicate).toBe(true)
  expect(result.invalid).toBe(true)
  expect(result.calls).toBe(1)
  expect(result.executed).toBe(true)
  expect(result.missing).toBe(false)
})

test('ElementRegistry 重复 id 抛错且不留脏状态', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const specifier = '/src/canvas/session.ts'
    const { ElementRegistry } = await import(/* @vite-ignore */ specifier)
    const registry = new ElementRegistry()
    const element = { innerId: 42 } as never
    registry.add({ id: 'a', type: 'rect', element })
    let threw = false
    try {
      registry.add({ id: 'a', type: 'circle', element })
    } catch {
      threw = true
    }
    return {
      threw,
      size: registry.size,
      byInnerId: registry.getByInnerId(42)?.type,
      removed: registry.remove('a')?.type,
      sizeAfterRemove: registry.size,
    }
  })
  expect(result.threw).toBe(true)
  expect(result.size).toBe(1)
  expect(result.byInnerId).toBe('rect')
  expect(result.removed).toBe('rect')
  expect(result.sizeAfterRemove).toBe(0)
})

test('依赖拓扑排序按依赖优先，环被显式拒绝', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const specifier = '/src/plugins/utils.ts'
    const { getDependencyOrder, resolveLoadOrder } = await import(/* @vite-ignore */ specifier)
    const nodes = [
      { id: 'c', dependencies: ['b'] },
      { id: 'b', dependencies: ['a'] },
      { id: 'a', dependencies: [] },
    ]
    const order = getDependencyOrder(nodes)
    const subOrder = resolveLoadOrder('c', nodes)
    let cycle = ''
    try {
      getDependencyOrder([
        { id: 'x', dependencies: ['y'] },
        { id: 'y', dependencies: ['x'] },
      ])
    } catch (error) {
      cycle = error instanceof Error ? error.message : String(error)
    }
    return { order, subOrder, cycle }
  })
  expect(result.order).toEqual(['a', 'b', 'c'])
  expect(result.subOrder).toEqual(['a', 'b', 'c'])
  expect(result.cycle).toMatch(/Circular dependency/)
})

test('纯工具函数边界：虚线样式与吸附终点', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const stroke = '/src/utils/stroke.ts'
    const geometry = '/src/utils/geometry.ts'
    const { calculateDashPattern } = await import(/* @vite-ignore */ stroke)
    const { calculateSnappedEndPoint } = await import(/* @vite-ignore */ geometry)
    return {
      dash0: calculateDashPattern(0),
      dash2: calculateDashPattern(2),
      horizontal: calculateSnappedEndPoint(0, 0, 10, 3),
      vertical: calculateSnappedEndPoint(0, 0, 3, 10),
    }
  })
  expect(result.dash0).toEqual([5, 3])
  expect(result.dash2).toEqual([6, 4])
  expect(result.horizontal).toEqual({ x: 10, y: 0 })
  expect(result.vertical).toEqual({ x: 0, y: 10 })
})
