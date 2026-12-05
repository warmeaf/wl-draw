<script setup lang="ts">
import { ref } from 'vue'
import type { ElementPropertyUpdate, StrokeType } from '@/types'

interface Props {
  strokeType?: StrokeType
  strokeWidth: number
  strokeColor: string
  minWidth?: number
  maxWidth?: number
  step?: number
}

const props = withDefaults(defineProps<Props>(), {
  strokeType: 'solid',
  minWidth: 0,
  maxWidth: 100,
  step: 1,
})
const emit = defineEmits<{ 'update:property': [update: ElementPropertyUpdate] }>()
const size = ref<'small' | 'medium' | 'large'>('small')

function updateStrokeType(value: StrokeType) {
  emit('update:property', { property: 'strokeType', value })
}

function updateStrokeColor(value: string) {
  emit('update:property', { property: 'strokeColor', value })
}

function updateStrokeWidth(value: number | null) {
  if (value === null) return
  emit('update:property', {
    property: 'strokeWidth',
    value: Math.max(props.minWidth, Math.min(props.maxWidth, value)),
  })
}
</script>

<template>
  <div class="flex flex-col bg-white">
    <div class="flex items-center">
      <n-button
        quaternary
        :tertiary="props.strokeType === 'solid'"
        :size="size"
        aria-label="实线描边"
        @click="updateStrokeType('solid')"
      >
        <template #icon>
          <svg
            class="w-4 h-3 flex items-center justify-center"
            viewBox="0 0 16 2"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <line
              x1="1" y1="1" x2="15" y2="1"
              stroke="currentColor" stroke-width="1" stroke-linecap="round"
            />
          </svg>
        </template>
      </n-button>
      <n-button
        quaternary
        :tertiary="props.strokeType === 'dashed'"
        :size="size"
        aria-label="虚线描边"
        @click="updateStrokeType('dashed')"
      >
        <template #icon>
          <svg
            class="w-4 h-3 flex items-center justify-center"
            viewBox="0 0 16 2"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <line
              x1="1" y1="1" x2="15" y2="1"
              stroke="currentColor" stroke-width="1" stroke-linecap="round"
              stroke-dasharray="2 2"
            />
          </svg>
        </template>
      </n-button>
    </div>

    <div class="my-1.5 h-px bg-black/10" />

    <div class="flex items-center gap-2">
      <n-input-number
        :value="props.strokeWidth"
        :min="props.minWidth"
        :max="props.maxWidth"
        :step="props.step"
        :size="size"
        class="w-[90px]"
        placeholder=""
        aria-label="描边宽度"
        @update:value="updateStrokeWidth"
      />
      <ColorPicker
        size="small"
        :value="props.strokeColor"
        :circle="false"
        @update:value="updateStrokeColor"
      />
    </div>
  </div>
</template>
