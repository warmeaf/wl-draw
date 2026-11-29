/**
 * Element type definitions and type guards
 */

import { ELEMENT_TYPES } from '@/constants'

export type ElementType = (typeof ELEMENT_TYPES)[keyof typeof ELEMENT_TYPES]

const VALID_ELEMENT_TYPES = Object.values(ELEMENT_TYPES) as readonly ElementType[]

export function isValidElementType(type: string): type is ElementType {
  return VALID_ELEMENT_TYPES.includes(type as ElementType)
}
