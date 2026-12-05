/**
 * 启动流程与状态的唯一入口：隐藏响应式状态，只暴露只读视图与可重试的操作。
 * 界面层据此渲染加载、错误与就绪三种状态，不再各自拼接启动逻辑。
 */

import { reactive, readonly } from 'vue'
import { installHistoryCache } from '@/history/persistence'
import { initializePlugins } from '@/plugins'
import { useHistoryStore } from '@/stores/history'

export type BootstrapStatus = 'loading' | 'ready' | 'error'

interface BootstrapState {
  status: BootstrapStatus
  error: string | null
}

const STARTUP_ERROR = '应用启动失败，请检查后重试。'
const PERSISTENCE_RETRY_ERROR = '历史记录仍不可用，请稍后重试。'

const state = reactive<BootstrapState>({ status: 'loading', error: null })

export function useBootstrapState() {
  return readonly(state)
}

export async function bootstrap(): Promise<void> {
  state.status = 'loading'
  state.error = null
  try {
    await initializePlugins()
    await installHistoryCache()
    state.status = 'ready'
  } catch (error) {
    state.error = STARTUP_ERROR
    state.status = 'error'
    console.error('[WL Draw] 启动失败', error)
  }
}

/** 重新尝试安装持久化；成功时由 installHistoryCache 清除 persistenceError。 */
export async function retryPersistence(): Promise<boolean> {
  try {
    return await installHistoryCache()
  } catch {
    useHistoryStore().setPersistenceError(PERSISTENCE_RETRY_ERROR)
    return false
  }
}
