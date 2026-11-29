<script setup lang="ts">
import { computed } from 'vue'
import { commandRegistry, useCommandRunner } from '@/commands'
import IconRenderer from '@/components/IconRenderer.vue'
import { useCanvasStore } from '@/stores/canvas'

const store = useCanvasStore()
const runCommand = useCommandRunner()

const zoomPercent = computed(() => Math.round(store.zoom * 100))
const zoomOutCommand = computed(() => commandRegistry.get('zoomOut'))
const zoomInCommand = computed(() => commandRegistry.get('zoomIn'))

function zoomOut() {
  void runCommand('zoomOut')
}

function zoomIn() {
  void runCommand('zoomIn')
}

function resetZoom() {
  void runCommand('zoomReset')
}
</script>

<template>
  <div
    class="flex items-center gap-2 p-2 shadow-sm backdrop-blur-md bg-white/70 border border-gray-200/50 rounded-full"
  >
    <n-tooltip v-if="zoomOutCommand" trigger="hover">
      <template #trigger>
        <n-button quaternary size="small" circle @click="zoomOut">
          <template #icon>
            <IconRenderer :name="zoomOutCommand.iconComponent ?? 'i-lucide-zoom-out'" :size="14" />
          </template>
        </n-button>
      </template>
      <template #default>
        <span>{{ zoomOutCommand.label }}</span>
        <span v-if="zoomOutCommand.shortcuts?.[0]" class="text-gray-400 text-xs ml-2">
          {{ zoomOutCommand.shortcuts[0] }}
        </span>
      </template>
    </n-tooltip>
    <n-tooltip trigger="hover">
      <template #trigger>
        <n-button quaternary size="small" style="width: 60px" @click="resetZoom">
          {{ zoomPercent }}%
        </n-button>
      </template>
      <template #default>
        <span>点击重置到 100%</span>
      </template>
    </n-tooltip>
    <n-tooltip v-if="zoomInCommand" trigger="hover">
      <template #trigger>
        <n-button quaternary size="small" circle @click="zoomIn">
          <template #icon>
            <IconRenderer :name="zoomInCommand.iconComponent ?? 'i-lucide-zoom-in'" :size="14" />
          </template>
        </n-button>
      </template>
      <template #default>
        <span>{{ zoomInCommand.label }}</span>
        <span v-if="zoomInCommand.shortcuts?.[0]" class="text-gray-400 text-xs ml-2">
          {{ zoomInCommand.shortcuts[0] }}
        </span>
      </template>
    </n-tooltip>
  </div>
</template>
