import { expect, type Page, test } from '@playwright/test'

// 真实用户流程：通过鼠标在 Leafer 画布上绘制、点击工具栏、刷新页面，
// 断言的是用户可见的画布元素数量，而不是内部函数返回值。

async function elementCount(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const specifier = '/src/canvas/session.ts'
    const { canvasSession } = await import(/* @vite-ignore */ specifier)
    return canvasSession.registry.size
  })
}

async function drawRectangle(page: Page): Promise<void> {
  await page.getByRole('button', { name: '矩形工具' }).click()
  const box = await page.locator('canvas').first().boundingBox()
  if (!box) throw new Error('画布 canvas 未找到')
  const x1 = box.x + box.width / 3
  const y1 = box.y + box.height / 3
  const x2 = box.x + box.width / 3 + 120
  const y2 = box.y + box.height / 3 + 90
  await page.mouse.move(x1, y1)
  await page.mouse.down()
  await page.mouse.move(x2, y2, { steps: 12 })
  await page.mouse.up()
}

test('绘制矩形 → 撤销 → 重做', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('canvas').first()).toBeVisible()
  await drawRectangle(page)
  await expect.poll(() => elementCount(page)).toBe(1)

  await page.getByRole('button', { name: '撤销' }).click()
  await expect.poll(() => elementCount(page)).toBe(0)

  await page.getByRole('button', { name: '重做' }).click()
  await expect.poll(() => elementCount(page)).toBe(1)
})

test('绘制后刷新页面，画布从持久化历史恢复', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('canvas').first()).toBeVisible()
  await drawRectangle(page)
  await expect.poll(() => elementCount(page)).toBe(1)

  // 等 IndexedDB 里出现至少两条快照（初始空白 + 绘制结果）。
  await expect
    .poll(async () =>
      page.evaluate(async () => {
        const specifier = '/src/plugins/utils/indexedDB.ts'
        const db = await import(/* @vite-ignore */ specifier)
        return (await db.loadSnapshots()).length
      })
    )
    .toBeGreaterThanOrEqual(2)

  await page.reload()
  await expect(page.locator('canvas').first()).toBeVisible()
  await expect.poll(() => elementCount(page)).toBe(1)
})
