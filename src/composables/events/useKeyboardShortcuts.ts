/**
 * Composable for handling keyboard shortcuts and keyboard events
 */

import { useThrottleFn } from '@vueuse/core'
import type { App } from 'leafer-ui'
import { KeyEvent, ZoomEvent } from 'leafer-ui'
import { ref } from 'vue'
import { canvasSession } from '@/canvas/session'
import { type CommandContext, commandRegistry } from '@/commands'
import { TIMING, TOOL_TYPES } from '@/constants'
import { pluginEventBus } from '@/plugins/events'
import { pluginRegistry } from '@/plugins/registry'
import { matchShortcut, type ParsedShortcut, parseShortcut } from '@/plugins/shortcut'
import { useCanvasStore } from '@/stores/canvas'
import type { ToolType } from '@/types'
import { isValidToolType } from '@/types'
import { errorHandler } from '@/utils/errorHandler'

const SPACE_KEY_CODE = 'Space'

type ShortcutTarget = { kind: 'tool'; toolType: ToolType } | { kind: 'command'; commandId: string }

export function useKeyboardShortcuts(
  app: App,
  elementPopover?: ReturnType<typeof import('../state/useElementPopover').useElementPopover>
) {
  const store = useCanvasStore()

  const throttledEmitCanvasZoom = useThrottleFn((payload: { zoom: number }) => {
    pluginEventBus.emit('canvas:zoom', payload)
  }, TIMING.CANVAS_ZOOM_THROTTLE)

  function buildShortcutKeyString(parsedShortcut: ParsedShortcut): string {
    const modifierKeys: string[] = []
    if (parsedShortcut.ctrl) modifierKeys.push('Ctrl')
    if (parsedShortcut.shift) modifierKeys.push('Shift')
    if (parsedShortcut.alt) modifierKeys.push('Alt')
    if (parsedShortcut.meta) modifierKeys.push('Meta')
    return modifierKeys.length > 0
      ? `${modifierKeys.join('+')}+${parsedShortcut.key}`
      : parsedShortcut.key
  }

  function addShortcut(
    mapping: Map<string, ShortcutTarget>,
    shortcut: string,
    target: ShortcutTarget
  ) {
    const parsedShortcut = parseShortcut(shortcut)
    if (!parsedShortcut) return
    mapping.set(buildShortcutKeyString(parsedShortcut), target)
  }

  function createShortcutMapping(): Map<string, ShortcutTarget> {
    const mapping = new Map<string, ShortcutTarget>()

    for (const metadata of pluginRegistry.getAllPluginMetadata()) {
      if (!metadata.shortcut || !isValidToolType(metadata.type)) continue
      addShortcut(mapping, metadata.shortcut, {
        kind: 'tool',
        toolType: metadata.type,
      })
    }

    for (const command of commandRegistry.getAll()) {
      for (const shortcut of command.shortcuts ?? []) {
        addShortcut(mapping, shortcut, { kind: 'command', commandId: command.id })
      }
    }

    return mapping
  }

  const shortcutMapping = ref(createShortcutMapping())

  function isEditableTarget(event: KeyboardEvent): boolean {
    const target = event.target as HTMLElement | null
    if (!target) return false
    return (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      Boolean(target.isContentEditable)
    )
  }

  function handleSpaceKeyDown() {
    store.enablePanWithSpace()
  }

  function handleSpaceKeyUp() {
    store.disablePanWithSpace()
  }

  async function runCommand(commandId: string): Promise<void> {
    const context: CommandContext = {
      store,
      session: canvasSession,
      elementPopover,
    }
    await commandRegistry.run(commandId, context)
  }

  function runToolSwitch(toolType: ToolType): void {
    const isPanTool = toolType === TOOL_TYPES.PAN
    if (isPanTool && store.isPanningWithSpace) {
      return
    }

    store.setTool(toolType)
  }

  async function processMatchedShortcut(
    shortcut: string,
    target: ShortcutTarget
  ): Promise<boolean> {
    pluginEventBus.emit('shortcut:triggered', {
      shortcut,
      toolType: target.kind === 'tool' ? target.toolType : target.commandId,
    })

    if (target.kind === 'tool') {
      runToolSwitch(target.toolType)
      return true
    }

    await runCommand(target.commandId)
    return true
  }

  async function handleKeyDown(event: KeyboardEvent) {
    if (isEditableTarget(event)) {
      return
    }

    if (event.code === SPACE_KEY_CODE) {
      handleSpaceKeyDown()
      return
    }

    try {
      for (const [shortcutKeyString, target] of shortcutMapping.value.entries()) {
        const parsedShortcut = parseShortcut(shortcutKeyString)
        if (!parsedShortcut) continue

        const isShortcutMatch = matchShortcut(event, parsedShortcut)
        if (!isShortcutMatch) continue

        try {
          const wasHandled = await processMatchedShortcut(shortcutKeyString, target)
          if (wasHandled) {
            return
          }
        } catch (error) {
          errorHandler.handleRuntimeError(
            `Failed to handle keyboard shortcut`,
            error instanceof Error ? error : undefined,
            { shortcut: shortcutKeyString, target, operation: 'handleKeyDown' }
          )
        }
        break
      }
    } catch (error) {
      errorHandler.handleRuntimeError(
        'Failed to process keyboard shortcut',
        error instanceof Error ? error : undefined,
        { operation: 'handleKeyDown' }
      )
    }
  }

  function handleKeyUp(event: KeyboardEvent) {
    if (event.code === SPACE_KEY_CODE) {
      handleSpaceKeyUp()
    }
  }

  function handleZoom(_event: ZoomEvent) {
    const currentZoom = app.tree.scale as number
    store.setZoom(currentZoom)
    throttledEmitCanvasZoom({ zoom: currentZoom })

    if (elementPopover?.showPopover.value) {
      elementPopover.hidePopover()
    }
  }

  const keyDownEventId = app.on_(KeyEvent.DOWN, handleKeyDown)
  const keyUpEventId = app.on_(KeyEvent.UP, handleKeyUp)
  const zoomEventId = app.on_(ZoomEvent.ZOOM, handleZoom)

  function cleanup() {
    app.off_(keyDownEventId)
    app.off_(keyUpEventId)
    app.off_(zoomEventId)
  }

  return {
    cleanup,
  }
}
