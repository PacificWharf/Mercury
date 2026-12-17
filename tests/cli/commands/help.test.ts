import { expect, test } from '@jest/globals'
import { getCommandHelp, getHelp } from '../../../src/cli/commands/help.ts'

test('help lists only available commands with their aliases', () => {
    expect(getHelp('1.2.3-beta.1'))
        .toBe(`Mercury 1.2.3-beta.1 — Linux router, firewall, and network management

Usage:
    mercury <command> [options]

Commands:
    help, -h                  List commands or show help for one command
    version, -v, --version    Print the Mercury version

Run 'mercury help <command>' for details.`)
})

test('command help explains usage and gives examples', () => {
    const details = getCommandHelp('help')
    expect(details).toContain('Usage:\n    mercury help [command]')
    expect(details).toContain('Examples:\n    mercury help\n    mercury help help')
})

test('version help shows the command and both standalone aliases', () => {
    expect(getCommandHelp('version')).toBe(`Usage:
    mercury version
    mercury -v
    mercury --version

Print the installed Mercury package version.`)
})

test.each(['HELP', 'hel', 'unknown', ''])('rejects unavailable help topic "%s"', (topic) => {
    expect(getCommandHelp(topic)).toBeUndefined()
})
