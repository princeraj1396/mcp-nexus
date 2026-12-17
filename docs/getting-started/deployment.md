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

## Option B: Node.js Container Deployment (`server.ts`)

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
