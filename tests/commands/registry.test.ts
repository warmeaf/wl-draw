import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type CommandContext, CommandRegistry } from '@/commands/registry'

function createContext(): CommandContext {
  return {
    store: {} as CommandContext['store'],
    session: {} as CommandContext['session'],
  }
}

describe('CommandRegistry', () => {
  let registry: CommandRegistry

  beforeEach(() => {
    registry = new CommandRegistry()
  })

  it('registers and runs a command with the caller context', async () => {
    const context = createContext()
    const run = vi.fn()
    registry.register({ id: 'test', label: 'Test', run })

    const handled = await registry.run('test', context)

    expect(handled).toBe(true)
    expect(run).toHaveBeenCalledWith(context)
  })

  it('returns false for an unknown command', async () => {
    const handled = await registry.run('missing', createContext())

    expect(handled).toBe(false)
  })

  it('rejects duplicate command ids', () => {
    registry.register({ id: 'test', label: 'Test', run: () => {} })

    expect(() => registry.register({ id: 'test', label: 'Again', run: () => {} })).toThrow(
      'Command already registered: test'
    )
  })

  it('rejects commands without an id, label or run function', () => {
    expect(() => registry.register({ id: '', label: 'Test', run: () => {} })).toThrow(
      'Command id is required'
    )
    expect(() => registry.register({ id: 'test', label: '', run: () => {} })).toThrow(
      'Command label is required for "test"'
    )
    expect(() =>
      registry.register({
        id: 'test',
        label: 'Test',
        run: undefined as unknown as () => void,
      })
    ).toThrow('Command run function is required for "test"')
  })

  it('exposes all registered commands', () => {
    registry.register({ id: 'a', label: 'A', run: () => {} })
    registry.register({ id: 'b', label: 'B', run: () => {} })

    expect(registry.getAll().map((command) => command.id)).toEqual(['a', 'b'])

    registry.clear()
    expect(registry.getAll()).toEqual([])
  })
})
