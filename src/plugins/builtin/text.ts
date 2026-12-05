/**
 * Text tool plugin
 */

import { useTextTool } from '../composables/useTextTool'
import type { ToolPlugin } from '../types'
import { builtinDefinition, pluginFieldsFrom } from './definitions'

export const textPlugin: ToolPlugin = {
  ...pluginFieldsFrom(builtinDefinition('text')),
  createTool: (context) => {
    return useTextTool(context.tree, context.store, context.session)
  },
}
