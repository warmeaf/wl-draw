import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import IconRenderer from '@/components/IconRenderer.vue'

describe('IconRenderer', () => {
  it('renders a known icon', () => {
    const wrapper = mount(IconRenderer, { props: { name: 'i-lucide-square' } })

    expect(wrapper.find('svg').exists()).toBe(true)
  })

  it('renders a deterministic fallback for an unknown icon name', () => {
    const wrapper = mount(IconRenderer, { props: { name: 'i-plugin-does-not-exist' } })

    expect(wrapper.find('svg').exists()).toBe(true)
  })
})
