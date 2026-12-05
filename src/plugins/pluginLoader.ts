/**
 * Lazy plugin loading state machine.
 *
 * `loadingPromises` is the only in-flight authority (concurrent getByType share
 * one promise). A visiting-set DFS over the declared dependency graph rejects
 * cycles before any promise can wait on itself, and a timeout + cancellation
 * backstop guarantees a mutual wait can never hang a caller forever.
 */

import { ErrorSeverity, errorHandler } from '@/utils/errorHandler'
import type { PluginStore } from './pluginStore'
import type { LazyPluginLoader, ToolPlugin } from './types'
import { resolveLoadOrder } from './utils'

// 懒加载 chunk 在弱网下可能超过 3s；超时只结束「本次在途加载」，绝不把 id
// 永久标记为已取消（那会让工具在本会话内再也用不了，必须刷新整页）。
const LOAD_TIMEOUT_MS = 10_000

export interface LoaderCollaborators {
  validate(plugin: ToolPlugin): { valid: boolean; errors: string[] }
  assertShortcutAvailable(id: string, shortcut: string | undefined): void
  install(plugin: ToolPlugin): Promise<void>
}

export class PluginLoader {
  private loadingPromises = new Map<string, Promise<ToolPlugin>>()
  private cancelled = new Set<string>()
  private readonly store: PluginStore
  private readonly collaborators: LoaderCollaborators

  constructor(store: PluginStore, collaborators: LoaderCollaborators) {
    this.store = store
    this.collaborators = collaborators
  }

  async load(id: string): Promise<ToolPlugin> {
    const loaded = this.store.loaded(id)
    if (loaded) return loaded

    // Single in-flight authority: concurrent loads await the same promise.
    const inFlight = this.loadingPromises.get(id)
    if (inFlight) return inFlight

    const loader = this.store.lazy(id)
    if (!loader) {
      throw new Error(`Plugin "${id}" is not registered as a lazy plugin`)
    }

    // Reject cycles immediately, before any loader I/O or promise chain exists.
    const order = resolveLoadOrder(id, this.store.dependencyNodes())

    const task = this.withTimeout(this.runWithErrorHandling(id, loader, order), id)
    this.loadingPromises.set(id, task)
    try {
      return await task
    } finally {
      this.loadingPromises.delete(id)
    }
  }

  private async runWithErrorHandling(
    id: string,
    loader: LazyPluginLoader,
    order: string[]
  ): Promise<ToolPlugin> {
    try {
      return await this.run(id, loader, order)
    } catch (error) {
      if (!this.cancelled.has(id)) {
        const message = error instanceof Error ? error.message : String(error)
        this.store.updateState(id, 'error', message)
        errorHandler.handlePluginError(
          id,
          `Failed to load plugin: ${message}`,
          error instanceof Error ? error : undefined,
          { operation: 'loadPlugin' },
          ErrorSeverity.HIGH
        )
      }
      throw error
    }
  }

  private async run(id: string, loader: LazyPluginLoader, order: string[]): Promise<ToolPlugin> {
    // `order` is dependencies-first and cycle-free; each dependency goes
    // through the same single state machine, whose own deps are already done.
    for (const dependencyId of order) {
      if (dependencyId !== id) await this.load(dependencyId)
    }

    const plugin = await loader()
    if (plugin.id !== id) {
      throw new Error(
        `Plugin loader for "${id}" returned a plugin with different id "${plugin.id}"`
      )
    }

    const validation = this.collaborators.validate(plugin)
    if (!validation.valid) {
      throw new Error(`Plugin validation failed for "${id}": ${validation.errors.join(', ')}`)
    }

    this.collaborators.assertShortcutAvailable(plugin.id, plugin.shortcut)

    // Declarations and the loaded object can drift; verify runtime deps too.
    for (const dependencyId of plugin.metadata.dependencies ?? []) {
      if (!this.store.hasLoaded(dependencyId)) await this.load(dependencyId)
    }

    if (this.cancelled.has(id)) {
      throw new Error(`Plugin "${id}" was unregistered while loading`)
    }

    await this.collaborators.install(plugin)
    return plugin
  }

  private withTimeout(task: Promise<ToolPlugin>, id: string): Promise<ToolPlugin> {
    return new Promise<ToolPlugin>((resolve, reject) => {
      const timer = setTimeout(() => {
        // 只拒绝本次加载。loadingPromises 会在 load() 的 finally 里删除，
        // 下一次 getByType 会重新发起，超时不会「投毒」插件 id。
        reject(new Error(`Plugin "${id}" load timed out`))
      }, LOAD_TIMEOUT_MS)
      task.then(
        (value) => {
          clearTimeout(timer)
          resolve(value)
        },
        (error) => {
          clearTimeout(timer)
          reject(error)
        }
      )
    })
  }

  // ---- Cancellation / lifecycle ----

  cancel(id: string): void {
    this.cancelled.add(id)
  }
  clearCancellation(id: string): void {
    this.cancelled.delete(id)
  }
  cancelAllInFlight(): void {
    for (const id of this.loadingPromises.keys()) this.cancelled.add(id)
  }
  drop(id: string): void {
    this.loadingPromises.delete(id)
  }
  clear(): void {
    this.cancelAllInFlight()
    this.loadingPromises.clear()
  }
}
