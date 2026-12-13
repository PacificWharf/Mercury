import { spawnSync } from 'node:child_process'
import { describe, expect, jest, test } from '@jest/globals'

const usage = 'Usage: mercury <command> [options]'

describe('Mercury CLI', () => {
    test.each([
        { args: [], status: 0, stdout: `${usage}\n`, stderr: '' },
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
            args: ['-h'],
            status: 1,
            stdout: '',
            stderr: "mercury: command 'help' is not yet implemented\n"
        },
        {
            args: ['--version'],
            status: 1,
            stdout: '',
            stderr: "mercury: command 'version' is not yet implemented\n"
        }
    ])('routes output and exits with $status for $args', ({ args, status, stdout, stderr }) => {
        const result = spawnSync(process.execPath, ['src/cli.ts', ...args], { encoding: 'utf8' })
        expect(result.error).toBeUndefined()
        expect(result.status).toBe(status)
        expect(result.stdout).toBe(stdout)
        expect(result.stderr).toBe(stderr)
    })

    test.each([
        { args: [], status: 0, stream: 'log' },
        { args: ['help'], status: 1, stream: 'error' },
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
