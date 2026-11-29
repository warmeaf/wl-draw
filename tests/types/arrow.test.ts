import { describe, expect, it } from 'vitest'
import { ARROW_TYPES, isArrowType } from '@/types/arrow'

describe('ArrowType', () => {
  it('accepts every declared arrow type', () => {
    for (const type of ARROW_TYPES) {
      expect(isArrowType(type)).toBe(true)
    }
  })

  it('rejects values outside the declared set', () => {
    expect(isArrowType('none')).toBe(true)
    expect(isArrowType('bogus')).toBe(false)
    expect(isArrowType(null)).toBe(false)
  })
})
