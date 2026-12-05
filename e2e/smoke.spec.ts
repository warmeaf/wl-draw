import { expect, test } from '@playwright/test'

test('应用能启动：渲染 Leafer 画布与工具栏，且没有未捕获错误', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  const response = await page.goto('/')
  expect(response?.status()).toBe(200)
  await expect(page).toHaveTitle('WL Draw - 开源白板应用')

  // Leafer 会在容器里创建 canvas；工具栏渲染出 Naive UI 按钮。
  await expect(page.locator('canvas').first()).toBeVisible()
  await expect(page.getByRole('button').first()).toBeVisible()

  expect(errors, `控制台错误：${errors.join('; ')}`).toEqual([])
})
