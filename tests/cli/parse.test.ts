import { describe, expect, test } from '@jest/globals'
import { parseCommand } from '../../src/cli/parse.ts'

describe('parseCommand', () => {
    test('requests help when no arguments are supplied', () => {
        expect(parseCommand([])).toEqual({ command: 'help' })
    })

    test.each([
        ['help', 'help'],
        ['-h', 'help'],
        ['version', 'version'],
        ['--version', 'version'],
        ['-v', 'version']
    ])('recognizes %s as %s', (argument, command) => {
        expect(parseCommand([argument])).toEqual({ command })
    })

    test('parses the topic without dispatching it', () => {
        expect(parseCommand(['help', 'check'])).toEqual({ command: 'help', topic: 'check' })
    })

    test.each([
        ['VERSION'],
        ['ver'],
        ['--ver'],
        ['--h'],
        ['--help'],
        ['-V'],
        ['-'],
        ['--'],
        [''],
        ['--help='],
        ['--version=true'],
        ['-hv'],
        ['-hh'],
        ['-help'],
        ['help', 'help', 'extra'],
        ['version', '--'],
        ['--help', '--help'],
        ['--version', '-h'],
        ['version', '--json'],
        ['-h', 'help'],
        ['help', '--help']
    ])('rejects invalid invocation %# (%s)', (...args) => {
        expect(parseCommand(args)).toEqual({ error: expect.any(String) })
    })

    test('keeps option values and control characters out of diagnostics', () => {
        expect(parseCommand(['--unknown=private'])).toEqual({ error: "unknown option '--unknown'" })
        expect(parseCommand(['bad\ncommand'])).toEqual({ error: 'unknown command' })
        expect(parseCommand(['--help=private'])).toEqual({
            error: "unknown option '--help'"
        })
    })
})
