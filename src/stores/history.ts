/**
 * History store: the serializable state of the board over time.
 *
 * `revision` is a monotone counter on every state change. Persistence uses it
 * to reject a stale write that happens to complete after a newer one; it is
 * not derived from a wall clock, so two changes in the same millisecond still
 * produce distinct revisions.
 */

import { defineStore } from 'pinia'
import type { HistorySnapshot } from '@/types/history'
import { errorHandler } from '@/utils/errorHandler'

const MAX_HISTORY_SIZE = 50

function cloneSnapshot(snapshot: HistorySnapshot): HistorySnapshot {
  try {
    return structuredClone(snapshot)
  } catch {
    return JSON.parse(JSON.stringify(snapshot)) as HistorySnapshot
  }
}

export const useHistoryStore = defineStore('history', {
  state: () => ({
    snapshots: [] as HistorySnapshot[],
    currentIndex: -1,
    revision: 0,
    persistenceError: null as string | null,
  }),

  getters: {
    // currentIndex 指向「当前显示」的快照；>0 才意味着有可回退的一步。
    // 空白画布的初始快照占 index 0，使第一次绘制可被撤销。
    canUndo: (state) => state.currentIndex > 0,
    canRedo: (state) => state.currentIndex < state.snapshots.length - 1,
  },

  actions: {
    addSnapshot(snapshot: HistorySnapshot) {
      if (this.currentIndex < this.snapshots.length - 1) {
        this.snapshots = this.snapshots.slice(0, this.currentIndex + 1)
      }

      // 克隆失败必须显式报错，不能静默丢掉一步历史，也不能退回活引用污染快照。
      let clonedSnapshot: HistorySnapshot
      try {
        clonedSnapshot = cloneSnapshot(snapshot)
      } catch (error) {
        errorHandler.handleRuntimeError(
          '无法创建历史快照',
          error instanceof Error ? error : undefined,
          { operation: 'addSnapshot' }
        )
        throw error
      }

      this.snapshots.push(clonedSnapshot)
      if (this.snapshots.length > MAX_HISTORY_SIZE) {
        this.snapshots.shift()
      }
      this.currentIndex = this.snapshots.length - 1
      this.revision += 1
    },

    undo(): HistorySnapshot | null {
      if (!this.canUndo) return null
      this.currentIndex -= 1
      this.revision += 1
      return this.snapshots[this.currentIndex] ?? null
    },

    redo(): HistorySnapshot | null {
      if (!this.canRedo) return null
      this.currentIndex += 1
      this.revision += 1
      return this.snapshots[this.currentIndex] ?? null
    },

    clearHistory() {
      this.snapshots = []
      this.currentIndex = -1
      this.revision += 1
    },

    restoreFromCache(snapshots: HistorySnapshot[], revision: number) {
      this.snapshots = snapshots
      this.currentIndex = snapshots.length - 1
      this.revision = revision
    },

    setPersistenceError(message: string | null) {
      this.persistenceError = message
    },
  },
})
