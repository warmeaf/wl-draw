/**
 * IndexedDB persistence for history snapshots.
 *
 * Identity is the snapshot's position in the history array, never a wall-clock
 * timestamp: two snapshots created in the same millisecond used to collide on
 * `snapshot:<exportedAt>` and silently overwrite each other.
 *
 * Correctness does not depend on `navigator.locks`. The whole
 * "read existing keys -> compute plan -> apply puts/deletes" runs inside ONE
 * readwrite transaction; IndexedDB serializes overlapping readwrite
 * transactions across connections, so two tabs cannot interleave a read and
 * a write. That removes the TOCTOU window by construction rather than by an
 * optional browser API.
 */

import type { HistorySnapshot } from '@/types/history'
import { errorHandler } from '@/utils/errorHandler'

const DB_NAME = 'wl-draw-history'
const DB_VERSION = 1
const STORE_NAME = 'snapshots'
const LEGACY_SNAPSHOTS_KEY = 'snapshots'
const SNAPSHOT_KEY_PREFIX = 'snapshot:'
const META_KEY = 'meta'

interface StoredSnapshot {
  key: string
  // 旧版记录以 `snapshot:<exportedAt>` 为 key、没有 index；升级时要能读回，
  // 否则用户已有的画板会在升级瞬间被判为空并丢掉。
  index?: number
  snapshot: HistorySnapshot
  exportedAt: string
}

interface MetaRecord {
  key: typeof META_KEY
  revision: number
}

export interface SnapshotState {
  snapshots: HistorySnapshot[]
  revision: number
}

function snapshotKey(index: number): string {
  return `${SNAPSHOT_KEY_PREFIX}${index}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object'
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
        db.createObjectStore(STORE_NAME, { keyPath: 'key' })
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
    (value.index === undefined || typeof value.index === 'number') &&
    typeof value.exportedAt === 'string' &&
    isRecord(value.snapshot)
  )
}

/** 新格式按 index 排；旧格式（无 index）按 exportedAt 排，保证升级后顺序不丢。 */
function compareStoredSnapshots(left: StoredSnapshot, right: StoredSnapshot): number {
  const leftIndexed = typeof left.index === 'number'
  const rightIndexed = typeof right.index === 'number'
  if (leftIndexed && rightIndexed) return (left.index as number) - (right.index as number)
  if (leftIndexed) return -1
  if (rightIndexed) return 1
  return left.exportedAt.localeCompare(right.exportedAt) || left.key.localeCompare(right.key)
}

function isMetaRecord(value: unknown): value is MetaRecord {
  return isRecord(value) && value.key === META_KEY && typeof value.revision === 'number'
}

// 同一标签内串行化，避免把同一份状态重复排进队列；正确性不依赖它。
let writeQueue: Promise<void> = Promise.resolve()

async function saveSnapshotsNow(snapshots: HistorySnapshot[]): Promise<void> {
  const db = await openDatabase()
  try {
    const transaction = db.transaction([STORE_NAME], 'readwrite')
    const store = transaction.objectStore(STORE_NAME)

    // 所有请求都在 getAll 的 onsuccess 回调里发出，不跨 await：IDB 事务一旦
    // 让出任务就会自动提交，await 之后再 put 会落到已失效的事务上。
    const request = store.getAll()
    request.onsuccess = () => {
      const records = request.result as unknown[]
      const existingKeys = new Set(records.filter(isRecord).map((record) => String(record.key)))
      const storedRevision = records.find(isMetaRecord)?.revision ?? 0
      // revision 由事务内读到的 storedRevision 派生，每个提交的写恰好推进一次；
      // 绝不拿各标签自己的计数器来比较，否则两个标签从同一 R 出发会各自算出
      // R+1，后写的一个被静默丢弃且调用方以为保存成功。
      const nextRevision = storedRevision + 1

      const desiredKeys = new Set(snapshots.map((_, index) => snapshotKey(index)))
      for (const key of existingKeys) {
        if (key === META_KEY) continue
        if (
          key === LEGACY_SNAPSHOTS_KEY ||
          (key.startsWith(SNAPSHOT_KEY_PREFIX) && !desiredKeys.has(key))
        ) {
          store.delete(key)
        }
      }

      for (const [index, snapshot] of snapshots.entries()) {
        const plainSnapshot = JSON.parse(JSON.stringify(snapshot)) as HistorySnapshot
        const entry: StoredSnapshot = {
          key: snapshotKey(index),
          index,
          snapshot: plainSnapshot,
          exportedAt: snapshot.metadata.exportedAt,
        }
        store.put(entry)
      }
      store.put({ key: META_KEY, revision: nextRevision } satisfies MetaRecord)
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

/**
 * Aligns the persisted snapshots with the given full history array.
 *
 * The revision is derived INSIDE the readwrite transaction from the stored
 * meta record (`storedRevision + 1`), never from a per-tab counter: two tabs
 * starting from the same revision would otherwise both produce R+1 and the
 * second write would be silently dropped. Every committed write advances the
 * persisted revision exactly once, and the whole alignment is one atomic
 * transaction, so no write is ever half-applied.
 */
export function saveSnapshots(snapshots: HistorySnapshot[]): Promise<void> {
  const next = writeQueue.then(
    () => saveSnapshotsNow(snapshots),
    () => saveSnapshotsNow(snapshots)
  )
  writeQueue = next.catch(() => {})
  return next
}

export async function loadSnapshotState(): Promise<SnapshotState> {
  const db = await openDatabase()
  try {
    const records = await readAllRecords(db)
    const stored = records
      .filter(isStoredSnapshot)
      .sort(compareStoredSnapshots)
      .map((record) => record.snapshot)
    const revision = records.find(isMetaRecord)?.revision ?? 0

    if (stored.length > 0) return { snapshots: stored, revision }

    // 旧版把所有快照塞进一条 `snapshots` 记录；首次保存时会把它删掉。
    const legacy = records.find(
      (record): record is { key: string; snapshots: unknown } =>
        isRecord(record) && record.key === LEGACY_SNAPSHOTS_KEY && Array.isArray(record.snapshots)
    )
    const snapshots =
      legacy && Array.isArray(legacy.snapshots) ? (legacy.snapshots as HistorySnapshot[]) : []
    return { snapshots, revision }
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

export async function loadSnapshots(): Promise<HistorySnapshot[]> {
  return (await loadSnapshotState()).snapshots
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
