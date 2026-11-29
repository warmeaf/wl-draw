import { migrateCanvasDocument } from '@/history/document'
import { checkIndexedDBSupport, loadSnapshots, saveSnapshots } from '@/plugins/utils/indexedDB'
import { useHistoryStore } from '@/stores/history'
import { errorHandler } from '@/utils/errorHandler'

let stopSubscription: (() => void) | null = null

const PERSISTENCE_ERROR = '历史记录暂时无法读取或保存，本次修改不会自动持久化。请刷新页面重试。'

/**
 * Installs IndexedDB persistence for history snapshots.
 *
 * This is a core service, not a tool plugin. It observes the public Pinia
 * subscription instead of replacing the store action. If existing data cannot
 * be read or migrated, persistence is left disabled so a blank canvas cannot
 * overwrite the stored board.
 */
export async function installHistoryCache(): Promise<boolean> {
  const historyStore = useHistoryStore()

  if (!checkIndexedDBSupport()) {
    historyStore.setPersistenceError(PERSISTENCE_ERROR)
    throw new Error('IndexedDB is not supported, history cache was not installed')
  }

  if (stopSubscription !== null) {
    errorHandler.warn('History cache is already installed, skipping installation')
    return true
  }

  try {
    const cachedSnapshots = await loadSnapshots()
    const validSnapshots = cachedSnapshots
      .map((snapshot) => migrateCanvasDocument(snapshot))
      .filter((snapshot) => snapshot !== null)

    if (validSnapshots.length !== cachedSnapshots.length) {
      historyStore.setPersistenceError(PERSISTENCE_ERROR)
      errorHandler.warn(
        `Ignored ${cachedSnapshots.length - validSnapshots.length} unreadable cached snapshots`
      )
      return false
    }

    if (validSnapshots.length > 0) {
      historyStore.snapshots = validSnapshots
      historyStore.currentIndex = validSnapshots.length - 1
    }
  } catch (error) {
    historyStore.setPersistenceError(PERSISTENCE_ERROR)
    errorHandler.handleRuntimeError(
      'Failed to load cached snapshots from IndexedDB',
      error instanceof Error ? error : undefined,
      { operation: 'installHistoryCache' }
    )
    return false
  }

  historyStore.setPersistenceError(null)
  stopSubscription = historyStore.$subscribe(
    (_mutation, state) => {
      saveSnapshots(state.snapshots)
        .then(() => {
          historyStore.setPersistenceError(null)
        })
        .catch((error) => {
          historyStore.setPersistenceError(PERSISTENCE_ERROR)
          errorHandler.handleRuntimeError(
            'Failed to cache snapshots to IndexedDB',
            error instanceof Error ? error : undefined,
            { operation: 'historySubscription' }
          )
        })
    },
    { detached: true, flush: 'post' }
  )

  return true
}

export function uninstallHistoryCache(): void {
  stopSubscription?.()
  stopSubscription = null
}
