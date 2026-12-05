/**
 * Canvas store for managing drawing state, tools, objects, and history
 */

import { Ellipse, Image, Line, Path, Rect, Text } from 'leafer-ui'
import { defineStore } from 'pinia'
import { canvasSession } from '@/canvas/session'
import { canvasConfig } from '@/config/canvas'
import { ELEMENT_DEFAULTS } from '@/config/elementDefaults'
import { ELEMENT_TYPES, TOOL_TYPES } from '@/constants'
import { createCanvasDocument, isCanvasDocument } from '@/history/document'
import type { LeaferElement, ToolType } from '@/types'
import type { ElementType } from '@/types/elementTypes'
import type { HistorySnapshot } from '@/types/history'
import { errorHandler } from '@/utils/errorHandler'

export const useCanvasStore = defineStore('canvas', {
  state: () => ({
    currentTool: TOOL_TYPES.SELECT as ToolType,
    previousTool: null as ToolType | null,

    isPanningWithSpace: false,

    zoom: canvasConfig.zoom.default,
    fillColor: ELEMENT_DEFAULTS.fillColor,
    strokeColor: ELEMENT_DEFAULTS.strokeColor,
    strokeWidth: ELEMENT_DEFAULTS.lineStrokeWidth as number,
    fontSize: ELEMENT_DEFAULTS.fontSize as number,
    textColor: ELEMENT_DEFAULTS.textColor,
  }),

  actions: {
    setTool(tool: ToolType) {
      this.currentTool = tool
    },

    enablePanWithSpace() {
      if (this.isPanningWithSpace) return
      if (this.currentTool === TOOL_TYPES.PAN) return

      this.isPanningWithSpace = true
      this.previousTool = this.currentTool
      this.setTool(TOOL_TYPES.PAN)
    },

    disablePanWithSpace() {
      if (!this.isPanningWithSpace) return

      this.isPanningWithSpace = false
      const toolToRestore = this.previousTool || TOOL_TYPES.SELECT
      this.previousTool = null
      this.setTool(toolToRestore)
    },

    updateZoom(delta: number) {
      const newZoom = Math.max(
        canvasConfig.zoom.min,
        Math.min(canvasConfig.zoom.max, this.zoom + delta)
      )
      this.zoom = newZoom
      canvasSession.app?.zoom?.(newZoom)
    },

    setZoom(zoom: number) {
      const newZoom = Math.max(canvasConfig.zoom.min, Math.min(canvasConfig.zoom.max, zoom))
      this.zoom = newZoom
      canvasSession.app?.zoom?.(newZoom)
    },

    // Style setters
    setFillColor(color: string) {
      this.fillColor = color
    },

    setStrokeColor(color: string) {
      this.strokeColor = color
    },

    setStrokeWidth(width: number) {
      this.strokeWidth = width
    },

    setFontSize(size: number) {
      this.fontSize = size
    },

    setTextColor(color: string) {
      this.textColor = color
    },

    toSnapshot(): HistorySnapshot {
      const objects = canvasSession.registry.all().map((obj) => {
        const elementData = obj.element?.toJSON ? obj.element.toJSON() : null
        let clonedData: Record<string, unknown> | null = null

        if (elementData) {
          // 克隆失败时宁可丢 data，也不能退回活引用：活引用会随编辑变化，
          // 让历史快照里存的根本不是当时的状态。
          try {
            clonedData = structuredClone(elementData) as Record<string, unknown>
          } catch {
            try {
              clonedData = JSON.parse(JSON.stringify(elementData)) as Record<string, unknown>
            } catch (error) {
              errorHandler.handleRuntimeError(
                '无法复制画布元素数据',
                error instanceof Error ? error : undefined,
                { operation: 'toSnapshot' }
              )
              clonedData = null
            }
          }
        }

        return {
          id: obj.id,
          type: obj.type,
          data: clonedData,
        }
      })

      return createCanvasDocument({
        zoom: this.zoom,
        styles: {
          fillColor: this.fillColor,
          strokeColor: this.strokeColor,
          strokeWidth: this.strokeWidth,
          fontSize: this.fontSize,
          textColor: this.textColor,
        },
        objects,
      })
    },

    clearCanvas() {
      if (!canvasSession.isAttached) {
        errorHandler.handleCanvasError('Canvas not initialized')
        return false
      }

      canvasSession.clear()
      return true
    },

    createElementFromData(tag: string, data: Record<string, unknown>): LeaferElement | null {
      try {
        switch (tag) {
          case 'Rect':
            return new Rect(data as ConstructorParameters<typeof Rect>[0])
          case 'Ellipse':
            return new Ellipse(data as ConstructorParameters<typeof Ellipse>[0])
          case 'Path':
            return new Path(data as ConstructorParameters<typeof Path>[0])
          case 'Line':
            return new Line(data as ConstructorParameters<typeof Line>[0])
          case 'Pen':
            return new Line(data as ConstructorParameters<typeof Line>[0])
          case 'Text':
            return new Text(data as ConstructorParameters<typeof Text>[0])
          case 'Image':
            return new Image(data as ConstructorParameters<typeof Image>[0])
          default:
            errorHandler.warn(`Unknown element tag: ${tag}`)
            return null
        }
      } catch (error) {
        errorHandler.handleRuntimeError(
          `Error creating element from snapshot`,
          error instanceof Error ? error : undefined,
          { tag }
        )
        return null
      }
    },

    /**
     * Type guard to validate element types during snapshot restoration.
     * Prevents invalid types from being restored, maintaining data integrity.
     */
    isValidObjectType(type: string): type is ElementType {
      return (
        type === ELEMENT_TYPES.RECT ||
        type === ELEMENT_TYPES.CIRCLE ||
        type === ELEMENT_TYPES.LINE ||
        type === ELEMENT_TYPES.ARROW ||
        type === ELEMENT_TYPES.PEN ||
        type === ELEMENT_TYPES.TEXT ||
        type === ELEMENT_TYPES.IMAGE
      )
    },

    restoreObjectsFromSnapshot(snapshot: HistorySnapshot) {
      if (!canvasSession.isAttached) return

      snapshot.objects.forEach((objData) => {
        if (!objData.data || typeof objData.data !== 'object') return

        const originalData = objData.data as Record<string, unknown>
        const tag = typeof originalData.tag === 'string' ? originalData.tag : null

        if (!tag) return

        let clonedData: Record<string, unknown>
        try {
          clonedData = JSON.parse(JSON.stringify(originalData)) as Record<string, unknown>
        } catch (error) {
          console.error('Failed to clone element data during restoration:', error)
          clonedData = originalData
        }

        const element = this.createElementFromData(tag, clonedData)
        const objectType = objData.type

        if (element && this.isValidObjectType(objectType)) {
          canvasSession.addElement(objectType, element, objData.id)
        } else if (element) {
          errorHandler.warn(`Unknown object type: ${objData.type}`)
        }
      })
    },

    restoreCanvasStyles(styles: HistorySnapshot['metadata']['canvasStyles']) {
      this.setFillColor(styles.fillColor)
      this.setStrokeColor(styles.strokeColor)
      this.setStrokeWidth(styles.strokeWidth)
      this.setFontSize(styles.fontSize)
      this.setTextColor(styles.textColor)
    },

    fromSnapshot(snapshot: HistorySnapshot) {
      if (!isCanvasDocument(snapshot)) {
        errorHandler.warn('Ignoring invalid canvas document')
        return
      }

      if (!this.clearCanvas()) return

      this.restoreObjectsFromSnapshot(snapshot)

      if (snapshot.metadata) {
        this.setZoom(snapshot.metadata.canvasZoom)
        this.restoreCanvasStyles(snapshot.metadata.canvasStyles)
      }
    },
  },
})
