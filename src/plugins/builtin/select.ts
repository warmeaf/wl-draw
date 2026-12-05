/**
 * Select tool plugin
 */

import type { ToolPlugin } from '../types'
import { builtinDefinition, pluginFieldsFrom } from './definitions'

export const selectPlugin: ToolPlugin = {
  ...pluginFieldsFrom(builtinDefinition('select')),
  createTool: () => {
    return {}
  },
}
