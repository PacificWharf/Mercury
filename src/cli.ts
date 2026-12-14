#!/usr/bin/env node

import { getCommandHelp, getHelp, invocation } from './cli/commands/help.ts'
import { parseCommand } from './cli/parse.ts'

const request = parseCommand(process.argv.slice(2))

if ('error' in request) {
    console.error(`mercury: ${request.error}\n\nUsage: ${invocation}`)
    process.exitCode = 2
} else if (request.command === 'help') {
    const help = request.topic === undefined ? getHelp() : getCommandHelp(request.topic)
    if (help === undefined) {
        console.error(
            "mercury: unknown help topic\n\nRun 'mercury help' to list available commands."
        )
        process.exitCode = 2
    } else {
        console.log(help)
    }
} else {
    console.error(`mercury: command '${request.command}' is not yet implemented`)
    process.exitCode = 1
}
