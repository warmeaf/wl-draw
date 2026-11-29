<script setup lang="ts">
import {
  ArrowRight,
  Circle,
  CircleHelp,
  FileCode,
  FileCode2,
  FileJson,
  FileJson2,
  Hand,
  Image,
  ImageDown,
  Menu,
  Minus,
  MousePointer2,
  PenTool,
  Redo2,
  Square,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from '@lucide/vue'
import type { Component, FunctionalComponent } from 'vue'
import { computed, h } from 'vue'

const GITHUB_MARK_PATH =
  'M12 .5C5.73.5.5 5.73.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.69 5.41-5.25 5.69.41.35.78 1.05.78 2.12 0 1.53-.01 2.76-.01 3.14 0 .31.21.67.8.56A10.52 10.52 0 0 0 23.5 12C23.5 5.73 18.27.5 12 .5Z'

// lucide 1.x 移除了品牌图标，GitHub 用内联 mark 保持原入口不变。
const GithubIcon: FunctionalComponent<{ size?: number; color?: string }> = (props) =>
  h(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      viewBox: '0 0 24 24',
      width: props.size ?? 24,
      height: props.size ?? 24,
      fill: props.color ?? 'currentColor',
      'aria-hidden': 'true',
    },
    [h('path', { d: GITHUB_MARK_PATH })]
  )

const props = defineProps<{
  name: string
  class?: string
  size?: number
  color?: string
  strokeWidth?: number
  absoluteStrokeWidth?: boolean
}>()

const iconNameToComponentMap: Record<string, Component> = {
  'i-lucide-square': Square,
  'i-lucide-circle': Circle,
  'i-lucide-minus': Minus,
  'i-lucide-arrow-right': ArrowRight,
  'i-lucide-pen-tool': PenTool,
  'i-lucide-type': Type,
  'i-lucide-image': Image,
  'i-lucide-image-down': ImageDown,
  'i-lucide-undo-2': Undo2,
  'i-lucide-redo-2': Redo2,
  'i-lucide-zoom-in': ZoomIn,
  'i-lucide-zoom-out': ZoomOut,
  'i-lucide-mouse-pointer-2': MousePointer2,
  'i-lucide-hand': Hand,
  'i-lucide-github': GithubIcon,
  'i-lucide-menu': Menu,
  'i-lucide-file-braces-corner': FileJson2,
  FileJson2,
  FileJson,
  FileCode2,
  FileCode,
}

const resolvedIconComponent = computed(() => {
  const trimmedIconName = props.name.trim()
  return iconNameToComponentMap[trimmedIconName] ?? CircleHelp
})
</script>

<template>
  <component
    :is="resolvedIconComponent"
    v-if="resolvedIconComponent"
    :class="class"
    :size="size"
    :color="color"
    :stroke-width="strokeWidth"
    :absolute-stroke-width="absoluteStrokeWidth"
  />
</template>
