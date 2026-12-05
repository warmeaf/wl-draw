import { useExportTool } from '@/plugins/composables/useExportTool'
import { useHistory } from '@/plugins/composables/useHistory'
import { useZoomTool } from '@/plugins/composables/useZoomTool'
import type { CommandContext, CommandDefinition } from './registry'
import { commandRegistry, toCommandId } from './registry'

async function exportCanvas(
  context: CommandContext,
  format: 'png' | 'jpg' | 'json'
): Promise<void> {
  const tree = context.session.tree
  if (!tree) throw new Error('画布尚未就绪，无法导出')

  const exportTool = useExportTool(tree, context.store)
  if (format === 'json') {
    await exportTool.exportCanvasAsJSON()
    return
  }
  // 必须 await：丢弃 promise 会让导出失败变成未处理拒绝，且反馈层会误报成功。
  await exportTool.exportCanvas(format)
}

const definitions: Array<Omit<CommandDefinition, 'id'> & { id: string }> = [
  {
    id: 'exportPng',
    label: '导出图片',
    iconComponent: 'i-lucide-image-down',
    shortcuts: ['Shift+KeyE'],
    run: (context) => exportCanvas(context, 'png'),
  },
  {
    id: 'exportJpg',
    label: 'JPG',
    iconComponent: 'i-lucide-image-down',
    run: (context) => exportCanvas(context, 'jpg'),
  },
  {
    id: 'exportJson',
    label: '导出 JSON',
    iconComponent: 'i-lucide-file-braces-corner',
    shortcuts: ['Shift+KeyJ'],
    run: (context) => exportCanvas(context, 'json'),
  },
  {
    id: 'undo',
    label: '撤销',
    iconComponent: 'i-lucide-undo-2',
    shortcuts: ['Ctrl+KeyZ'],
    run: (context) => {
      useHistory().undo()
      context.elementPopover?.hidePopover()
    },
  },
  {
    id: 'redo',
    label: '重做',
    iconComponent: 'i-lucide-redo-2',
    shortcuts: ['Ctrl+Shift+KeyZ'],
    run: (context) => {
      useHistory().redo()
      context.elementPopover?.hidePopover()
    },
  },
  {
    id: 'zoomIn',
    label: '放大',
    iconComponent: 'i-lucide-zoom-in',
    shortcuts: ['Ctrl+Equal'],
    run: (context) => {
      useZoomTool(context.elementPopover).zoomIn()
    },
  },
  {
    id: 'zoomOut',
    label: '缩小',
    iconComponent: 'i-lucide-zoom-out',
    shortcuts: ['Ctrl+Minus'],
    run: (context) => {
      useZoomTool(context.elementPopover).zoomOut()
    },
  },
  {
    id: 'zoomReset',
    label: '重置缩放',
    run: (context) => {
      useZoomTool(context.elementPopover).resetZoom()
    },
  },
  {
    id: 'deleteSelection',
    label: '删除',
    shortcuts: ['Delete', 'Backspace'],
    run: (context) => {
      const selectedElements = context.session.editor?.list ?? []
      let hasDeletedAnyElement = false

      for (const selectedElement of selectedElements) {
        const record = context.session.registry.getByInnerId(selectedElement.innerId)
        if (record) {
          context.session.removeElement(record.id)
          hasDeletedAnyElement = true
        }
      }

      if (hasDeletedAnyElement) {
        useHistory().addSnapshot()
        context.elementPopover?.hidePopover()
      }
    },
  },
]

export const builtinCommands: CommandDefinition[] = definitions.map((definition) => ({
  ...definition,
  id: toCommandId(definition.id),
}))

export function registerBuiltinCommands(): void {
  for (const command of builtinCommands) {
    if (!commandRegistry.has(command.id)) {
      commandRegistry.register(command)
    }
  }
}
