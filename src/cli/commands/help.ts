export const invocation = 'mercury <command> [options]'

const commands = [
    {
        name: 'help',
        aliases: ['-h'],
        summary: 'List commands or show help for one command',
        details: `Usage:
    mercury help [command]

Without a command, list all available commands and their aliases.
Specify a command name to see its usage without running it.

Examples:
    mercury help
    mercury help help`
    }
]

/**
 * Finds help by exact command name without invoking the command.
 *
 * @param name - Case-sensitive command name.
 * @returns The command's help text, or undefined for an unavailable command.
 */
export function getCommandHelp(name: string): string | undefined {
    return commands.find((command) => command.name === name)?.details
}

/**
 * Lists the available CLI commands and their standalone aliases.
 *
 * @returns Plain text without a trailing newline.
 */
export function getHelp(): string {
    const rows = commands.map(({ name, aliases, summary }) => {
        const names = [name, ...aliases].join(', ')
        return `    ${names.padEnd(26)}${summary}`
    })

    return `Mercury — Linux router, firewall, and network management

Usage:
    ${invocation}

Commands:
${rows.join('\n')}

Run 'mercury help <command>' for details.`
}
