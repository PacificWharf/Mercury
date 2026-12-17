import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, expect, jest, test } from '@jest/globals'
import manifest from '../package.json' with { type: 'json' }
import { getCommandHelp, getHelp } from '../src/cli/commands/help.ts'

const usage = 'Usage: mercury <command> [options]'
const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url))

describe('Mercury CLI', () => {
    test.each([
        ...[[], ['help'], ['-h']].map((args) => ({
            args,
            status: 0,
            stdout: `${getHelp(manifest.version)}\n`,
            stderr: ''
        })),
        {
            args: ['--help'],
            status: 2,
            stdout: '',
            stderr: `mercury: unknown option '--help'\n\n${usage}\n`
        },
        {
            args: ['banana'],
            status: 2,
            stdout: '',
            stderr: `mercury: unknown command 'banana'\n\n${usage}\n`
        },
        {
            args: ['--banana'],
            status: 2,
            stdout: '',
            stderr: `mercury: unknown option '--banana'\n\n${usage}\n`
        },
        {
            args: ['version', 'banana'],
            status: 2,
            stdout: '',
            stderr: `mercury: unexpected argument for command 'version'\n\n${usage}\n`
        },
        {
            args: ['version', '--banana'],
            status: 2,
            stdout: '',
            stderr: `mercury: unknown option '--banana' for command 'version'\n\n${usage}\n`
        },
        {
            args: ['help', 'help'],
            status: 0,
            stdout: `${getCommandHelp('help')}\n`,
            stderr: ''
        },
        {
            args: ['help', 'unknown'],
            status: 2,
            stdout: '',
            stderr: "mercury: unknown help topic\n\nRun 'mercury help' to list available commands.\n"
        },
        {
            args: ['help', 'help', 'extra'],
            status: 2,
            stdout: '',
            stderr: `mercury: unexpected argument for command 'help'\n\n${usage}\n`
        },
        {
            args: ['help', 'version'],
            status: 0,
            stdout: `${getCommandHelp('version')}\n`,
            stderr: ''
        },
        ...['version', '-v', '--version'].map((command) => ({
            args: [command],
            status: 0,
            stdout: `${manifest.version}\n`,
            stderr: ''
        }))
    ])('routes output and exits with $status for $args', ({ args, status, stdout, stderr }) => {
        const result = spawnSync(process.execPath, [cli, ...args], {
            cwd: import.meta.dirname,
            encoding: 'utf8'
        })
        expect(result.error).toBeUndefined()
        expect(result.status).toBe(status)
        expect(result.stdout).toBe(stdout)
        expect(result.stderr).toBe(stderr)
    })

    test.each([
        { args: [], status: 0, stream: 'log' },
        { args: ['help', 'help'], status: 0, stream: 'log' },
        { args: ['help', 'unknown'], status: 2, stream: 'error' },
        { args: ['version'], status: 0, stream: 'log' },
        { args: ['unknown'], status: 2, stream: 'error' }
    ] as const)('dispatches $args in process', async ({ args, status, stream }) => {
        jest.replaceProperty(process, 'argv', [process.execPath, 'src/cli.ts', ...args])
        const output = jest.spyOn(console, stream).mockImplementation(() => {})
        const previous = process.exitCode
        try {
            process.exitCode = 0
            await jest.isolateModulesAsync(async () => {
                await import('../src/cli.ts')
            })
            expect(output).toHaveBeenCalledTimes(1)
            expect(process.exitCode).toBe(status)
        } finally {
            process.exitCode = previous
        }
    })
})
