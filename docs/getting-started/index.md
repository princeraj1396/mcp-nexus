# Getting Started

Follow these steps in order to run `mcp-nexus` locally or deploy it to Cloudflare Workers:

1. **[System Requirements](./system-requirements.md)** — Node.js, npm, Wrangler CLI, and Cloudflare account prerequisites.
2. **[Installation](./installation.md)** — Cloning the repository, installing dependencies, and verifying with `npm run typecheck` and `npm test`.
3. **[First-Time Setup](./first-time-setup.md)** — Creating `.dev.vars`, initializing local D1 (`schema.sql`), and verifying `/health` locally.
4. **[Deployment](./deployment.md)** — Provisioning Cloudflare D1 & R2, setting production secrets, running `npm run build:check`, and deploying with `npm run deploy`.
