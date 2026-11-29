/**
 * IndexedDB utility functions for history persistence.
 *
 * Snapshots are stored one record per history entry. The legacy single-record
 * array format is read transparently and removed on the first save.
 */

import type { HistorySnapshot } from '@/types/history'
import { errorHandler } from '@/utils/errorHandler'

const DB_NAME = 'wl-draw-history'
const DB_VERSION = 1
const STORE_NAME = 'snapshots'
const LEGACY_SNAPSHOTS_KEY = 'snapshots'
const SNAPSHOT_KEY_PREFIX = 'snapshot:'

interface StoredSnapshot {
  key: string
  snapshot: HistorySnapshot
  exportedAt: string
}

export interface SnapshotWritePlan {
  puts: StoredSnapshot[]
  deletes: string[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object'
}

export function planSnapshotWrites(
  existingKeys: ReadonlySet<string>,
  snapshots: readonly HistorySnapshot[]
): SnapshotWritePlan {
  const desired: StoredSnapshot[] = snapshots.map((snapshot) => ({
    key: `${SNAPSHOT_KEY_PREFIX}${snapshot.metadata.exportedAt}`,
    snapshot,
    exportedAt: snapshot.metadata.exportedAt,
  }))
  const desiredKeys = new Set(desired.map((entry) => entry.key))

  return {
    puts: desired.filter((entry) => !existingKeys.has(entry.key)),
    deletes: Array.from(existingKeys).filter((key) => !desiredKeys.has(key)),
  }
}

export function checkIndexedDBSupport(): boolean {
  return 'indexedDB' in window
}

export function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!checkIndexedDBSupport()) {
      reject(new Error('IndexedDB is not supported'))
      return
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onerror = () => {
      reject(new Error(`Failed to open database: ${request.error?.message}`))
    }

    request.onsuccess = () => {
      resolve(request.result)
    }

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' })
        store.createIndex('timestamp', 'timestamp', { unique: false })
      }
    }
  })
}

function readAllRecords(db: IDBDatabase): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readonly')
    const request = transaction.objectStore(STORE_NAME).getAll()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(new Error(`Failed to read snapshots: ${request.error?.message}`))
  })
}

function readAllKeys(db: IDBDatabase): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readonly')
    const request = transaction.objectStore(STORE_NAME).getAllKeys()
    request.onsuccess = () => resolve(request.result.map((key) => String(key)))
    request.onerror = () =>
      reject(new Error(`Failed to read snapshot keys: ${request.error?.message}`))
  })
}

function waitForTransaction(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () =>
      reject(new Error(transaction.error?.message ?? 'Transaction failed'))
    transaction.onabort = () => reject(new Error('Transaction aborted'))
  })
}

function isStoredSnapshot(value: unknown): value is StoredSnapshot {
  if (!isRecord(value)) return false
  return (
    typeof value.key === 'string' &&
    value.key.startsWith(SNAPSHOT_KEY_PREFIX) &&
    typeof value.exportedAt === 'string' &&
    isRecord(value.snapshot)
  )
}

let writeQueue: Promise<void> = Promise.resolve()

async function saveSnapshotsNow(snapshots: HistorySnapshot[]): Promise<void> {
  const db = await openDatabase()
  try {
    const existingKeys = new Set(await readAllKeys(db))
    const plan = planSnapshotWrites(existingKeys, snapshots)
    if (plan.puts.length === 0 && plan.deletes.length === 0) {
      return
    }

    const transaction = db.transaction([STORE_NAME], 'readwrite')
    const store = transaction.objectStore(STORE_NAME)

    try {
      // Put first so a serialization failure cannot delete the legacy record.
      for (const entry of plan.puts) {
        const plainSnapshot = JSON.parse(JSON.stringify(entry.snapshot)) as HistorySnapshot
        store.put({ ...entry, snapshot: plainSnapshot })
      }
      for (const key of plan.deletes) {
        store.delete(key)
      }
    } catch (error) {
      transaction.abort()
      throw error
    }

    await waitForTransaction(transaction)
  } catch (error) {
    errorHandler.handleRuntimeError(
      'Failed to save snapshots to IndexedDB',
      error instanceof Error ? error : undefined,
      { operation: 'saveSnapshots' }
    )
    throw error
  } finally {
    db.close()
  }
}

export function saveSnapshots(snapshots: HistorySnapshot[]): Promise<void> {
  const run = () => {
    if (typeof navigator !== 'undefined' && navigator.locks?.request) {
      return navigator.locks.request('wl-draw-history', () => saveSnapshotsNow(snapshots))
    }
    return saveSnapshotsNow(snapshots)
  }

  const next = writeQueue.then(run, run)
  writeQueue = next.catch(() => {})
  return next
}

export async function loadSnapshots(): Promise<HistorySnapshot[]> {
  const db = await openDatabase()
  try {
    const records = await readAllRecords(db)
    const storedSnapshots = records
      .filter(isStoredSnapshot)
      .sort((left, right) => left.exportedAt.localeCompare(right.exportedAt))
      .map((record) => record.snapshot)

    if (storedSnapshots.length > 0) {
      return storedSnapshots
    }

    const legacy = records.find(
      (record): record is { snapshots: unknown } =>
        isRecord(record) && record.key === LEGACY_SNAPSHOTS_KEY && Array.isArray(record.snapshots)
    )
    return legacy && Array.isArray(legacy.snapshots) ? (legacy.snapshots as HistorySnapshot[]) : []
  } catch (error) {
    errorHandler.handleRuntimeError(
      'Failed to load snapshots from IndexedDB',
      error instanceof Error ? error : undefined,
      { operation: 'loadSnapshots' }
    )
    throw error
  } finally {
    db.close()
  }
}

export async function clearSnapshots(): Promise<void> {
  const db = await openDatabase()
  try {
    const transaction = db.transaction([STORE_NAME], 'readwrite')
    transaction.objectStore(STORE_NAME).clear()
    await waitForTransaction(transaction)
  } catch (error) {
    errorHandler.handleRuntimeError(
      'Failed to clear snapshots from IndexedDB',
      error instanceof Error ? error : undefined,
      { operation: 'clearSnapshots' }
    )
    throw error
  } finally {
    db.close()
  }
}
