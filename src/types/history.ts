/**
 * History type aliases for the canonical CanvasDocument contract.
 * New code should import from `@/history/document` directly.
 */

import type {
  CanvasDocument,
  CanvasDocumentMetadata,
  CanvasDocumentObject,
} from '@/history/document'

export type {
  CanvasDocument,
  CanvasDocumentMetadata,
  CanvasDocumentObject,
  CanvasStyles,
} from '@/history/document'

export type HistorySnapshot = CanvasDocument
export type HistoryMetadata = CanvasDocumentMetadata
export type HistoryObject = CanvasDocumentObject
