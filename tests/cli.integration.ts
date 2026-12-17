import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@jest/globals'
import manifest from '../package.json' with { type: 'json' }

const source = fileURLToPath(new URL('../src/cli.ts', import.meta.url))
const executable = fileURLToPath(new URL(`../${manifest.bin.mercury}`, import.meta.url))

test.each([
    { args: [], status: 0 },
    { args: ['help'], status: 0 },
    { args: ['-h'], status: 0 },
    { args: ['version'], status: 0 },
    { args: ['-v'], status: 0 },
    { args: ['--version'], status: 0 },
    { args: ['help', 'version'], status: 0 },
    { args: ['banana'], status: 2 }
])('the packaged CLI matches the TypeScript CLI for $args', ({ args, status }) => {
    const options = { cwd: import.meta.dirname, timeout: 5000 }
    const original = spawnSync(process.execPath, [source, ...args], options)
    const compiled = spawnSync(executable, args, options)

    expect(original.error).toBeUndefined()
    expect(compiled.error).toBeUndefined()
    expect(original.status).toBe(status)
    expect(compiled.status).toBe(status)
    expect(compiled.stdout).toEqual(original.stdout)
    expect(compiled.stderr).toEqual(original.stderr)
})
