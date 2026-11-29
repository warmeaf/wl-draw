export interface KeyboardEventLike {
  target?: EventTarget | null
  origin?: { target?: EventTarget | null } | null
}

export function isEditableElement(value: EventTarget | null | undefined): boolean {
  if (!(value instanceof HTMLElement)) {
    return false
  }

  if (value.tagName === 'INPUT' || value.tagName === 'TEXTAREA' || value.isContentEditable) {
    return true
  }

  return value.closest('input, textarea, [contenteditable="true"]') !== null
}

/**
 * Keyboard events delivered through Leafer carry the DOM event in `origin`.
 * Reading `event.target` alone sees the Leafer leaf, not the focused input.
 */
export function isEditableKeyboardEvent(event: KeyboardEventLike): boolean {
  const originTarget = event.origin?.target ?? event.target
  if (isEditableElement(originTarget)) {
    return true
  }

  return typeof document !== 'undefined' && isEditableElement(document.activeElement)
}
