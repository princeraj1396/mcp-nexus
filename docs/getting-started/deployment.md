# Production Deployment (Cloudflare Workers & Node.js)

## Option A: Cloudflare Workers Deployment

1. **Authenticate Wrangler:** `npx wrangler login`
2. **Provision D1 & Initialize Schema:**
   ```bash
   npx wrangler d1 create mcp-nexus-db
   # Update database_id in wrangler.toml, then apply schema.sql:
   npx wrangler d1 execute mcp-nexus-db --remote --file=./schema.sql
   ```
3. **Provision Cloudflare R2 Bucket:**
   ```bash
   npx wrangler r2 bucket create mcp-nexus-storage
   ```
4. **Set Production Worker Secrets:**
   ```bash
   npx wrangler secret put SECRET_SLUG
   npx wrangler secret put ENCRYPTION_KEY
   npx wrangler secret put ADMIN_PASSWORD
   ```
5. **Verify & Deploy:**
   ```bash
   npm run typecheck
   npm test
   npx wrangler deploy
   ```

## Option B: Cloudflare Pages + Auto-Provisioning (Recommended)

Deploy via Cloudflare Pages (`functions/[[path]].ts`) with automated, idempotent first-build setup of D1, R2, bindings, and missing secrets:

1. **Create a Scoped Cloudflare API Token:**
   Grant `Account` -> `D1:Edit`, `Workers R2 Storage:Edit`, and `Cloudflare Pages:Edit`. Copy your **API Token** and **Account ID**.
2. **Configure Pages Build Environment Variables:**
   Set these environment variables in your Cloudflare Pages project (or local `.env` / CI):
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
   - Optional overrides: `CF_PAGES_PROJECT` (defaults to `mcp-nexus`), `CF_D1_DATABASE_NAME` (defaults to `mcp-nexus-db`), `CF_R2_BUCKET_NAME` (defaults to `mcp-nexus-storage`), `ADMIN_PASSWORD` (if omitted, `ALLOW_ADMIN_SETUP=true` is enabled automatically for D1-persisted `/admin` first-run setup).
3. **Set Pages Build Settings (Dashboard Git Integration or CLI):**
   - **Build command:** `npm run build:pages`
   - **Build output directory:** `dist`
4. **First Build vs. Subsequent Rebuilds (Zero-Overwrite Guarantee):**
   - **First build:** Creates `mcp-nexus-db` (D1), applies `schema.sql`, creates `mcp-nexus-storage` (R2), binds `DB` & `STORAGE` to `production` and `preview`, populates only missing secrets (`SECRET_SLUG`, `ENCRYPTION_KEY`, `ADMIN_PASSWORD` / `ALLOW_ADMIN_SETUP`), writes `dist/_routes.json` without `dist/index.html`, and generates git-ignored `wrangler.pages.toml`.
   - **Dashboard Git Integration Note (Build #1 only):** When connecting Git inside the Cloudflare Dashboard, platform runtime bindings apply to the *next* deployment. After your first build provisions D1/R2 and bindings, click **Retry deployment** once (or deploy via `npm run deploy:pages` from CLI/CI where bindings take effect immediately).
   - **Every subsequent rebuild:** Reuses the exact same D1 database ID and R2 bucket, runs only additive missing-column migrations, and **never** overwrites existing `SECRET_SLUG`, `ENCRYPTION_KEY`, or `ADMIN_PASSWORD` values.

5. **CLI / CI Direct Deploy (Optional):**
   ```bash
   CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... npm run deploy:pages
   ```

## Option C: Node.js Container Deployment (`server.ts`)

1. Set `SECRET_SLUG`, `ENCRYPTION_KEY`, `ADMIN_PASSWORD`, optional `ADMIN_USERNAME`, and `MCP_NEXUS_DATA_FILE=/data/mcp-nexus-state.json`.
2. Run verification & start server:
   ```bash
   npm run typecheck && npm test
   npm run start
   ```

## Connect Your AI Client & Web Control Panel

- **Web Control Panel:** `https://<your-gateway-host>/admin` (register `https://<your-gateway-host>/api/oauth/callback` for OAuth 2.0 providers)
- **Master MCP URL (Streamable HTTP):** `https://<your-gateway-host>/<SECRET_SLUG>/mcp`
- **Master MCP URL (SSE):** `https://<your-gateway-host>/<SECRET_SLUG>/sse`
