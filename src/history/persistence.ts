import { migrateCanvasDocument } from '@/history/document'
import { checkIndexedDBSupport, loadSnapshotState, saveSnapshots } from '@/plugins/utils/indexedDB'
import { useHistoryStore } from '@/stores/history'
import type { HistorySnapshot } from '@/types/history'
import { errorHandler } from '@/utils/errorHandler'

const PERSISTENCE_ERROR = '历史记录暂时无法读取或保存，本次修改不会自动持久化。请刷新页面重试。'

let installPromise: Promise<boolean> | null = null
let stopSubscription: (() => void) | null = null
let lastSavedRevision = -1
let saveInFlight = false
let savePending = false
let pendingSnapshots: HistorySnapshot[] = []
let pendingRevision = 0

/**
 * Installs IndexedDB persistence for history snapshots.
 *
 * The subscription only reacts to `revision` changes, so writing
 * `persistenceError` back into the store cannot trigger another full save.
 * Concurrent save requests are coalesced into one pending write; a failed
 * write is never retried automatically — recovery is an explicit user action
 * via `retryPersistence()`.
 */
export function installHistoryCache(): Promise<boolean> {
  // 并发安装共享同一个 promise；settled 后清空，使启动失败后的「重试」能真正重跑。
  if (!installPromise) {
    installPromise = doInstall().finally(() => {
      installPromise = null
    })
  }
  return installPromise
}

async function doInstall(): Promise<boolean> {
  const historyStore = useHistoryStore()

  if (!checkIndexedDBSupport()) {
    historyStore.setPersistenceError(PERSISTENCE_ERROR)
    throw new Error('IndexedDB is not supported, history cache was not installed')
  }

  if (stopSubscription !== null) return true

  try {
    const state = await loadSnapshotState()
    const validSnapshots = state.snapshots
      .map((snapshot) => migrateCanvasDocument(snapshot))
      .filter((snapshot): snapshot is HistorySnapshot => snapshot !== null)

    if (validSnapshots.length !== state.snapshots.length) {
      historyStore.setPersistenceError(PERSISTENCE_ERROR)
      errorHandler.warn(
        `Ignored ${state.snapshots.length - validSnapshots.length} unreadable cached snapshots`
      )
      return false
    }

    // 既有缓存原样恢复，空白画布不会覆盖已存的画板。
    historyStore.restoreFromCache(validSnapshots, state.revision)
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
  lastSavedRevision = historyStore.revision
  stopSubscription = historyStore.$subscribe(
    (_mutation, state) => {
      if (state.revision === lastSavedRevision) return
      scheduleSave(state.snapshots, state.revision)
    },
    { detached: true, flush: 'post' }
  )

  return true
}

function scheduleSave(snapshots: HistorySnapshot[], revision: number): void {
  if (saveInFlight) {
    // 有界合并：多次 mutation 只保留最后一次状态，不排无界队列。
    savePending = true
    pendingSnapshots = snapshots
    pendingRevision = revision
    return
  }
  void runSave(snapshots, revision)
}

async function runSave(snapshots: HistorySnapshot[], revision: number): Promise<void> {
  saveInFlight = true
  let saved = false
  try {
    await saveSnapshots(snapshots)
    lastSavedRevision = revision
    saved = true
    useHistoryStore().setPersistenceError(null)
  } catch (error) {
    useHistoryStore().setPersistenceError(PERSISTENCE_ERROR)
    errorHandler.handleRuntimeError(
      'Failed to cache snapshots to IndexedDB',
      error instanceof Error ? error : undefined,
      { operation: 'historySubscription' }
    )
  } finally {
    saveInFlight = false
    // 只在成功后消费合并的写；失败不自动重试，由用户点「重试」恢复。
    if (savePending && saved) {
      savePending = false
      void runSave(pendingSnapshots, pendingRevision)
    } else {
      savePending = false
    }
  }
}

/**
 * Explicit user retry. It re-writes the CURRENT in-memory history (which holds
 * the edit whose save failed) rather than re-running installHistoryCache():
 * installing again would early-return while a subscription exists, and
 * reloading from the DB would clobber the newer in-memory state with the older
 * persisted one. Only a successful write clears the visible error.
 */
export async function retryPersistence(): Promise<boolean> {
  const historyStore = useHistoryStore()
  try {
    await saveSnapshots(historyStore.snapshots)
    lastSavedRevision = historyStore.revision
    historyStore.setPersistenceError(null)
    return true
  } catch (error) {
    historyStore.setPersistenceError(PERSISTENCE_ERROR)
    errorHandler.handleRuntimeError(
      'Failed to cache snapshots to IndexedDB on retry',
      error instanceof Error ? error : undefined,
      { operation: 'retryPersistence' }
    )
    return false
  }
}

export function uninstallHistoryCache(): void {
  stopSubscription?.()
  stopSubscription = null
  savePending = false
  saveInFlight = false
  lastSavedRevision = -1
}
