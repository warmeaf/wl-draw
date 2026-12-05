import { useMessage } from 'naive-ui'
import { useCommandRunner } from '@/commands'

/**
 * 运行命令并给出唯一一次可见反馈。
 *
 * `CommandRegistry.run()` 的 boolean 只表示「命令存在且没有抛异常」，不能
 * 当成操作成功：命令内部抛错必须 catch 后给失败提示，否则用户什么也看不到；
 * 命令返回的 Promise 也必须 await，否则异步失败会成为未处理拒绝。
 */
export function useCommandFeedback() {
  const runCommand = useCommandRunner()
  const message = useMessage()

  return async function run(
    commandId: string,
    successText: string,
    failureText: string
  ): Promise<boolean> {
    try {
      const executed = await runCommand(commandId)
      if (!executed) {
        message.error(failureText)
        return false
      }
      message.success(successText)
      return true
    } catch (error) {
      console.error(`[WL Draw] 命令 ${commandId} 执行失败`, error)
      message.error(failureText)
      return false
    }
  }
}
