/**
 * Circle tool composable for drawing circles and ellipses on canvas
 */

import type { DragEvent } from 'leafer-ui'
import { Ellipse } from 'leafer-ui'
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

const MINIMUM_ELLIPSE_SIZE = 5

export function useCircleTool(
  tree: Tree,
  store: ReturnType<typeof useCanvasStore>,
  session: CanvasSession,
  startPoint: Ref<Point | null>,
  currentElement: Ref<LeaferElement>,
  isShiftPressed: Ref<boolean>
) {
  function startDrawing() {
    if (!tree || !startPoint.value) return

    const initialEllipse = new Ellipse({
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

    currentElement.value = initialEllipse
    tree.add(initialEllipse)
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

  function removeElementIfTooSmall(ellipse: Ellipse): boolean {
    if (isBelowMinimumSize(ellipse, MINIMUM_ELLIPSE_SIZE)) {
      session.discardElement(ellipse)
      currentElement.value = null
      return true
    }
    return false
  }

  function finishDrawing() {
    if (!currentElement.value || !startPoint.value) return

    const ellipse = currentElement.value
    if (!(ellipse instanceof Ellipse)) return

    normalizeNegativeDimensions(ellipse)

    if (removeElementIfTooSmall(ellipse)) {
      return
    }

    const circleId = commitElement(session, store, 'circle', ellipse)

    return circleId
  }

  return {
    startDrawing,
    updateDrawing,
    finishDrawing,
  }
}
