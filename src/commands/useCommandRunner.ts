import { inject } from 'vue'
import { canvasSession } from '@/canvas/session'
import type { useElementPopover } from '@/composables/state/useElementPopover'
import { useCanvasStore } from '@/stores/canvas'
import { commandRegistry } from './registry'

/**
 * Runs a registered command with the current canvas context.
 * UI components do not import feature composables directly.
 */
export function useCommandRunner(): (commandId: string) => Promise<boolean> {
  const store = useCanvasStore()
  const elementPopover = inject<ReturnType<typeof useElementPopover> | undefined>(
    'elementPopover',
    undefined
  )

  return (commandId: string) =>
    commandRegistry.run(commandId, {
      store,
      session: canvasSession,
      elementPopover,
    })
}
