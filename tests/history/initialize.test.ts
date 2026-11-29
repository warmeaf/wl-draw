import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { seedInitialSnapshot } from '@/history/initialize'
import { useHistoryStore } from '@/stores/history'
import type { HistorySnapshot } from '@/types/history'

function createSnapshot(label: string): HistorySnapshot {
  return {
    version: '1.0.0',
    metadata: {
      exportedAt: label,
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

describe('seedInitialSnapshot', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('seeds an empty history so the first drawing can be undone', () => {
    const history = useHistoryStore()

    expect(seedInitialSnapshot(history, () => createSnapshot('initial'))).toBe(true)
    expect(history.snapshots).toHaveLength(1)
    expect(history.canUndo).toBe(false)

    history.addSnapshot(createSnapshot('first-drawing'))

    expect(history.canUndo).toBe(true)
    const previous = history.undo()
    expect(previous?.metadata.exportedAt).toBe('initial')
  })

  it('does not replace an existing history', () => {
    const history = useHistoryStore()
    const createSnapshotFn = vi.fn(() => createSnapshot('initial'))
    history.addSnapshot(createSnapshot('cached'))

    expect(seedInitialSnapshot(history, createSnapshotFn)).toBe(false)
    expect(createSnapshotFn).not.toHaveBeenCalled()
    expect(history.snapshots).toHaveLength(1)
  })
})
