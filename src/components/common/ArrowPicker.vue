<script setup lang="ts">
import { computed } from 'vue'
import { ARROW_TYPES, type ArrowType } from '@/types/arrow'

interface Props {
  value: ArrowType
  direction: 'left' | 'right'
  otherArrow?: ArrowType
}

type Emits = {
  'update:value': [value: ArrowType]
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const arrowTypes = ARROW_TYPES

const ARROW_LABELS: Record<ArrowType, string> = {
  none: '无箭头',
  angle: '角线箭头',
  'angle-side': '单边角线',
  arrow: '实心箭头',
  triangle: '三角形箭头',
  'triangle-flip': '反向三角形箭头',
  circle: '实心圆箭头',
  'circle-line': '空心圆箭头',
  square: '实心方块箭头',
  'square-line': '空心方块箭头',
  diamond: '实心菱形箭头',
  'diamond-line': '空心菱形箭头',
  mark: '竖线标记',
}

function handleSelect(type: ArrowType) {
  emit('update:value', type)
}

const isNoneDisabled = computed(() => props.otherArrow === 'none')
</script>

<template>
  <div class="grid grid-cols-[repeat(4,auto)] bg-white">
    <n-button
      v-for="type in arrowTypes"
      :key="type"
      quaternary
      size="small"
      :tertiary="props.value === type"
      :disabled="type === 'none' && isNoneDisabled"
      :aria-label="ARROW_LABELS[type]"
      @click="handleSelect(type)"
    >
      <template #icon>
        <SvgIcon :type="type" :direction="props.direction" size="18" />
      </template>
    </n-button>
  </div>
</template>
