import { beforeEach, describe, expect, it, vi } from 'vitest'
import { effect } from 'vue'
import { type CanvasAppLike, CanvasSession, ElementRegistry } from '@/canvas/session'
import type { LeaferElement } from '@/types'

type TestElement = NonNullable<LeaferElement> & { innerId: number }

function createElement(innerId: number): TestElement {
  return { innerId } as TestElement
}

function createApp() {
  return {
    tree: { add: vi.fn(), remove: vi.fn() },
    editor: { select: vi.fn(), cancel: vi.fn() },
  }
}

describe('ElementRegistry', () => {
  it('indexes records by stable id and element innerId', () => {
    const registry = new ElementRegistry()
    const element = createElement(7)
    const record = { id: 'rect-1', type: 'rect' as const, element }

    registry.add(record)

    expect(registry.get('rect-1')).toBe(record)
    expect(registry.getByInnerId(7)).toBe(record)
    expect(registry.all()).toEqual([record])
    expect(registry.size).toBe(1)
  })

  it('removes both indexes', () => {
    const registry = new ElementRegistry()
    const element = createElement(7)
    registry.add({ id: 'rect-1', type: 'rect', element })

    registry.remove('rect-1')

    expect(registry.get('rect-1')).toBeUndefined()
    expect(registry.getByInnerId(7)).toBeUndefined()
    expect(registry.size).toBe(0)
  })
})

describe('CanvasSession', () => {
  let app: ReturnType<typeof createApp>
  let session: CanvasSession

  beforeEach(() => {
    app = createApp()
    session = new CanvasSession()
    session.attach(app as unknown as CanvasAppLike)
  })

  it('adds an element to the tree and the registry with a unique id', () => {
    const first = createElement(1)
    const second = createElement(2)

    const firstRecord = session.addElement('rect', first)
    const secondRecord = session.addElement('rect', second)

    expect(app.tree.add).toHaveBeenNthCalledWith(1, first)
    expect(app.tree.add).toHaveBeenNthCalledWith(2, second)
    expect(firstRecord.id).not.toBe(secondRecord.id)
    expect(session.registry.get(firstRecord.id)).toBe(firstRecord)
    expect(session.registry.getByInnerId(2)).toBe(secondRecord)
  })

  it('commits an element already added to the tree without adding it twice', () => {
    const element = createElement(3)

    const record = session.commitElement('circle', element)

    expect(app.tree.add).not.toHaveBeenCalled()
    expect(session.registry.get(record.id)?.element).toBe(element)
  })

  it('selects a registered element through the editor', () => {
    const element = createElement(4)
    const record = session.addElement('line', element)

    expect(session.selectElement(record.id)).toBe(true)
    expect(app.editor.select).toHaveBeenCalledWith(element)
  })

  it('removes an element from the tree, selection and registry', () => {
    const element = createElement(5)
    const record = session.addElement('arrow', element)

    expect(session.removeElement(record.id)).toBe(true)

    expect(app.tree.remove).toHaveBeenCalledWith(element)
    expect(app.editor.cancel).toHaveBeenCalled()
    expect(session.registry.get(record.id)).toBeUndefined()
  })

  it('discards a draft element without registering it', () => {
    const element = createElement(6)

    session.discardElement(element)

    expect(app.tree.remove).toHaveBeenCalledWith(element)
    expect(session.registry.size).toBe(0)
  })

  it('clears the tree, selection and registry', () => {
    const first = createElement(7)
    const second = createElement(8)
    session.addElement('rect', first)
    session.addElement('text', second)

    session.clear()

    expect(app.tree.remove).toHaveBeenCalledWith(first)
    expect(app.tree.remove).toHaveBeenCalledWith(second)
    expect(app.editor.cancel).toHaveBeenCalled()
    expect(session.registry.size).toBe(0)
  })

  it('detaches the app and clears registry state', () => {
    session.addElement('rect', createElement(9))

    session.detach()

    expect(session.app).toBeNull()
    expect(session.registry.size).toBe(0)
  })

  it('exposes the attached tree reactively', () => {
    const detached = new CanvasSession()
    const seen: unknown[] = []
    effect(() => {
      seen.push(detached.tree)
    })

    detached.attach(app as unknown as CanvasAppLike)

    expect(seen).toHaveLength(2)
    expect(seen[1]).toBe(app.tree)
  })

  it('rejects element operations before attaching an app', () => {
    const detached = new CanvasSession()

    expect(() => detached.addElement('rect', createElement(10))).toThrow(
      'Canvas session is not attached'
    )
  })
})
