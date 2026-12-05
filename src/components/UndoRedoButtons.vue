<script setup lang="ts">
import HintTooltip from '@/components/common/HintTooltip.vue'
import IconRenderer from '@/components/IconRenderer.vue'
import { useRegisteredCommand } from '@/composables/useCommandCatalog'
import { useCommandFeedback } from '@/composables/useCommandFeedback'
import { useHistory } from '@/plugins/composables/useHistory'

const { canUndo, canRedo } = useHistory()
const runWithFeedback = useCommandFeedback()

const undoCommand = useRegisteredCommand('undo')
const redoCommand = useRegisteredCommand('redo')

async function performUndo() {
  await runWithFeedback('undo', '已撤销', '操作失败，请重试')
}

async function performRedo() {
  await runWithFeedback('redo', '已重做', '操作失败，请重试')
}
</script>

<template>
  <div class="toolbar-pill">
    <HintTooltip :label="undoCommand?.label ?? '撤销'" :shortcut="undoCommand?.shortcuts?.[0]">
      <n-button
        size="small"
        circle
        quaternary
        :disabled="!canUndo"
        aria-label="撤销"
        @click="performUndo"
      >
        <template #icon>
          <IconRenderer
            :name="undoCommand?.iconComponent ?? 'i-lucide-undo-2'"
            :size="14"
          />
        </template>
      </n-button>
    </HintTooltip>

    <HintTooltip :label="redoCommand?.label ?? '重做'" :shortcut="redoCommand?.shortcuts?.[0]">
      <n-button
        size="small"
        circle
        quaternary
        :disabled="!canRedo"
        aria-label="重做"
        @click="performRedo"
      >
        <template #icon>
          <IconRenderer
            :name="redoCommand?.iconComponent ?? 'i-lucide-redo-2'"
            :size="14"
          />
        </template>
      </n-button>
    </HintTooltip>
  </div>
</template>
