/**
 * Pen tool plugin
 */

import { usePenTool } from '../composables/usePenTool'
import type { ToolPlugin } from '../types'
import { builtinDefinition, pluginFieldsFrom } from './definitions'

export const penPlugin: ToolPlugin = {
  ...pluginFieldsFrom(builtinDefinition('pen')),
  createTool: (context) => {
    if (!context.penPathPoints) {
      throw new Error('Pen tool requires penPathPoints in context')
    }
    return usePenTool(
      context.tree,
      context.store,
      context.session,
      context.startPoint,
      context.currentElement,
      context.penPathPoints
    )
  },
}
