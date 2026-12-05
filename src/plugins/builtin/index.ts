/**
 * Builtin plugins initialization and registration
 */

import { errorHandler } from '@/utils/errorHandler'
import { pluginRegistry } from '../registry'
import type { LazyPluginLoader, ToolPlugin } from '../types'
import { builtinDefinitions, descriptorFrom } from './definitions'
import { panPlugin } from './pan'
import { selectPlugin } from './select'

const corePlugins: ToolPlugin[] = [selectPlugin, panPlugin]

const lazyPluginLoaders: Record<string, LazyPluginLoader> = {
  rect: async () => (await import('./rect')).rectPlugin,
  circle: async () => (await import('./circle')).circlePlugin,
  line: async () => (await import('./line')).linePlugin,
  arrow: async () => (await import('./arrow')).arrowPlugin,
  pen: async () => (await import('./pen')).penPlugin,
  text: async () => (await import('./text')).textPlugin,
  image: async () => (await import('./image')).imagePlugin,
}

export async function initializeBuiltinPlugins(): Promise<void> {
  for (const plugin of corePlugins) {
    try {
      await pluginRegistry.register(plugin)
    } catch (error) {
      errorHandler.handlePluginError(
        plugin.id,
        `Failed to register core plugin: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error : undefined,
        { pluginName: plugin.name, operation: 'register' }
      )
    }
  }

  for (const definition of builtinDefinitions) {
    if (!definition.lazy) continue
    const loader = lazyPluginLoaders[definition.id]
    if (!loader) {
      errorHandler.warn(`Lazy loader not found for plugin "${definition.id}"`)
      continue
    }
    try {
      await pluginRegistry.register(loader, descriptorFrom(definition))
    } catch (error) {
      errorHandler.handlePluginError(
        definition.id,
        `Failed to register lazy plugin: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error : undefined,
        { pluginName: definition.name, operation: 'register' }
      )
    }
  }
}
