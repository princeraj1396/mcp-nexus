# Installation

## 1. Clone the Repository

```bash
git clone https://dev.vib.tools/vibtools/mcp-nexus.git
cd mcp-nexus
```

## 2. Install Dependencies

```bash
npm install
```

## 3. Verify TypeScript & Automated Tests

Run the strict TypeScript compiler and the 50-test Vitest suite to verify your local environment:

```bash
npm run typecheck
npm test
```

Both commands should exit with status code `0`.

## Available npm Scripts (`package.json`)

| Script | Command | Purpose |
| --- | --- | --- |
| `npm run dev` | `wrangler dev` | Start local Cloudflare Workers dev server |
| `npm run deploy` | `wrangler deploy` | Deploy Worker to Cloudflare production |
| `npm run typecheck` | `tsc --noEmit` | Run strict TypeScript typechecking |
| `npm test` | `vitest run` | Run all 6 unit & integration test suites |
| `npm run build:check` | `wrangler deploy --dry-run` | Verify Worker bundle compiles cleanly without deploying |
| `npm run db:init:local` | `wrangler d1 execute mcp-nexus-db --local --file=./schema.sql` | Apply `schema.sql` to local D1 emulator |
| `npm run db:init:remote` | `wrangler d1 execute mcp-nexus-db --remote --file=./schema.sql` | Apply `schema.sql` to remote Cloudflare D1 |
