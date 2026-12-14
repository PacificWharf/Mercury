import { expect, test } from '@jest/globals'
import { getCommandHelp, getHelp } from '../../../src/cli/commands/help.ts'

test('help lists only available commands with their aliases', () => {
    expect(getHelp()).toBe(`Mercury — Linux router, firewall, and network management

Usage:
    mercury <command> [options]

Commands:
    help, -h                  List commands or show help for one command

Run 'mercury help <command>' for details.`)
})

test('command help explains usage and gives examples', () => {
    const details = getCommandHelp('help')
    expect(details).toContain('Usage:\n    mercury help [command]')
    expect(details).toContain('Examples:\n    mercury help\n    mercury help help')
})

test.each(['HELP', 'hel', 'unknown', ''])('rejects unavailable help topic "%s"', (topic) => {
    expect(getCommandHelp(topic)).toBeUndefined()
})
