/**
 * Arrow tool composable for drawing arrows on canvas
 */

import type { DragEvent } from 'leafer-ui'
import { Line } from 'leafer-ui'
import type { Ref } from 'vue'
import { commitElement } from '@/canvas/commitElement'
import type { CanvasSession } from '@/canvas/session'
import { ELEMENT_DEFAULTS } from '@/config/elementDefaults'
import type { useCanvasStore } from '@/stores/canvas'
import type { LeaferElement, Point, Tree } from '@/types'
import { calculateSnappedEndPoint } from '@/utils/geometry'

export function useArrowTool(
  tree: Tree,
  store: ReturnType<typeof useCanvasStore>,
  session: CanvasSession,
  startPoint: Ref<Point | null>,
  currentElement: Ref<LeaferElement>,
  isShiftPressed: Ref<boolean>
) {
  function startDrawing() {
    if (!tree || !startPoint.value) return

    const initialX = startPoint.value.x
    const initialY = startPoint.value.y

    const arrowLine = new Line({
      points: [initialX, initialY, initialX, initialY],
      stroke: store.strokeColor,
      strokeWidth: store.strokeWidth,
      dashPattern: undefined,
      startArrow: ELEMENT_DEFAULTS.startArrow,
      endArrow: ELEMENT_DEFAULTS.endArrow,
      editable: true,
    })

    currentElement.value = arrowLine
    tree.add(arrowLine)
  }

  function updateDrawing(dragEvent: DragEvent) {
    if (!currentElement.value || !startPoint.value) return

    const arrowLine = currentElement.value
    if (!(arrowLine instanceof Line)) return

    const currentPoint = dragEvent.getPagePoint()
    if (!currentPoint) return

    const startX = startPoint.value.x
    const startY = startPoint.value.y
    let endX = currentPoint.x
    let endY = currentPoint.y

    if (isShiftPressed.value) {
      const snappedPoint = calculateSnappedEndPoint(startX, startY, currentPoint.x, currentPoint.y)
      endX = snappedPoint.x
      endY = snappedPoint.y
    }

    arrowLine.points = [startX, startY, endX, endY]
  }

  function finishDrawing() {
    if (!currentElement.value || !startPoint.value) return

    const arrow = currentElement.value
    if (!(arrow instanceof Line)) return

    const arrowId = commitElement(session, store, 'arrow', arrow)

    return arrowId
  }

  return {
    startDrawing,
    updateDrawing,
    finishDrawing,
  }
}
