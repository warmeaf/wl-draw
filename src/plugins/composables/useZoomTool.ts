/**
 * Composable for handling canvas zoom operations
 *
 * 注：这是命令层辅助函数（被 src/commands/builtin.ts 引用），并非插件工具组合式函数；
 * 保留在 plugins/composables/ 是为了不破坏既有导入路径。
 */

import { canvasConfig } from '@/config/canvas'
import { useCanvasStore } from '@/stores/canvas'

export function useZoomTool(
  elementPopover?: ReturnType<
    typeof import('@/composables/state/useElementPopover').useElementPopover
  >
) {
  const store = useCanvasStore()

  function hideElementPopoverIfNeeded() {
    if (elementPopover?.showPopover.value) {
      elementPopover.hidePopover()
    }
  }

  function zoomIn(step = canvasConfig.zoom.step) {
    store.updateZoom(step)
    hideElementPopoverIfNeeded()
  }

  function zoomOut(step = canvasConfig.zoom.step) {
    store.updateZoom(-step)
    hideElementPopoverIfNeeded()
  }

  function resetZoom() {
    store.setZoom(canvasConfig.zoom.default)
    hideElementPopoverIfNeeded()
  }

  function preventBrowserZoomKeyboardShortcuts(e: KeyboardEvent) {
    const target = e.target as HTMLElement
    const isInputFocused =
      target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable

    if (isInputFocused) {
      return
    }

    if (
      (e.ctrlKey || e.metaKey) &&
      (e.code === 'Equal' ||
        e.code === 'Minus' ||
        e.code === 'NumpadAdd' ||
        e.code === 'NumpadSubtract')
    ) {
      e.preventDefault()
    }
  }

  function setupZoomKeyboardPrevention() {
    document.addEventListener('keydown', preventBrowserZoomKeyboardShortcuts, true)
    return () => {
      document.removeEventListener('keydown', preventBrowserZoomKeyboardShortcuts, true)
    }
  }

  return {
    zoomIn,
    zoomOut,
    resetZoom,
    setupZoomKeyboardPrevention,
  }
}
