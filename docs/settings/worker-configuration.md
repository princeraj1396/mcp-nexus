# Worker Configuration (`wrangler.toml` & Secrets)

## Core `wrangler.toml` Settings

| Key | Value | Notes |
| --- | --- | --- |
| `name` | `"mcp-nexus"` | Cloudflare Worker service name |
| `main` | `"src/index.ts"` | Worker entry point |
| `compatibility_date` | `"2025-03-01"` | Cloudflare runtime compatibility date |
| `compatibility_flags` | `["nodejs_compat"]` | Required by `@modelcontextprotocol/sdk` |

## Required Bindings

| Binding (`env.*`) | Type | Resource Name | Purpose |
| --- | --- | --- | --- |
| `DB` | Cloudflare D1 | `mcp-nexus-db` | Stores `mcp_servers` and `execution_logs` (replace `PLACEHOLDER_D1_DATABASE_ID` before deploy) |
| `STORAGE` | Cloudflare R2 | `mcp-nexus-storage` | Stores offloaded tool outputs `> 15,000` characters under `outputs/` |

## Required Secrets (Never Commit to Git)

| Secret (`env.*`) | Local File | Production Command | Purpose |
| --- | --- | --- | --- |
| `SECRET_SLUG` | `.dev.vars` | `npx wrangler secret put SECRET_SLUG` | Secret URL segment protecting `/:secret/mcp` and `/:secret/sse` |
| `ENCRYPTION_KEY` | `.dev.vars` | `npx wrangler secret put ENCRYPTION_KEY` | Passphrase hashed via SHA-256 to derive the 256-bit AES-GCM key encrypting `authHeader` values in D1 |

## Recommended R2 Lifecycle Rule (Optional)
Configure an R2 object expiration lifecycle rule in Cloudflare Dashboard on the `outputs/` prefix (for example, 7–30 days) so old offloaded tool outputs are automatically cleaned up. Every offloaded object includes `customMetadata` (`alias`, `toolName`, `charLength`) for easy inspection.
