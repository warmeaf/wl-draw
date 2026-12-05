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
