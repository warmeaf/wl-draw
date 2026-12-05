/**
 * 界面层共享配置：重复出现的弹出层属性的单一来源。
 */

export const POPOVER = {
  /** 内联面板：无箭头、向下对齐。 */
  inline: { showArrow: false, placement: 'bottom-start' as const },
  /** 画布上的元素属性浮层。 */
  canvas: { showArrow: false, placement: 'right-start' as const },
} as const
