/**
 * Small, stable facade over the plugin subsystem.
 *
 * Public method names and signatures are kept for composables/commands. All
 * state lives in PluginStore, hook behaviour in hookRunner, validation in
 * pluginValidation, and lazy loading in PluginLoader.
 */

import { ErrorSeverity, errorHandler } from '@/utils/errorHandler'
import { pluginEventManager } from './events'
import { type HookContext, type HookName, executeHook as runHooks } from './hookRunner'
import { type LoaderCollaborators, PluginLoader } from './pluginLoader'
import { PluginStore } from './pluginStore'
import { validatePlugin as validatePluginDefinition } from './pluginValidation'
import { checkShortcutConflict } from './shortcut'
import type {
  DrawingFinishContext,
  DrawingStartContext,
  LazyPluginLoader,
  PluginDescriptor,
  PluginHooks,
  PluginState,
  ToolPlugin,
  ToolSwitchContext,
} from './types'
import { getDependencyOrder as resolveGraph } from './utils'

export type { PluginState } from './types'

class PluginRegistry {
  private readonly store = new PluginStore()
  private readonly loader: PluginLoader

  constructor() {
    const collaborators: LoaderCollaborators = {
      validate: (plugin) => this.validatePlugin(plugin),
      assertShortcutAvailable: (id, shortcut) => this.assertShortcutAvailable(id, shortcut),
      install: (plugin) => this.install(plugin),
    }
    this.loader = new PluginLoader(this.store, collaborators)
  }

  // ---- Conflict checking (covers eager plugins AND the lazy descriptor cache) ----

  private assertShortcutAvailable(id: string, shortcut: string | undefined): void {
    const conflicts = checkShortcutConflict(shortcut, this.store.shortcutOwners(id))
    if (conflicts.length === 0) return
    const list = conflicts.map((c) => `"${c.pluginId}" (${c.shortcut})`).join(', ')
    throw new Error(
      `Shortcut conflict detected for plugin "${id}": shortcut "${shortcut}" conflicts with ${list}`
    )
  }

  // ---- Atomic install with one-shot, functional rollback ----

  private async install(plugin: ToolPlugin): Promise<void> {
    const previous = this.store.snapshot(plugin.id)
    const previousPlugin = this.store.loaded(plugin.id)
    try {
      // Overwriting a plugin must uninstall the old one first.
      if (previousPlugin?.onUninstall) {
        await previousPlugin.onUninstall()
      }
      this.store.applyPlugin(plugin)
      if (plugin.onInstall) {
        await plugin.onInstall()
      }
    } catch (error) {
      this.store.restoreSnapshot(previous)
      throw error
    }
  }

  // ---- Validation ----

  validatePlugin(plugin: ToolPlugin): { valid: boolean; errors: string[] } {
    return validatePluginDefinition(plugin, (id) => this.store.has(id))
  }

  // ---- Registration ----

  async register(
    plugin: ToolPlugin | LazyPluginLoader,
    metadata?: PluginDescriptor
  ): Promise<void> {
    if (typeof plugin === 'function') {
      if (!metadata) {
        errorHandler.handleValidationError(
          'Metadata is required when registering a lazy plugin',
          { loader: 'LazyPluginLoader' },
          { operation: 'register' },
          ErrorSeverity.HIGH
        )
        throw new Error('Metadata is required when registering a lazy plugin')
      }

      this.assertShortcutAvailable(metadata.id, metadata.shortcut)
      this.loader.clearCancellation(metadata.id)
      this.store.registerLazy(metadata.id, plugin, metadata)
      return
    }

    const validation = this.validatePlugin(plugin)
    if (!validation.valid) {
      const message = `Plugin validation failed: ${validation.errors.join('; ')}`
      errorHandler.handleValidationError(
        message,
        { errors: validation.errors },
        { pluginId: plugin.id, pluginName: plugin.name, operation: 'register' },
        ErrorSeverity.HIGH
      )
      throw new Error(
        `Plugin validation failed for "${plugin.id}": ${validation.errors.join(', ')}`
      )
    }

    this.assertShortcutAvailable(plugin.id, plugin.shortcut)
    this.loader.clearCancellation(plugin.id)
    await this.install(plugin)
  }

  // ---- Retrieval ----

  async get(id: string): Promise<ToolPlugin | undefined> {
    const loaded = this.store.loaded(id)
    if (loaded) return loaded
    if (this.store.hasLazy(id)) return await this.loader.load(id)
    return undefined
  }

  async getByType(type: string): Promise<ToolPlugin | undefined> {
    const loaded = this.store.allLoaded().find((plugin) => plugin.type === type)
    if (loaded) return loaded
    for (const descriptor of this.store.allMetadata()) {
      if (descriptor.type === type && this.store.hasLazy(descriptor.id)) {
        return await this.loader.load(descriptor.id)
      }
    }
    return undefined
  }

  getSync(id: string): ToolPlugin | undefined {
    return this.store.loaded(id)
  }

  getAll(): ToolPlugin[] {
    return this.store.allLoaded()
  }

  /** Retained compatibility name; the real implementation is the store's. */
  getAllMetadata(): PluginDescriptor[] {
    return this.store.collectMetadata()
  }

  getAllPluginMetadata(): PluginDescriptor[] {
    return this.store.collectMetadata()
  }

  getPluginMetadata(id: string): PluginDescriptor | undefined {
    return this.store.pluginMetadata(id)
  }

  has(id: string): boolean {
    return this.store.has(id)
  }

  // ---- Lifecycle ----

  async unregister(id: string): Promise<boolean> {
    const plugin = this.store.loaded(id)
    if (plugin?.onUninstall) {
      try {
        await plugin.onUninstall()
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        this.store.updateState(id, 'error', message)
        errorHandler.handlePluginError(
          id,
          `onUninstall hook failed: ${message}`,
          error instanceof Error ? error : undefined,
          { pluginName: plugin.name, operation: 'onUninstall' },
          ErrorSeverity.MEDIUM
        )
      }
    }

    if (!this.store.has(id)) return false

    this.store.removePlugin(id)
    this.loader.cancel(id)
    this.loader.drop(id)
    pluginEventManager.unsubscribeAll(id)
    return true
  }

  clear(): void {
    this.loader.clear()
    this.store.clear()
    // Release every plugin's event subscriptions, not just one id.
    for (const id of pluginEventManager.getSubscribedPlugins()) {
      pluginEventManager.unsubscribeAll(id)
    }
  }

  updatePluginState(id: string, status: PluginState['status'], error?: string): void {
    this.store.updateState(id, status, error)
  }

  // ---- Hooks ----

  async executeHook<T extends keyof PluginHooks>(
    hookName: T,
    context: T extends 'beforeToolSwitch' | 'afterToolSwitch'
      ? ToolSwitchContext
      : T extends 'beforeDrawingStart' | 'afterDrawingStart'
        ? DrawingStartContext
        : T extends 'beforeDrawingFinish' | 'afterDrawingFinish'
          ? DrawingFinishContext
          : never
  ): Promise<boolean> {
    const entries = this.store.hooksFor(hookName as HookName)
    if (entries.length === 0) return true
    return await runHooks(hookName as HookName, entries, context as HookContext)
  }

  // ---- Dependency order ----

  getDependencyOrder(): string[] {
    try {
      return resolveGraph(this.store.dependencyNodes())
    } catch (error) {
      errorHandler.handleValidationError(
        `Circular dependency detected: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error : undefined,
        { operation: 'getDependencyOrder' },
        ErrorSeverity.HIGH
      )
      throw error
    }
  }
}

export const pluginRegistry = new PluginRegistry()
