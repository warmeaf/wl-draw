import { expect, type Page, test } from '@playwright/test'

// 直接在真实浏览器里驱动 IndexedDB 持久化模块：不是 mock，是真库、真事务。
async function clearSnapshots(page: Page): Promise<void> {
  // 等画布挂载完成（启动时会 seed 一条空白快照并落库），再卸载订阅并清库，
  // 避免应用自身的持久化写入与用例的直接写入互相干扰。
  await page.locator('canvas').first().waitFor({ state: 'visible' })
  await page.waitForTimeout(300)
  await page.evaluate(async () => {
    const persistence = '/src/history/persistence.ts'
    const specifier = '/src/plugins/utils/indexedDB.ts'
    const { uninstallHistoryCache } = await import(/* @vite-ignore */ persistence)
    const db = await import(/* @vite-ignore */ specifier)
    uninstallHistoryCache()
    await db.clearSnapshots()
  })
}

async function saveSnapshots(page: Page, exportedAtValues: string[]): Promise<void> {
  await page.evaluate(async (values) => {
    const docSpecifier = '/src/history/document.ts'
    const dbSpecifier = '/src/plugins/utils/indexedDB.ts'
    const { createCanvasDocument } = await import(/* @vite-ignore */ docSpecifier)
    const db = await import(/* @vite-ignore */ dbSpecifier)
    const styles = {
      fillColor: '#ffffff',
      strokeColor: '#000000',
      strokeWidth: 2,
      fontSize: 16,
      textColor: '#000000',
    }
    const snapshots = values.map((exportedAt) =>
      createCanvasDocument({ exportedAt, zoom: 1, styles, objects: [] })
    )
    await db.saveSnapshots(snapshots)
  }, exportedAtValues)
}

async function loadExportedAt(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const specifier = '/src/plugins/utils/indexedDB.ts'
    const db = await import(/* @vite-ignore */ specifier)
    const snapshots: Array<{ metadata: { exportedAt: string } }> = await db.loadSnapshots()
    return snapshots.map((s) => s.metadata.exportedAt)
  })
}

async function loadRevision(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const specifier = '/src/plugins/utils/indexedDB.ts'
    const db = await import(/* @vite-ignore */ specifier)
    return (await db.loadSnapshotState()).revision
  })
}

test('同一毫秒创建的两个快照不会互相覆盖', async ({ page }) => {
  await page.goto('/')
  await clearSnapshots(page)
  // 两个快照拥有完全相同的 exportedAt：用时间戳当身份必然撞键。
  await saveSnapshots(page, ['2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'])
  expect(await loadExportedAt(page)).toHaveLength(2)
})

test('快照按写入顺序读回，覆盖写入不留陈旧记录', async ({ page }) => {
  await page.goto('/')
  await clearSnapshots(page)
  await saveSnapshots(page, ['a', 'b', 'c'])
  expect(await loadExportedAt(page)).toEqual(['a', 'b', 'c'])
  await saveSnapshots(page, ['only'])
  expect(await loadExportedAt(page)).toEqual(['only'])
})

test('旧格式（exportedAt 作 key、无 index）的快照升级后仍读得回', async ({ page }) => {
  await page.goto('/')
  await clearSnapshots(page)
  await page.evaluate(async () => {
    const docSpecifier = '/src/history/document.ts'
    const dbSpecifier = '/src/plugins/utils/indexedDB.ts'
    const { createCanvasDocument } = await import(/* @vite-ignore */ docSpecifier)
    const db = await import(/* @vite-ignore */ dbSpecifier)
    const styles = {
      fillColor: '#ffffff',
      strokeColor: '#000000',
      strokeWidth: 2,
      fontSize: 16,
      textColor: '#000000',
    }
    const make = (exportedAt: string) => ({
      key: `snapshot:${exportedAt}`,
      snapshot: createCanvasDocument({ exportedAt, zoom: 1, styles, objects: [] }),
      exportedAt,
    })
    const connection = await db.openDatabase()
    const transaction = connection.transaction('snapshots', 'readwrite')
    const store = transaction.objectStore('snapshots')
    store.put(make('2026-01-01T00:00:00.000Z'))
    store.put(make('2026-01-01T00:00:01.000Z'))
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error ?? new Error('tx failed'))
    })
    connection.close()
  })
  expect(await loadExportedAt(page)).toEqual([
    '2026-01-01T00:00:00.000Z',
    '2026-01-01T00:00:01.000Z',
  ])
})

test('旧版单条 snapshots 记录仍能读回', async ({ page }) => {
  await page.goto('/')
  await clearSnapshots(page)
  await page.evaluate(async () => {
    const docSpecifier = '/src/history/document.ts'
    const dbSpecifier = '/src/plugins/utils/indexedDB.ts'
    const { createCanvasDocument } = await import(/* @vite-ignore */ docSpecifier)
    const db = await import(/* @vite-ignore */ dbSpecifier)
    const styles = {
      fillColor: '#ffffff',
      strokeColor: '#000000',
      strokeWidth: 2,
      fontSize: 16,
      textColor: '#000000',
    }
    const snapshots = ['legacy-a', 'legacy-b'].map((exportedAt) =>
      createCanvasDocument({ exportedAt, zoom: 1, styles, objects: [] })
    )
    const connection = await db.openDatabase()
    const transaction = connection.transaction('snapshots', 'readwrite')
    transaction.objectStore('snapshots').put({ key: 'snapshots', snapshots })
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error ?? new Error('tx failed'))
    })
    connection.close()
  })
  expect(await loadExportedAt(page)).toEqual(['legacy-a', 'legacy-b'])
  // 首次保存后旧记录被删掉，改写成新的索引格式。
  await saveSnapshots(page, ['legacy-a', 'legacy-b', 'legacy-c'])
  expect(await loadExportedAt(page)).toEqual(['legacy-a', 'legacy-b', 'legacy-c'])
})

test('meta.revision 每次提交恰好 +1，单调不减', async ({ page }) => {
  await page.goto('/')
  await clearSnapshots(page)
  expect(await loadRevision(page)).toBe(0)
  await saveSnapshots(page, ['r1'])
  expect(await loadRevision(page)).toBe(1)
  await saveSnapshots(page, ['r1', 'r2'])
  expect(await loadRevision(page)).toBe(2)
})

test('两标签并发写入都提交、无静默丢弃，落库是完整状态而非撕裂结果', async ({ context }) => {
  const a = await context.newPage()
  const b = await context.newPage()
  for (const p of [a, b]) {
    // 代码已不读 navigator.locks；屏蔽它确认正确性不依赖该可选 API。
    await p.addInitScript(() => {
      Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true })
    })
  }
  await Promise.all([a.goto('/'), b.goto('/')])
  await clearSnapshots(a)
  await clearSnapshots(b)
  const before = await loadRevision(a)

  // 两个标签从同一 revision 出发、并发提交两份不同的完整状态。
  await Promise.all([saveSnapshots(a, ['A']), saveSnapshots(b, ['B1', 'B2'])])

  expect(await loadRevision(a), '两次写都必须提交，不能被 CAS 静默丢掉').toBe(before + 2)
  const loaded = await loadExportedAt(a)
  // 单个 readwrite 事务保证落库是某一次完整状态，绝不会是两者混合。
  expect([['A'], ['B1', 'B2']]).toContainEqual(loaded)
})
