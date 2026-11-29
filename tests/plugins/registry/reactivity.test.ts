import { beforeEach, describe, expect, it } from 'vitest'
import { effect, nextTick } from 'vue'
import { pluginRegistry } from '@/plugins/registry'
import { createMockPlugin } from '../../utils/mockPlugin'
import { setupPluginRegistry } from '../../utils/testHelpers'

describe('PluginRegistry reactivity', () => {
  beforeEach(() => {
    setupPluginRegistry()
  })

  it('notifies metadata consumers when a plugin is registered', async () => {
    let pluginCount = 0
    const stop = effect(() => {
      pluginCount = pluginRegistry.getAllMetadata().length
    })

    expect(pluginCount).toBe(0)

    await pluginRegistry.register(createMockPlugin('reactive-plugin'))
    await nextTick()

    expect(pluginCount).toBe(1)
    stop()
  })

  it('notifies metadata consumers when a plugin is removed', async () => {
    await pluginRegistry.register(createMockPlugin('reactive-plugin'))

    let pluginCount = 0
    const stop = effect(() => {
      pluginCount = pluginRegistry.getAllMetadata().length
    })

    expect(pluginCount).toBe(1)

    await pluginRegistry.unregister('reactive-plugin')
    await nextTick()

    expect(pluginCount).toBe(0)
    stop()
  })
})
