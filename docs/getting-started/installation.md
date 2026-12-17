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

Run the strict TypeScript compiler and the 78-test Vitest suite to verify your local environment:

```bash
npm run typecheck
npm test
```

Both commands should exit with status code `0`.

## Available npm Scripts (`package.json`)

| Script | Command | Purpose |
| --- | --- | --- |
| `npm run dev` | `tsx watch server.ts` | Start local Node.js development server with in-memory or JSON-snapshot D1/R2 mocks |
| `npm run start` | `tsx server.ts` | Start Node.js production server on `PORT` (default `3000`) |
| `npm run build` | `tsc --noEmit` | Verify strict TypeScript compilation |
| `npm run cf:setup` | `node scripts/cf-auto-setup.mjs` | Idempotently provision Cloudflare D1, R2, schema, bindings, and missing Pages secrets |
| `npm run build:pages` | `node scripts/cf-auto-setup.mjs && node scripts/cf-build-pages.mjs && tsc --noEmit` | Run auto-setup (when CF credentials are set), build `dist/_routes.json`, and typecheck |
| `npm run deploy:pages` | `npm run build:pages && node scripts/cf-deploy-pages.mjs` | Auto-provision if needed, build Pages output, and deploy via local Wrangler (`pages deploy`) |
| `npm run lint` | `tsc --noEmit` | Run strict TypeScript static check |
| `npm run typecheck` | `tsc --noEmit` | Run strict TypeScript typechecking |
| `npm test` | `vitest run` | Run all 9 unit & integration test suites (`78` tests) |

*(For standalone Cloudflare Workers deployments via `wrangler.toml`, run `npx wrangler d1 execute mcp-nexus-db --remote --file=./schema.sql` and `npx wrangler deploy` directly.)*
