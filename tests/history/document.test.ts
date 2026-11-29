import { describe, expect, it } from 'vitest'
import {
  CANVAS_DOCUMENT_VERSION,
  createCanvasDocument,
  isCanvasDocument,
  migrateCanvasDocument,
} from '@/history/document'

const styles = {
  fillColor: '#ffffff',
  strokeColor: '#000000',
  strokeWidth: 0,
  fontSize: 16,
  textColor: '#000000',
}

describe('CanvasDocument', () => {
  it('builds a versioned document from the current canvas state', () => {
    const document = createCanvasDocument({
      exportedAt: '2026-11-29T00:00:00.000Z',
      zoom: 1.5,
      styles,
      objects: [{ id: 'rect-1', type: 'rect', data: { tag: 'Rect', width: 10 } }],
    })

    expect(document).toEqual({
      version: CANVAS_DOCUMENT_VERSION,
      metadata: {
        exportedAt: '2026-11-29T00:00:00.000Z',
        canvasZoom: 1.5,
        canvasStyles: styles,
      },
      objects: [{ id: 'rect-1', type: 'rect', data: { tag: 'Rect', width: 10 } }],
    })
  })

  it('accepts a valid document and rejects malformed shapes', () => {
    const valid = createCanvasDocument({
      exportedAt: '2026-11-29T00:00:00.000Z',
      zoom: 1,
      styles,
      objects: [],
    })

    expect(isCanvasDocument(valid)).toBe(true)
    expect(isCanvasDocument(null)).toBe(false)
    expect(isCanvasDocument({ ...valid, objects: undefined })).toBe(false)
    expect(isCanvasDocument({ ...valid, version: '0.0.0' })).toBe(false)
    expect(isCanvasDocument({ ...valid, objects: [{ id: 'x', type: 'unknown', data: {} }] })).toBe(
      false
    )
  })

  it('migrates only supported versions', () => {
    const valid = createCanvasDocument({
      exportedAt: '2026-11-29T00:00:00.000Z',
      zoom: 1,
      styles,
      objects: [],
    })

    expect(migrateCanvasDocument(valid)).toEqual(valid)
    expect(migrateCanvasDocument({ ...valid, version: '0.9.0' })).toBeNull()
    expect(migrateCanvasDocument({})).toBeNull()
  })
})
