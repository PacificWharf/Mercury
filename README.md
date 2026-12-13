# Mercury

An open-source Linux-based router, firewall, and network management platform designed for security,
simplicity, and local ownership.

Mercury is in early development. The current CLI is a scaffold. See the
[project specification](PROJECT.md) for the architecture and roadmap.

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

### Build and run the CLI

```sh
npm run build
./dist/cli.js
```

The `mercury` command points to `dist/cli.js`. If you use `npm link`, rebuild after source changes.
