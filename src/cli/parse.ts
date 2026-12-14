import { parseArgs } from 'node:util'

type Request = { command: 'help'; topic?: string } | { command: 'version' } | { error: string }

/**
 * Includes short, ordinary command names in diagnostics without echoing arbitrary input.
 *
 * @param name - Command or option name without an attached option value.
 * @returns A quoted label or an empty string for unsafe or overly long input.
 */
function label(name: string): string {
    return /^[a-zA-Z0-9_-]{1,64}$/.test(name) ? ` '${name}'` : ''
}

/**
 * Parses a command and optional help topic, or a standalone alias.
 *
 * @param args - Arguments following the executable name.
 * @returns The requested action or a diagnostic for invalid input.
 */
export function parseCommand(args: string[]): Request {
    // Inspect tokens ourselves so repeated flags and conflicting aliases remain visible.
    const { tokens } = parseArgs({
        args,
        tokens: true,
        strict: false,
        allowPositionals: true,
        options: {
            version: { type: 'boolean', short: 'v' }
        }
    })
    const [first, extra] = tokens
    if (!first) return { command: 'help' }
    if (first.kind === 'option-terminator') return { error: "unexpected argument '--'" }

    if (first.kind === 'option') {
        if (first.rawName === '-h') {
            return extra ? { error: "unexpected argument for command 'help'" } : { command: 'help' }
        }
        if (first.name !== 'version') return { error: `unknown option${label(first.rawName)}` }
        if (first.value !== undefined) {
            return { error: `option '${first.rawName}' does not take a value` }
        }
    }

    const command = first.kind === 'option' ? first.name : first.value
    if (command !== 'help' && command !== 'version') {
        return { error: `unknown command${label(command)}` }
    }
    if (extra?.kind === 'option') {
        return { error: `unknown option${label(extra.rawName)} for command '${command}'` }
    }
    if (
        command === 'help' &&
        first.kind === 'positional' &&
        extra?.kind === 'positional' &&
        tokens.length === 2
    ) {
        return { command, topic: extra.value }
    }
    if (extra) return { error: `unexpected argument for command '${command}'` }

    return { command }
}
