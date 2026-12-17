# Frequently Asked Questions (FAQ)

### How do the `/admin` Control Panel and AI Agent work together?
Both surfaces read and write to the same `env.DB` (`mcp_servers`, `execution_logs`) and `env.STORAGE` (R2). Servers added or authorized via OAuth 2.0 in `/admin` appear immediately in `list_mcps` and work in `call_tool`, while servers added or reorganized by your AI agent (`connect_mcp` / `edit_mcp`) appear immediately in `/admin`.

### Are remote Bearer tokens or OAuth client secrets ever returned to the AI model or browser?
No. Bearer headers, OAuth client configs, and OAuth tokens are encrypted with AES-256-GCM before database storage. `list_mcps` and `/api/admin/servers` expose only boolean `has_auth` / `oauth_status` flags, `/admin` leaves credential inputs blank on Edit unless you replace them, and `redactSensitiveText` strips secrets from errors, logs, and R2 payloads.

### How does `/admin` login work in local development vs. Cloudflare Pages / Workers?
If `ADMIN_PASSWORD` is configured in environment secrets, `/admin` prompts you to sign in directly. When `ADMIN_PASSWORD` is omitted and `ALLOW_ADMIN_SETUP=true` (automatically enabled by `scripts/cf-auto-setup.mjs` on first Pages setup), `/admin` displays a one-time first-run account setup form whose PBKDF2-SHA256 hash persists in D1 (`admin_config`) across serverless cold starts.

### Will rebuilding on Cloudflare Pages create duplicate D1 databases, R2 buckets, or overwrite my secrets?
No. On the first build with `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID`, `scripts/cf-auto-setup.mjs` creates `mcp-nexus-db` and `mcp-nexus-storage` (if not already present), runs idempotent schema statements, binds `DB`/`STORAGE`, and fills only missing secrets (`SECRET_SLUG`, `ENCRYPTION_KEY`, `ADMIN_PASSWORD`/`ALLOW_ADMIN_SETUP`). On every subsequent rebuild or redeploy, it detects existing resources and skips overwriting any existing secrets or credentials.

### Do my servers persist across Node.js server restarts?
By default, `server.ts` runs in-memory D1/R2 mocks for zero-config startup. Set static `SECRET_SLUG`, `ENCRYPTION_KEY`, `ADMIN_PASSWORD` (or use `/admin` first-run setup), and `MCP_NEXUS_DATA_FILE=.data/mcp-nexus-state.json` to persist servers, logs, R2 payloads, and bootstrapped admin credentials atomically on disk across restarts (Cloudflare Workers and Pages deployments use durable Cloudflare D1 + R2).

### Can I use both Streamable HTTP and SSE remote MCP servers?
Yes. In `"auto"` mode (default), `mcp-nexus` tries Streamable HTTP first and falls back to SSE automatically.

### Can I connect multiple AI agents to `mcp-nexus` at the same time?
Yes. `/:secret/mcp` and `/:secret/sse` use stateless per-request transports (`WebStandardStreamableHTTPServerTransport`), so Claude Desktop, Cursor, Windsurf, Cline, and background agents can run concurrently. Concurrent OAuth 2.0 refreshes on the same alias are coalesced single-flight per isolate (`inFlightOAuthRefreshes`) with cross-isolate D1 rotation recovery and automatic 1-time `401` retry. Optionally append `?agent=<name>&readonly=true&groups=Work` to attribute runs in Logs or enforce per-agent read-only / group isolation.
