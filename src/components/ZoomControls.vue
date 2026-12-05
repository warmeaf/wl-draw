<script setup lang="ts">
import { computed } from 'vue'
import HintTooltip from '@/components/common/HintTooltip.vue'
import IconRenderer from '@/components/IconRenderer.vue'
import { useRegisteredCommand } from '@/composables/useCommandCatalog'
import { useCommandFeedback } from '@/composables/useCommandFeedback'
import { canvasConfig } from '@/config/canvas'
import { useCanvasStore } from '@/stores/canvas'

const store = useCanvasStore()
const runWithFeedback = useCommandFeedback()

const zoomPercent = computed(() => Math.round(store.zoom * 100))
const defaultZoomPercent = Math.round(canvasConfig.zoom.default * 100)
const zoomOutCommand = useRegisteredCommand('zoomOut')
const zoomInCommand = useRegisteredCommand('zoomIn')

async function zoomOut() {
  await runWithFeedback('zoomOut', '已缩小', '操作失败，请重试')
}

async function zoomIn() {
  await runWithFeedback('zoomIn', '已放大', '操作失败，请重试')
}

async function resetZoom() {
  await runWithFeedback('zoomReset', '已重置缩放', '操作失败，请重试')
}
</script>

<template>
  <div class="toolbar-pill">
    <HintTooltip
      v-if="zoomOutCommand"
      :label="zoomOutCommand.label"
      :shortcut="zoomOutCommand.shortcuts?.[0]"
    >
      <n-button quaternary size="small" circle aria-label="缩小" @click="zoomOut">
        <template #icon>
          <IconRenderer :name="zoomOutCommand.iconComponent ?? 'i-lucide-zoom-out'" :size="14" />
        </template>
      </n-button>
    </HintTooltip>
    <HintTooltip :label="`点击重置到 ${defaultZoomPercent}%`">
      <n-button
        quaternary
        size="small"
        class="zoom-readout"
        aria-label="重置缩放"
        @click="resetZoom"
      >
        {{ zoomPercent }}%
      </n-button>
    </HintTooltip>
    <HintTooltip
      v-if="zoomInCommand"
      :label="zoomInCommand.label"
      :shortcut="zoomInCommand.shortcuts?.[0]"
    >
      <n-button quaternary size="small" circle aria-label="放大" @click="zoomIn">
        <template #icon>
          <IconRenderer :name="zoomInCommand.iconComponent ?? 'i-lucide-zoom-in'" :size="14" />
        </template>
      </n-button>
    </HintTooltip>
  </div>
</template>
