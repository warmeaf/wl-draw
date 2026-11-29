import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { installHistoryCache, uninstallHistoryCache } from '@/history/persistence'
import { useHistoryStore } from '@/stores/history'
import type { HistorySnapshot } from '@/types/history'

const persistence = vi.hoisted(() => ({
  saveSnapshots: vi.fn(async (_snapshots: unknown[]) => {}),
  loadSnapshots: vi.fn(async () => []),
}))

vi.mock('@/plugins/utils/indexedDB', () => ({
  checkIndexedDBSupport: () => true,
  loadSnapshots: persistence.loadSnapshots,
  saveSnapshots: persistence.saveSnapshots,
}))

function createSnapshot(exportedAt: string): HistorySnapshot {
  return {
    version: '1.0.0',
    metadata: {
      exportedAt,
      canvasZoom: 1,
      canvasStyles: {
        fillColor: '#ffffff',
        strokeColor: '#000000',
        strokeWidth: 0,
        fontSize: 16,
        textColor: '#000000',
      },
    },
    objects: [],
  }
}

describe('installHistoryCache', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    persistence.saveSnapshots.mockReset()
    persistence.loadSnapshots.mockReset()
    persistence.loadSnapshots.mockResolvedValue([])
    uninstallHistoryCache()
  })

  it('observes snapshots without replacing the store action', async () => {
    const history = useHistoryStore()
    const originalAddSnapshot = history.addSnapshot

    const installed = await installHistoryCache()

    expect(installed).toBe(true)
    expect(history.addSnapshot).toBe(originalAddSnapshot)

    history.addSnapshot(createSnapshot('first'))
    await nextTick()

    expect(persistence.saveSnapshots).toHaveBeenCalledTimes(1)
    expect(persistence.saveSnapshots.mock.calls[0]?.[0]).toHaveLength(1)
  })

  it('disables persistence when cached history cannot be read', async () => {
    persistence.loadSnapshots.mockRejectedValueOnce(new Error('read failed'))
    const history = useHistoryStore()

    const installed = await installHistoryCache()

    expect(installed).toBe(false)
    expect(history.persistenceError).not.toBeNull()

    history.addSnapshot(createSnapshot('after-failure'))
    await nextTick()
    expect(persistence.saveSnapshots).not.toHaveBeenCalled()
  })

  it('disables persistence when a cached snapshot cannot be migrated', async () => {
    persistence.loadSnapshots.mockResolvedValueOnce([{ version: '0.0.0' }] as never)
    const history = useHistoryStore()

    const installed = await installHistoryCache()

    expect(installed).toBe(false)
    expect(history.persistenceError).not.toBeNull()
    expect(persistence.saveSnapshots).not.toHaveBeenCalled()
  })

  it('stops observing after uninstall', async () => {
    const history = useHistoryStore()
    await installHistoryCache()

    uninstallHistoryCache()
    history.addSnapshot(createSnapshot('after-uninstall'))
    await nextTick()

    expect(persistence.saveSnapshots).not.toHaveBeenCalled()
  })
})
