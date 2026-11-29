import { migrateCanvasDocument } from '@/history/document'
import { checkIndexedDBSupport, loadSnapshots, saveSnapshots } from '@/plugins/utils/indexedDB'
import { useHistoryStore } from '@/stores/history'
import { errorHandler } from '@/utils/errorHandler'

let stopSubscription: (() => void) | null = null

/**
 * Installs IndexedDB persistence for history snapshots.
 *
 * This is a core service, not a tool plugin. It observes the public Pinia
 * subscription instead of replacing the store action.
 */
export async function installHistoryCache(): Promise<void> {
  if (!checkIndexedDBSupport()) {
    throw new Error('IndexedDB is not supported, history cache was not installed')
  }

  if (stopSubscription !== null) {
    errorHandler.warn('History cache is already installed, skipping installation')
    return
  }

  const historyStore = useHistoryStore()

  try {
    const cachedSnapshots = await loadSnapshots()
    if (cachedSnapshots.length > 0) {
      const validSnapshots = cachedSnapshots
        .map((snapshot) => migrateCanvasDocument(snapshot))
        .filter((snapshot) => snapshot !== null)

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

  stopSubscription = historyStore.$subscribe(
    (_mutation, state) => {
      saveSnapshots(state.snapshots).catch((error) => {
        errorHandler.handleRuntimeError(
          'Failed to cache snapshots to IndexedDB',
          error instanceof Error ? error : undefined,
          { operation: 'historySubscription' }
        )
      })
    },
    { detached: true, flush: 'post' }
  )
}

export function uninstallHistoryCache(): void {
  stopSubscription?.()
  stopSubscription = null
}
