/**
 * Pan tool plugin
 */

import type { ToolPlugin } from '../types'
import { builtinDefinition, pluginFieldsFrom } from './definitions'

export const panPlugin: ToolPlugin = {
  ...pluginFieldsFrom(builtinDefinition('pan')),
  createTool: () => {
    return {}
  },
}
