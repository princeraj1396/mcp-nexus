# Worker & Node.js Configuration (`wrangler.toml`, Secrets & Env Vars)

## 1. Environment Variables & Secrets

| Variable (`env.*`) | Required | Context | Purpose |
| --- | --- | --- | --- |
| `SECRET_SLUG` | Yes (prod) | Cloudflare Secrets / `.env` | Secret URL segment protecting `/:secret/mcp` and `/:secret/sse` (Node dev defaults to `'mcp-nexus-dev-secret'` if unset) |
| `ENCRYPTION_KEY` | Yes (prod) | Cloudflare Secrets / `.env` | Derives 256-bit AES-GCM key (`mcp_servers` secrets) and HMAC-SHA256 signing key (`/admin` session cookies) |
| `ADMIN_USERNAME` | Optional | Wrangler var / `.env` | Administrator username for `/admin` login (defaults to `"admin"`) |
| `ADMIN_PASSWORD` | Recommended | Cloudflare Secrets / `.env` | Static admin password; when unset in Node dev mode with `ALLOW_ADMIN_SETUP=true`, first-run `/admin` Setup is enabled |
| `MCP_NEXUS_DATA_FILE` | Optional | Node.js `.env` (`server.ts`) | Path to local atomic JSON snapshot file (e.g., `.data/mcp-nexus-state.json`) preserving MCP servers, logs & R2 across restarts (requires static `ENCRYPTION_KEY`) |

## 2. Cloudflare Workers `wrangler.toml` Bindings

| Binding (`env.*`) | Type | Resource Name | Purpose |
| --- | --- | --- | --- |
| `DB` | Cloudflare D1 | `mcp-nexus-db` | Stores `mcp_servers`, `oauth_states`, and `execution_logs` |
| `STORAGE` | Cloudflare R2 | `mcp-nexus-storage` | Stores offloaded tool outputs `> 15,000` characters under `outputs/` |

## 3. Recommended R2 Lifecycle Rule (Optional)
Configure an R2 expiration lifecycle rule in Cloudflare Dashboard on the `outputs/` prefix (e.g., 7–30 days) to clean up old offloaded tool outputs automatically.
