/**
 * Single source of truth for builtin plugin definitions.
 *
 * Both the lazy registration descriptors (builtin/index.ts) and each plugin
 * module derive from this table, so id/name/type/category/ui/shortcut/
 * capabilities/version/description cannot drift between two hand-written
 * copies. Pan intentionally has no shortcut: panning is driven by holding
 * Space (see useKeyboardShortcuts), where the real e.code is 'Space'.
 */

import type {
  PluginCapabilities,
  PluginCategory,
  PluginDescriptor,
  ToolPlugin,
  ToolPluginUI,
} from '../types'

export interface BuiltinPluginDefinition {
  id: string
  name: string
  type: string
  category: PluginCategory
  ui: ToolPluginUI
  shortcut?: string
  capabilities: PluginCapabilities
  version: string
  description: string
  /** Core plugins are registered eagerly; the rest are lazy-loaded. */
  lazy: boolean
}

const DRAW_CAPABILITIES: PluginCapabilities = {
  requiresDrawMode: true,
  handlesDragStart: true,
  handlesDrag: true,
  handlesDragEnd: true,
}

const TAP_CAPABILITIES: PluginCapabilities = {
  requiresDrawMode: true,
  handlesTap: true,
}

export const builtinDefinitions: readonly BuiltinPluginDefinition[] = [
  {
    id: 'select',
    name: 'Select Tool',
    type: 'select',
    category: 'selection',
    ui: { label: '选择工具', iconComponent: 'i-lucide-mouse-pointer-2' },
    shortcut: 'KeyV',
    capabilities: { requiresNormalMode: true, handlesTap: true },
    version: '1.0.0',
    description: 'Selection tool for selecting and manipulating objects',
    lazy: false,
  },
  {
    id: 'pan',
    name: 'Pan Tool',
    type: 'pan',
    category: 'utility',
    ui: { label: '平移工具', iconComponent: 'i-lucide-hand', dividerAfter: true },
    capabilities: { requiresNormalMode: true, enablesDrag: true },
    version: '1.0.0',
    description: 'Pan tool for navigating the canvas',
    lazy: false,
  },
  {
    id: 'rect',
    name: 'Rectangle Tool',
    type: 'rect',
    category: 'drawing',
    ui: { label: '矩形工具', iconComponent: 'i-lucide-square' },
    shortcut: 'KeyR',
    capabilities: DRAW_CAPABILITIES,
    version: '1.0.0',
    description: 'Rectangle drawing tool',
    lazy: true,
  },
  {
    id: 'circle',
    name: 'Circle Tool',
    type: 'circle',
    category: 'drawing',
    ui: { label: '圆形工具', iconComponent: 'i-lucide-circle' },
    shortcut: 'KeyC',
    capabilities: DRAW_CAPABILITIES,
    version: '1.0.0',
    description: 'Circle drawing tool',
    lazy: true,
  },
  {
    id: 'line',
    name: 'Line Tool',
    type: 'line',
    category: 'drawing',
    ui: { label: '直线工具', iconComponent: 'i-lucide-minus' },
    shortcut: 'KeyL',
    capabilities: DRAW_CAPABILITIES,
    version: '1.0.0',
    description: 'Line drawing tool',
    lazy: true,
  },
  {
    id: 'arrow',
    name: 'Arrow Tool',
    type: 'arrow',
    category: 'drawing',
    ui: { label: '箭头工具', iconComponent: 'i-lucide-arrow-right' },
    shortcut: 'KeyA',
    capabilities: DRAW_CAPABILITIES,
    version: '1.0.0',
    description: 'Arrow drawing tool',
    lazy: true,
  },
  {
    id: 'pen',
    name: 'Pen Tool',
    type: 'pen',
    category: 'drawing',
    ui: { label: '画笔工具', iconComponent: 'i-lucide-pen-tool', dividerAfter: true },
    shortcut: 'KeyP',
    capabilities: DRAW_CAPABILITIES,
    version: '1.0.0',
    description: 'Freehand pen drawing tool',
    lazy: true,
  },
  {
    id: 'text',
    name: 'Text Tool',
    type: 'text',
    category: 'drawing',
    ui: { label: '文本工具', iconComponent: 'i-lucide-type' },
    shortcut: 'KeyT',
    capabilities: TAP_CAPABILITIES,
    version: '1.0.0',
    description: 'Text insertion tool',
    lazy: true,
  },
  {
    id: 'image',
    name: 'Image Tool',
    type: 'image',
    category: 'drawing',
    ui: { label: '图片工具', iconComponent: 'i-lucide-image' },
    shortcut: 'KeyI',
    capabilities: TAP_CAPABILITIES,
    version: '1.0.0',
    description: 'Image insertion tool',
    lazy: true,
  },
]

export function builtinDefinition(id: string): BuiltinPluginDefinition {
  const definition = builtinDefinitions.find((candidate) => candidate.id === id)
  if (!definition) {
    throw new Error(`Unknown builtin plugin definition: "${id}"`)
  }
  return definition
}

function metadataFields(definition: BuiltinPluginDefinition): ToolPlugin['metadata'] {
  return { version: definition.version, description: definition.description }
}

/** Common ToolPlugin fields (everything except createTool). */
export function pluginFieldsFrom(
  definition: BuiltinPluginDefinition
): Omit<ToolPlugin, 'createTool'> {
  return {
    id: definition.id,
    name: definition.name,
    type: definition.type,
    metadata: metadataFields(definition),
    category: definition.category,
    capabilities: definition.capabilities,
    ui: definition.ui,
    shortcut: definition.shortcut,
  }
}

/** Descriptor cached for lazy registration before the plugin code is loaded. */
export function descriptorFrom(definition: BuiltinPluginDefinition): PluginDescriptor {
  return {
    id: definition.id,
    name: definition.name,
    type: definition.type,
    metadata: metadataFields(definition),
    category: definition.category,
    capabilities: definition.capabilities,
    ui: definition.ui,
    shortcut: definition.shortcut,
  }
}
