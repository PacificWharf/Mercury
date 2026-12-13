import { describe, expect, test } from '@jest/globals'
import { parseCommand } from '../../src/cli/parse.ts'

describe('parseCommand', () => {
    test('requests usage when no arguments are supplied', () => {
        expect(parseCommand([])).toBe('usage')
    })

    test.each([
        ['help', 'help'],
        ['--help', 'help'],
        ['-h', 'help'],
        ['version', 'version'],
        ['--version', 'version'],
        ['-v', 'version']
    ])('recognizes %s as %s', (argument, command) => {
        expect(parseCommand([argument])).toBe(command)
    })

    test.each([
        ['VERSION'],
        ['ver'],
        ['--ver'],
        ['--h'],
        ['-V'],
        ['-'],
        ['--'],
        [''],
        ['--help='],
        ['--version=true'],
        ['-hv'],
        ['-hh'],
        ['-help'],
        ['help', 'version'],
        ['version', '--'],
        ['--help', '--help'],
        ['--version', '-h'],
        ['version', '--json'],
        ['help', 'extra']
    ])('rejects invalid invocation %# (%s)', (...args) => {
        expect(parseCommand(args)).toEqual({ error: expect.any(String) })
    })

    test('keeps option values and control characters out of diagnostics', () => {
        expect(parseCommand(['--unknown=private'])).toEqual({ error: "unknown option '--unknown'" })
        expect(parseCommand(['bad\ncommand'])).toEqual({ error: 'unknown command' })
        expect(parseCommand(['--help=private'])).toEqual({
            error: "option '--help' does not take a value"
        })
    })
})
