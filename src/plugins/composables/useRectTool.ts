/**
 * Rectangle tool composable for drawing rectangles on canvas
 */

import type { DragEvent } from 'leafer-ui'
import { Rect } from 'leafer-ui'
import type { Ref } from 'vue'
import { commitElement } from '@/canvas/commitElement'
import type { CanvasSession } from '@/canvas/session'
import { ELEMENT_DEFAULTS } from '@/config/elementDefaults'
import type { useCanvasStore } from '@/stores/canvas'
import type { LeaferElement, Point, Tree } from '@/types'
import {
  calculateSquareDimensions,
  isBelowMinimumSize,
  normalizeNegativeDimensions,
} from './shapeUtils'

const MINIMUM_RECT_SIZE = 5

export function useRectTool(
  tree: Tree,
  store: ReturnType<typeof useCanvasStore>,
  session: CanvasSession,
  startPoint: Ref<Point | null>,
  currentElement: Ref<LeaferElement>,
  isShiftPressed: Ref<boolean>
) {
  function startDrawing() {
    if (!tree || !startPoint.value) return

    const initialRect = new Rect({
      x: startPoint.value.x,
      y: startPoint.value.y,
      width: 0,
      height: 0,
      fill: store.fillColor,
      strokeWidth: ELEMENT_DEFAULTS.shapeStrokeWidth,
      stroke: ELEMENT_DEFAULTS.fallbackStrokeColor,
      dashPattern: undefined,
      editable: true,
    })

    currentElement.value = initialRect
    tree.add(initialRect)
  }

  function updateDrawing(dragEvent: DragEvent) {
    if (!currentElement.value || !startPoint.value) return

    const dragBounds = dragEvent.getPageBounds()
    let adjustedWidth = dragBounds.width
    let adjustedHeight = dragBounds.height

    if (isShiftPressed.value) {
      const squareDimensions = calculateSquareDimensions(adjustedWidth, adjustedHeight)
      adjustedWidth = squareDimensions.width
      adjustedHeight = squareDimensions.height
    }

    currentElement.value.set({
      x: dragBounds.x,
      y: dragBounds.y,
      width: Math.abs(adjustedWidth),
      height: Math.abs(adjustedHeight),
    })
  }

  function removeElementIfTooSmall(rect: Rect): boolean {
    if (isBelowMinimumSize(rect, MINIMUM_RECT_SIZE)) {
      session.discardElement(rect)
      currentElement.value = null
      return true
    }
    return false
  }

  function finishDrawing() {
    if (!currentElement.value || !startPoint.value) return

    const rect = currentElement.value
    if (!(rect instanceof Rect)) return

    normalizeNegativeDimensions(rect)

    if (removeElementIfTooSmall(rect)) {
      return
    }

    const rectId = commitElement(session, store, 'rect', rect)

    return rectId
  }

  return {
    startDrawing,
    updateDrawing,
    finishDrawing,
  }
}
