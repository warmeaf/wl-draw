import { expect, test } from '@playwright/test'

const REGISTRY = '/src/plugins/registry.ts'
const EVENTS = '/src/plugins/events.ts'

test('并发加载同一懒插件只注册一条', async ({ page }) => {
  await page.goto('/')
  const count = await page.evaluate(async (specifier) => {
    const { pluginRegistry } = await import(/* @vite-ignore */ specifier)
    await Promise.all([pluginRegistry.getByType('rect'), pluginRegistry.getByType('rect')])
    return pluginRegistry.getAllPluginMetadata().filter((m: { id: string }) => m.id === 'rect')
      .length
  }, REGISTRY)
  expect(count).toBe(1)
})

test('循环依赖的懒插件被拒绝而不是互相等待挂死', async ({ page }) => {
  await page.goto('/')
  const outcome = await page.evaluate(async (specifier) => {
    const { pluginRegistry } = await import(/* @vite-ignore */ specifier)
    const make = (id: string, deps: string[]) => ({
      id,
      name: id,
      type: id,
      category: 'utility' as const,
      metadata: { version: '1.0.0', description: '', dependencies: deps },
      createTool: () => ({}),
    })
    const meta = (id: string, deps: string[]) => ({
      id,
      name: id,
      type: id,
      category: 'utility' as const,
      metadata: { version: '1.0.0', description: '', dependencies: deps },
    })
    pluginRegistry.register(async () => make('cyc-a', ['cyc-b']), meta('cyc-a', ['cyc-b']))
    pluginRegistry.register(async () => make('cyc-b', ['cyc-a']), meta('cyc-b', ['cyc-a']))

    return Promise.race([
      pluginRegistry.getByType('cyc-a').then(
        () => 'resolved',
        (e: unknown) => `rejected:${e instanceof Error ? e.message : String(e)}`
      ),
      new Promise<string>((resolve) => setTimeout(() => resolve('timeout'), 4000)),
    ])
  }, REGISTRY)
  expect(outcome, '循环依赖必须被显式拒绝，不能永久挂起').toMatch(/^rejected:/)
})

test('与已有插件冲突的快捷键在注册期被拒绝', async ({ page }) => {
  await page.goto('/')
  const outcome = await page.evaluate(async (specifier) => {
    const { pluginRegistry } = await import(/* @vite-ignore */ specifier)
    const plugin = {
      id: 'shortcut-conflict-test',
      name: 'shortcut conflict',
      type: 'shortcut-conflict-test',
      category: 'utility' as const,
      metadata: { version: '1.0.0', description: '' },
      shortcut: 'KeyR',
      createTool: () => ({}),
    }
    try {
      await pluginRegistry.register(plugin)
      return 'accepted'
    } catch (e) {
      return `rejected:${e instanceof Error ? e.message : String(e)}`
    }
  }, REGISTRY)
  expect(outcome, 'rect 的 KeyR 已在懒插件元数据里，冲突必须拦下').toMatch(/^rejected:/)
})

test('拦截器钩子抛错时否决操作（fail closed）', async ({ page }) => {
  await page.goto('/')
  const allowed = await page.evaluate(async (specifier) => {
    const { pluginRegistry } = await import(/* @vite-ignore */ specifier)
    const plugin = {
      id: 'veto-test',
      name: 'veto',
      type: 'veto-test',
      category: 'utility' as const,
      metadata: { version: '1.0.0', description: '' },
      hooks: {
        beforeToolSwitch: () => {
          throw new Error('boom')
        },
      },
      createTool: () => ({}),
    }
    await pluginRegistry.register(plugin)
    return pluginRegistry.executeHook('beforeToolSwitch', { from: 'select', to: 'rect' })
  }, REGISTRY)
  expect(allowed).toBe(false)
})

test('非法版本号在注册期被拒绝而不是静默通过', async ({ page }) => {
  await page.goto('/')
  const outcome = await page.evaluate(async (specifier) => {
    const { pluginRegistry } = await import(/* @vite-ignore */ specifier)
    const plugin = {
      id: 'bad-version-test',
      name: 'bad version',
      type: 'bad-version-test',
      category: 'utility' as const,
      metadata: { version: '1.a', description: '' },
      createTool: () => ({}),
    }
    try {
      await pluginRegistry.register(plugin)
      return 'accepted'
    } catch (e) {
      return `rejected:${e instanceof Error ? e.message : String(e)}`
    }
  }, REGISTRY)
  expect(outcome).toMatch(/^rejected:/)
})

test('onInstall 抛错时注册回滚且不残留插件', async ({ page }) => {
  await page.goto('/')
  const state = await page.evaluate(async (specifier) => {
    const { pluginRegistry } = await import(/* @vite-ignore */ specifier)
    const plugin = {
      id: 'rollback-test',
      name: 'rollback',
      type: 'rollback-test',
      category: 'utility' as const,
      metadata: { version: '1.0.0', description: '' },
      createTool: () => ({}),
      onInstall: () => {
        throw new Error('install boom')
      },
    }
    try {
      await pluginRegistry.register(plugin)
    } catch {
      // expected
    }
    return {
      has: pluginRegistry.has('rollback-test'),
      loaded: pluginRegistry.getSync('rollback-test') !== undefined,
    }
  }, REGISTRY)
  expect(state.has).toBe(false)
  expect(state.loaded).toBe(false)
})

test('once 订阅可被 off 取消', async ({ page }) => {
  await page.goto('/')
  const calls = await page.evaluate(async (specifier) => {
    const { pluginEventBus } = await import(/* @vite-ignore */ specifier)
    let count = 0
    const handler = () => {
      count += 1
    }
    pluginEventBus.once('tool:switched', handler)
    pluginEventBus.off('tool:switched', handler)
    pluginEventBus.emit('tool:switched', { from: 'a', to: 'b' })
    return count
  }, EVENTS)
  expect(calls).toBe(0)
})

test('clear 释放全部事件订阅', async ({ page }) => {
  await page.goto('/')
  const stillSubscribed = await page.evaluate(
    async ({ registryPath, eventsPath }) => {
      const { pluginRegistry } = await import(/* @vite-ignore */ registryPath)
      const { pluginEventBus, pluginEventManager } = await import(/* @vite-ignore */ eventsPath)
      const off = pluginEventBus.on('tool:switched', () => {})
      pluginEventManager.subscribe('clear-sub-test', off)
      pluginRegistry.clear()
      return pluginEventManager.getSubscribedPlugins().includes('clear-sub-test')
    },
    { registryPath: REGISTRY, eventsPath: EVENTS }
  )
  expect(stillSubscribed).toBe(false)
})
