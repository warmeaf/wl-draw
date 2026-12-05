/**
 * Shortcut parsing, normalization and conflict/match semantics.
 *
 * Ctrl and Meta are the same "primary modifier": normalization folds both into
 * one token, conflict checks compare that token, and matching accepts either
 * ctrlKey or metaKey. That keeps detection and runtime behaviour identical,
 * while Cmd still hits Ctrl-declared shortcuts on macOS.
 */

export interface ParsedShortcut {
  key: string
  ctrl: boolean
  shift: boolean
  alt: boolean
  meta: boolean
}

const PRIMARY = 'Ctrl'
const MODIFIER_ORDER = [PRIMARY, 'Shift', 'Alt'] as const
type Modifier = (typeof MODIFIER_ORDER)[number]

function canonicalModifier(part: string): Modifier | null {
  switch (part) {
    case 'Ctrl':
    case 'Meta':
      return PRIMARY
    case 'Shift':
      return 'Shift'
    case 'Alt':
      return 'Alt'
    default:
      return null
  }
}

export function normalizeShortcut(shortcut: string): string {
  if (!shortcut) return ''

  const parts = shortcut.split('+').map((part) => part.trim())
  const modifiers = new Set<Modifier>()
  let key = ''

  for (const part of parts) {
    const normalized = part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()
    const modifier = canonicalModifier(normalized)
    if (modifier) modifiers.add(modifier)
    else key = part.trim()
  }

  if (!key) return ''
  const ordered = MODIFIER_ORDER.filter((modifier) => modifiers.has(modifier))
  return ordered.length > 0 ? `${ordered.join('+')}+${key}` : key
}

export function parseShortcut(shortcut: string): ParsedShortcut | null {
  if (!shortcut) return null
  const normalized = normalizeShortcut(shortcut)
  if (!normalized) return null

  const result: ParsedShortcut = {
    key: '',
    ctrl: false,
    shift: false,
    alt: false,
    meta: false,
  }

  for (const part of normalized.split('+')) {
    switch (part) {
      case 'Ctrl':
        result.ctrl = true
        break
      case 'Shift':
        result.shift = true
        break
      case 'Alt':
        result.alt = true
        break
      case 'Meta':
        result.meta = true
        break
      default:
        result.key = part
        break
    }
  }

  return result.key ? result : null
}

export function checkShortcutConflict(
  newShortcut: string | undefined,
  existingShortcuts: Array<{ pluginId: string; shortcut: string }>
): Array<{ pluginId: string; shortcut: string }> {
  if (!newShortcut) return []
  const normalizedNew = normalizeShortcut(newShortcut)
  if (!normalizedNew) return []
  return existingShortcuts.filter(({ shortcut }) => normalizeShortcut(shortcut) === normalizedNew)
}

function checkModifierKeys(parsed: ParsedShortcut, event: KeyboardEvent): boolean {
  const requiresPrimary = parsed.ctrl || parsed.meta
  const hasPrimary = event.ctrlKey || event.metaKey
  if (requiresPrimary !== hasPrimary) return false
  if (parsed.shift !== event.shiftKey) return false
  if (parsed.alt !== event.altKey) return false
  return true
}

export function matchShortcut(e: KeyboardEvent, parsed: ParsedShortcut): boolean {
  return parsed.key === e.code && checkModifierKeys(parsed, e)
}
