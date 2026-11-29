import type { HistorySnapshot } from '@/types/history'

export interface InitialHistoryTarget {
  snapshots: readonly HistorySnapshot[]
  addSnapshot(snapshot: HistorySnapshot): void
}

/**
 * Seeds the blank canvas as the first history entry.
 *
 * Without this, the first snapshot lands at index 0 and `canUndo`
 * (`currentIndex > 0`) stays false, so the user's first drawing cannot be
 * undone. Existing cached history is never replaced.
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
