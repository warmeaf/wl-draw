<script setup lang="ts">
import { App } from 'leafer-ui'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { canvasSession } from '@/canvas/session'
import { useElementPopoverContext } from '@/composables/state/elementPopoverContext'
import { useCanvasTools } from '@/composables/useCanvasTools'
import { canvasConfig } from '@/config/canvas'
import { themeColors } from '@/config/theme'
import { POPOVER } from '@/config/ui'
import { seedInitialSnapshot } from '@/history/initialize'
import { useZoomTool } from '@/plugins/composables/useZoomTool'
import { useCanvasStore } from '@/stores/canvas'
import { useHistoryStore } from '@/stores/history'
import { errorHandler } from '@/utils/errorHandler'

import '@leafer-in/editor'
import '@leafer-in/export'
import '@leafer-in/viewport'
import '@leafer-in/view'
import '@leafer-in/arrow'
import '@leafer-in/text-editor'
import { Snap } from 'leafer-x-easy-snap'

const emit = defineEmits<{ error: [message: string] }>()

const canvasContainer = ref<HTMLElement | null>(null)
const store = useCanvasStore()
const historyStore = useHistoryStore()
const { setupZoomKeyboardPrevention } = useZoomTool()
const elementPopover = useElementPopoverContext()

const initError = ref<string | null>(null)

let app: App | null = null
let zoomKeyboardCleanup: (() => void) | null = null

function restoreCanvasFromHistory() {
  if (historyStore.snapshots.length === 0) {
    seedInitialSnapshot(historyStore, () => store.toSnapshot())
    return
  }
  const lastSnapshot = historyStore.snapshots[historyStore.currentIndex]
  if (lastSnapshot) {
    store.fromSnapshot(lastSnapshot)
  }
}

function teardownCanvas() {
  if (app) {
    app.destroy()
    app = null
  }
  canvasSession.detach()
}

function initializeCanvas() {
  if (!canvasContainer.value) return
  try {
    app = new App({
      view: canvasContainer.value,
      editor: {
        stroke: canvasConfig.theme.selectionBox,
        selectedStyle: { strokeWidth: 0 },
        rect: { strokeWidth: 1, opacity: 0.5 },
      },
      zoom: { min: canvasConfig.zoom.min, max: canvasConfig.zoom.max },
      wheel: { zoomSpeed: canvasConfig.wheel.zoomSpeed },
      move: { drag: false },
    })
    app.tree.fill = canvasConfig.theme.background

    canvasSession.attach(app)

    const snap = new Snap(app, {
      attachEvents: ['move', 'scale'],
      lineColor: canvasConfig.theme.snapLineColor,
      distanceLabelStyle: { text: { fill: canvasConfig.theme.snapLineColor } },
    })
    snap.enable(true)

    useCanvasTools(app, elementPopover, canvasContainer.value)
    restoreCanvasFromHistory()
  } catch (error) {
    teardownCanvas()
    const message = '画布初始化失败，请重试。'
    initError.value = message
    errorHandler.handleRuntimeError('画布初始化失败', error instanceof Error ? error : undefined, {
      operation: 'CanvasBoard',
    })
    emit('error', message)
  }
}

onMounted(() => {
  zoomKeyboardCleanup = setupZoomKeyboardPrevention()
  initializeCanvas()
})

onBeforeUnmount(() => {
  zoomKeyboardCleanup?.()
  teardownCanvas()
})
</script>

<template>
  <div
    ref="canvasContainer"
    class="w-full h-full relative overflow-hidden"
    :style="{ backgroundColor: themeColors.background }"
  >
    <div
      v-if="initError"
      class="absolute inset-0 flex items-center justify-center text-sm text-gray-500"
    >
      {{ initError }}
    </div>
    <n-popover
      v-else
      :show="elementPopover.showPopover.value"
      :x="elementPopover.popoverX.value"
      :y="elementPopover.popoverY.value"
      v-bind="POPOVER.canvas"
      trigger="manual"
    >
      <ElementStyleConfig
        :element-type="elementPopover.selectedElementType.value"
        :fill-color="elementPopover.selectedElementFillColor.value"
        :stroke-color="elementPopover.selectedElementStrokeColor.value"
        :stroke-width="elementPopover.selectedElementStrokeWidth.value"
        :dash-pattern="elementPopover.selectedElementDashPattern.value"
        :start-arrow="elementPopover.selectedElementStartArrow.value"
        :end-arrow="elementPopover.selectedElementEndArrow.value"
        :text-color="elementPopover.selectedElementTextColor.value"
        :font-size="elementPopover.selectedElementFontSize.value"
        @update:property="elementPopover.applyPropertyUpdate"
      />
    </n-popover>
  </div>
</template>
