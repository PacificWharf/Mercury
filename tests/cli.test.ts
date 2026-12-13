import { spawnSync } from 'node:child_process'
import { describe, expect, jest, test } from '@jest/globals'

describe('Mercury CLI', () => {
    test('logs the startup message once', async () => {
        const log = jest.spyOn(console, 'log').mockImplementation(() => {})

        await import('../src/cli.ts')

        expect(log).toHaveBeenCalledTimes(1)
        expect(log).toHaveBeenCalledWith('Running Mercury CLI')
    })

    test('starts successfully', () => {
        const result = spawnSync(process.execPath, ['src/cli.ts'], {
            encoding: 'utf8'
        })
        const expectedOutput: string = 'Running Mercury CLI\n'

        expect(result.error).toBeUndefined()
        expect(result.status).toBe(0)
        expect(result.stdout).toBe(expectedOutput)
        expect(result.stderr).toBe('')
    })
})
