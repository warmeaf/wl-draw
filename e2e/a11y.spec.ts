import { expect, test } from '@playwright/test'

test('每个按钮都有可访问名称（图标按钮不能只靠图标）', async ({ page }) => {
  await page.goto('/')
  const buttons = page.getByRole('button')
  const count = await buttons.count()
  expect(count).toBeGreaterThan(0)
  for (let i = 0; i < count; i++) {
    const name = await buttons.nth(i).getAttribute('aria-label')
    const text = ((await buttons.nth(i).textContent()) ?? '').trim()
    expect(
      (name && name.trim().length > 0) || text.length > 0,
      `第 ${i} 个按钮缺少可访问名称`
    ).toBe(true)
  }
})

test('工具栏按钮可以通过键盘聚焦', async ({ page }) => {
  await page.goto('/')
  // 定位确实启用的按钮：disabled 按钮 tabindex=-1 本就不可聚焦。
  const enabledButton = page.getByRole('button', { name: '重置缩放' })
  await enabledButton.focus()
  await expect(enabledButton).toBeFocused()
})

test('主要图标按钮使用中文可访问名称', async ({ page }) => {
  await page.goto('/')
  for (const name of ['打开菜单', '撤销', '重做', '缩小', '放大', '重置缩放']) {
    await expect(page.getByRole('button', { name })).toBeVisible()
  }
})

test('键盘聚焦图标按钮时提示可见', async ({ page }) => {
  await page.goto('/')
  const reset = page.getByRole('button', { name: '重置缩放' })
  await expect(reset).toBeVisible()
  await reset.focus()
  await expect(reset).toBeFocused()
  await expect(page.getByText('点击重置到 100%').first()).toBeVisible()
})
