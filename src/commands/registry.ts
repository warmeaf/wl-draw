import type { CanvasSession } from '@/canvas/session'
import type { useElementPopover } from '@/composables/state/useElementPopover'
import type { useCanvasStore } from '@/stores/canvas'

export interface CommandContext {
  store: ReturnType<typeof useCanvasStore>
  session: CanvasSession
  elementPopover?: ReturnType<typeof useElementPopover>
}

export type CommandId = string & { readonly __commandId: 'CommandId' }

const COMMAND_ID_PATTERN = /^[A-Za-z][A-Za-z0-9]*$/

/** Validate and brand a command id at construction, so an invalid id cannot be registered. */
export function toCommandId(id: string): CommandId {
  if (!COMMAND_ID_PATTERN.test(id)) {
    throw new Error(`Invalid command id: "${id}"`)
  }
  return id as CommandId
}

export interface CommandDefinition {
  id: CommandId
  label: string
  iconComponent?: string
  shortcuts?: string[]
  run(context: CommandContext): void | Promise<void>
}

export class CommandRegistry {
  private commands = new Map<string, CommandDefinition>()

  register(command: CommandDefinition): void {
    // The id is branded by toCommandId; keep a runtime guard for cast callers.
    if (!command.id || !COMMAND_ID_PATTERN.test(command.id)) {
      throw new Error('Command id is required and must be a valid identifier')
    }
    if (!command.label.trim()) {
      throw new Error(`Command label is required for "${command.id}"`)
    }
    if (typeof command.run !== 'function') {
      throw new Error(`Command run function is required for "${command.id}"`)
    }
    if (this.commands.has(command.id)) {
      throw new Error(`Command already registered: ${command.id}`)
    }
    this.commands.set(command.id, command)
  }

  get(id: string): CommandDefinition | undefined {
    return this.commands.get(id)
  }

  getAll(): CommandDefinition[] {
    return Array.from(this.commands.values())
  }

  has(id: string): boolean {
    return this.commands.has(id)
  }

  async run(id: string, context: CommandContext): Promise<boolean> {
    const command = this.commands.get(id)
    if (!command) return false
    await command.run(context)
    return true
  }
}

export const commandRegistry = new CommandRegistry()
