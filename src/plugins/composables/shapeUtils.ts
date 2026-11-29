export interface BoundedElement {
  x?: number
  y?: number
  width?: number
  height?: number
}

export interface Dimensions {
  width: number
  height: number
}

export function calculateSquareDimensions(width: number, height: number): Dimensions {
  const maxDimension = Math.max(Math.abs(width), Math.abs(height))
  return {
    width: width < 0 ? -maxDimension : maxDimension,
    height: height < 0 ? -maxDimension : maxDimension,
  }
}

export function normalizeNegativeDimensions(element: BoundedElement): void {
  const currentWidth = element.width ?? 0
  const currentHeight = element.height ?? 0
  const currentX = element.x ?? 0
  const currentY = element.y ?? 0

  if (currentWidth < 0) {
    element.x = currentX + currentWidth
    element.width = Math.abs(currentWidth)
  }
  if (currentHeight < 0) {
    element.y = currentY + currentHeight
    element.height = Math.abs(currentHeight)
  }
}

export function isBelowMinimumSize(element: BoundedElement, minimum: number): boolean {
  return (element.width ?? 0) < minimum || (element.height ?? 0) < minimum
}
