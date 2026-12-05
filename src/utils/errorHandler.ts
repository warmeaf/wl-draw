/**
 * 集中式错误处理：业务代码只调用 handle* / warn，错误由这里统一送到用户可见层。
 * 界面层通过 setReporter 注入 n-message-provider 的通知函数，内部细节对调用者隐藏。
 */

export const ErrorCategory = {
  VALIDATION: 'validation',
  RUNTIME: 'runtime',
  PLUGIN: 'plugin',
  CANVAS: 'canvas',
  EXPORT: 'export',
} as const
export type ErrorCategoryValue = (typeof ErrorCategory)[keyof typeof ErrorCategory]

/** 保留为兼容既有调用点的最后一个参数；用户文案不再依赖它。 */
export const ErrorSeverity = {
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  CRITICAL: 'critical',
} as const
export type ErrorSeverityValue = (typeof ErrorSeverity)[keyof typeof ErrorSeverity]

export interface ErrorContext {
  pluginId?: string
  pluginName?: string
  operation?: string
  [key: string]: unknown
}

export interface AppError {
  category: ErrorCategoryValue
  message: string
  details?: unknown
  originalError?: Error
  severity?: ErrorSeverityValue
  context?: ErrorContext
}

export interface ErrorNotification {
  text: string
  type: 'error' | 'warning'
}
export type ErrorReporter = (notification: ErrorNotification) => void

/** 分类对应的中文用户文案，不暴露英文内部术语。 */
const USER_MESSAGE: Record<ErrorCategoryValue, string> = {
  validation: '输入或配置有误，请检查后重试。',
  runtime: '操作遇到问题，请重试或刷新页面。',
  plugin: '功能加载失败，请重试或刷新页面。',
  canvas: '画布操作失败，请重试。',
  export: '导出失败，请重试。',
}

class ErrorHandler {
  private reporter: ErrorReporter | null = null

  setReporter(reporter: ErrorReporter | null): void {
    this.reporter = reporter
  }

  private report(
    text: string,
    type: 'error' | 'warning',
    devMessage: string,
    details?: unknown,
    originalError?: Error
  ): void {
    this.reporter?.({ text, type })
    console.error(`[WL Draw] ${devMessage}`, { details, originalError })
  }

  handleError(error: AppError): void {
    this.report(
      USER_MESSAGE[error.category],
      'error',
      `${error.category}: ${error.message}`,
      error.details,
      error.originalError
    )
  }

  handleValidationError(
    message: string,
    details?: unknown,
    context?: ErrorContext,
    severity?: ErrorSeverityValue
  ): void {
    this.handleError({ category: ErrorCategory.VALIDATION, message, details, context, severity })
  }

  handleRuntimeError(
    message: string,
    error?: Error,
    details?: unknown,
    severity?: ErrorSeverityValue
  ): void {
    this.handleError({
      category: ErrorCategory.RUNTIME,
      message,
      originalError: error,
      details,
      severity,
    })
  }

  handlePluginError(
    pluginId: string,
    message: string,
    error?: Error,
    context?: Omit<ErrorContext, 'pluginId'>,
    severity?: ErrorSeverityValue
  ): void {
    this.handleError({
      category: ErrorCategory.PLUGIN,
      message,
      originalError: error,
      context: { ...context, pluginId },
      severity,
    })
  }

  handleCanvasError(message: string, details?: unknown, severity?: ErrorSeverityValue): void {
    this.handleError({ category: ErrorCategory.CANVAS, message, details, severity })
  }

  handleExportError(
    message: string,
    error?: Error,
    details?: unknown,
    severity?: ErrorSeverityValue
  ): void {
    this.handleError({
      category: ErrorCategory.EXPORT,
      message,
      originalError: error,
      details,
      severity,
    })
  }

  warn(message: string, details?: unknown): void {
    this.report('部分功能可能未按预期运行，请留意。', 'warning', `warn: ${message}`, details)
  }
}

export const errorHandler = new ErrorHandler()
