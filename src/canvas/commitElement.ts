import type { CanvasElement, CanvasSession } from '@/canvas/session'
import { TOOL_TYPES } from '@/constants'
import type { useCanvasStore } from '@/stores/canvas'
import type { ElementType } from '@/types'

/**
 * Registers an element that is already in the Leafer tree, switches to the
 * select tool and selects the new element. One path for every drawing tool.
 */
export function commitElement(
  session: CanvasSession,
  store: ReturnType<typeof useCanvasStore>,
  type: ElementType,
  element: CanvasElement
): string {
  const id = session.commitElement(type, element).id
  store.setTool(TOOL_TYPES.SELECT)
  session.selectElement(id)
  return id
}

/**
 * Adds an element to the tree/registry, switches to select and selects it.
 * Used by tap-based tools that create and commit in one step.
 */
export function addElement(
  session: CanvasSession,
  store: ReturnType<typeof useCanvasStore>,
  type: ElementType,
  element: CanvasElement
): string {
  const id = session.addElement(type, element).id
  store.setTool(TOOL_TYPES.SELECT)
  session.selectElement(id)
  return id
}
