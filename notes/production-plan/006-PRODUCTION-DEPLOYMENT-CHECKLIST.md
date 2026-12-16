# 006 — Production Deployment & Smoke-Test Checklist (`mcp-nexus`)

- **Target Platform:** Cloudflare Workers + D1 + R2
- **Reference Config:** `wrangler.toml`, `schema.sql`, `.dev.vars.example`

> Execute this checklist only **after** `Phase-01` through `Phase-06` are completed and `npm run typecheck`, `npm test`, and `npm run build:check` all pass.

---

## 1. Pre-Flight Code & Test Gate
- [ ] `npm run typecheck` exits `0`
- [ ] `npm test` exits `0` (all unit & integration tests passing)
- [ ] `npm run build:check` (`wrangler deploy --dry-run`) exits `0`
- [ ] Zero Node.js built-in imports inside `src/`
- [ ] `git status` clean and pushed to `vibtools/mcp-nexus` (`main`)

## 2. Cloudflare Resource Provisioning
1. Authenticate Wrangler:
   ```bash
   npx wrangler login
   ```
2. Create the Cloudflare D1 database:
   ```bash
   npx wrangler d1 create mcp-nexus-db
   ```
   Copy the returned `database_id` into `wrangler.toml` (replacing `PLACEHOLDER_D1_DATABASE_ID`).
3. Create the Cloudflare R2 bucket:
   ```bash
   npx wrangler r2 bucket create mcp-nexus-storage
   ```
4. Apply `schema.sql` to the remote D1 database:
   ```bash
   npm run db:init:remote
   ```

## 3. Production Secrets Setup
Generate strong cryptographically random values locally (never commit them to Git):
- `SECRET_SLUG`: 32+ URL-safe random characters
- `ENCRYPTION_KEY`: 32+ byte random key (e.g., `openssl rand -base64 32`)

Upload secrets to Cloudflare Workers:
```bash
npx wrangler secret put SECRET_SLUG
npx wrangler secret put ENCRYPTION_KEY
```

## 4. Deploy & Post-Deploy Smoke Tests
1. Deploy the Worker:
   ```bash
   npm run deploy
   ```
2. **Health Check (must return `200 OK`):**
   ```bash
   curl -i https://<your-worker-subdomain>.workers.dev/health
   ```
   Expected: `{"status":"ok","service":"mcp-nexus"}` with `X-Content-Type-Options: nosniff`.
3. **Invalid Secret Path (must return `404 Not Found`):**
   ```bash
   curl -i https://<your-worker-subdomain>.workers.dev/wrong-secret/mcp
   ```
   Expected: `404` `{"error":"Not found"}`.
4. **Master MCP Client Smoke Test:**
   - Configure your MCP client with `https://<your-worker-subdomain>.workers.dev/<SECRET_SLUG>/mcp`.
   - Call `list_mcps` -> verify empty list message.
   - Call `connect_mcp` on a test remote MCP -> verify discovery & D1 persistence.
   - Call `call_tool` -> verify remote execution & `execution_logs` entry.
   - Call `disconnect_mcp` -> verify clean removal.
