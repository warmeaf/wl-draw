import { beforeEach, describe, expect, it } from 'vitest'
import { pluginRegistry } from '@/plugins/registry'
import type { PluginMetadataInfo } from '@/plugins/types'
import { createMockLazyPluginLoader, createMockPlugin } from '../../utils/mockPlugin'
import { setupPluginRegistry } from '../../utils/testHelpers'

function lazyMetadata(id: string): PluginMetadataInfo {
  return {
    id,
    name: id,
    type: id,
    metadata: { version: '1.0.0' },
  }
}

describe('PluginRegistry ordering', () => {
  beforeEach(() => {
    setupPluginRegistry()
  })

  it('keeps metadata order stable when a lazy plugin loads', async () => {
    await pluginRegistry.register(createMockPlugin('core-plugin'))

    const lazyB = createMockPlugin('lazy-b')
    const lazyC = createMockPlugin('lazy-c')
    await pluginRegistry.register(createMockLazyPluginLoader(lazyB), lazyMetadata('lazy-b'))
    await pluginRegistry.register(createMockLazyPluginLoader(lazyC), lazyMetadata('lazy-c'))

    const before = pluginRegistry.getAllMetadata().map((plugin) => plugin.id)
    expect(before).toEqual(['core-plugin', 'lazy-b', 'lazy-c'])

    await pluginRegistry.get('lazy-c')

    expect(pluginRegistry.getAllMetadata().map((plugin) => plugin.id)).toEqual(before)
  })
})
