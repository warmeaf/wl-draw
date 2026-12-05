<script setup lang="ts">
import type { GlobalThemeOverrides } from 'naive-ui'
import { provide } from 'vue'
import AppShell from '@/components/AppShell.vue'
import { elementPopoverKey } from '@/composables/state/elementPopoverContext'
import { useElementPopover } from '@/composables/state/useElementPopover'
import { themeColors } from '@/config/theme'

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
</script>

<template>
  <n-config-provider :theme-overrides="themeOverrides">
    <n-message-provider>
      <AppShell />
    </n-message-provider>
  </n-config-provider>
</template>
