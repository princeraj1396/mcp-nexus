# Production Deployment (Cloudflare Workers)

## 1. Authenticate Wrangler

```bash
npx wrangler login
```

## 2. Provision Cloudflare D1 & Update `wrangler.toml`

Create the production D1 database:

```bash
npx wrangler d1 create mcp-nexus-db
```

Copy the returned `database_id` into `wrangler.toml` replacing `PLACEHOLDER_D1_DATABASE_ID`, then initialize the remote schema:

```bash
npm run db:init:remote
```

## 3. Provision Cloudflare R2 Bucket

```bash
npx wrangler r2 bucket create mcp-nexus-storage
```

## 4. Set Production Worker Secrets

Never hardcode secrets in `wrangler.toml`. Upload them directly via Wrangler:

```bash
npx wrangler secret put SECRET_SLUG
npx wrangler secret put ENCRYPTION_KEY
```

## 5. Run Pre-Deploy Checks & Deploy

```bash
npm run typecheck
npm test
npm run build:check
npm run deploy
```

## 6. Connect Your AI Client

Use your deployed Worker URL with your `SECRET_SLUG`:

- **Streamable HTTP:** `https://<your-worker>.workers.dev/<SECRET_SLUG>/mcp`
- **SSE:** `https://<your-worker>.workers.dev/<SECRET_SLUG>/sse`

For the full pre-deploy verification checklist, see `notes/production-plan/006-PRODUCTION-DEPLOYMENT-CHECKLIST.md`.
