import type { HistorySnapshot } from '@/types/history'

export interface InitialHistoryTarget {
  snapshots: readonly HistorySnapshot[]
  addSnapshot(snapshot: HistorySnapshot): void
}

/**
 * Seeds the blank canvas as the first history entry so the user's first
 * drawing has something to undo (see `canUndo` in stores/history.ts).
 * Existing cached history is never replaced.
 */
export function seedInitialSnapshot(
  history: InitialHistoryTarget,
  createSnapshot: () => HistorySnapshot
): boolean {
  if (history.snapshots.length > 0) {
    return false
  }

  history.addSnapshot(createSnapshot())
  return true
}
