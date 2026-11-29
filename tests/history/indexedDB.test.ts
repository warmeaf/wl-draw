import { describe, expect, it } from 'vitest'
import { planSnapshotWrites } from '@/plugins/utils/indexedDB'
import type { HistorySnapshot } from '@/types/history'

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

describe('planSnapshotWrites', () => {
  it('migrates the legacy array record into per-entry writes', () => {
    const plan = planSnapshotWrites(new Set(['snapshots']), [
      createSnapshot('a'),
      createSnapshot('b'),
    ])

    expect(plan.deletes).toEqual(['snapshots'])
    expect(plan.puts.map((entry) => entry.key)).toEqual(['snapshot:0:a', 'snapshot:1:b'])
  })

  it('only writes new or changed entries', () => {
    const existing = new Set(['snapshot:0:a', 'snapshot:1:b'])
    const plan = planSnapshotWrites(existing, [
      createSnapshot('a'),
      createSnapshot('b'),
      createSnapshot('c'),
    ])

    expect(plan.deletes).toEqual([])
    expect(plan.puts.map((entry) => entry.key)).toEqual(['snapshot:2:c'])

    const changed = planSnapshotWrites(existing, [createSnapshot('a2'), createSnapshot('b')])
    expect(changed.deletes).toEqual(['snapshot:0:a'])
    expect(changed.puts.map((entry) => entry.key)).toEqual(['snapshot:0:a2'])
  })

  it('deletes entries removed by an undo branch', () => {
    const existing = new Set(['snapshot:0:a', 'snapshot:1:b', 'snapshot:2:c'])
    const plan = planSnapshotWrites(existing, [createSnapshot('a'), createSnapshot('b')])

    expect(plan.deletes).toEqual(['snapshot:2:c'])
    expect(plan.puts).toEqual([])
  })
})
