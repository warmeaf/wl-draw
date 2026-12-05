/**
 * Main application component
 */

<script setup lang="ts">
import type { GlobalThemeOverrides } from 'naive-ui'
import { provide } from 'vue'
import CanvasBoard from '@/components/CanvasBoard.vue'
import { elementPopoverKey } from '@/composables/state/elementPopoverContext'
import { useElementPopover } from '@/composables/state/useElementPopover'
import { themeColors } from '@/config/theme'
import { useHistoryStore } from '@/stores/history'

const themeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: themeColors.primary,
    primaryColorHover: themeColors.primaryHover,
    primaryColorPressed: themeColors.primaryPressed,
    primaryColorSuppl: themeColors.primarySuppl,
  },
}

const elementPopover = useElementPopover()
provide(elementPopoverKey, elementPopover)
const historyStore = useHistoryStore()
</script>

<template>
  <n-config-provider :theme-overrides="themeOverrides">
    <div class="w-screen h-screen flex flex-col bg-gray-50">
      <Toolbar />
      <div
        v-if="historyStore.persistenceError"
        class="bg-amber-50 text-amber-800 text-xs px-4 py-2 text-center border-b border-amber-200"
      >
        {{ historyStore.persistenceError }}
      </div>
      <div class="flex-1 relative overflow-hidden pt-0"><CanvasBoard /></div>
    </div>
  </n-config-provider>
</template>
