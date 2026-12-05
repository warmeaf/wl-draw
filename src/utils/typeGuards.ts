/**
 * Runtime type checks shared by element-property extraction.
 */

import type { Line, Text } from 'leafer-ui'
import { type ArrowType, isArrowType } from '@/types/arrow'

export function isString(value: unknown): value is string {
  return typeof value === 'string'
}

export const isValidArrowType = isArrowType

export function getTextFillColor(text: Text): string {
  const fill = text.fill
  return isString(fill) ? fill : '#000000'
}

export function getLineArrowType(line: Line, property: 'startArrow' | 'endArrow'): ArrowType {
  const value = line[property]
  return isArrowType(value) ? value : property === 'startArrow' ? 'none' : 'arrow'
}
