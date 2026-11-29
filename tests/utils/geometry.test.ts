import { describe, expect, it } from 'vitest'
import { calculateSnappedEndPoint } from '@/utils/geometry'

describe('calculateSnappedEndPoint', () => {
  it('snaps shallow drags to the horizontal axis', () => {
    expect(calculateSnappedEndPoint(0, 0, 10, 2)).toEqual({ x: 10, y: 0 })
  })

  it('snaps tall drags to the vertical axis', () => {
    expect(calculateSnappedEndPoint(0, 0, 2, 10)).toEqual({ x: 0, y: 10 })
  })

  it('keeps 45 degree drags on the diagonal', () => {
    const end = calculateSnappedEndPoint(0, 0, 10, 10)

    expect(end.x).toBeCloseTo(10)
    expect(end.y).toBeCloseTo(10)
  })

  it('returns the start point for a zero-length drag', () => {
    const end = calculateSnappedEndPoint(3, 4, 3, 4)

    expect(end).toEqual({ x: 3, y: 4 })
  })
})
