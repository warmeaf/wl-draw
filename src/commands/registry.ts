import type { CanvasSession } from '@/canvas/session'
import type { useElementPopover } from '@/composables/state/useElementPopover'
import type { useCanvasStore } from '@/stores/canvas'

export interface CommandContext {
  store: ReturnType<typeof useCanvasStore>
  session: CanvasSession
  elementPopover?: ReturnType<typeof useElementPopover>
}

export interface CommandDefinition {
  id: string
  label: string
  iconComponent?: string
  shortcuts?: string[]
  run(context: CommandContext): void | Promise<void>
}

export class CommandRegistry {
  private commands = new Map<string, CommandDefinition>()

  register(command: CommandDefinition): void {
    if (!command.id.trim()) {
      throw new Error('Command id is required')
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
    if (!command) {
      return false
    }

    await command.run(context)
    return true
  }

  clear(): void {
    this.commands.clear()
  }
}

export const commandRegistry = new CommandRegistry()
