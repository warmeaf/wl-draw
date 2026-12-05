<script setup lang="ts">
import { ref } from 'vue'

defineProps<{
  label: string
  shortcut?: string
}>()

// 同一处处理鼠标悬停与键盘聚焦，保证两种方式都能看到提示。
const visible = ref(false)
</script>

<template>
  <n-tooltip trigger="manual" :show="visible">
    <template #trigger>
      <div
        class="inline-flex"
        @mouseenter="visible = true"
        @mouseleave="visible = false"
        @focusin="visible = true"
        @focusout="visible = false"
      >
        <slot />
      </div>
    </template>
    <span>{{ label }}</span>
    <span v-if="shortcut" class="text-gray-400 text-xs ml-2">{{ shortcut }}</span>
  </n-tooltip>
</template>
