import { computed } from 'vue'
import { commandRegistry } from '@/commands'
import { useBootstrapState } from './useBootstrap'

/**
 * 响应式地读取已注册命令。
 *
 * commandRegistry 内部是普通 Map（非响应式），若 computed 只读取它会把首次
 * 结果永久缓存：loading 阶段命令尚未注册时算出的 undefined 不会在启动完成后
 * 重算。这里显式依赖启动状态，阶段推进即重新读取最新注册表。
 */
export function useRegisteredCommand(id: string) {
  const bootstrapState = useBootstrapState()
  return computed(() => {
    const phase = bootstrapState.status
    return phase === 'error' ? undefined : commandRegistry.get(id)
  })
}
