<script setup lang="ts">
import { useMessage } from 'naive-ui'
import { onBeforeUnmount, ref } from 'vue'
import { bootstrap, retryPersistence, useBootstrapState } from '@/composables/useBootstrap'
import { themeColors } from '@/config/theme'
import { useHistoryStore } from '@/stores/history'
import { errorHandler } from '@/utils/errorHandler'

const bootstrapState = useBootstrapState()
const historyStore = useHistoryStore()
const message = useMessage()

// 把集中式错误处理接到用户可见层。
errorHandler.setReporter(({ text, type }) => {
  if (type === 'warning') {
    message.warning(text)
  } else {
    message.error(text)
  }
})
onBeforeUnmount(() => errorHandler.setReporter(null))

const retryingPersistence = ref(false)
const retryingBootstrap = ref(false)
const canvasKey = ref(0)
const canvasErrorMessage = ref<string | null>(null)

async function handleRetryPersistence() {
  retryingPersistence.value = true
  try {
    const recovered = await retryPersistence()
    if (recovered) {
      message.success('历史记录已恢复')
    } else {
      message.error('历史记录仍不可用，请稍后重试')
    }
  } finally {
    retryingPersistence.value = false
  }
}

async function handleRetryBootstrap() {
  retryingBootstrap.value = true
  try {
    await bootstrap()
  } finally {
    retryingBootstrap.value = false
  }
}

function handleCanvasError(message: string) {
  canvasErrorMessage.value = message
}

function handleRetryCanvas() {
  canvasErrorMessage.value = null
  canvasKey.value += 1
}
</script>

<template>
  <div
    class="w-screen h-screen flex flex-col"
    :style="{ backgroundColor: themeColors.background }"
  >
    <Toolbar v-if="bootstrapState.status !== 'error'" />

    <div
      v-if="bootstrapState.status === 'loading'"
      role="status"
      class="flex-1 flex flex-col items-center justify-center gap-3 text-gray-500"
    >
      <span class="w-6 h-6 rounded-full border-2 border-gray-200 border-t-sky-400 animate-spin" />
      <span>正在加载画布…</span>
    </div>

    <div
      v-else-if="bootstrapState.status === 'error'"
      role="alert"
      class="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center"
    >
      <span class="text-base text-gray-700">{{ bootstrapState.error }}</span>
      <n-button type="primary" :loading="retryingBootstrap" @click="handleRetryBootstrap">
        重试
      </n-button>
    </div>

    <template v-else>
      <div
        v-if="historyStore.persistenceError"
        role="alert"
        class="bg-amber-50 text-amber-800 text-sm px-4 py-2 flex items-center justify-center gap-3 border-b border-amber-200"
      >
        <span>{{ historyStore.persistenceError }}</span>
        <n-button
          size="tiny"
          secondary
          :loading="retryingPersistence"
          @click="handleRetryPersistence"
        >
          重试
        </n-button>
      </div>
      <div
        v-if="canvasErrorMessage"
        role="alert"
        class="bg-red-50 text-red-700 text-sm px-4 py-2 flex items-center justify-center gap-3 border-b border-red-200"
      >
        <span>{{ canvasErrorMessage }}</span>
        <n-button size="tiny" secondary @click="handleRetryCanvas">重试</n-button>
      </div>
      <div class="flex-1 relative overflow-hidden">
        <CanvasBoard :key="canvasKey" @error="handleCanvasError" />
      </div>
    </template>
  </div>
</template>
