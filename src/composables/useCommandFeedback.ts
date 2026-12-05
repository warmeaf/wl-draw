import { useCommandRunner } from '@/commands'

/**
 * 运行命令并把结果反馈给用户：false 表示命令未注册。
 * UI 组件不直接依赖命令注册表与消息实现。
 */
export function useCommandFeedback() {
  const runCommand = useCommandRunner()
  const message = useMessage()

  return async function run(
    commandId: string,
    successText: string,
    failureText: string
  ): Promise<void> {
    const executed = await runCommand(commandId)
    if (executed) {
      message.success(successText)
    } else {
      message.error(failureText)
    }
  }
}
