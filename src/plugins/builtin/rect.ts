/**
 * Rectangle tool plugin
 */

import { useRectTool } from '../composables/useRectTool'
import type { ToolPlugin } from '../types'
import { builtinDefinition, pluginFieldsFrom } from './definitions'

export const rectPlugin: ToolPlugin = {
  ...pluginFieldsFrom(builtinDefinition('rect')),
  createTool: (context) => {
    return useRectTool(
      context.tree,
      context.store,
      context.session,
      context.startPoint,
      context.currentElement,
      context.isShiftPressed
    )
  },
}
