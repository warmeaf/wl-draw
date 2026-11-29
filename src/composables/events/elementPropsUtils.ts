/**
 * Utility functions for extracting element properties from canvas objects
 */

import { Line, Text } from 'leafer-ui'
import type { CanvasElementRecord } from '@/canvas/session'
import { ELEMENT_DEFAULTS } from '@/config/elementDefaults'
import { ELEMENT_TYPES } from '@/constants'
import type { ArrowType } from '@/types/arrow'
import { getLineArrowType, getTextFillColor } from '@/utils/typeGuards'

const DEFAULT_FILL_COLOR = ELEMENT_DEFAULTS.fallbackFillColor
const DEFAULT_STROKE_COLOR = ELEMENT_DEFAULTS.fallbackStrokeColor
const DEFAULT_STROKE_WIDTH = ELEMENT_DEFAULTS.shapeStrokeWidth
const DEFAULT_FONT_SIZE = ELEMENT_DEFAULTS.fontSize

export interface ElementProps {
  fillColor: string
  strokeColor: string
  strokeWidth: number
  dashPattern?: number[] | undefined
  startArrow: ArrowType
  endArrow: ArrowType
  textColor?: string
  fontSize?: number
}

function getTextElementProperties(text: Text): { textColor: string; fontSize: number } {
  return {
    textColor: getTextFillColor(text),
    fontSize: text.fontSize ?? DEFAULT_FONT_SIZE,
  }
}

function getStandardElementProperties(obj: CanvasElementRecord): {
  strokeColor: string
  strokeWidth: number
  dashPattern?: number[] | undefined
  startArrow: ArrowType
  endArrow: ArrowType
} {
  const strokeColor =
    typeof obj.element.stroke === 'string' ? obj.element.stroke : DEFAULT_STROKE_COLOR
  const strokeWidth =
    typeof obj.element.strokeWidth === 'number' ? obj.element.strokeWidth : DEFAULT_STROKE_WIDTH
  const dashPattern =
    Array.isArray(obj.element.dashPattern) &&
    obj.element.dashPattern.every((item) => typeof item === 'number')
      ? (obj.element.dashPattern as number[])
      : undefined

  let startArrow: ArrowType = ELEMENT_DEFAULTS.startArrow
  let endArrow: ArrowType = ELEMENT_DEFAULTS.endArrow

  if (obj.type === ELEMENT_TYPES.ARROW && obj.element instanceof Line) {
    startArrow = getLineArrowType(obj.element, 'startArrow')
    endArrow = getLineArrowType(obj.element, 'endArrow')
  }

  return {
    strokeColor,
    strokeWidth,
    dashPattern,
    startArrow,
    endArrow,
  }
}

export function getElementProperties(obj: CanvasElementRecord): ElementProps {
  const fillColor = typeof obj.element.fill === 'string' ? obj.element.fill : DEFAULT_FILL_COLOR

  if (obj.type === ELEMENT_TYPES.TEXT && obj.element instanceof Text) {
    const textProps = getTextElementProperties(obj.element)
    return {
      fillColor,
      strokeColor: '',
      strokeWidth: 0,
      dashPattern: undefined,
      startArrow: ELEMENT_DEFAULTS.startArrow,
      endArrow: ELEMENT_DEFAULTS.endArrow,
      ...textProps,
    }
  }

  const standardProps = getStandardElementProperties(obj)
  return {
    fillColor,
    ...standardProps,
    textColor: undefined,
    fontSize: undefined,
  }
}
