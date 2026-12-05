import { getCurrentInstance, inject } from 'vue'
import { canvasSession } from '@/canvas/session'
import {
  type ElementPopoverApi,
  elementPopoverKey,
} from '@/composables/state/elementPopoverContext'
import { useCanvasStore } from '@/stores/canvas'
import type { CommandContext } from './registry'

/**
 * Build the command context from the active app state.
 *
 * Callers that already hold the popover (e.g. useKeyboardShortcuts) pass it
 * explicitly; otherwise it is resolved from the injection context when this is
 * called during setup (App.vue provides elementPopoverKey).
 */
export function createCommandContext(elementPopover?: ElementPopoverApi): CommandContext {
  const popover =
    elementPopover ??
    (getCurrentInstance()
      ? inject<ElementPopoverApi | undefined>(elementPopoverKey, undefined)
      : undefined)
  return {
    store: useCanvasStore(),
    session: canvasSession,
    elementPopover: popover,
  }
}
