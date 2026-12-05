/**
 * Circle tool plugin
 */

import { useCircleTool } from '../composables/useCircleTool'
import type { ToolPlugin } from '../types'
import { builtinDefinition, pluginFieldsFrom } from './definitions'

export const circlePlugin: ToolPlugin = {
  ...pluginFieldsFrom(builtinDefinition('circle')),
  createTool: (context) => {
    return useCircleTool(
      context.tree,
      context.store,
      context.session,
      context.startPoint,
      context.currentElement,
      context.isShiftPressed
    )
  },
}
