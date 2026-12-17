# Mercury

An open-source Linux-based router, firewall, and network management platform designed for security,
simplicity, and local ownership.

Mercury is in early development. See the [project specification](PROJECT.md) for the architecture
and roadmap.

## CLI

`mercury`, `mercury help` and `mercury -h` show the package version and list available commands with
their aliases. Use `mercury help <command>` for details without running the command.

`mercury version`, `mercury -v` and `mercury --version` print only the version from
[`package.json`](package.json). Run `mercury help version` for usage.

Successful help and version requests print to stdout and exit with code 0. Commands are
case-sensitive. Unknown commands, unsupported options and extra arguments produce a diagnostic and
brief usage on stderr and exit with code 2.

## Development

Linux · Node.js 26.x · npm

```sh
npm ci
node src/cli.ts
```

### Development checks

- `npm run format:check` checks formatting, including Markdown. `npm run format` applies changes.
- `npm run lint:fix` applies automatic ESLint fixes.
- `npm run lint` checks code, Jest tests, TSDoc comments and Prettier formatting. Warnings fail the
  check.
- `npm run typecheck` checks TypeScript in `src/` and `tests/` without emitting JavaScript.
- `npm run test` runs Jest directly against TypeScript and prints coverage to the console only.
- `npm run test:cli` builds Mercury and compares stdout, stderr and exit codes for the TypeScript
  entry point and the compiled executable. It runs separately from `npm test`.

### Build and run the CLI

```sh
npm run build
./dist/cli.js
```

The `mercury` command points to `dist/cli.js`. If you use `npm link`, rebuild after source changes.
