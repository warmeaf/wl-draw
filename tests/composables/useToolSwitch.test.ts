import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest'
import { effectScope, ref } from 'vue'
import { canvasSession } from '@/canvas/session'
import type { useCanvasMode } from '@/composables/tool/useCanvasMode'
import type { DrawingState } from '@/composables/tool/useToolInstance'
import { useToolSwitch } from '@/composables/tool/useToolSwitch'
import { pluginRegistry } from '@/plugins/registry'
import type { ToolInstance, ToolPlugin } from '@/plugins/types'
import { useCanvasStore } from '@/stores/canvas'

vi.mock('leafer-ui', () => ({
  App: class {},
  Ellipse: class {},
  Image: class {},
  Line: class {},
  Path: class {},
  Rect: class {},
  Text: class {},
}))

function createPlugin(type: string): ToolPlugin {
  return {
    id: type,
    name: `${type} plugin`,
    type,
    metadata: { version: '1.0.0' },
    createTool: vi.fn(),
  }
}

function createDrawingState(): DrawingState {
  return {
    isDrawing: ref(false),
    startPoint: ref(null),
    currentElement: ref(null),
    isShiftPressed: ref(false),
    penPathPoints: ref([]),
    dragStartPositions: ref(new Map()),
    resetState: vi.fn(),
  }
}

function createCanvasMode(): ReturnType<typeof useCanvasMode> {
  return {
    autoSetMode: vi.fn(async () => {}),
    autoSetDrag: vi.fn(async () => {}),
  }
}

describe('useToolSwitch', () => {
  let scope: ReturnType<typeof effectScope>
  let getToolInstance: Mock<(type: string) => Promise<ToolInstance | null>>
  let executeHook: ReturnType<typeof vi.spyOn>
  let instances: Map<string, ToolInstance>

  beforeEach(() => {
    setActivePinia(createPinia())
    scope = effectScope()

    instances = new Map([
      [
        'select',
        {
          onActivate: vi.fn(),
          onDeactivate: vi.fn(),
        },
      ],
      [
        'rect',
        {
          onActivate: vi.fn(),
          onDeactivate: vi.fn(),
        },
      ],
      [
        'circle',
        {
          onActivate: vi.fn(),
          onDeactivate: vi.fn(),
        },
      ],
    ])

    getToolInstance = vi.fn<(type: string) => Promise<ToolInstance | null>>(
      async (type: string) => instances.get(type) ?? null
    )
    executeHook = vi.spyOn(pluginRegistry, 'executeHook').mockResolvedValue(true)
    vi.spyOn(pluginRegistry, 'getByType').mockImplementation(
      async (type: string) => createPlugin(type) as ToolPlugin
    )
    vi.spyOn(pluginRegistry, 'updatePluginState').mockImplementation(() => {})
    vi.spyOn(pluginRegistry, 'get').mockImplementation(async (id: string) => createPlugin(id))
  })

  afterEach(() => {
    scope.stop()
    vi.restoreAllMocks()
  })

  function startSwitcher() {
    const drawingState = createDrawingState()
    const canvasMode = createCanvasMode()
    scope.run(() => useToolSwitch(getToolInstance, canvasMode, drawingState))
    return { drawingState, canvasMode }
  }

  async function startSwitcherAndWaitForInitialTool() {
    const result = startSwitcher()
    await vi.waitFor(() => {
      expect(getToolInstance).toHaveBeenCalledWith('select')
      expect(instances.get('select')?.onActivate).toHaveBeenCalled()
    })
    return result
  }

  it('activates the initial select tool', async () => {
    await startSwitcherAndWaitForInitialTool()

    expect(instances.get('select')?.onActivate).toHaveBeenCalledTimes(1)
  })

  it('keeps the previous tool when beforeToolSwitch rejects the switch', async () => {
    await startSwitcherAndWaitForInitialTool()
    const store = useCanvasStore()

    store.setTool('rect')
    await vi.waitFor(() => {
      expect(store.currentTool).toBe('rect')
      expect(getToolInstance).toHaveBeenCalledWith('rect')
    })

    executeHook.mockResolvedValue(false)
    store.setTool('circle')

    await vi.waitFor(() => {
      expect(executeHook).toHaveBeenCalledWith('beforeToolSwitch', {
        from: 'rect',
        to: 'circle',
      })
    })

    expect(store.currentTool).toBe('rect')
    expect(instances.get('rect')?.onDeactivate).not.toHaveBeenCalled()
    expect(instances.get('circle')?.onActivate).not.toHaveBeenCalled()
  })

  it('keeps the previous tool when the next tool instance cannot be created', async () => {
    await startSwitcherAndWaitForInitialTool()
    const store = useCanvasStore()

    store.setTool('rect')
    await vi.waitFor(() => {
      expect(store.currentTool).toBe('rect')
      expect(getToolInstance).toHaveBeenCalledWith('rect')
    })

    getToolInstance.mockImplementation(async (type: string) => {
      if (type === 'circle') {
        throw new Error('createTool failed')
      }
      return instances.get(type) ?? null
    })
    store.setTool('circle')

    await vi.waitFor(() => {
      expect(getToolInstance).toHaveBeenCalledWith('circle')
    })

    expect(store.currentTool).toBe('rect')
    expect(instances.get('rect')?.onDeactivate).not.toHaveBeenCalled()
  })

  it('only activates the latest tool when switches overlap', async () => {
    await startSwitcherAndWaitForInitialTool()
    const store = useCanvasStore()
    let resolveRect: ((instance: ToolInstance | null) => void) | undefined

    getToolInstance.mockImplementation(
      (type: string) =>
        new Promise<ToolInstance | null>((resolve) => {
          if (type === 'rect') {
            resolveRect = resolve
            return
          }
          resolve(instances.get(type) ?? null)
        })
    )

    store.setTool('rect')
    await vi.waitFor(() => {
      expect(getToolInstance).toHaveBeenCalledWith('rect')
    })

    store.setTool('circle')
    resolveRect?.(instances.get('rect') ?? null)

    await vi.waitFor(() => {
      expect(store.currentTool).toBe('circle')
      expect(instances.get('circle')?.onActivate).toHaveBeenCalled()
    })

    expect(instances.get('rect')?.onActivate).not.toHaveBeenCalled()
  })

  it('discards an in-progress draft when switching tools', async () => {
    const { drawingState } = await startSwitcherAndWaitForInitialTool()
    const discard = vi.spyOn(canvasSession, 'discardElement').mockImplementation(() => {})
    drawingState.currentElement.value = { innerId: 42 } as never

    useCanvasStore().setTool('rect')

    await vi.waitFor(() => {
      expect(discard).toHaveBeenCalled()
    })
    expect(drawingState.currentElement.value).toBeNull()
  })
})
