<script setup lang="ts">
import type { DropdownOption } from 'naive-ui'
import { computed, h } from 'vue'
import { commandRegistry, useCommandRunner } from '@/commands'
import IconRenderer from '@/components/IconRenderer.vue'

type MenuOption = DropdownOption & { shortcut?: string; iconComponent?: string }

const runCommand = useCommandRunner()

const exportPng = computed(() => commandRegistry.get('exportPng'))
const exportJpg = computed(() => commandRegistry.get('exportJpg'))
const exportJson = computed(() => commandRegistry.get('exportJson'))

const dropdownOptions = computed<MenuOption[]>(() => {
  const pngCommand = exportPng.value
  if (!pngCommand) {
    return []
  }

  const options: MenuOption[] = [
    {
      label: pngCommand.label,
      key: 'exportPng',
      shortcut: pngCommand.shortcuts?.[0],
      iconComponent: pngCommand.iconComponent,
      children: [
        { label: 'PNG', key: 'exportPng' },
        { label: exportJpg.value?.label ?? 'JPG', key: 'exportJpg' },
      ],
    },
  ]

  const jsonCommand = exportJson.value
  if (jsonCommand) {
    options.push({
      label: jsonCommand.label,
      key: 'exportJson',
      shortcut: jsonCommand.shortcuts?.[0],
      iconComponent: jsonCommand.iconComponent,
    })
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

  return h(
    'div',
    {
      class: 'flex items-center justify-between gap-4',
    },
    [
      h(
        'div',
        {
          class: 'flex items-center gap-2',
        },
        [iconContent, h('span', labelContent)]
      ),
      option.shortcut
        ? h(
            'span',
            {
              class: 'text-gray-400 text-xs',
            },
            option.shortcut
          )
        : null,
    ]
  )
}

const GITHUB_URL = 'https://github.com/warmeaf/wl-draw/'

function openGitHub() {
  window.open(GITHUB_URL, '_blank')
}

function handleSelect(key: string) {
  if (key === 'github') {
    openGitHub()
    return
  }

  void runCommand(key)
}
</script>

<template>
  <div
    class="flex items-center gap-2 p-2 shadow-sm backdrop-blur-md bg-white/70 border border-gray-200/50 rounded-full"
  >
    <n-dropdown
      :options="dropdownOptions"
      placement="bottom-start"
      trigger="click"
      size="small"
      :render-label="renderLabel"
      @select="handleSelect"
      :disabled="!exportPng"
    >
      <n-button size="small" circle quaternary>
        <template #icon>
          <IconRenderer name="i-lucide-menu" class="text-sm" />
        </template>
      </n-button>
    </n-dropdown>
  </div>
</template>
