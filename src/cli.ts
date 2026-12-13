#!/usr/bin/env node

import { parseCommand } from './cli/parse.ts'

const usage = 'Usage: mercury <command> [options]'
const request = parseCommand(process.argv.slice(2))

if (request === 'usage') {
    console.log(usage)
} else if (typeof request === 'object') {
    console.error(`mercury: ${request.error}\n\n${usage}`)
    process.exitCode = 2
} else {
    console.error(`mercury: command '${request}' is not yet implemented`)
    process.exitCode = 1
}
