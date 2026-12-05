/**
 * 元素属性浮层的状态与更新逻辑：把「哪个属性、怎么改」收在一处，
 * 调用方只需派发一个 ElementPropertyUpdate，不再层层转发。
 */

import { useDebounceFn } from '@vueuse/core'
import { ref } from 'vue'
import { ELEMENT_DEFAULTS } from '@/config/elementDefaults'
import { TIMING } from '@/constants'
import { useHistory } from '@/plugins/composables/useHistory'
import type { ElementPropertyUpdate, ElementType, LeaferElement } from '@/types'
import type { ArrowType } from '@/types/arrow'
import { calculateDashPattern } from '@/utils/stroke'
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

  /** 唯一的属性更新入口：线型与线宽的虚线换算在此完成，调用方无需关心。 */
  function applyPropertyUpdate(update: ElementPropertyUpdate): void {
    switch (update.property) {
      case 'fillColor':
        propertyUpdaters.updateElementFillColor(update.value)
        break
      case 'strokeColor':
        propertyUpdaters.updateElementStrokeColor(update.value)
        break
      case 'strokeWidth':
        propertyUpdaters.updateElementStrokeWidth(
          update.value,
          selectedElementDashPattern.value ? calculateDashPattern(update.value) : undefined
        )
        break
      case 'strokeType':
        propertyUpdaters.updateElementDashPattern(
          update.value === 'dashed'
            ? calculateDashPattern(selectedElementStrokeWidth.value)
            : undefined
        )
        break
      case 'startArrow':
        propertyUpdaters.updateElementStartArrow(update.value)
        break
      case 'endArrow':
        propertyUpdaters.updateElementEndArrow(update.value)
        break
      case 'textColor':
        propertyUpdaters.updateElementTextColor(update.value)
        break
      case 'fontSize':
        propertyUpdaters.updateElementFontSize(update.value)
        break
    }
  }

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
    applyPropertyUpdate,
  }
}
