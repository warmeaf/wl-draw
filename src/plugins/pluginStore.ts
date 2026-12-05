/**
 * Single owner of all plugin registry state.
 *
 * The facade and the loader never touch the raw maps: every mutation goes
 * through an atomic operation here. snapshot()/restoreSnapshot() make
 * registration rollback functional and one-shot, and always restore the exact
 * previous values (including hooks and the lazy loader) instead of blindly
 * deleting a plugin id.
 */

import { ref } from 'vue'
import { collectHooks, type HookEntry, type HookName } from './hookRunner'
import type { LazyPluginLoader, PluginDescriptor, PluginState, ToolPlugin } from './types'
import type { DependencyNode } from './utils'

interface Slot<T> {
  present: boolean
  value?: T
}

export interface PluginSnapshot {
  id: string
  plugin: Slot<ToolPlugin>
  metadata: Slot<PluginDescriptor>
  lazy: Slot<LazyPluginLoader>
  state: Slot<PluginState>
  wasInOrder: boolean
  hookEntries: Array<{ name: HookName; entry: HookEntry }>
}

function capture<T>(map: Map<string, T>, id: string): Slot<T> {
  return { present: map.has(id), value: map.get(id) }
}

function restore<T>(map: Map<string, T>, id: string, slot: Slot<T>): void {
  if (slot.present && slot.value !== undefined) {
    map.set(id, slot.value)
  } else {
    map.delete(id)
  }
}

export class PluginStore {
  private plugins = new Map<string, ToolPlugin>()
  private lazyPlugins = new Map<string, LazyPluginLoader>()
  private metadataCache = new Map<string, PluginDescriptor>()
  private pluginStates = new Map<string, PluginState>()
  private hooks = new Map<HookName, HookEntry[]>()
  private registrationOrder: string[] = []
  private revision = ref(0)

  touch(): void {
    this.revision.value += 1
  }

  // ---- Queries ----

  loaded(id: string): ToolPlugin | undefined {
    return this.plugins.get(id)
  }
  hasLoaded(id: string): boolean {
    return this.plugins.has(id)
  }
  allLoaded(): ToolPlugin[] {
    return Array.from(this.plugins.values())
  }
  lazy(id: string): LazyPluginLoader | undefined {
    return this.lazyPlugins.get(id)
  }
  hasLazy(id: string): boolean {
    return this.lazyPlugins.has(id)
  }
  metadata(id: string): PluginDescriptor | undefined {
    return this.metadataCache.get(id)
  }
  allMetadata(): PluginDescriptor[] {
    return Array.from(this.metadataCache.values())
  }
  hooksFor(name: HookName): HookEntry[] {
    return this.hooks.get(name) ?? []
  }
  has(id: string): boolean {
    return this.plugins.has(id) || this.lazyPlugins.has(id)
  }

  /** Shortcut owners across eager plugins AND the lazy descriptor cache. */
  shortcutOwners(excludeId: string): Array<{ pluginId: string; shortcut: string }> {
    const owners: Array<{ pluginId: string; shortcut: string }> = []
    for (const plugin of this.plugins.values()) {
      if (plugin.id !== excludeId && plugin.shortcut) {
        owners.push({ pluginId: plugin.id, shortcut: plugin.shortcut })
      }
    }
    for (const descriptor of this.metadataCache.values()) {
      if (descriptor.id !== excludeId && !this.plugins.has(descriptor.id) && descriptor.shortcut) {
        owners.push({ pluginId: descriptor.id, shortcut: descriptor.shortcut })
      }
    }
    return owners
  }

  /** Metadata in registration order; a loaded plugin overrides its descriptor. */
  collectMetadata(): PluginDescriptor[] {
    void this.revision.value
    const result: PluginDescriptor[] = []
    for (const id of this.registrationOrder) {
      const plugin = this.plugins.get(id)
      if (plugin) {
        result.push(this.createMetadata(plugin))
        continue
      }
      const cached = this.metadataCache.get(id)
      if (cached) result.push(cached)
    }
    return result
  }

  /** Reactive single-plugin metadata lookup. */
  pluginMetadata(id: string): PluginDescriptor | undefined {
    void this.revision.value
    const plugin = this.plugins.get(id)
    return plugin ? this.createMetadata(plugin) : this.metadataCache.get(id)
  }

  /** Dependency graph used for load-time cycle detection. */
  dependencyNodes(): DependencyNode[] {
    const nodes: DependencyNode[] = []
    for (const plugin of this.plugins.values()) {
      nodes.push({ id: plugin.id, dependencies: plugin.metadata.dependencies ?? [] })
    }
    for (const descriptor of this.metadataCache.values()) {
      if (!this.plugins.has(descriptor.id)) {
        nodes.push({
          id: descriptor.id,
          dependencies: descriptor.metadata.dependencies ?? [],
        })
      }
    }
    return nodes
  }

  createMetadata(plugin: ToolPlugin): PluginDescriptor {
    return {
      id: plugin.id,
      name: plugin.name,
      type: plugin.type,
      metadata: plugin.metadata,
      category: plugin.category,
      capabilities: plugin.capabilities,
      ui: plugin.ui,
      shortcut: plugin.shortcut,
    }
  }

  // ---- Lazy registration ----

  registerLazy(id: string, loader: LazyPluginLoader, descriptor: PluginDescriptor): void {
    this.lazyPlugins.set(id, loader)
    this.metadataCache.set(id, descriptor)
    this.addToOrder(id)
    this.updateState(id, 'registered')
    this.touch()
  }

  // ---- Atomic registration with functional rollback ----

  snapshot(id: string): PluginSnapshot {
    const hookEntries: PluginSnapshot['hookEntries'] = []
    for (const [name, entries] of this.hooks.entries()) {
      for (const entry of entries) {
        if (entry.pluginId === id) hookEntries.push({ name, entry })
      }
    }
    return {
      id,
      plugin: capture(this.plugins, id),
      metadata: capture(this.metadataCache, id),
      lazy: capture(this.lazyPlugins, id),
      state: capture(this.pluginStates, id),
      wasInOrder: this.registrationOrder.includes(id),
      hookEntries,
    }
  }

  restoreSnapshot(snapshot: PluginSnapshot): void {
    const { id } = snapshot
    restore(this.plugins, id, snapshot.plugin)
    restore(this.metadataCache, id, snapshot.metadata)
    restore(this.lazyPlugins, id, snapshot.lazy)
    restore(this.pluginStates, id, snapshot.state)
    if (!snapshot.wasInOrder) {
      const index = this.registrationOrder.indexOf(id)
      if (index !== -1) this.registrationOrder.splice(index, 1)
    }
    this.unregisterHooks(id)
    for (const { name, entry } of snapshot.hookEntries) {
      const entries = this.hooks.get(name) ?? []
      entries.push(entry)
      this.hooks.set(name, entries)
    }
  }

  /** Commit a plugin into every index. Idempotent per id (safe on overwrite). */
  applyPlugin(plugin: ToolPlugin): void {
    const { id } = plugin
    this.plugins.set(id, plugin)
    this.lazyPlugins.delete(id)
    this.metadataCache.set(id, this.createMetadata(plugin))
    this.addToOrder(id)
    this.unregisterHooks(id)
    for (const [name, entries] of collectHooks(plugin)) {
      this.hooks.set(name, [...(this.hooks.get(name) ?? []), ...entries])
    }
    this.updateState(id, 'registered')
    this.touch()
  }

  /** Fully remove a plugin from every index. */
  removePlugin(id: string): void {
    this.plugins.delete(id)
    this.lazyPlugins.delete(id)
    this.metadataCache.delete(id)
    this.pluginStates.delete(id)
    this.unregisterHooks(id)
    this.registrationOrder = this.registrationOrder.filter((entry) => entry !== id)
    this.touch()
  }

  clear(): void {
    this.plugins.clear()
    this.lazyPlugins.clear()
    this.metadataCache.clear()
    this.pluginStates.clear()
    this.hooks.clear()
    this.registrationOrder = []
    this.touch()
  }

  // ---- State ----

  updateState(id: string, status: PluginState['status'], error?: string): void {
    const existing = this.pluginStates.get(id)
    const now = new Date()
    this.pluginStates.set(id, {
      id,
      status,
      registeredAt: existing?.registeredAt ?? now,
      activatedAt: status === 'activated' ? now : existing?.activatedAt,
      deactivatedAt: status === 'deactivated' ? now : existing?.deactivatedAt,
      error: error || existing?.error,
    })
  }

  private addToOrder(id: string): void {
    if (!this.registrationOrder.includes(id)) this.registrationOrder.push(id)
  }

  private unregisterHooks(pluginId: string): void {
    for (const [name, entries] of this.hooks.entries()) {
      const filtered = entries.filter((entry) => entry.pluginId !== pluginId)
      if (filtered.length === 0) this.hooks.delete(name)
      else this.hooks.set(name, filtered)
    }
  }
}
