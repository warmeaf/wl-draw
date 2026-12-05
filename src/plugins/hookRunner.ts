/**
 * Hook execution semantics.
 *
 * The hook table itself lives in PluginStore (state container); this module
 * owns the behaviour: which hooks are interceptors, how a plugin's hooks are
 * collected, and the fail-closed rule. An interceptor that throws vetoes the
 * operation immediately (and the error is recorded) rather than being ignored.
 */

import { ErrorSeverity, errorHandler } from '@/utils/errorHandler'
import type {
  DrawingFinishContext,
  DrawingStartContext,
  HookHandler,
  HookInterceptor,
  PluginHooks,
  ToolPlugin,
  ToolSwitchContext,
} from './types'

export interface HookEntry {
  pluginId: string
  handler: HookHandler | HookInterceptor
}

export type HookName = keyof PluginHooks
export type HookContext = ToolSwitchContext | DrawingStartContext | DrawingFinishContext

const HOOK_NAMES: HookName[] = [
  'beforeToolSwitch',
  'afterToolSwitch',
  'beforeDrawingStart',
  'afterDrawingStart',
  'beforeDrawingFinish',
  'afterDrawingFinish',
]

/** Build the per-hook entries a plugin contributes. */
export function collectHooks(plugin: ToolPlugin): Map<HookName, HookEntry[]> {
  const entries = new Map<HookName, HookEntry[]>()
  if (!plugin.hooks) return entries
  for (const name of HOOK_NAMES) {
    const hook = plugin.hooks[name]
    if (hook) {
      entries.set(name, [{ pluginId: plugin.id, handler: hook as HookHandler | HookInterceptor }])
    }
  }
  return entries
}

export function isInterceptorHook(name: HookName): boolean {
  return name.startsWith('before')
}

function recordHookError(name: HookName, pluginId: string, error: unknown): void {
  errorHandler.handlePluginError(
    pluginId,
    `Hook "${name}" execution failed`,
    error instanceof Error ? error : undefined,
    { operation: name },
    ErrorSeverity.MEDIUM
  )
}

/**
 * An interceptor vetoes when it returns false OR throws. A throwing handler is
 * fail-closed: record it and deny immediately.
 */
export async function executeInterceptorHook(
  name: HookName,
  entries: HookEntry[],
  context: HookContext
): Promise<boolean> {
  for (const { pluginId, handler } of entries) {
    try {
      const result = await (handler as HookInterceptor)(context)
      if (result === false) return false
    } catch (error) {
      recordHookError(name, pluginId, error)
      return false
    }
  }
  return true
}

export async function executeHandlerHook(
  name: HookName,
  entries: HookEntry[],
  context: HookContext
): Promise<void> {
  for (const { pluginId, handler } of entries) {
    try {
      await (handler as HookHandler)(context)
    } catch (error) {
      recordHookError(name, pluginId, error)
    }
  }
}

export function executeHook(
  name: HookName,
  entries: HookEntry[],
  context: HookContext
): Promise<boolean> {
  return isInterceptorHook(name)
    ? executeInterceptorHook(name, entries, context)
    : executeHandlerHook(name, entries, context).then(() => true)
}
