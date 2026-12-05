import type { CanvasElement, CanvasSession } from '@/canvas/session'
import { TOOL_TYPES } from '@/constants'
import type { useCanvasStore } from '@/stores/canvas'
import type { ElementType } from '@/types'

/**
 * Common tail for every drawing tool: switch back to select and select the
 * newly created element. The two entry points differ only in whether the
 * element is already in the Leafer tree.
 */
function finalize(
  session: CanvasSession,
  store: ReturnType<typeof useCanvasStore>,
  id: string
): string {
  store.setTool(TOOL_TYPES.SELECT)
  session.selectElement(id)
  return id
}

/**
 * Registers an element that the drawing tool ALREADY added to the tree
 * (drag-based tools show a live preview). Only the registry needs the record.
 */
export function commitElement(
  session: CanvasSession,
  store: ReturnType<typeof useCanvasStore>,
  type: ElementType,
  element: CanvasElement
): string {
  return finalize(session, store, session.commitElement(type, element).id)
}

/**
 * Adds an element that is NOT yet in the tree (tap-based tools create and
 * commit in one step), then registers it.
 */
export function addElement(
  session: CanvasSession,
  store: ReturnType<typeof useCanvasStore>,
  type: ElementType,
  element: CanvasElement
): string {
  return finalize(session, store, session.addElement(type, element).id)
}
