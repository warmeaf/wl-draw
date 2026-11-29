/**
 * Text tool composable for adding text elements on canvas
 */

import type { PointerEvent } from 'leafer-ui'
import { Text } from 'leafer-ui'
import type { CanvasSession } from '@/canvas/session'
import { TOOL_TYPES } from '@/constants'
import type { useCanvasStore } from '@/stores/canvas'
import type { Tree } from '@/types'

const DEFAULT_TEXT_CONTENT = '双击编辑文本'

export function useTextTool(
  tree: Tree,
  store: ReturnType<typeof useCanvasStore>,
  session: CanvasSession
) {
  function handleTap(e: PointerEvent) {
    if (!tree) return
    const point = e.getPagePoint()

    const text = new Text({
      x: point.x,
      y: point.y,
      text: DEFAULT_TEXT_CONTENT,
      fontSize: store.fontSize,
      fill: store.textColor,
      editable: true,
    })

    const id = session.addElement('text', text).id

    store.setTool(TOOL_TYPES.SELECT)
    session.selectElement(id)
  }

  return {
    handleTap,
  }
}
