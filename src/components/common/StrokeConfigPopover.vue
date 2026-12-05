<script setup lang="ts">
import { POPOVER } from '@/config/ui'
import type { ElementPropertyUpdate, StrokeType } from '@/types'

interface Props {
  strokeWidth: number
  strokeColor: string
  strokeType: StrokeType
}

defineProps<Props>()
defineEmits<{ 'update:property': [update: ElementPropertyUpdate] }>()
</script>

<template>
  <n-popover v-bind="POPOVER.inline" trigger="click">
    <template #trigger>
      <slot name="trigger" />
    </template>
    <StrokeConfig
      :stroke-width="strokeWidth"
      :stroke-color="strokeColor"
      :stroke-type="strokeType"
      @update:property="$emit('update:property', $event)"
    />
  </n-popover>
</template>
