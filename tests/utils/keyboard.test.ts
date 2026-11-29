import { describe, expect, it } from 'vitest'
import { isEditableElement, isEditableKeyboardEvent } from '@/utils/keyboard'

describe('isEditableElement', () => {
  it('recognizes inputs, textareas and contenteditable hosts', () => {
    const input = document.createElement('input')
    const textarea = document.createElement('textarea')
    const editable = document.createElement('div')
    editable.setAttribute('contenteditable', 'true')
    const body = document.createElement('div')

    expect(isEditableElement(input)).toBe(true)
    expect(isEditableElement(textarea)).toBe(true)
    expect(isEditableElement(editable)).toBe(true)
    expect(isEditableElement(body)).toBe(false)
    expect(isEditableElement(null)).toBe(false)
  })
})

describe('isEditableKeyboardEvent', () => {
  it('checks the Leafer origin target before the event target', () => {
    const input = document.createElement('input')
    const body = document.createElement('div')

    expect(isEditableKeyboardEvent({ target: body, origin: { target: input } })).toBe(true)
    expect(isEditableKeyboardEvent({ target: input })).toBe(true)
    expect(isEditableKeyboardEvent({ target: body })).toBe(false)
  })

  it('falls back to the document active element', () => {
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()

    expect(isEditableKeyboardEvent({ target: document.body })).toBe(true)

    input.remove()
  })
})
