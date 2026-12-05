import type { ArrowType } from '@/types/arrow'
import { themeColors } from './theme'

/**
 * Single source for element creation and fallback style values.
 * Keep creation defaults and missing-property fallbacks distinct.
 */
export const ELEMENT_DEFAULTS = {
  fillColor: themeColors.primary,
  strokeColor: themeColors.primary,
  lineStrokeWidth: 2,
  shapeStrokeWidth: 0,
  textColor: themeColors.text,
  fontSize: 16,
  minFontSize: 8,
  maxFontSize: 200,
  startArrow: 'none' as ArrowType,
  endArrow: 'arrow' as ArrowType,

  fallbackFillColor: '#ffffff',
  fallbackStrokeColor: '#000000',
  fallbackTextColor: '#000000',
} as const
