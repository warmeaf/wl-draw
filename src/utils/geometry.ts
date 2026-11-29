const ANGLE_SNAP_INTERVAL = Math.PI / 4

export interface PointLike {
  x: number
  y: number
}

/**
 * Snaps a drag end point to horizontal, vertical or a 45 degree diagonal.
 */
export function calculateSnappedEndPoint(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number
): PointLike {
  const deltaX = currentX - startX
  const deltaY = currentY - startY
  const absoluteDeltaX = Math.abs(deltaX)
  const absoluteDeltaY = Math.abs(deltaY)

  if (absoluteDeltaX > absoluteDeltaY) {
    return { x: currentX, y: startY }
  }
  if (absoluteDeltaY > absoluteDeltaX) {
    return { x: startX, y: currentY }
  }

  const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY)
  const currentAngle = Math.atan2(deltaY, deltaX)
  const snappedAngle = Math.round(currentAngle / ANGLE_SNAP_INTERVAL) * ANGLE_SNAP_INTERVAL
  return {
    x: startX + distance * Math.cos(snappedAngle),
    y: startY + distance * Math.sin(snappedAngle),
  }
}
