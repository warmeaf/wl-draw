export const ARROW_TYPES = [
  'none',
  'angle',
  'angle-side',
  'arrow',
  'triangle',
  'triangle-flip',
  'circle',
  'circle-line',
  'square',
  'square-line',
  'diamond',
  'diamond-line',
  'mark',
] as const

export type ArrowType = (typeof ARROW_TYPES)[number]

export function isArrowType(value: unknown): value is ArrowType {
  return typeof value === 'string' && (ARROW_TYPES as readonly string[]).includes(value)
}
