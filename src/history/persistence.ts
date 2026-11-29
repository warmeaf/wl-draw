import { migrateCanvasDocument } from '@/history/document'
import { checkIndexedDBSupport, loadSnapshots, saveSnapshots } from '@/plugins/utils/indexedDB'
import { useHistoryStore } from '@/stores/history'
import type { HistorySnapshot } from '@/types/history'
import { errorHandler } from '@/utils/errorHandler'

let originalAddSnapshot: ((snapshot: HistorySnapshot) => void) | null = null

/**
 * Installs IndexedDB persistence for history snapshots.
 *
 * This is a core service, not a tool plugin. It runs after Pinia is active and
 * keeps the persistence side effect explicit instead of faking a ToolPlugin.
 */
export async function installHistoryCache(): Promise<void> {
  if (!checkIndexedDBSupport()) {
    throw new Error('IndexedDB is not supported, history cache was not installed')
  }

  if (originalAddSnapshot !== null) {
    errorHandler.warn('History cache is already installed, skipping installation')
    return
  }

  const historyStore = useHistoryStore()

  try {
    const cachedSnapshots = await loadSnapshots()
    if (cachedSnapshots.length > 0) {
      const validSnapshots = cachedSnapshots
        .map((snapshot) => migrateCanvasDocument(snapshot))
        .filter((snapshot): snapshot is HistorySnapshot => snapshot !== null)

      if (validSnapshots.length !== cachedSnapshots.length) {
        errorHandler.warn(
          `Ignored ${cachedSnapshots.length - validSnapshots.length} invalid cached snapshots`
        )
      }

      historyStore.snapshots = validSnapshots
      historyStore.currentIndex = validSnapshots.length - 1
    }
  } catch (error) {
    errorHandler.handleRuntimeError(
      'Failed to load cached snapshots from IndexedDB',
      error instanceof Error ? error : undefined,
      { operation: 'installHistoryCache' }
    )
  }

  originalAddSnapshot = historyStore.addSnapshot.bind(historyStore)

  historyStore.addSnapshot = (snapshot: HistorySnapshot) => {
    originalAddSnapshot?.call(historyStore, snapshot)

    const snapshots = historyStore.snapshots
    saveSnapshots(snapshots).catch((error) => {
      errorHandler.handleRuntimeError(
        'Failed to cache snapshots to IndexedDB',
        error instanceof Error ? error : undefined,
        { operation: 'addSnapshot' }
      )
    })
  }
}

export function uninstallHistoryCache(): void {
  if (!originalAddSnapshot) {
    return
  }

  const historyStore = useHistoryStore()
  historyStore.addSnapshot = originalAddSnapshot
  originalAddSnapshot = null
}
