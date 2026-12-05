import { expect, test } from '@playwright/test'

const STORE = '/src/stores/canvas.ts'
const SHORTCUT = '/src/plugins/shortcut.ts'

async function currentTool(page: import('@playwright/test').Page): Promise<string> {
  return page.evaluate(async (specifier) => {
    const { useCanvasStore } = await import(/* @vite-ignore */ specifier)
    return useCanvasStore().currentTool as string
  }, STORE)
}

test('按 R 切换到矩形工具', async ({ page }) => {
  await page.goto('/')
  await page.keyboard.press('KeyR')
  await expect.poll(() => currentTool(page)).toBe('rect')
})

test('按住空格进入临时平移、松开退出', async ({ page }) => {
  await page.goto('/')
  const isPanning = () =>
    page.evaluate(async (specifier) => {
      const { useCanvasStore } = await import(/* @vite-ignore */ specifier)
      return useCanvasStore().isPanningWithSpace as boolean
    }, STORE)

  await page.keyboard.down('Space')
  await expect.poll(isPanning).toBe(true)
  await page.keyboard.up('Space')
  await expect.poll(isPanning).toBe(false)
})

test('Ctrl 与 Meta 归一为同一主修饰键，检测与运行时一致', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async (specifier) => {
    const s = await import(/* @vite-ignore */ specifier)
    const conflicts = s.checkShortcutConflict('Meta+KeyZ', [
      { pluginId: 'ctrl-owner', shortcut: 'Ctrl+KeyZ' },
    ])
    const parsed = s.parseShortcut('Ctrl+KeyZ')
    const cmdEvent = {
      code: 'KeyZ',
      ctrlKey: false,
      metaKey: true,
      shiftKey: false,
      altKey: false,
    } as unknown as KeyboardEvent
    return {
      normalizedEqual: s.normalizeShortcut('Ctrl+KeyZ') === s.normalizeShortcut('Meta+KeyZ'),
      conflictCount: conflicts.length,
      matchesCmd: parsed ? s.matchShortcut(cmdEvent, parsed) : false,
    }
  }, SHORTCUT)
  expect(result.normalizedEqual).toBe(true)
  expect(result.conflictCount).toBe(1)
  expect(result.matchesCmd).toBe(true)
})
