/**
 * Image tool plugin
 */

import { useImageTool } from '../composables/useImageTool'
import type { ToolPlugin } from '../types'
import { builtinDefinition, pluginFieldsFrom } from './definitions'

export const imagePlugin: ToolPlugin = {
  ...pluginFieldsFrom(builtinDefinition('image')),
  createTool: (context) => {
    return useImageTool(context.tree, context.store, context.session)
  },
}
