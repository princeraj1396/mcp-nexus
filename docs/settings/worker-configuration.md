# Worker & Node.js Configuration (`wrangler.toml`, Secrets & Env Vars)

## 1. Environment Variables & Secrets

| Variable (`env.*`) | Required | Context | Purpose |
| --- | --- | --- | --- |
| `SECRET_SLUG` | Yes (prod) | Cloudflare Secrets / `.env` | Secret URL segment protecting `/:secret/mcp` and `/:secret/sse` (Node dev defaults to `'mcp-nexus-dev-secret'` if unset) |
| `ENCRYPTION_KEY` | Yes (prod) | Cloudflare Secrets / `.env` | Derives 256-bit AES-GCM key (`mcp_servers` secrets) and HMAC-SHA256 signing key (`/admin` session cookies) |
| `ADMIN_USERNAME` | Optional | Wrangler var / `.env` | Administrator username for `/admin` login (defaults to `"admin"`) |
| `ADMIN_PASSWORD` | Recommended | Cloudflare Secrets / `.env` | Static admin password; takes priority #1 over `admin_config` |
| `ALLOW_ADMIN_SETUP` | Optional | Cloudflare Pages var / `.env` | When `"true"` and `ADMIN_PASSWORD` is unset, enables one-time `/admin` browser setup persisted in D1 `admin_config` |
| `MCP_NEXUS_DATA_FILE` | Optional | Node.js `.env` (`server.ts`) | Path to local atomic JSON snapshot file (e.g., `.data/mcp-nexus-state.json`) preserving MCP servers, logs & R2 across restarts (requires static `ENCRYPTION_KEY`) |
| `CLOUDFLARE_API_TOKEN` | Optional (Pages auto-setup) | Pages Build Env / CI | Cloudflare API token (`D1:Edit`, `Workers R2 Storage:Edit`, `Cloudflare Pages:Edit`) used by `scripts/cf-auto-setup.mjs` during `npm run build:pages` |
| `CLOUDFLARE_ACCOUNT_ID` | Optional (Pages auto-setup) | Pages Build Env / CI | Target Cloudflare Account ID used alongside `CLOUDFLARE_API_TOKEN` |
| `CF_PAGES_PROJECT` / `CF_D1_DATABASE_NAME` / `CF_R2_BUCKET_NAME` | Optional | Pages Build Env / CI | Custom resource names (default: `mcp-nexus`, `mcp-nexus-db`, `mcp-nexus-storage`); `CF_PAGES_BRANCH` overrides initial project branch (`main`) |

## 2. Cloudflare Bindings (`wrangler.toml` & `wrangler.pages.toml`)

- **Cloudflare Workers:** Uses `wrangler.toml` (`main = "src/index.ts"`).
- **Cloudflare Pages:** `scripts/cf-auto-setup.mjs` automatically generates git-ignored `wrangler.pages.toml` (`pages_build_output_dir = "dist"`) and binds `DB` + `STORAGE` directly onto the Pages project for `functions/[[path]].ts`. Root `wrangler.toml` remains untouched.

| Binding (`env.*`) | Type | Resource Name | Purpose |
| --- | --- | --- | --- |
| `DB` | Cloudflare D1 | `mcp-nexus-db` | Stores `mcp_servers`, `oauth_states`, `execution_logs`, and `admin_config` |
| `STORAGE` | Cloudflare R2 | `mcp-nexus-storage` | Stores offloaded tool outputs `> 15,000` characters under `outputs/` |

## 3. Recommended R2 Lifecycle Rule (Optional)
Configure an R2 expiration lifecycle rule in Cloudflare Dashboard on the `outputs/` prefix (e.g., 7–30 days) to clean up old offloaded tool outputs automatically.
