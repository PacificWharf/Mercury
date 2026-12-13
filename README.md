# Mercury

An open-source Linux-based router, firewall, and network management platform designed for security, simplicity, and local ownership.

Mercury is in early development. The current CLI is a scaffold. See the [project specification](PROJECT.md) for the architecture and roadmap.

## Development

Linux · Node.js 26.x · npm

```sh
npm ci
node src/cli.ts
```

### Tests

Run `npm run test` against the TypeScript source without building first. Jest prints coverage to the console only.

### Build and run the CLI

```sh
npm run build
./dist/cli.js
```

The `mercury` command points to `dist/cli.js`. If you use `npm link`, rebuild after source changes.
