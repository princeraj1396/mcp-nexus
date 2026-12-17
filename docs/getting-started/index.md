# Getting Started

Follow these steps in order to run `mcp-nexus` locally or deploy it to Cloudflare Pages / Workers:

1. **[System Requirements](./system-requirements.md)** — Node.js, npm, Wrangler CLI, and Cloudflare account prerequisites.
2. **[Installation](./installation.md)** — Cloning the repository, installing dependencies, and verifying with `npm run typecheck` and `npm test`.
3. **[First-Time Setup](./first-time-setup.md)** — Creating `.env`, optional local JSON persistence, and verifying `/health` & `/admin`.
4. **[Deployment](./deployment.md)** — Auto-provisioning Cloudflare D1 & R2 with `npm run build:pages` / `npm run deploy:pages`, manual Workers deployment (`npx wrangler deploy`), or Node.js (`npm run start`).
