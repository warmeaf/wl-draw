/**
 * Export tool composable: performs the export and propagates failure.
 *
 * 失败必须向上抛，让命令层与反馈层给出唯一一次可见提示；这里不再吞错弹
 * toast，否则用户会同时收到「导出失败」和「操作已完成」两条矛盾消息。
 * 保留在 plugins/composables/ 是为了不破坏既有导入路径（它是命令层辅助函数）。
 */

import { canvasSession } from '@/canvas/session'
import type { useCanvasStore } from '@/stores/canvas'
import type { Tree } from '@/types'

function isExportResultWithBlob(result: unknown): result is { blob: Blob } {
  return (
    result !== null &&
    typeof result === 'object' &&
    'blob' in result &&
    (result as { blob: unknown }).blob instanceof Blob
  )
}

function isExportResultWithData(result: unknown): result is { data: string | Blob } {
  if (result === null || typeof result !== 'object' || !('data' in result)) return false
  const data = (result as { data: unknown }).data
  return typeof data === 'string' || data instanceof Blob
}

function requireTree(tree: Tree): void {
  if (!tree || !canvasSession.isAttached) {
    throw new Error('画布尚未就绪，无法导出')
  }
}

function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function useExportTool(tree: Tree, store: ReturnType<typeof useCanvasStore>) {
  async function exportCanvasAsJSON(): Promise<void> {
    requireTree(tree)
    const exportData = store.toSnapshot()
    const jsonString = JSON.stringify(exportData, null, 2)
    download(
      new Blob([jsonString], { type: 'application/json' }),
      `canvas-export-${Date.now()}.json`
    )
  }

  async function exportCanvas(
    format: 'png' | 'jpg' | 'json' = 'png',
    quality?: number
  ): Promise<void> {
    if (format === 'json') return exportCanvasAsJSON()
    requireTree(tree)

    const exportType = format === 'jpg' ? 'jpg' : 'png'
    const options: { quality?: number; screenshot?: boolean } = { screenshot: true }
    if (format === 'jpg' && quality !== undefined) options.quality = quality

    const result = await tree.export(exportType, options)
    if (!result) throw new Error('导出失败：画布未返回内容')

    let blob: Blob
    if (result instanceof Blob) {
      blob = result
    } else if (typeof result === 'string') {
      blob = await (await fetch(result)).blob()
    } else if (isExportResultWithBlob(result)) {
      blob = result.blob
    } else if (isExportResultWithData(result)) {
      blob = result.data instanceof Blob ? result.data : await (await fetch(result.data)).blob()
    } else {
      throw new Error('导出失败：无法识别的导出结果')
    }
    download(blob, `canvas-export-${Date.now()}.${format}`)
  }

  return { exportCanvas, exportCanvasAsJSON }
}
