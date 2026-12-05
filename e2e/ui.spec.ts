import { expect, test } from '@playwright/test'

test('页面声明中文语言、favicon 类型与文件一致', async ({ page }) => {
  await page.goto('/')
  const lang = await page.locator('html').getAttribute('lang')
  expect(lang).toBe('zh-CN')
  const iconType = await page.locator('link[rel="icon"]').getAttribute('type')
  expect(iconType).toBe('image/webp')
})

test('持久化不可用时显示可见错误与重试控件', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      get() {
        throw new Error('IndexedDB blocked for test')
      },
      configurable: true,
    })
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByRole('button', { name: /重试/ })).toBeVisible()
})

test('启动完成后渲染画布，加载与空状态提示消失', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('canvas').first()).toBeVisible()
  await expect(page.getByText('正在加载画布…')).toHaveCount(0)
  await expect(page.getByText('暂无可用工具')).toHaveCount(0)
  await expect(page.getByText('暂无可用命令')).toHaveCount(0)
})

test('持久化错误横幅的重试按钮可点击且错误保持可见', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      get() {
        throw new Error('IndexedDB blocked for test')
      },
      configurable: true,
    })
  })
  await page.goto('/')
  const retry = page.getByRole('button', { name: /重试/ })
  await expect(retry).toBeVisible()
  await retry.click()
  await expect(page.getByRole('alert')).toBeVisible()
})

test('瞬时落库失败后点重试会真正补写并清除错误', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('canvas').first()).toBeVisible()
  // 模拟上一次写失败留下的错误状态；IndexedDB 此时是健康的。
  await page.evaluate(async () => {
    const specifier = '/src/stores/history.ts'
    const { useHistoryStore } = await import(/* @vite-ignore */ specifier)
    useHistoryStore().setPersistenceError('模拟瞬时落库失败')
  })
  await expect(page.getByRole('alert')).toBeVisible()
  await page.getByRole('button', { name: /重试/ }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('命令抛错时给出错误反馈而不是成功提示', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('canvas').first()).toBeVisible()
  await page.evaluate(async () => {
    const specifier = '/src/commands/registry.ts'
    const { commandRegistry } = await import(/* @vite-ignore */ specifier)
    const command = commandRegistry.get('zoomIn')
    if (command) {
      command.run = () => {
        throw new Error('模拟命令失败')
      }
    }
  })
  await page.getByRole('button', { name: '放大' }).click()
  await expect(page.getByText('操作失败，请重试')).toBeVisible()
  await expect(page.getByText('已放大')).toHaveCount(0)
})

test('导出内部失败会沿命令层向上抛出，不再被 void 吞掉', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('canvas').first()).toBeVisible()
  const rejected = await page.evaluate(async () => {
    const sessionSpec = '/src/canvas/session.ts'
    const registrySpec = '/src/commands/registry.ts'
    const contextSpec = '/src/commands/context.ts'
    const { canvasSession } = await import(/* @vite-ignore */ sessionSpec)
    const { commandRegistry } = await import(/* @vite-ignore */ registrySpec)
    const { createCommandContext } = await import(/* @vite-ignore */ contextSpec)
    const tree = canvasSession.tree
    if (tree) tree.export = () => Promise.reject(new Error('模拟导出失败'))
    try {
      await commandRegistry.run('exportPng', createCommandContext())
      return false
    } catch {
      return true
    }
  })
  expect(rejected).toBe(true)
})
