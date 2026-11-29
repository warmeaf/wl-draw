/**
 * Tool type definitions and type guards
 */

import { TOOL_TYPES } from '@/constants'

export type ToolType = (typeof TOOL_TYPES)[keyof typeof TOOL_TYPES]

const VALID_TOOL_TYPES = Object.values(TOOL_TYPES) as readonly ToolType[]

export function isValidToolType(type: string): type is ToolType {
  return VALID_TOOL_TYPES.includes(type as ToolType)
}
