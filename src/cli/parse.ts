import { parseArgs } from 'node:util'

type Request = 'usage' | 'help' | 'version' | { error: string }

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
 * Recognizes a single command or standalone alias without performing any operation.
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
            help: { type: 'boolean', short: 'h' },
            version: { type: 'boolean', short: 'v' }
        }
    })
    const [first, extra] = tokens
    if (!first) return 'usage'
    if (first.kind === 'option-terminator') return { error: "unexpected argument '--'" }

    const command = first.kind === 'option' ? first.name : first.value
    if (command !== 'help' && command !== 'version') {
        const error =
            first.kind === 'option'
                ? `unknown option${label(first.rawName)}`
                : `unknown command${label(command)}`
        return { error }
    }

    if (first.kind === 'option' && first.value !== undefined) {
        return { error: `option '${first.rawName}' does not take a value` }
    }
    if (extra?.kind === 'option') {
        return { error: `unknown option${label(extra.rawName)} for command '${command}'` }
    }
    if (extra) return { error: `unexpected argument for command '${command}'` }

    return command
}
