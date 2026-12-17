# System Requirements

## Local Development & CI

- **Node.js:** `v22+` recommended for Wrangler v4 (`v18.20+` supported for `npm run typecheck` and `npm test` via `tests/setup.ts`).
- **npm:** `v9+` (bundled with Node.js).
- **Wrangler CLI:** Installed locally as a devDependency (`wrangler@^4.175.0`).
- **Git:** For cloning the repository and managing deployments.

## Cloudflare Account Requirements

- A **Cloudflare account** (Free Tier is supported).
- **Cloudflare Workers / Pages** enabled.
- **Cloudflare D1** enabled (stores `mcp_servers`, `execution_logs`, `oauth_states`, and `admin_config`).
- **Cloudflare R2** enabled (stores offloaded tool outputs exceeding `15,000` characters).

## Runtime Characteristics

- **Self-Contained Edge Gateway & Web Control Panel:** Serves headless MCP endpoints (`/:secret/mcp`, `/:secret/sse`), Admin REST APIs (`/api/admin/*`), and a single-file CSP-locked `/admin` Control Panel UI (`src/admin/ui.ts`) with zero third-party frontend frameworks or external browser CDN assets.
- **Web Standard APIs Only:** Uses `crypto.subtle`, `fetch`, `URL`, `TextEncoder`, and `WebStandardStreamableHTTPServerTransport` with `compatibility_flags = ["nodejs_compat"]`.
