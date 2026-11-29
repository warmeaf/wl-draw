/**
 * Line tool composable for drawing straight lines on canvas
 */

import type { DragEvent } from 'leafer-ui'
import { Path } from 'leafer-ui'
import type { Ref } from 'vue'
import { commitElement } from '@/canvas/commitElement'
import type { CanvasSession } from '@/canvas/session'
import type { useCanvasStore } from '@/stores/canvas'
import type { LeaferElement, Point, Tree } from '@/types'
import { calculateSnappedEndPoint } from '@/utils/geometry'

export function useLineTool(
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
    const initialPath = `M ${initialX} ${initialY} L ${initialX} ${initialY}`

    const linePath = new Path({
      path: initialPath,
      stroke: store.strokeColor,
      strokeWidth: store.strokeWidth,
      dashPattern: undefined,
      editable: true,
    })

    currentElement.value = linePath
    tree.add(linePath)
  }

  function updateDrawing(dragEvent: DragEvent) {
    if (!currentElement.value || !startPoint.value) return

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

    const updatedPath = `M ${startX} ${startY} L ${endX} ${endY}`
    currentElement.value.path = updatedPath
  }

  function finishDrawing() {
    if (!currentElement.value || !startPoint.value) return

    const line = currentElement.value
    if (!(line instanceof Path)) return
    const lineId = commitElement(session, store, 'line', line)

    return lineId
  }

  return {
    startDrawing,
    updateDrawing,
    finishDrawing,
  }
}
