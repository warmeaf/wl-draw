import { type ElementType, isValidElementType } from '@/types'

export const CANVAS_DOCUMENT_VERSION = '1.0.0'

export interface CanvasStyles {
  fillColor: string
  strokeColor: string
  strokeWidth: number
  fontSize: number
  textColor: string
}

export interface CanvasDocumentObject {
  id: string
  type: ElementType
  data: unknown
}

export interface CanvasDocumentMetadata {
  exportedAt: string
  canvasZoom: number
  canvasStyles: CanvasStyles
}

export interface CanvasDocument {
  version: string
  metadata: CanvasDocumentMetadata
  objects: CanvasDocumentObject[]
}

export interface CreateCanvasDocumentInput {
  exportedAt?: string
  zoom: number
  styles: CanvasStyles
  objects: CanvasDocumentObject[]
}

export function createCanvasDocument(input: CreateCanvasDocumentInput): CanvasDocument {
  return {
    version: CANVAS_DOCUMENT_VERSION,
    metadata: {
      exportedAt: input.exportedAt ?? new Date().toISOString(),
      canvasZoom: input.zoom,
      canvasStyles: input.styles,
    },
    objects: input.objects,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object'
}

function isCanvasStyles(value: unknown): value is CanvasStyles {
  if (!isRecord(value)) return false
  return (
    typeof value.fillColor === 'string' &&
    typeof value.strokeColor === 'string' &&
    typeof value.strokeWidth === 'number' &&
    typeof value.fontSize === 'number' &&
    typeof value.textColor === 'string'
  )
}

function isDocumentObject(value: unknown): value is CanvasDocumentObject {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.type === 'string' &&
    isValidElementType(value.type) &&
    (value.data === null || typeof value.data === 'object')
  )
}

type DocumentShape = Omit<CanvasDocument, 'version'> & { version?: string }

// 形状与版本分开校验：旧版记录没有 version 字段，但其余字段一致。
function hasDocumentShape(value: unknown): value is DocumentShape {
  if (!isRecord(value)) return false
  if (!isRecord(value.metadata)) return false

  const metadata = value.metadata
  if (typeof metadata.exportedAt !== 'string') return false
  if (typeof metadata.canvasZoom !== 'number') return false
  if (!isCanvasStyles(metadata.canvasStyles)) return false
  if (!Array.isArray(value.objects)) return false

  return value.objects.every(isDocumentObject)
}

export function isCanvasDocument(value: unknown): value is CanvasDocument {
  return hasDocumentShape(value) && value.version === CANVAS_DOCUMENT_VERSION
}

export function migrateCanvasDocument(value: unknown): CanvasDocument | null {
  if (isCanvasDocument(value)) return value
  // 旧版快照缺 version：补齐即可按当前格式使用，不必丢弃用户画板。
  if (hasDocumentShape(value) && value.version === undefined) {
    return { ...value, version: CANVAS_DOCUMENT_VERSION } as CanvasDocument
  }
  return null
}
