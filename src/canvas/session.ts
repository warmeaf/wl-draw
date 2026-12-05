import { shallowRef } from 'vue'
import type { ElementType, LeaferElement, Tree } from '@/types'

export type CanvasElement = NonNullable<LeaferElement>

export interface CanvasTreeLike {
  add(element: CanvasElement): unknown
  remove(element: CanvasElement): unknown
}

export interface CanvasEditorLike {
  select(element: CanvasElement): unknown
  cancel(): unknown
  list?: Array<{ innerId: number }>
}

export interface CanvasAppLike {
  tree: CanvasTreeLike
  editor?: CanvasEditorLike
  zoom?(value: number): unknown
}

export interface CanvasElementRecord {
  id: string
  type: ElementType
  element: CanvasElement
}

/**
 * Single authority for the id -> element -> type mapping.
 *
 * The Leafer tree renders elements; this registry owns the domain identity.
 * Every add/remove/select goes through CanvasSession so the two cannot drift.
 */
export class ElementRegistry {
  private recordsById = new Map<string, CanvasElementRecord>()
  private recordsByInnerId = new Map<number, CanvasElementRecord>()

  add(record: CanvasElementRecord): CanvasElementRecord {
    if (this.recordsById.has(record.id)) {
      throw new Error(`Element id already registered: ${record.id}`)
    }

    this.recordsById.set(record.id, record)
    const innerId = record.element.innerId
    if (typeof innerId === 'number') {
      this.recordsByInnerId.set(innerId, record)
    }
    return record
  }

  remove(id: string): CanvasElementRecord | undefined {
    const record = this.recordsById.get(id)
    if (!record) {
      return undefined
    }

    this.recordsById.delete(id)
    const innerId = record.element.innerId
    if (typeof innerId === 'number') {
      this.recordsByInnerId.delete(innerId)
    }
    return record
  }

  get(id: string): CanvasElementRecord | undefined {
    return this.recordsById.get(id)
  }

  getByInnerId(innerId: number): CanvasElementRecord | undefined {
    return this.recordsByInnerId.get(innerId)
  }

  all(): CanvasElementRecord[] {
    return Array.from(this.recordsById.values())
  }

  clear(): void {
    this.recordsById.clear()
    this.recordsByInnerId.clear()
  }

  get size(): number {
    return this.recordsById.size
  }
}

/**
 * Owns the live canvas runtime: Leafer app, element registry and selection.
 *
 * The Pinia store is serializable state only; this session is the composition
 * point for imperative canvas resources.
 */
export class CanvasSession {
  private appRef = shallowRef<CanvasAppLike | null>(null)
  private idCounter = 0
  readonly registry = new ElementRegistry()

  attach(app: CanvasAppLike): void {
    this.appRef.value = app
    this.registry.clear()
  }

  detach(): void {
    this.appRef.value = null
    this.registry.clear()
  }

  get app(): CanvasAppLike | null {
    return this.appRef.value
  }

  get tree(): Tree | null {
    return (this.appRef.value?.tree as Tree | undefined) ?? null
  }

  get editor(): CanvasEditorLike | undefined {
    return this.appRef.value?.editor
  }

  get isAttached(): boolean {
    return this.appRef.value !== null
  }

  createId(type: ElementType): string {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return `${type}-${globalThis.crypto.randomUUID()}`
    }
    this.idCounter += 1
    return `${type}-${Date.now()}-${this.idCounter}`
  }

  addElement(type: ElementType, element: CanvasElement, id?: string): CanvasElementRecord {
    const app = this.requireApp()
    // 先登记再挂树：重 id 时 registry.add 抛错，树尚未被改动；挂树失败则
    // 回滚登记，两处状态永远不会漂移（对应类注释里的 cannot drift）。
    const record = this.registry.add({ id: id ?? this.createId(type), type, element })
    try {
      app.tree.add(element)
    } catch (error) {
      this.registry.remove(record.id)
      throw error
    }
    return record
  }

  commitElement(type: ElementType, element: CanvasElement, id?: string): CanvasElementRecord {
    return this.registry.add({ id: id ?? this.createId(type), type, element })
  }

  discardElement(element: CanvasElement): void {
    // 让元素从它真正的 parent 上移除。tree.remove(element) 只在元素恰好是
    // app.tree 的直接子节点时有效；被 editor 选中/分组后 parent 会变，
    // 那次调用会静默失败，图形仍留在画布上。
    element.remove()
  }

  removeElement(id: string): boolean {
    const record = this.registry.get(id)
    if (!record) {
      return false
    }

    const app = this.requireApp()
    record.element.remove()
    app.editor?.cancel()
    this.registry.remove(id)
    return true
  }

  selectElement(id: string): boolean {
    const record = this.registry.get(id)
    if (!record) {
      return false
    }

    this.requireEditor().select(record.element)
    return true
  }

  clear(): void {
    if (!this.appRef.value) {
      this.registry.clear()
      return
    }

    for (const record of this.registry.all()) {
      record.element.remove()
    }
    this.appRef.value.editor?.cancel()
    this.registry.clear()
  }

  private requireApp(): CanvasAppLike {
    if (!this.appRef.value) {
      throw new Error('Canvas session is not attached')
    }
    return this.appRef.value
  }

  private requireEditor(): CanvasEditorLike {
    const editor = this.requireApp().editor
    if (!editor) {
      throw new Error('Canvas editor is not available')
    }
    return editor
  }
}

export const canvasSession = new CanvasSession()
