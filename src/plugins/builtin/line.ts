/**
 * Line tool plugin
 */

import { useLineTool } from '../composables/useLineTool'
import type { ToolPlugin } from '../types'
import { builtinDefinition, pluginFieldsFrom } from './definitions'

export const linePlugin: ToolPlugin = {
  ...pluginFieldsFrom(builtinDefinition('line')),
  createTool: (context) => {
    return useLineTool(
      context.tree,
      context.store,
      context.session,
      context.startPoint,
      context.currentElement,
      context.isShiftPressed
    )
  },
}
