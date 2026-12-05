<script setup lang="ts">
import { computed } from 'vue'
import HintTooltip from '@/components/common/HintTooltip.vue'
import { pluginRegistry } from '@/plugins/registry'
import { useCanvasStore } from '@/stores/canvas'
import type { ToolType } from '@/types'
import { isValidToolType } from '@/types'

const store = useCanvasStore()

const tools = computed(() => {
  return pluginRegistry
    .getAllPluginMetadata()
    .filter((metadata) => metadata.ui && isValidToolType(metadata.type))
    .map((metadata) => {
      const ui = metadata.ui as NonNullable<typeof metadata.ui>
      const toolType = metadata.type
      if (!isValidToolType(toolType)) {
        throw new Error(`Invalid tool type: ${toolType}`)
      }
      return {
        type: toolType,
        label: ui.label,
        shortcut: metadata.shortcut,
        iconName: ui.iconComponent,
        dividerAfter: ui.dividerAfter,
      }
    })
})

const currentTool = computed(() => store.currentTool)

function handleToolClick(toolType: ToolType) {
  store.setTool(toolType)
}
</script>

<template>
  <div class="toolbar-pill">
    <span v-if="tools.length === 0" class="text-xs text-gray-400 px-2">暂无可用工具</span>
    <template v-for="tool in tools" :key="tool.type">
      <HintTooltip :label="tool.label" :shortcut="tool.shortcut">
        <n-button
          :type="currentTool === tool.type ? 'primary' : undefined"
          :quaternary="currentTool !== tool.type"
          size="small"
          circle
          :aria-label="tool.label"
          @click="handleToolClick(tool.type)"
        >
          <template #icon>
            <IconRenderer :name="tool.iconName" :size="16" />
          </template>
        </n-button>
      </HintTooltip>
      <n-divider v-if="tool.dividerAfter" vertical />
    </template>
  </div>
</template>
