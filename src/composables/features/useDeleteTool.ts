/**
 * Delete tool composable for deleting selected elements
 */

import { type App, KeyEvent } from 'leafer-ui'
import { canvasSession } from '@/canvas/session'
import { useHistory } from '@/plugins/composables/useHistory'

export function useDeleteTool(
  app: App | null,
  elementPopover: ReturnType<
    typeof import('@/composables/state/useElementPopover').useElementPopover
  >
) {
  if (!app) return () => {}

  const { addSnapshot } = useHistory()

  const handleKeyDown = (keyEvent: { code?: string }) => {
    const isDeleteKey = keyEvent.code === 'Delete' || keyEvent.code === 'Backspace'
    if (!isDeleteKey) return

    const selectedElements = app.editor.list || []
    let hasDeletedAnyElement = false

    selectedElements.forEach((selectedElement) => {
      const objectToDelete = canvasSession.registry.getByInnerId(selectedElement.innerId)
      if (objectToDelete) {
        canvasSession.removeElement(objectToDelete.id)
        hasDeletedAnyElement = true
      }
    })

    if (hasDeletedAnyElement) {
      addSnapshot()
      elementPopover.hidePopover()
    }
  }

  const eventId = app.on_(KeyEvent.DOWN, handleKeyDown)

  return () => {
    app.off_(eventId)
  }
}
