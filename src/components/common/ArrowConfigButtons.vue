<script setup lang="ts">
import { computed } from 'vue'
import { ELEMENT_DEFAULTS } from '@/config/elementDefaults'
import { POPOVER } from '@/config/ui'
import type { ElementPropertyUpdate } from '@/types'
import type { ArrowType } from '@/types/arrow'

interface Props {
  startArrow?: ArrowType
  endArrow?: ArrowType
}

const props = defineProps<Props>()
const emit = defineEmits<{ 'update:property': [update: ElementPropertyUpdate] }>()

const defaultStartArrow: ArrowType = ELEMENT_DEFAULTS.startArrow
const defaultEndArrow: ArrowType = ELEMENT_DEFAULTS.endArrow

const currentStartArrow = computed(() => props.startArrow ?? defaultStartArrow)
const currentEndArrow = computed(() => props.endArrow ?? defaultEndArrow)

function updateStartArrow(value: ArrowType) {
  emit('update:property', { property: 'startArrow', value })
}

function updateEndArrow(value: ArrowType) {
  emit('update:property', { property: 'endArrow', value })
}
</script>

<template>
  <n-popover v-bind="POPOVER.inline" trigger="click">
    <template #trigger>
      <n-button quaternary size="small" circle aria-label="起点箭头">
        <template #icon>
          <SvgIcon :type="currentStartArrow" direction="left" size="18" />
        </template>
      </n-button>
    </template>
    <ArrowPicker
      :value="currentStartArrow"
      direction="left"
      :other-arrow="currentEndArrow"
      @update:value="updateStartArrow"
    />
  </n-popover>
  <n-popover v-bind="POPOVER.inline" trigger="click">
    <template #trigger>
      <n-button quaternary size="small" circle aria-label="终点箭头">
        <template #icon>
          <SvgIcon :type="currentEndArrow" direction="right" size="18" />
        </template>
      </n-button>
    </template>
    <ArrowPicker
      :value="currentEndArrow"
      direction="right"
      :other-arrow="currentStartArrow"
      @update:value="updateEndArrow"
    />
  </n-popover>
</template>
