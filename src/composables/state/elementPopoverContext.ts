import { type InjectionKey, inject } from 'vue'
import type { useElementPopover } from './useElementPopover'

export type ElementPopoverApi = ReturnType<typeof useElementPopover>

export const elementPopoverKey: InjectionKey<ElementPopoverApi> = Symbol('elementPopover')

export function useElementPopoverContext(): ElementPopoverApi {
  const popover = inject(elementPopoverKey)
  if (!popover) {
    throw new Error('Element popover context is not provided')
  }
  return popover
}
