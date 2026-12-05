import type { ArrowType } from './arrow'
import type { StrokeType } from './stroke'

/**
 * 元素属性更新的统一载荷。
 * 采用可辨识联合，让接收方按 property 收窄 value 类型。
 */
export type ElementPropertyUpdate =
  | { property: 'fillColor' | 'strokeColor' | 'textColor'; value: string }
  | { property: 'strokeWidth' | 'fontSize'; value: number }
  | { property: 'strokeType'; value: StrokeType }
  | { property: 'startArrow' | 'endArrow'; value: ArrowType }
