import { inject } from 'vue'
import {
  type ElementPopoverApi,
  elementPopoverKey,
} from '@/composables/state/elementPopoverContext'
import { createCommandContext } from './context'
import { commandRegistry } from './registry'

/**
 * Runs a registered command with the current canvas context.
 * UI components do not import feature composables directly.
 */
export function useCommandRunner(): (commandId: string) => Promise<boolean> {
  const elementPopover = inject<ElementPopoverApi | undefined>(elementPopoverKey, undefined)
  const context = createCommandContext(elementPopover)

  return (commandId: string) => commandRegistry.run(commandId, context)
}
