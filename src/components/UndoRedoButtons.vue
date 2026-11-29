<script setup lang="ts">
import { computed } from 'vue'
import { commandRegistry, useCommandRunner } from '@/commands'
import IconRenderer from '@/components/IconRenderer.vue'
import { useHistory } from '@/plugins/composables/useHistory'

const { canUndo, canRedo } = useHistory()
const runCommand = useCommandRunner()

const undoCommand = computed(() => commandRegistry.get('undo'))
const redoCommand = computed(() => commandRegistry.get('redo'))

function performUndo() {
  void runCommand('undo')
}

function performRedo() {
  void runCommand('redo')
}
</script>

<template>
  <div
    class="flex items-center gap-2 p-2 shadow-sm backdrop-blur-md bg-white/70 border border-gray-200/50 rounded-full"
  >
    <n-tooltip trigger="hover">
      <template #trigger>
        <n-button
          size="small"
          circle
          quaternary
          :disabled="!canUndo"
          @click="performUndo"
        >
          <template #icon>
            <IconRenderer
              :name="undoCommand?.iconComponent ?? 'i-lucide-undo-2'"
              :size="14"
            />
          </template>
        </n-button>
      </template>
      <template #default>
        <span>{{ undoCommand?.label ?? '撤销' }}</span>
        <span v-if="undoCommand?.shortcuts?.[0]" class="text-gray-400 text-xs ml-2">
          {{ undoCommand.shortcuts[0] }}
        </span>
      </template>
    </n-tooltip>

    <n-tooltip trigger="hover">
      <template #trigger>
        <n-button
          size="small"
          circle
          quaternary
          :disabled="!canRedo"
          @click="performRedo"
        >
          <template #icon>
            <IconRenderer
              :name="redoCommand?.iconComponent ?? 'i-lucide-redo-2'"
              :size="14"
            />
          </template>
        </n-button>
      </template>
      <template #default>
        <span>{{ redoCommand?.label ?? '重做' }}</span>
        <span v-if="redoCommand?.shortcuts?.[0]" class="text-gray-400 text-xs ml-2">
          {{ redoCommand.shortcuts[0] }}
        </span>
      </template>
    </n-tooltip>
  </div>
</template>
