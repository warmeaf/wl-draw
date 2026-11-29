/**
 * Composable for managing element popover display state and position
 */

import { useDebounceFn } from '@vueuse/core'
import { ref } from 'vue'
import { ELEMENT_DEFAULTS } from '@/config/elementDefaults'
import { TIMING } from '@/constants'
import { useHistory } from '@/plugins/composables/useHistory'
import type { ElementType, LeaferElement } from '@/types'
import type { ArrowType } from '@/types/arrow'
import {
  type ElementPropertyRefs,
  type ElementProps,
  elementPropertySetterMap,
} from './elementPropertySetters'
import { createElementPropertyUpdaters } from './elementPropertyUpdaters'

type PopoverElementType = ElementType | null

const DEFAULT_FILL_COLOR = ELEMENT_DEFAULTS.fallbackFillColor
const DEFAULT_STROKE_COLOR = ELEMENT_DEFAULTS.fallbackStrokeColor
const DEFAULT_STROKE_WIDTH = ELEMENT_DEFAULTS.shapeStrokeWidth
const DEFAULT_START_ARROW: ArrowType = ELEMENT_DEFAULTS.startArrow
const DEFAULT_END_ARROW: ArrowType = ELEMENT_DEFAULTS.endArrow
const DEFAULT_TEXT_COLOR = ELEMENT_DEFAULTS.fallbackTextColor
const DEFAULT_FONT_SIZE = ELEMENT_DEFAULTS.fontSize

export function useElementPopover() {
  const { addSnapshot } = useHistory()

  const debouncedAddSnapshot = useDebounceFn(() => {
    addSnapshot()
  }, TIMING.HISTORY_SNAPSHOT_THROTTLE)

  const isPopoverVisible = ref(false)

  const popoverPositionX = ref(0)
  const popoverPositionY = ref(0)

  const selectedElementType = ref<PopoverElementType>(null)
  const selectedElement = ref<LeaferElement>(null)

  const selectedElementFillColor = ref<string>(DEFAULT_FILL_COLOR)
  const selectedElementStrokeColor = ref<string>(DEFAULT_STROKE_COLOR)
  const selectedElementStrokeWidth = ref<number>(DEFAULT_STROKE_WIDTH)
  const selectedElementDashPattern = ref<number[] | undefined>(undefined)
  const selectedElementStartArrow = ref<ArrowType>(DEFAULT_START_ARROW)
  const selectedElementEndArrow = ref<ArrowType>(DEFAULT_END_ARROW)
  const selectedElementTextColor = ref<string>(DEFAULT_TEXT_COLOR)
  const selectedElementFontSize = ref<number>(DEFAULT_FONT_SIZE)

  function displayPopoverAt(
    x: number,
    y: number,
    elementType?: PopoverElementType,
    element?: LeaferElement | null,
    elementProps?: ElementProps
  ) {
    popoverPositionX.value = x
    popoverPositionY.value = y

    selectedElementType.value = elementType ?? null
    selectedElement.value = element ?? null

    if (elementType) {
      const propertySetter = elementPropertySetterMap[elementType]
      if (propertySetter) {
        const propertyRefs: ElementPropertyRefs = {
          fillColor: selectedElementFillColor,
          strokeColor: selectedElementStrokeColor,
          strokeWidth: selectedElementStrokeWidth,
          dashPattern: selectedElementDashPattern,
          startArrow: selectedElementStartArrow,
          endArrow: selectedElementEndArrow,
          textColor: selectedElementTextColor,
          fontSize: selectedElementFontSize,
        }
        propertySetter.setProperties(elementProps, propertyRefs)
      }
    }

    isPopoverVisible.value = true
  }

  function closePopover() {
    isPopoverVisible.value = false
    selectedElement.value = null
  }

  const propertyUpdaters = createElementPropertyUpdaters({
    selectedElement,
    selectedElementType,
    selectedElementFillColor,
    selectedElementStrokeColor,
    selectedElementStrokeWidth,
    selectedElementDashPattern,
    selectedElementStartArrow,
    selectedElementEndArrow,
    selectedElementTextColor,
    selectedElementFontSize,
    debouncedAddSnapshot,
  })

  return {
    showPopover: isPopoverVisible,
    popoverX: popoverPositionX,
    popoverY: popoverPositionY,
    selectedElementType,
    selectedElement,

    selectedElementFillColor,
    selectedElementStrokeColor,
    selectedElementStrokeWidth,
    selectedElementDashPattern,
    selectedElementStartArrow,
    selectedElementEndArrow,
    selectedElementTextColor,
    selectedElementFontSize,

    showPopoverAt: displayPopoverAt,
    hidePopover: closePopover,

    updateElementFillColor: propertyUpdaters.updateElementFillColor,
    updateElementStrokeColor: propertyUpdaters.updateElementStrokeColor,
    updateElementStrokeWidth: propertyUpdaters.updateElementStrokeWidth,
    updateElementDashPattern: propertyUpdaters.updateElementDashPattern,
    updateElementStartArrow: propertyUpdaters.updateElementStartArrow,
    updateElementEndArrow: propertyUpdaters.updateElementEndArrow,
    updateElementTextColor: propertyUpdaters.updateElementTextColor,
    updateElementFontSize: propertyUpdaters.updateElementFontSize,
  }
}
