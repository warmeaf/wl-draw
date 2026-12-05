/**
 * Arrow tool plugin
 */

import { useArrowTool } from '../composables/useArrowTool'
import type { ToolPlugin } from '../types'
import { builtinDefinition, pluginFieldsFrom } from './definitions'

export const arrowPlugin: ToolPlugin = {
  ...pluginFieldsFrom(builtinDefinition('arrow')),
  createTool: (context) => {
    return useArrowTool(
      context.tree,
      context.store,
      context.session,
      context.startPoint,
      context.currentElement,
      context.isShiftPressed
    )
  },
}
