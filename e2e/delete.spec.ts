import { expect, type Page, test } from '@playwright/test'

// 用户报告：「用矩形/圆形/直线/箭头/画笔绘制的图形无法按 Delete 删除」。
// 之前只断言 registry.size（领域状态），漏掉了真正可见的 Leafer 树状态：
// 记录被删掉但元素仍挂在树上，画布上图形还在。这里断言「画布上真的消失」。

const SHAPE_TAGS = new Set(['Rect', 'Ellipse', 'Path', 'Line', 'Text', 'Image'])

async function visibleShapeCount(page: Page): Promise<number> {
  return page.evaluate(
    async (tags) => {
      const specifier = '/src/canvas/session.ts'
      const { canvasSession } = await import(/* @vite-ignore */ specifier)
      const tree = canvasSession.tree as unknown as { children?: Array<{ tag?: string }> }
      return (tree?.children ?? []).filter((child) => tags.includes(child.tag ?? '')).length
    },
    [...SHAPE_TAGS]
  )
}

async function drawShape(page: Page, tool: string, dx: number, dy: number): Promise<void> {
  await page.getByRole('button', { name: tool }).click()
  await page.waitForTimeout(400)
  const box = await page.locator('canvas').first().boundingBox()
  if (!box) throw new Error('画布 canvas 未找到')
  const x1 = box.x + box.width / 3 + dx
  const y1 = box.y + box.height / 3 + dy
  await page.mouse.move(x1, y1)
  await page.mouse.down()
  await page.mouse.move(x1 + 100, y1 + 75, { steps: 12 })
  await page.mouse.up()
  await page.waitForTimeout(200)
}

test('按 Delete 后图形从画布上消失（不只是从注册表移除）', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('canvas').first()).toBeVisible()
  await drawShape(page, '矩形工具', 0, 0)
  await expect.poll(() => visibleShapeCount(page)).toBe(1)

  await page.keyboard.press('Delete')
  await expect.poll(() => visibleShapeCount(page)).toBe(0)
})

test('撤销后图形从画布上消失', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('canvas').first()).toBeVisible()
  await drawShape(page, '矩形工具', 0, 0)
  await expect.poll(() => visibleShapeCount(page)).toBe(1)

  await page.getByRole('button', { name: '撤销' }).click()
  await expect.poll(() => visibleShapeCount(page)).toBe(0)
})

test('矩形/圆形/箭头/画笔绘制的图形都能框选后一次 Delete 删除', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('canvas').first()).toBeVisible()
  const box = await page.locator('canvas').first().boundingBox()
  if (!box) throw new Error('画布 canvas 未找到')

  await drawShape(page, '矩形工具', 0, 0)
  await drawShape(page, '圆形工具', 200, 0)
  await drawShape(page, '箭头工具', 0, 150)
  await drawShape(page, '画笔工具', 200, 150)
  await expect.poll(() => visibleShapeCount(page)).toBe(4)

  // 在空白处拖拽框选全部四个图形
  await page.mouse.move(box.x + box.width / 3 - 30, box.y + box.height / 3 - 30)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 3 + 330, box.y + box.height / 3 + 255, { steps: 15 })
  await page.mouse.up()
  await page.waitForTimeout(250)

  await page.keyboard.press('Delete')
  await expect.poll(() => visibleShapeCount(page)).toBe(0)
})
