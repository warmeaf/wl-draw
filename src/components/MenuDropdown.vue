<script setup lang="ts">
import type { DropdownOption } from 'naive-ui'
import { computed, h } from 'vue'
import IconRenderer from '@/components/IconRenderer.vue'
import { useRegisteredCommand } from '@/composables/useCommandCatalog'
import { useCommandFeedback } from '@/composables/useCommandFeedback'

type MenuOption = DropdownOption & { shortcut?: string; iconComponent?: string }

const runWithFeedback = useCommandFeedback()

const exportPng = useRegisteredCommand('exportPng')
const exportJpg = useRegisteredCommand('exportJpg')
const exportJson = useRegisteredCommand('exportJson')
const hasExportCommands = computed(() =>
  Boolean(exportPng.value || exportJpg.value || exportJson.value)
)

const dropdownOptions = computed<MenuOption[]>(() => {
  const options: MenuOption[] = []

  const pngCommand = exportPng.value
  if (pngCommand) {
    options.push({
      label: pngCommand.label,
      key: 'exportPng',
      shortcut: pngCommand.shortcuts?.[0],
      iconComponent: pngCommand.iconComponent,
      children: [
        { label: 'PNG', key: 'exportPng' },
        { label: exportJpg.value?.label ?? 'JPG', key: 'exportJpg' },
      ],
    })
  }

  const jsonCommand = exportJson.value
  if (jsonCommand) {
    options.push({
      label: jsonCommand.label,
      key: 'exportJson',
      shortcut: jsonCommand.shortcuts?.[0],
      iconComponent: jsonCommand.iconComponent,
    })
  }

  if (options.length === 0) {
    return [{ label: '暂无可用命令', key: 'empty', disabled: true }]
  }

  options.push(
    { type: 'divider' },
    { label: 'GitHub', key: 'github', iconComponent: 'i-lucide-github' }
  )
  return options
})

function renderLabel(option: MenuOption) {
  if (option.type === 'divider') {
    return null
  }

  const labelContent =
    typeof option.label === 'string'
      ? option.label
      : typeof option.label === 'function'
        ? option.label()
        : ''
  const iconContent = option.iconComponent
    ? h(IconRenderer, { name: option.iconComponent, size: 14 })
    : null

  return h('div', { class: 'flex items-center justify-between gap-4' }, [
    h('div', { class: 'flex items-center gap-2' }, [iconContent, h('span', labelContent)]),
    option.shortcut ? h('span', { class: 'text-gray-400 text-xs' }, option.shortcut) : null,
  ])
}

const GITHUB_URL = 'https://github.com/warmeaf/wl-draw/'

function openGitHub() {
  window.open(GITHUB_URL, '_blank')
}

async function handleSelect(key: string) {
  if (key === 'github') {
    openGitHub()
    return
  }
  await runWithFeedback(key, '操作已完成', '命令不可用，请重试')
}
</script>

<template>
  <div class="toolbar-pill">
    <span v-if="!hasExportCommands" class="text-xs text-gray-400 px-2">暂无可用命令</span>
    <n-dropdown
      v-else
      :options="dropdownOptions"
      placement="bottom-start"
      trigger="click"
      size="small"
      :render-label="renderLabel"
      @select="handleSelect"
    >
      <n-button size="small" circle quaternary aria-label="打开菜单">
        <template #icon>
          <IconRenderer name="i-lucide-menu" class="text-sm" />
        </template>
      </n-button>
    </n-dropdown>
  </div>
</template>
