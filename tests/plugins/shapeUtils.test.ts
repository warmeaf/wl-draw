import { describe, expect, it, vi } from 'vitest'
import { commitElement } from '@/canvas/commitElement'
import type { CanvasSession } from '@/canvas/session'
import { isBelowMinimumSize, normalizeNegativeDimensions } from '@/plugins/composables/shapeUtils'

describe('shapeUtils', () => {
  it('normalizes negative bounds into a positive rectangle', () => {
    const shape = { x: 10, y: 20, width: -5, height: -6 }

    normalizeNegativeDimensions(shape)

    expect(shape).toEqual({ x: 5, y: 14, width: 5, height: 6 })
  })

  it('detects shapes below the minimum size', () => {
    expect(isBelowMinimumSize({ width: 4, height: 10 }, 5)).toBe(true)
    expect(isBelowMinimumSize({ width: 5, height: 5 }, 5)).toBe(false)
  })
})

describe('commitElement', () => {
  it('registers the element, switches to select and selects it', () => {
    const session = {
      commitElement: vi.fn(() => ({ id: 'rect-1' })),
      selectElement: vi.fn(),
    } as unknown as CanvasSession
    const store = {
      setTool: vi.fn(),
    }

    const id = commitElement(
      session,
      store as unknown as Parameters<typeof commitElement>[1],
      'rect',
      {} as Parameters<typeof commitElement>[3]
    )

    expect(id).toBe('rect-1')
    expect(session.commitElement).toHaveBeenCalledWith('rect', {})
    expect(store.setTool).toHaveBeenCalledWith('select')
    expect(session.selectElement).toHaveBeenCalledWith('rect-1')
  })
})
