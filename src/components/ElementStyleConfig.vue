<script setup lang="ts">
import { computed } from 'vue'
import { ELEMENT_DEFAULTS } from '@/config/elementDefaults'
import { POPOVER } from '@/config/ui'
import type { ElementPropertyUpdate, ElementType, StrokeType } from '@/types'
import type { ArrowType } from '@/types/arrow'

type StyleElementType = ElementType | null

interface Props {
  elementType: StyleElementType
  fillColor: string
  strokeColor: string
  strokeWidth: number
  dashPattern?: number[] | undefined
  startArrow?: ArrowType
  endArrow?: ArrowType
  textColor?: string
  fontSize?: number
}

const props = defineProps<Props>()
const emit = defineEmits<{ 'update:property': [update: ElementPropertyUpdate] }>()

const currentStrokeType = computed<StrokeType>(() => (props.dashPattern ? 'dashed' : 'solid'))

const isFillableElement = computed(
  () => props.elementType === 'rect' || props.elementType === 'circle'
)
const isStrokeOnlyElement = computed(
  () => props.elementType === 'line' || props.elementType === 'pen'
)
const isArrowElement = computed(() => props.elementType === 'arrow')
const isTextElement = computed(() => props.elementType === 'text')
const isStrokeConfigElement = computed(
  () => isFillableElement.value || isStrokeOnlyElement.value || isArrowElement.value
)

function updateColor(property: 'fillColor' | 'strokeColor' | 'textColor', value: string) {
  emit('update:property', { property, value })
}

function clampFontSize(value: number): number {
  return Math.max(ELEMENT_DEFAULTS.minFontSize, Math.min(ELEMENT_DEFAULTS.maxFontSize, value))
}

function updateFontSize(value: number | null) {
  if (value === null) return
  emit('update:property', { property: 'fontSize', value: clampFontSize(value) })
}
</script>

<template>
  <div class="flex items-center gap-1">
    <template v-if="isStrokeConfigElement">
      <ColorPicker
        v-if="isFillableElement"
        size="small"
        :value="fillColor"
        @update:value="updateColor('fillColor', $event)"
      />
      <StrokeConfigPopover
        :stroke-width="strokeWidth"
        :stroke-color="strokeColor"
        :stroke-type="currentStrokeType"
        @update:property="$emit('update:property', $event)"
      >
        <template #trigger>
          <StrokeColorButton :stroke-color="strokeColor" />
        </template>
      </StrokeConfigPopover>
      <ArrowConfigButtons
        v-if="isArrowElement"
        :start-arrow="startArrow"
        :end-arrow="endArrow"
        @update:property="$emit('update:property', $event)"
      />
    </template>
    <template v-else-if="isTextElement">
      <ColorPicker
        size="small"
        :value="textColor ?? ELEMENT_DEFAULTS.fallbackTextColor"
        @update:value="updateColor('textColor', $event)"
      />
      <n-popover v-bind="POPOVER.inline" trigger="click">
        <template #trigger>
          <n-button quaternary size="small" circle aria-label="字号设置">
            <template #icon>
              <div class="flex items-center justify-center w-[18px] h-[18px] text-xs font-semibold">
                {{ fontSize ?? ELEMENT_DEFAULTS.fontSize }}
              </div>
            </template>
          </n-button>
        </template>
        <div class="flex flex-col bg-white p-2">
          <n-input-number
            :value="fontSize ?? ELEMENT_DEFAULTS.fontSize"
            :min="ELEMENT_DEFAULTS.minFontSize"
            :max="ELEMENT_DEFAULTS.maxFontSize"
            :step="1"
            size="small"
            class="w-[90px]"
            placeholder=""
            aria-label="字号"
            @update:value="updateFontSize"
          />
        </div>
      </n-popover>
    </template>
  </div>
</template>
